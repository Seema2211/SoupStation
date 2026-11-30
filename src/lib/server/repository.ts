import { randomUUID } from "node:crypto";
import { buildDay, buildLine, groupOrdersByDay, totalsOf } from "../calc";
import { DEFAULT_TIMEZONE, isValidIsoDate, sheetSerialToIso } from "../dates";
import type { AppSettings, CurrencyStyle, Order, OrderInput, PaymentMethod, Product, SaleLine, SaleRecord } from "../types";
import { validateOrderInput } from "../validation";
import { AppError } from "./errors";
import type { Cell, SheetsClient } from "./sheets-client";

export const SHEET_ORDERS = "Orders";
export const SHEET_DAILY = "DailySales";
export const SHEET_PRODUCTS = "Products";
export const SHEET_SETTINGS = "Settings";
const ALL_SHEETS = [SHEET_ORDERS, SHEET_DAILY, SHEET_PRODUCTS, SHEET_SETTINGS];

export const DEFAULT_PRODUCTS: Product[] = [
  { id: "manchow-soup", name: "Manchow Soup", price: 40, active: true },
  { id: "manchow-soup-papdi", name: "Manchow Soup with Papdi", price: 45, active: true },
];

export const PRODUCT_HEADER = ["Product ID", "Product Name", "Price", "Active"];
export const SETTINGS_HEADER = ["Key", "Value", "Description"];

const COL_ID = "Order ID";
const COL_DATE = "Date";
const COL_TIME = "Time";
const COL_PAYMENT = "Payment";
const COL_TOTAL_QTY = "Total Quantity";
const COL_TOTAL_REV = "Total Revenue";
const COL_CREATED = "Created At";
const COL_UPDATED = "Last Updated";
const COL_ORDERS = "Orders";
const COL_CASH = "Cash Revenue";
const COL_ONLINE = "Online Revenue";
const COL_UNRECORDED = "Not Recorded Revenue";
const DAILY_EXTRA = [COL_ORDERS, COL_CASH, COL_ONLINE, COL_UNRECORDED];

const PAYMENT_TEXT: Record<PaymentMethod, string> = { cash: "Cash", online: "Online", unrecorded: "Not recorded" };

/** How long a read of the spreadsheet is reused for page loads. Writes always read fresh. */
export const SNAPSHOT_TTL_MS = 15_000;

export const productColumns = (name: string) => [`${name} Qty`, `${name} Price`, `${name} Revenue`] as const;

export function defaultOrdersHeader(products: Product[]): string[] {
  return [COL_ID, COL_DATE, COL_TIME, COL_PAYMENT, ...products.flatMap((p) => productColumns(p.name)), COL_TOTAL_QTY, COL_TOTAL_REV, COL_CREATED, COL_UPDATED];
}

export function defaultDailyHeader(products: Product[]): string[] {
  return [COL_DATE, ...products.flatMap((p) => productColumns(p.name)), COL_TOTAL_QTY, COL_TOTAL_REV, COL_UPDATED, ...DAILY_EXTRA];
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
  orders: Order[];
  /** Days built from the orders, newest first. */
  records: SaleRecord[];
  /** Data problems found in the sheet (e.g. a duplicate order id added manually). */
  warnings: string[];
}

/** Raw contents of all sheets, read in a single API request. */
type Snapshot = Record<string, unknown[][]>;

