import { sheets as sheetsApi, type sheets_v4 } from "@googleapis/sheets";
import { JWT } from "google-auth-library";
import { googleStatusOf, isTransient } from "./errors";
import type { GoogleConfig } from "./env";

export type Cell = string | number | boolean;

/**
 * The few spreadsheet operations SoupStation needs. Keeping this small lets the
 * same repository code run against real Google Sheets or an in-memory fake (tests).
 * Row numbers are 1-based, exactly as shown in the Google Sheets UI.
 */
export interface SheetsClient {
  listSheets(): Promise<{ title: string; sheetId: number }[]>;
  addSheet(title: string): Promise<void>;
  readAll(title: string): Promise<unknown[][]>;
  /** Read several whole sheets in ONE API request (counts as a single read against quota). */
  readMany(titles: string[]): Promise<Record<string, unknown[][]>>;
  /** Overwrite a block of rows starting at column A of `startRow`. Idempotent. */
  writeRows(title: string, startRow: number, rows: Cell[][]): Promise<void>;
  /** Overwrite one row starting at column A. Idempotent. */
  writeRow(title: string, rowNumber: number, values: Cell[]): Promise<void>;
  /** Append after the last row with data. NOT idempotent — callers verify before retrying. */
  appendRow(title: string, values: Cell[]): Promise<void>;
  /** Physically remove a row. NOT idempotent — callers verify before retrying. */
  deleteRow(title: string, rowNumber: number): Promise<void>;
}

const q = (title: string) => `'${title.replace(/'/g, "''")}'`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Retry idempotent calls on throttling / 5xx / network errors with backoff.
 * Rate-limit (429) waits longer, because Google's quota window is per minute and
 * fast retries only burn more quota.
 */
async function withRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransient(err) || i === attempts - 1) break;
      const base = googleStatusOf(err) === 429 ? 2000 : 300;
      await sleep(base * 2 ** i + Math.random() * 300);
    }
  }
  throw lastErr;
}

export class GoogleSheetsClient implements SheetsClient {
  private api: sheets_v4.Sheets;
  private sheetIds = new Map<string, number>();

  constructor(private cfg: GoogleConfig) {
    const auth = new JWT({
      email: cfg.clientEmail,
      key: cfg.privateKey,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
    this.api = sheetsApi({ version: "v4", auth, timeout: 15000 });
  }

  private get id() {
    return this.cfg.spreadsheetId;
  }

  async listSheets() {
    const res = await withRetry(() =>
      this.api.spreadsheets.get({ spreadsheetId: this.id, fields: "sheets.properties(sheetId,title)" }),
    );
    const list = (res.data.sheets ?? []).map((s) => ({
      title: s.properties?.title ?? "",
      sheetId: s.properties?.sheetId ?? 0,
    }));
    for (const s of list) this.sheetIds.set(s.title, s.sheetId);
    return list;
  }

  async addSheet(title: string) {
    const res = await this.api.spreadsheets.batchUpdate({
      spreadsheetId: this.id,
      requestBody: {
        requests: [{ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }],
      },
    });
    const sheetId = res.data.replies?.[0]?.addSheet?.properties?.sheetId;
    if (typeof sheetId === "number") this.sheetIds.set(title, sheetId);
  }

  async readAll(title: string) {
    const res = await withRetry(() =>
      this.api.spreadsheets.values.get({
        spreadsheetId: this.id,
        range: q(title),
        valueRenderOption: "UNFORMATTED_VALUE",
        dateTimeRenderOption: "SERIAL_NUMBER",
      }),
    );
    return (res.data.values ?? []) as unknown[][];
  }

  async readMany(titles: string[]) {
    const res = await withRetry(() =>
      this.api.spreadsheets.values.batchGet({
        spreadsheetId: this.id,
        ranges: titles.map(q),
        valueRenderOption: "UNFORMATTED_VALUE",
        dateTimeRenderOption: "SERIAL_NUMBER",
      }),
    );
    const out: Record<string, unknown[][]> = {};
    titles.forEach((t, i) => (out[t] = (res.data.valueRanges?.[i]?.values ?? []) as unknown[][]));
    return out;
  }

  async writeRows(title: string, startRow: number, rows: Cell[][]) {
    if (!rows.length) return;
    await withRetry(() =>
      this.api.spreadsheets.values.update({
        spreadsheetId: this.id,
        range: `${q(title)}!A${startRow}`,
        valueInputOption: "RAW",
        requestBody: { values: rows },
      }),
    );
  }

  async writeRow(title: string, rowNumber: number, values: Cell[]) {
    await withRetry(() =>
      this.api.spreadsheets.values.update({
        spreadsheetId: this.id,
        range: `${q(title)}!A${rowNumber}`,
        valueInputOption: "RAW",
        requestBody: { values: [values] },
      }),
    );
  }

  async appendRow(title: string, values: Cell[]) {
    await this.api.spreadsheets.values.append({
      spreadsheetId: this.id,
      range: `${q(title)}!A1`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [values] },
    });
  }

  async deleteRow(title: string, rowNumber: number) {
    if (!this.sheetIds.has(title)) await this.listSheets();
    const sheetId = this.sheetIds.get(title);
    if (sheetId === undefined) throw new Error(`Sheet ${title} not found`);
    await this.api.spreadsheets.batchUpdate({
      spreadsheetId: this.id,
      requestBody: {
        requests: [
          { deleteDimension: { range: { sheetId, dimension: "ROWS", startIndex: rowNumber - 1, endIndex: rowNumber } } },
        ],
      },
    });
  }
}
