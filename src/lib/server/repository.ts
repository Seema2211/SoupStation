import { buildLine, totalsOf } from "../calc";
import { DEFAULT_TIMEZONE, isValidIsoDate, sheetSerialToIso } from "../dates";
import type { AppSettings, CurrencyStyle, Product, SaleInput, SaleLine, SaleRecord } from "../types";
import { validateSaleInput } from "../validation";
import { AppError } from "./errors";
import type { Cell, SheetsClient } from "./sheets-client";

export const SHEET_DAILY = "DailySales";
export const SHEET_PRODUCTS = "Products";
export const SHEET_SETTINGS = "Settings";
const ALL_SHEETS = [SHEET_DAILY, SHEET_PRODUCTS, SHEET_SETTINGS];

export const DEFAULT_PRODUCTS: Product[] = [
  { id: "manchow-soup", name: "Manchow Soup", price: 40, active: true },
  { id: "manchow-soup-papdi", name: "Manchow Soup with Papdi", price: 45, active: true },
];

export const PRODUCT_HEADER = ["Product ID", "Product Name", "Price", "Active"];
export const SETTINGS_HEADER = ["Key", "Value", "Description"];

const COL_DATE = "Date";
const COL_TOTAL_QTY = "Total Quantity";
const COL_TOTAL_REV = "Total Revenue";
const COL_UPDATED = "Last Updated";

/** How long a read of the spreadsheet is reused for page loads. Writes always read fresh. */
export const SNAPSHOT_TTL_MS = 15_000;

export const productColumns = (name: string) => [`${name} Qty`, `${name} Price`, `${name} Revenue`] as const;

export function defaultDailyHeader(products: Product[]): string[] {
  return [COL_DATE, ...products.flatMap((p) => productColumns(p.name)), COL_TOTAL_QTY, COL_TOTAL_REV, COL_UPDATED];
}

const SETTING_KEYS = {
  businessName: "business_name",
  currency: "currency",
  currencyStyle: "currency_display",
  timezone: "timezone",
} as const;

const SETTING_DESCRIPTIONS: Record<string, string> = {
  business_name: "Shown in the app header",
  currency: "ISO currency code",
  currency_display: "symbol (₹1,475) | code (INR 1,475) | rs (Rs. 1,475)",
  timezone: "Used to decide what 'today' is",
  schema_version: "Spreadsheet layout version used by the app",
};

export interface ListResult {
  records: SaleRecord[];
  /** Data problems found in the sheet (e.g. duplicate dates added manually). */
  warnings: string[];
}

/** Raw contents of all three sheets, read in a single API request. */
type Snapshot = Record<string, unknown[][]>;

interface Located {
  record: SaleRecord;
  rowNumber: number;
  raw: unknown[];
}

interface DailyView {
  header: string[];
  located: Located[];
  warnings: string[];
  products: Product[];
}

// ---------- small parsing helpers ----------
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v).trim());
function num(v: unknown): number {
  if (typeof v === "number") return v;
  const s = str(v).replace(/[₹,\s]/g, "");
  if (!s) return 0;
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}
function bool(v: unknown): boolean {
  if (typeof v === "boolean") return v;
  return ["true", "yes", "y", "1", "active"].includes(str(v).toLowerCase());
}
function parseDateCell(v: unknown): string | null {
  if (typeof v === "number" && v > 30000 && v < 80000) return sheetSerialToIso(v);
  const s = str(v);
  return isValidIsoDate(s) ? s : null;
}
function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "product"
  );
}