interface LocatedOrder {
  order: Order;
  rowNumber: number;
  raw: unknown[];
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
function parsePayment(v: unknown): PaymentMethod {
  const s = str(v).toLowerCase();
  if (s === "cash") return "cash";
  if (["online", "upi", "card"].includes(s)) return "online";
  return "unrecorded";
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

function zoned(timezone: string, now: Date, opts: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat("sv-SE", { ...opts, timeZone: timezone, hour12: false }).format(now);
  } catch {
    return new Intl.DateTimeFormat("sv-SE", { ...opts, timeZone: DEFAULT_TIMEZONE, hour12: false }).format(now);
  }
}
/** "2026-11-30 14:05:09 (Asia/Kolkata)" */
function timestamp(timezone: string, now: Date): string {
  const s = zoned(timezone, now, { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return `${s} (${timezone})`;
}
/** "14:05" */
function clock(timezone: string, now: Date): string {
  return zoned(timezone, now, { hour: "2-digit", minute: "2-digit" });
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

function productLines(raw: unknown[], header: string[], products: Product[]): SaleLine[] {
  const lines: SaleLine[] = [];
  for (const p of products) {
    const [qn, pn] = productColumns(p.name);
    const qi = header.indexOf(qn);
    if (qi < 0) continue;
    const pi = header.indexOf(pn);
    const quantity = Math.max(0, Math.round(num(raw[qi])));
    const stored = pi >= 0 ? num(raw[pi]) : 0;
    lines.push(buildLine(p, quantity, stored > 0 ? stored : p.price));
  }
  return lines;
}

/** Legacy daily rows (before per-order tracking) — used once, for migration. */
function parseLegacyDaily(rows: unknown[][], products: Product[]): { date: string; lines: SaleLine[]; updated: string }[] {
  const header = (rows[0] ?? []).map(str);
  const dateCol = header.indexOf(COL_DATE);
  const updCol = header.indexOf(COL_UPDATED);
  if (dateCol < 0) return [];
  const seen = new Set<string>();
  const out: { date: string; lines: SaleLine[]; updated: string }[] = [];
  for (const raw of rows.slice(1)) {
    const date = parseDateCell(raw[dateCol]);
    if (!date || seen.has(date)) continue;
    seen.add(date);
    const lines = productLines(raw, header, products);
    if (lines.some((l) => l.quantity > 0)) out.push({ date, lines, updated: updCol >= 0 ? str(raw[updCol]) : "" });
  }
  return out;
}

function parseOrders(rows: unknown[][], products: Product[]): { header: string[]; located: LocatedOrder[]; warnings: string[] } {
  const header = (rows[0] ?? []).map(str);
  const col = (n: string) => header.indexOf(n);
  const [idCol, dateCol] = [col(COL_ID), col(COL_DATE)];
  const warnings: string[] = [];
  if (idCol < 0 || dateCol < 0) {
    throw new AppError(500, "SHEET_LAYOUT", `The ${SHEET_ORDERS} sheet needs "${COL_ID}" and "${COL_DATE}" columns in row 1.`);
  }
  const located: LocatedOrder[] = [];
  const seen = new Map<string, number>();
  rows.slice(1).forEach((raw, i) => {
    const rowNumber = i + 2;
    if (raw.every((c) => str(c) === "")) return;
    const id = str(raw[idCol]);
    const date = parseDateCell(raw[dateCol]);
    if (!id || !date) {
      warnings.push(`${SHEET_ORDERS} row ${rowNumber}: missing order id or unreadable date — row ignored.`);
      return;
    }
    if (seen.has(id)) {
      warnings.push(`Order id ${id} appears in rows ${seen.get(id)} and ${rowNumber}. Only the first is used — please remove the extra row.`);
      return;
    }
    seen.set(id, rowNumber);
    const lines = productLines(raw, header, products).filter((l) => l.quantity > 0);
    const at = (n: string) => (col(n) >= 0 ? str(raw[col(n)]) : "");
    located.push({
      rowNumber,
      raw,
      order: {
        id,
        date,
        time: at(COL_TIME),
        payment: parsePayment(at(COL_PAYMENT)),
        lines,
        ...totalsOf(lines),
        createdAt: at(COL_CREATED),
        lastUpdated: at(COL_UPDATED),
      },
    });
  });
  return { header, located, warnings };
}

function rowFrom(header: string[], base: unknown[], values: Record<string, Cell>): Cell[] {
  const row: Cell[] = header.map((_, i) => {
    const v = base[i];
    return typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : "";
  });
  for (const [k, v] of Object.entries(values)) {
    const i = header.indexOf(k);
    if (i >= 0) row[i] = v;
  }
  return row;
}

function lineCells(lines: SaleLine[]): Record<string, Cell> {
  const out: Record<string, Cell> = {};
  for (const l of lines) {
    const [qn, pn, rn] = productColumns(l.productName);
    out[qn] = l.quantity;
    out[pn] = l.price;
    out[rn] = l.revenue;
  }
  return out;
}

function orderCells(o: Order): Record<string, Cell> {
  return {
    [COL_ID]: o.id,
    [COL_DATE]: o.date,
    [COL_TIME]: o.time,
    [COL_PAYMENT]: PAYMENT_TEXT[o.payment],
    ...lineCells(o.lines),
    [COL_TOTAL_QTY]: o.totalQuantity,
    [COL_TOTAL_REV]: o.totalRevenue,
    [COL_CREATED]: o.createdAt,
    [COL_UPDATED]: o.lastUpdated,
  };
}

function dayCells(d: SaleRecord): Record<string, Cell> {
  return {
    [COL_DATE]: d.date,
    ...lineCells(d.lines),
    [COL_TOTAL_QTY]: d.totalQuantity,
    [COL_TOTAL_REV]: d.totalRevenue,
    [COL_UPDATED]: d.lastUpdated,
    [COL_ORDERS]: d.orderCount,
    [COL_CASH]: d.payments.cash.revenue,
    [COL_ONLINE]: d.payments.online.revenue,
    [COL_UNRECORDED]: d.payments.unrecorded.revenue,
  };
}

function withColumns(header: string[], needed: string[]): string[] {
  const missing = needed.filter((n) => !header.includes(n));
  return missing.length ? [...header, ...missing] : header;
}

export interface RepositoryOptions {
  now?: () => Date;
  /** Override snapshot cache lifetime (tests). */
  snapshotTtlMs?: number;
  /** Override id generation (tests). */
  newId?: () => string;
}

/**
 * All spreadsheet reads/writes go through here. Design rules:
 *  - "Orders" is the source of truth: one row per customer order, addressed by its Order ID.
 *  - "DailySales" is a per-day summary the app keeps up to date for easy reading in Google Sheets.
 *  - Reads fetch every sheet in ONE request and are reused briefly (quota friendly).
 *  - Every write re-reads fresh data first, touches one row, and never rewrites the order sheet.
 *  - Create is idempotent by order id; failed append/delete are verified, not blindly retried.
 *  - Revenue is always recalculated from quantity × the price stored on that order.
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

  private newId(): string {
    return this.opts.newId?.() ?? `ORD-${randomUUID()}`;
  }

  /** Serialise writes within this server instance. */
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

  private view(snap: Snapshot) {
    const products = parseProducts(snap[SHEET_PRODUCTS] ?? []);
    return { products, settings: parseSettings(snap[SHEET_SETTINGS] ?? []), ...parseOrders(snap[SHEET_ORDERS] ?? [], products) };
  }

  // ---------- schema ----------
  ensureSchema(): Promise<void> {
    if (!this.schemaReady) {
      this.schemaReady = this.initSchema().catch((err) => {
        this.schemaReady = null;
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

    if ((snap[SHEET_PRODUCTS] ?? []).length === 0) {
      const rows: Cell[][] = [PRODUCT_HEADER, ...DEFAULT_PRODUCTS.map((p) => [p.id, p.name, p.price, p.active])];
      await this.client.writeRows(SHEET_PRODUCTS, 1, rows);
      snap[SHEET_PRODUCTS] = rows;
      changed = true;
    }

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
      ["schema_version", 2],
    ];
    let nextRow = Math.max(settingRows.length, 1) + 1;
    for (const [k, v] of defaults) {
      if (!haveKeys.has(k)) {
        await this.client.writeRow(SHEET_SETTINGS, nextRow++, [k, v, SETTING_DESCRIPTIONS[k] ?? ""]);
        changed = true;
      }
    }

    const products = parseProducts(snap[SHEET_PRODUCTS]);
    const productCols = products.flatMap((p) => productColumns(p.name));

    // Orders: create header; on first run copy each existing daily total in as one order
    // with payment "Not recorded". Written in ONE request, ids are deterministic → safe to repeat.
    const orderRows = snap[SHEET_ORDERS] ?? [];
    if (orderRows.length === 0) {
      const header = defaultOrdersHeader(products);
      const migratedOrders: Order[] = parseLegacyDaily(snap[SHEET_DAILY] ?? [], products).map(({ date, lines, updated }) => {
        const kept = lines.filter((l) => l.quantity > 0);
        return { id: `MIG-${date}`, date, time: "", payment: "unrecorded", lines: kept, ...totalsOf(kept), createdAt: updated, lastUpdated: updated };
      });
      await this.client.writeRows(SHEET_ORDERS, 1, [header, ...migratedOrders.map((o) => rowFrom(header, [], orderCells(o)))]);
      if (migratedOrders.length) {
        // Rewrite the (derived) daily summary once so it gets the new payment columns.
        const dailyHeader = withColumns((snap[SHEET_DAILY]?.[0] ?? []).map(str), [...defaultDailyHeader(products)]);
        const days = groupOrdersByDay(migratedOrders).reverse();
        await this.client.writeRows(SHEET_DAILY, 1, [dailyHeader, ...days.map((d) => rowFrom(dailyHeader, [], dayCells(d)))]);
        snap[SHEET_DAILY] = [dailyHeader];
      }
      changed = true;
    } else {
      const header = orderRows[0].map(str);
      const next = withColumns(header, productCols);
      if (next !== header) {
        await this.client.writeRow(SHEET_ORDERS, 1, next);
        changed = true;
      }
    }

    // DailySales summary header (existing sheets get the payment columns appended).
    const dailyRows = snap[SHEET_DAILY] ?? [];
    if (dailyRows.length === 0) {
      await this.client.writeRow(SHEET_DAILY, 1, defaultDailyHeader(products));
      changed = true;
    } else {
      const header = dailyRows[0].map(str);
      const next = withColumns(header, [...productCols, ...DAILY_EXTRA]);
      if (next !== header) {
        await this.client.writeRow(SHEET_DAILY, 1, next);
        changed = true;
      }
    }

    if (changed) this.invalidate();
    else this.cache = { at: Date.now(), data: snap };
  }

  /** Run a write with a fresh read; always drop the cache afterwards. */
  private write<T>(fn: (snap: Snapshot) => Promise<T>): Promise<T> {
    return this.exclusive(async () => {
      try {
        return await fn(await this.snapshot(true));
      } finally {
        this.invalidate();
      }
    });
  }

  /**
   * Bring the DailySales summary row for `date` in line with the orders.
   * Best effort: orders are the source of truth, so a failure here never fails the save.
   */
  private async syncDay(date: string, orders: Order[]): Promise<void> {
    try {
      const rows = await this.client.readAll(SHEET_DAILY);
      const header = (rows[0] ?? []).map(str);
      const dateCol = header.indexOf(COL_DATE);
      if (dateCol < 0) return;
      const idx = rows.findIndex((r, i) => i > 0 && parseDateCell(r[dateCol]) === date);
      const dayOrders = orders.filter((o) => o.date === date);
      if (!dayOrders.length) {
        if (idx > 0) await this.client.deleteRow(SHEET_DAILY, idx + 1);
        return;
      }
      const row = rowFrom(header, idx > 0 ? rows[idx] : [], dayCells(buildDay(date, dayOrders)));
      if (idx > 0) await this.client.writeRow(SHEET_DAILY, idx + 1, row);
      else await this.client.appendRow(SHEET_DAILY, row);
    } catch (err) {
      console.warn(`[SoupStation] DailySales summary for ${date} not updated (orders are safe):`, err instanceof Error ? err.message : err);
    }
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
      for (const title of [SHEET_ORDERS, SHEET_DAILY]) {
        const header = ((snap[title] ?? [])[0] ?? []).map(str);
        const next = withColumns(header, [...productColumns(name)]);
        if (next !== header) await this.client.writeRow(title, 1, next);
      }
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

  // ---------- orders ----------
  async listSales(): Promise<ListResult> {
    await this.ensureSchema();
    const { located, warnings } = this.view(await this.snapshot());
    const orders = located.map((l) => l.order);
    return { orders, records: groupOrdersByDay(orders), warnings };
  }

  async getOrder(id: string): Promise<Order | null> {
    await this.ensureSchema();
    return this.view(await this.snapshot()).located.find((l) => l.order.id === id)?.order ?? null;
  }

  private validate(body: unknown, products: Product[]): OrderInput {
    const v = validateOrderInput(body, products);
    if (!v.ok || !v.value) {
      const message = v.errors.form ?? v.errors.payment ?? Object.values(v.errors)[0] ?? "Invalid order";
      throw new AppError(400, "VALIDATION", message, v.errors);
    }
    return v.value;
  }

  /** Add an order. Sending the same `id` twice returns the first order instead of creating a duplicate. */
  async createOrder(body: unknown): Promise<{ order: Order; created: boolean }> {
    await this.ensureSchema();
    return this.write(async (snap) => {
      const { header, located, products, settings } = this.view(snap);
      const input = this.validate(body, products);
      const dup = input.id ? located.find((l) => l.order.id === input.id) : undefined;
      if (dup) return { order: dup.order, created: false };

      const now = this.now();
      const stamp = timestamp(settings.timezone, now);
      const lines = products
        .filter((p) => header.includes(productColumns(p.name)[0]))
        .map((p) => buildLine(p, input.quantities[p.id] ?? 0, p.price))
        .filter((l) => l.quantity > 0);
      const order: Order = {
        id: input.id ?? this.newId(),
        date: input.date,
        time: clock(settings.timezone, now),
        payment: input.payment,
        lines,
        ...totalsOf(lines),
        createdAt: stamp,
        lastUpdated: stamp,
      };
      try {
        await this.client.appendRow(SHEET_ORDERS, rowFrom(header, [], orderCells(order)));
      } catch (err) {
        // The append may have reached Google even though we got an error. Check by id before reporting failure.
        const saved = await this.findQuietly(order.id);
        if (!saved) throw err;
      }
      await this.syncDay(order.date, [...located.map((l) => l.order), order]);
      return { order, created: true };
    });
  }

  /** Edit an order. Prices stored on the order are kept (historical pricing). Date and payment may change. */
  async updateOrder(id: string, body: unknown): Promise<Order> {
    await this.ensureSchema();
    return this.write(async (snap) => {
      const { header, located, products, settings } = this.view(snap);
      const target = located.find((l) => l.order.id === id);
      if (!target) throw new AppError(404, "NOT_FOUND", "This order no longer exists. It may have been deleted.");
      const input = this.validate(body, products);
      const stored = new Map(target.order.lines.map((l) => [l.productId, l.price]));
      const lines = products
        .filter((p) => header.includes(productColumns(p.name)[0]))
        .map((p) => buildLine(p, input.quantities[p.id] ?? 0, stored.get(p.id) ?? p.price))
        .filter((l) => l.quantity > 0);
      const order: Order = {
        ...target.order,
        date: input.date,
        payment: input.payment,
        lines,
        ...totalsOf(lines),
        lastUpdated: timestamp(settings.timezone, this.now()),
      };
      // Clear product cells first so a product reduced to 0 is written as 0.
      const cleared: Record<string, Cell> = {};
      for (const p of products) {
        const [qn, , rn] = productColumns(p.name);
        cleared[qn] = 0;
        cleared[rn] = 0;
      }
      await this.client.writeRow(SHEET_ORDERS, target.rowNumber, rowFrom(header, target.raw, { ...cleared, ...orderCells(order) }));
      const all = located.map((l) => (l.order.id === id ? order : l.order));
      await this.syncDay(order.date, all);
      if (target.order.date !== order.date) await this.syncDay(target.order.date, all);
      return order;
    });
  }

  async deleteOrder(id: string): Promise<void> {
    await this.ensureSchema();
    return this.write(async (snap) => {
      const { located } = this.view(snap);
      const target = located.find((l) => l.order.id === id);
      if (!target) throw new AppError(404, "NOT_FOUND", "This order no longer exists. It may have been deleted already.");
      try {
        await this.client.deleteRow(SHEET_ORDERS, target.rowNumber);
      } catch (err) {
        // Never retry a delete blindly: rows shift and we could remove the wrong order.
        if ((await this.findQuietly(id)) !== null) throw err;
      }
      await this.syncDay(
        target.order.date,
        located.filter((l) => l.order.id !== id).map((l) => l.order),
      );
    });
  }

  /** Returns the order, null if definitely absent, or undefined if we couldn't check. */
  private async findQuietly(id: string): Promise<Order | null | undefined> {
    try {
      return this.view(await this.snapshot(true)).located.find((l) => l.order.id === id)?.order ?? null;
    } catch {
      return undefined;
    }
  }
}
