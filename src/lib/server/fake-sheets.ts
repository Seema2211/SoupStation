import type { Cell, SheetsClient } from "./sheets-client";

type Op = keyof SheetsClient;

/**
 * In-memory stand-in for Google Sheets. Used by automated tests and by the
 * optional local demo mode (DATA_BACKEND=memory). Never used in production.
 * Supports failure injection to simulate Google API outages.
 */
export class FakeSheetsClient implements SheetsClient {
  grids = new Map<string, Cell[][]>();
  private ids = new Map<string, number>();
  private nextId = 1;
  private failures: { op: Op | "*"; error: unknown; times: number; afterSuccess?: boolean }[] = [];
  calls: Op[] = [];

  /** Make the next `times` calls of `op` throw `error`. */
  failNext(op: Op | "*", error: unknown = Object.assign(new Error("backend error"), { status: 503 }), times = 1) {
    this.failures.push({ op, error, times });
  }

  /** The operation SUCCEEDS but the caller sees an error (lost response) — the nastiest case. */
  failAfterSuccess(op: Op, error: unknown = Object.assign(new Error("socket hang up"), { code: "ECONNRESET" })) {
    this.failures.push({ op, error, times: 1, afterSuccess: true });
  }

  clearFailures() {
    this.failures = [];
  }

  private check(op: Op, after: boolean) {
    this.calls.push(op);
    const f = this.failures.find((x) => (x.op === op || x.op === "*") && !!x.afterSuccess === after && x.times > 0);
    if (f) {
      f.times--;
      this.failures = this.failures.filter((x) => x.times > 0);
      throw f.error;
    }
  }

  private async run<T>(op: Op, fn: () => T): Promise<T> {
    this.check(op, false);
    const result = fn();
    const pending = this.failures.find((x) => x.op === op && x.afterSuccess && x.times > 0);
    if (pending) {
      pending.times--;
      this.failures = this.failures.filter((x) => x.times > 0);
      throw pending.error;
    }
    return result;
  }

  private grid(title: string): Cell[][] {
    const g = this.grids.get(title);
    if (!g) throw Object.assign(new Error(`Unable to parse range: ${title}`), { status: 400 });
    return g;
  }

  listSheets() {
    return this.run("listSheets", () => [...this.grids.keys()].map((title) => ({ title, sheetId: this.ids.get(title)! })));
  }

  addSheet(title: string) {
    return this.run("addSheet", () => {
      if (this.grids.has(title)) throw Object.assign(new Error("already exists"), { status: 400 });
      this.grids.set(title, []);
      this.ids.set(title, this.nextId++);
    });
  }

  readAll(title: string) {
    return this.run("readAll", () => {
      // Google omits trailing empty rows/cells; emulate that.
      const rows = this.grid(title).map((r) => {
        const copy = [...r];
        while (copy.length && (copy[copy.length - 1] === "" || copy[copy.length - 1] === undefined)) copy.pop();
        return copy as unknown[];
      });
      while (rows.length && rows[rows.length - 1].length === 0) rows.pop();
      return rows;
    });
  }

  readMany(titles: string[]) {
    return this.run("readMany", () => {
      const out: Record<string, unknown[][]> = {};
      for (const t of titles) {
        const rows = this.grid(t).map((r) => {
          const copy = [...r];
          while (copy.length && (copy[copy.length - 1] === "" || copy[copy.length - 1] === undefined)) copy.pop();
          return copy as unknown[];
        });
        while (rows.length && rows[rows.length - 1].length === 0) rows.pop();
        out[t] = rows;
      }
      return out;
    });
  }

  writeRows(title: string, startRow: number, rows: Cell[][]) {
    return this.run("writeRows", () => {
      const g = this.grid(title);
      rows.forEach((values, k) => {
        const n = startRow + k;
        while (g.length < n) g.push([]);
        const row = [...g[n - 1]];
        values.forEach((v, i) => (row[i] = v));
        g[n - 1] = row;
      });
    });
  }

  writeRow(title: string, rowNumber: number, values: Cell[]) {
    return this.run("writeRow", () => {
      const g = this.grid(title);
      while (g.length < rowNumber) g.push([]);
      const row = [...g[rowNumber - 1]];
      values.forEach((v, i) => (row[i] = v));
      g[rowNumber - 1] = row;
    });
  }

  appendRow(title: string, values: Cell[]) {
    return this.run("appendRow", () => {
      const g = this.grid(title);
      let last = g.length;
      while (last > 0 && g[last - 1].every((c) => c === "" || c === undefined)) last--;
      g.splice(last, 0, [...values]);
    });
  }

  deleteRow(title: string, rowNumber: number) {
    return this.run("deleteRow", () => {
      const g = this.grid(title);
      if (rowNumber - 1 < g.length) g.splice(rowNumber - 1, 1);
    });
  }
}