/** "2026-11-30 14:05:09 (Asia/Kolkata)" */
function timestamp(timezone: string, now = new Date()): string {
  try {
    const s = new Intl.DateTimeFormat("sv-SE", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(now);
    return `${s} (${timezone})`;
  } catch {
    return now.toISOString();
  }
}

function parseProducts(rows: unknown[][]): Product[] {
  return rows
    .slice(1)
    .filter((r) => str(r[0]) && str(r[1]))
    .map((r) => ({ id: str(r[0]), name: str(r[1]), price: num(r[2]), active: bool(r[3]) }));
}

function parseSettings(rows: unknown[][]): AppSettings {
  const map = new Map(rows.slice(1).map((r) => [str(r[0]), str(r[1])] as const));
  const style = map.get(SETTING_KEYS.currencyStyle);
  return {
    businessName: map.get(SETTING_KEYS.businessName) || "SoupStation",
    currency: map.get(SETTING_KEYS.currency) || "INR",
    currencyStyle: (["symbol", "code", "rs"].includes(style ?? "") ? style : "symbol") as CurrencyStyle,
    timezone: map.get(SETTING_KEYS.timezone) || DEFAULT_TIMEZONE,
  };
}

function parseDaily(rows: unknown[][], products: Product[]): DailyView {
  const header = (rows[0] ?? []).map(str);
  const col = (name: string) => header.indexOf(name);
  const dateCol = col(COL_DATE);
  const updatedCol = col(COL_UPDATED);
  const warnings: string[] = [];
  if (dateCol < 0) {
    throw new AppError(500, "SHEET_LAYOUT", `The ${SHEET_DAILY} sheet has no "${COL_DATE}" column in row 1.`);
  }
  const productCols = products
    .map((p) => {
      const [qn, pn] = productColumns(p.name);
      return { product: p, qty: col(qn), price: col(pn) };
    })
    .filter((x) => x.qty >= 0);

  const located: Located[] = [];
  const seen = new Map<string, number>();
  rows.slice(1).forEach((raw, i) => {
    const rowNumber = i + 2;
    if (raw.every((c) => str(c) === "")) return;
    const date = parseDateCell(raw[dateCol]);
    if (!date) {
      warnings.push(`Row ${rowNumber}: unreadable date "${str(raw[dateCol])}" — row ignored.`);
      return;
    }
    const lines: SaleLine[] = productCols.map(({ product, qty, price }) => {
      const quantity = Math.max(0, Math.round(num(raw[qty])));
      const storedPrice = price >= 0 ? num(raw[price]) : 0;
      return buildLine(product, quantity, storedPrice > 0 ? storedPrice : product.price);
    });
    const record: SaleRecord = {
      date,
      lines,
      ...totalsOf(lines),
      lastUpdated: updatedCol >= 0 ? str(raw[updatedCol]) : "",
    };
    if (seen.has(date)) {
      warnings.push(`Duplicate date ${date} in rows ${seen.get(date)} and ${rowNumber}. Only the first is used — please remove the extra row in Google Sheets.`);
      return;
    }
    seen.set(date, rowNumber);
    located.push({ record, rowNumber, raw });
  });
  return { header, located, warnings, products };
}

export interface RepositoryOptions {
  now?: () => Date;
  /** Override snapshot cache lifetime (tests). */
  snapshotTtlMs?: number;
}

/**
 * All spreadsheet reads/writes go through here. Design rules:
 *  - Reads fetch all three sheets in ONE request and are reused briefly (quota friendly).
 *  - Rows are addressed by DATE, re-located with a FRESH read immediately before every write.
 *  - Writes touch one row only; nothing ever rewrites the whole sheet.
 *  - Non-idempotent operations (append/delete) are verified after a failure instead of blindly retried.
 *  - Revenue is always recalculated from quantity × the price stored on that row.
 */
export class SalesRepository {
  private schemaReady: Promise<void> | null = null;
  private lock: Promise<unknown> = Promise.resolve();
  private cache: { at: number; data: Snapshot } | null = null;
  private inflight: Promise<Snapshot> | null = null;
  private generation = 0;

  constructor(
    private client: SheetsClient,
    private opts: RepositoryOptions = {},
  ) {}

  private now() {
    return this.opts.now?.() ?? new Date();
  }

  /** Serialise writes within this server instance (prevents double-click duplicates). */
  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.lock.then(fn, fn);
    this.lock = run.catch(() => undefined);
    return run;
  }

  // ---------- snapshot (read) layer ----------
  private invalidate() {
    this.cache = null;
    this.inflight = null;
    this.generation++;
  }

  /**
   * Current contents of all sheets. `fresh` bypasses the cache (used before writes).
   * Concurrent callers share one in-flight request.
   */
  private async snapshot(fresh = false): Promise<Snapshot> {
    const ttl = this.opts.snapshotTtlMs ?? SNAPSHOT_TTL_MS;
    if (!fresh && this.cache && Date.now() - this.cache.at < ttl) return this.cache.data;
    if (!fresh && this.inflight) return this.inflight;

    const gen = this.generation;
    const p = this.client.readMany(ALL_SHEETS).then((data) => {
      if (gen === this.generation) this.cache = { at: Date.now(), data };
      return data;
    });
    if (!fresh) {
      this.inflight = p;
      p.finally(() => {
        if (this.inflight === p) this.inflight = null;
      }).catch(() => undefined);
    }
    return p;
  }

  private daily(snap: Snapshot): DailyView {
    return parseDaily(snap[SHEET_DAILY] ?? [], parseProducts(snap[SHEET_PRODUCTS] ?? []));
  }

  // ---------- schema ----------
  ensureSchema(): Promise<void> {
    if (!this.schemaReady) {
      this.schemaReady = this.initSchema().catch((err) => {
        this.schemaReady = null; // allow a retry on the next request
        throw err;
      });
    }
    return this.schemaReady;
  }

  private async initSchema() {
    const existing = new Set((await this.client.listSheets()).map((s) => s.title));
    for (const title of ALL_SHEETS) {
      if (!existing.has(title)) await this.client.addSheet(title);
    }
    const snap = await this.client.readMany(ALL_SHEETS);
    let changed = false;

    // Products: seed defaults only when the sheet is empty.
    if ((snap[SHEET_PRODUCTS] ?? []).length === 0) {
      await this.client.writeRow(SHEET_PRODUCTS, 1, PRODUCT_HEADER);
      let row = 2;
      for (const p of DEFAULT_PRODUCTS) await this.client.writeRow(SHEET_PRODUCTS, row++, [p.id, p.name, p.price, p.active]);
      snap[SHEET_PRODUCTS] = [PRODUCT_HEADER, ...DEFAULT_PRODUCTS.map((p) => [p.id, p.name, p.price, p.active])];
      changed = true;
    }

    // Settings: add any missing keys, never overwrite existing values.
    const settingRows = snap[SHEET_SETTINGS] ?? [];
    if (settingRows.length === 0) {
      await this.client.writeRow(SHEET_SETTINGS, 1, SETTINGS_HEADER);
      changed = true;
    }
    const haveKeys = new Set(settingRows.slice(1).map((r) => str(r[0])));
    const defaults: [string, Cell][] = [
      [SETTING_KEYS.businessName, "SoupStation"],
      [SETTING_KEYS.currency, "INR"],
      [SETTING_KEYS.currencyStyle, "symbol"],
      [SETTING_KEYS.timezone, DEFAULT_TIMEZONE],
      ["schema_version", 1],
    ];
    let nextRow = Math.max(settingRows.length, 1) + 1;
    for (const [k, v] of defaults) {
      if (!haveKeys.has(k)) {
        await this.client.writeRow(SHEET_SETTINGS, nextRow++, [k, v, SETTING_DESCRIPTIONS[k] ?? ""]);
        changed = true;
      }
    }

    // DailySales header: create, or append columns for products that have none yet.
    const products = parseProducts(snap[SHEET_PRODUCTS]);
    const daily = snap[SHEET_DAILY] ?? [];
    if (daily.length === 0) {
      await this.client.writeRow(SHEET_DAILY, 1, defaultDailyHeader(products));
      changed = true;
    } else if (await this.ensureProductColumns(daily[0].map(str), products)) {
      changed = true;
    }

    if (changed) this.invalidate();
    else this.cache = { at: Date.now(), data: snap }; // reuse this read for the first page load
  }

  /** Returns true if the header was extended. */
  private async ensureProductColumns(header: string[], products: Product[]): Promise<boolean> {
    const missing = products.filter((p) => !header.includes(productColumns(p.name)[0]));
    if (!missing.length) return false;
    await this.client.writeRow(SHEET_DAILY, 1, [...header, ...missing.flatMap((p) => productColumns(p.name))]);
    return true;
  }

  /** Run a write with a fresh read; always drop the cache afterwards (success or failure). */
  private write<T>(fn: (snap: Snapshot) => Promise<T>): Promise<T> {
    return this.exclusive(async () => {
      try {
        return await fn(await this.snapshot(true));
      } finally {
        this.invalidate();
      }
    });
  }

  // ---------- products ----------
  async listProducts(): Promise<Product[]> {
    await this.ensureSchema();
    return parseProducts((await this.snapshot())[SHEET_PRODUCTS] ?? []);
  }

  async updateProducts(updates: { id: string; price: number; active: boolean }[]): Promise<Product[]> {
    await this.ensureSchema();
    await this.write(async (snap) => {
      const rows = snap[SHEET_PRODUCTS] ?? [];
      const index = new Map(rows.map((r, i) => [str(r[0]), i + 1] as const));
      for (const u of updates) {
        if (!index.has(u.id)) throw new AppError(404, "PRODUCT_NOT_FOUND", `Unknown product: ${u.id}`);
      }
      const remainingActive = rows
        .slice(1)
        .filter((r) => str(r[0]))
        .map((r) => updates.find((u) => u.id === str(r[0]))?.active ?? bool(r[3]));
      if (!remainingActive.some(Boolean)) {
        throw new AppError(400, "VALIDATION", "At least one product must stay active.");
      }
      for (const u of updates) {
        const rowNumber = index.get(u.id)!;
        await this.client.writeRow(SHEET_PRODUCTS, rowNumber, [u.id, str(rows[rowNumber - 1][1]), u.price, u.active]);
      }
    });
    return this.listProducts();
  }

  async addProduct(name: string, price: number): Promise<Product> {
    await this.ensureSchema();
    return this.write(async (snap) => {
      const products = parseProducts(snap[SHEET_PRODUCTS] ?? []);
      if (products.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        throw new AppError(409, "PRODUCT_EXISTS", `A product called "${name}" already exists.`);
      }
      let id = slugify(name);
      for (let i = 2; products.some((p) => p.id === id); i++) id = `${slugify(name)}-${i}`;
      const product: Product = { id, name, price, active: true };
      // Columns first: an extra empty column is harmless, a product without columns is not.
      await this.ensureProductColumns(((snap[SHEET_DAILY] ?? [])[0] ?? []).map(str), [...products, product]);
      await this.client.appendRow(SHEET_PRODUCTS, [id, name, price, true]);
      return product;
    });
  }

  // ---------- settings ----------
  async getSettings(): Promise<AppSettings> {
    await this.ensureSchema();
    return parseSettings((await this.snapshot())[SHEET_SETTINGS] ?? []);
  }

  async updateSettings(input: Pick<AppSettings, "businessName" | "currencyStyle" | "timezone">): Promise<AppSettings> {
    await this.ensureSchema();
    await this.write(async (snap) => {
      const rows = snap[SHEET_SETTINGS] ?? [];
      const values: [string, string][] = [
        [SETTING_KEYS.businessName, input.businessName],
        [SETTING_KEYS.currencyStyle, input.currencyStyle],
        [SETTING_KEYS.timezone, input.timezone],
      ];
      let appendAt = rows.length + 1;
      for (const [key, value] of values) {
        const idx = rows.findIndex((r, i) => i > 0 && str(r[0]) === key);
        const rowNumber = idx >= 0 ? idx + 1 : appendAt++;
        await this.client.writeRow(SHEET_SETTINGS, rowNumber, [key, value, SETTING_DESCRIPTIONS[key] ?? ""]);
      }
    });
    return this.getSettings();
  }

  // ---------- daily sales ----------
  async listSales(): Promise<ListResult> {
    await this.ensureSchema();
    const { located, warnings } = this.daily(await this.snapshot());
    const records = located.map((l) => l.record).sort((a, b) => b.date.localeCompare(a.date));
    return { records, warnings };
  }

  async getSale(date: string): Promise<SaleRecord | null> {
    await this.ensureSchema();
    return this.daily(await this.snapshot()).located.find((l) => l.record.date === date)?.record ?? null;
  }

  private buildRow(
    header: string[],
    products: Product[],
    input: SaleInput,
    priceFor: (p: Product) => number,
    base: unknown[],
    timezone: string,
  ): { row: Cell[]; record: SaleRecord } {
    const row: Cell[] = header.map((_, i) => {
      const v = base[i];
      return typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : "";
    });
    const set = (name: string, v: Cell) => {
      const i = header.indexOf(name);
      if (i >= 0) row[i] = v;
    };
    const lines: SaleLine[] = [];
    for (const p of products) {
      const [qn, pn, rn] = productColumns(p.name);
      if (!header.includes(qn)) continue;
      const line = buildLine(p, input.quantities[p.id] ?? 0, priceFor(p));
      lines.push(line);
      set(qn, line.quantity);
      set(pn, line.price);
      set(rn, line.revenue);
    }
    const totals = totalsOf(lines);
    const lastUpdated = timestamp(timezone, this.now());
    set(COL_DATE, input.date);
    set(COL_TOTAL_QTY, totals.totalQuantity);
    set(COL_TOTAL_REV, totals.totalRevenue);
    set(COL_UPDATED, lastUpdated);
    return { row, record: { date: input.date, lines, ...totals, lastUpdated } };
  }

  private validate(body: unknown, products: Product[]): SaleInput {
    const v = validateSaleInput(body, products);
    if (!v.ok || !v.value) {
      const message = v.errors.form ?? Object.values(v.errors)[0] ?? "Invalid sales data";
      throw new AppError(400, "VALIDATION", message, v.errors);
    }
    return v.value;
  }

  /** Create a new day. Fails with 409 DUPLICATE_DATE if the date already exists. */
  async createSale(body: unknown): Promise<SaleRecord> {
    await this.ensureSchema();
    return this.write(async (snap) => {
      const { header, located, products } = this.daily(snap);
      const { timezone } = parseSettings(snap[SHEET_SETTINGS] ?? []);
      const input = this.validate(body, products);
      const existing = located.find((l) => l.record.date === input.date);
      if (existing) {
        throw new AppError(409, "DUPLICATE_DATE", `Sales for ${input.date} are already recorded.`, { existing: existing.record });
      }
      const { row, record } = this.buildRow(header, products, input, (p) => p.price, [], timezone);
      try {
        await this.client.appendRow(SHEET_DAILY, row);
      } catch (err) {
        // The append may have reached Google even though we got an error. Check before reporting failure.
        const saved = await this.findQuietly(input.date);
        if (saved && saved.totalQuantity === record.totalQuantity && saved.totalRevenue === record.totalRevenue) return saved;
        throw err;
      }
      return record;
    });
  }

  /** Overwrite an existing day. Prices already stored on that row are kept (historical pricing). */
  async updateSale(date: string, body: unknown): Promise<SaleRecord> {
    await this.ensureSchema();
    return this.write(async (snap) => {
      const { header, located, products } = this.daily(snap);
      const { timezone } = parseSettings(snap[SHEET_SETTINGS] ?? []);
      const input = this.validate(body, products);
      if (input.date !== date) {
        throw new AppError(400, "VALIDATION", "The date of an existing record cannot be changed. Delete it and add a new one instead.");
      }
      const target = located.find((l) => l.record.date === date);
      if (!target) throw new AppError(404, "NOT_FOUND", `No sales recorded for ${date}.`);
      const stored = new Map(target.record.lines.map((l) => [l.productId, l.price]));
      const { row, record } = this.buildRow(header, products, input, (p) => stored.get(p.id) ?? p.price, target.raw, timezone);
      await this.client.writeRow(SHEET_DAILY, target.rowNumber, row);
      return record;
    });
  }

  async deleteSale(date: string): Promise<void> {
    await this.ensureSchema();
    return this.write(async (snap) => {
      const target = this.daily(snap).located.find((l) => l.record.date === date);
      if (!target) throw new AppError(404, "NOT_FOUND", `No sales recorded for ${date}.`);
      try {
        await this.client.deleteRow(SHEET_DAILY, target.rowNumber);
      } catch (err) {
        // Never retry a delete blindly: rows shift and we could remove the wrong day.
        const still = await this.findQuietly(date);
        if (still === null) return; // it was actually deleted
        throw err;
      }
    });
  }

  /** Returns the record, null if definitely absent, or undefined if we couldn't check. */
  private async findQuietly(date: string): Promise<SaleRecord | null | undefined> {
    try {
      return this.daily(await this.snapshot(true)).located.find((l) => l.record.date === date)?.record ?? null;
    } catch {
      return undefined;
    }
  }
}
