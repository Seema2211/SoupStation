import { beforeEach, describe, expect, it } from "vitest";
import { AppError, toAppError } from "@/lib/server/errors";
import { FakeSheetsClient } from "@/lib/server/fake-sheets";
import { SalesRepository, SHEET_DAILY, SHEET_PRODUCTS, SHEET_SETTINGS } from "@/lib/server/repository";

const MS = "manchow-soup";
const MP = "manchow-soup-papdi";
const sale = (date: string, a: number, b: number) => ({ date, quantities: { [MS]: a, [MP]: b } });

let client: FakeSheetsClient;
let repo: SalesRepository;

beforeEach(() => {
  client = new FakeSheetsClient();
  repo = new SalesRepository(client, { now: () => new Date("2026-11-30T08:00:00Z"), snapshotTtlMs: 0 });
});

async function expectAppError(p: Promise<unknown>, status: number, code?: string) {
  const err = await p.then(
    () => null,
    (e) => e,
  );
  expect(err).toBeInstanceOf(AppError);
  expect(err.status).toBe(status);
  if (code) expect(err.code).toBe(code);
  return err as AppError;
}

describe("spreadsheet initialisation", () => {
  it("creates the three sheets with headers and default products/settings", async () => {
    const products = await repo.listProducts();
    expect(products.map((p) => [p.name, p.price, p.active])).toEqual([
      ["Manchow Soup", 40, true],
      ["Manchow Soup with Papdi", 45, true],
    ]);
    expect(client.grids.get(SHEET_DAILY)![0]).toEqual([
      "Date",
      "Manchow Soup Qty",
      "Manchow Soup Price",
      "Manchow Soup Revenue",
      "Manchow Soup with Papdi Qty",
      "Manchow Soup with Papdi Price",
      "Manchow Soup with Papdi Revenue",
      "Total Quantity",
      "Total Revenue",
      "Last Updated",
    ]);
    expect(client.grids.get(SHEET_PRODUCTS)![0]).toEqual(["Product ID", "Product Name", "Price", "Active"]);
    const settings = await repo.getSettings();
    expect(settings).toMatchObject({ businessName: "SoupStation", currency: "INR", timezone: "Asia/Kolkata" });
  });

  it("never overwrites existing data when initialising again", async () => {
    await repo.createSale(sale("2026-11-30", 20, 15));
    await repo.updateProducts([{ id: MS, price: 50, active: true }]);
    const repo2 = new SalesRepository(client, { snapshotTtlMs: 0 }); // e.g. a new serverless instance
    expect((await repo2.listSales()).records).toHaveLength(1);
    expect((await repo2.listProducts())[0].price).toBe(50);
    expect(client.grids.get(SHEET_SETTINGS)!.filter((r) => r[0] === "business_name")).toHaveLength(1);
  });
});

describe("daily sales CRUD (spec tests 1-3, 6-8, 10)", () => {
  it("Test 1: saves 20 + 15 => 35 soups / ₹1,475 and writes it to the sheet", async () => {
    const r = await repo.createSale(sale("2026-11-30", 20, 15));
    expect([r.totalQuantity, r.totalRevenue]).toEqual([35, 1475]);
    const row = client.grids.get(SHEET_DAILY)![1];
    expect(row.slice(0, 9)).toEqual(["2026-11-30", 20, 40, 800, 15, 45, 675, 35, 1475]);
    expect(String(row[9])).toContain("2026-11-30 13:30:00");
  });

  it("Tests 2 & 3: single-product days", async () => {
    expect((await repo.createSale(sale("2026-11-01", 10, 0))).totalRevenue).toBe(400);
    expect((await repo.createSale(sale("2026-11-02", 0, 10))).totalRevenue).toBe(450);
  });

  it("Tests 4 & 5: server rejects zero and negative quantities", async () => {
    await expectAppError(repo.createSale(sale("2026-11-30", 0, 0)), 400, "VALIDATION");
    await expectAppError(repo.createSale(sale("2026-11-30", -5, 2)), 400, "VALIDATION");
    expect((await repo.listSales()).records).toHaveLength(0);
  });

  it("Test 6: same date twice => 409 with the existing record, no duplicate row", async () => {
    await repo.createSale(sale("2026-11-30", 20, 15));
    const err = await expectAppError(repo.createSale(sale("2026-11-30", 1, 1)), 409, "DUPLICATE_DATE");
    expect((err.details as { existing: { totalRevenue: number } }).existing.totalRevenue).toBe(1475);
    expect(client.grids.get(SHEET_DAILY)!.length).toBe(2); // header + 1
  });

  it("Test 6b: concurrent double-submit creates only one row", async () => {
    const results = await Promise.allSettled([repo.createSale(sale("2026-11-30", 2, 2)), repo.createSale(sale("2026-11-30", 2, 2))]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await repo.listSales()).records).toHaveLength(1);
  });

  it("Test 7: edit updates the same row in place", async () => {
    await repo.createSale(sale("2026-11-29", 1, 1));
    await repo.createSale(sale("2026-11-30", 20, 15));
    const r = await repo.updateSale("2026-11-30", sale("2026-11-30", 25, 5));
    expect([r.totalQuantity, r.totalRevenue]).toEqual([30, 1225]);
    const grid = client.grids.get(SHEET_DAILY)!;
    expect(grid).toHaveLength(3);
    expect(grid[2].slice(0, 9)).toEqual(["2026-11-30", 25, 40, 1000, 5, 45, 225, 30, 1225]);
    expect((await repo.getSale("2026-11-30"))?.totalRevenue).toBe(1225);
  });

  it("Test 7b: editing a missing date is 404; changing the date is rejected", async () => {
    await expectAppError(repo.updateSale("2026-11-30", sale("2026-11-30", 1, 1)), 404, "NOT_FOUND");
    await repo.createSale(sale("2026-11-30", 1, 1));
    await expectAppError(repo.updateSale("2026-11-30", sale("2026-11-29", 1, 1)), 400);
  });

  it("Test 8: delete removes exactly that day", async () => {
    await repo.createSale(sale("2026-11-28", 1, 0));
    await repo.createSale(sale("2026-11-29", 2, 0));
    await repo.createSale(sale("2026-11-30", 3, 0));
    await repo.deleteSale("2026-11-29");
    expect((await repo.listSales()).records.map((r) => r.date)).toEqual(["2026-11-30", "2026-11-28"]);
    await expectAppError(repo.deleteSale("2026-11-29"), 404);
  });

  it("Test 10: data persists — a fresh repository (reload / new server) reads it back", async () => {
    await repo.createSale(sale("2026-11-30", 20, 15));
    const fresh = new SalesRepository(client, { snapshotTtlMs: 0 });
    const r = await fresh.getSale("2026-11-30");
    expect(r?.totalRevenue).toBe(1475);
  });
});

describe("historical prices & products", () => {
  it("changing a price does not change past revenue, and edits keep the original price", async () => {
    await repo.createSale(sale("2026-11-29", 10, 10)); // 400 + 450
    await repo.updateProducts([{ id: MS, price: 50, active: true }]);
    await repo.createSale(sale("2026-11-30", 10, 0));
    const list = (await repo.listSales()).records;
    expect(list.find((r) => r.date === "2026-11-29")!.totalRevenue).toBe(850);
    expect(list.find((r) => r.date === "2026-11-30")!.totalRevenue).toBe(500);
    const edited = await repo.updateSale("2026-11-29", sale("2026-11-29", 20, 10));
    expect(edited.lines[0].price).toBe(40);
    expect(edited.totalRevenue).toBe(1250);
  });

  it("adding a product adds sheet columns and works for new sales; old rows read as 0", async () => {
    await repo.createSale(sale("2026-11-29", 1, 1));
    const p = await repo.addProduct("Sweet Corn Soup", 50);
    expect(client.grids.get(SHEET_DAILY)![0].slice(-3)).toEqual(["Sweet Corn Soup Qty", "Sweet Corn Soup Price", "Sweet Corn Soup Revenue"]);
    const r = await repo.createSale({ date: "2026-11-30", quantities: { [MS]: 1, [p.id]: 2 } });
    expect(r.totalRevenue).toBe(140);
    const old = await repo.getSale("2026-11-29");
    expect(old?.lines.find((l) => l.productId === p.id)?.quantity).toBe(0);
    await expectAppError(repo.addProduct("sweet corn soup", 10), 409);
  });

  it("at least one product must stay active", async () => {
    await expectAppError(
      repo.updateProducts([
        { id: MS, price: 40, active: false },
        { id: MP, price: 45, active: false },
      ]),
      400,
    );
  });
});

describe("Google API failures (spec test 12)", () => {
  it("read failure surfaces a meaningful error", async () => {
    await repo.listProducts();
    client.failNext("readMany", Object.assign(new Error("forbidden"), { status: 403 }));
    const err = toAppError(await repo.listSales().catch((e) => e));
    expect(err.code).toBe("GOOGLE_PERMISSION");
    expect(err.message).toMatch(/shared with the service account/);
  });

  it("append failure is reported as failure and nothing is saved", async () => {
    await repo.listProducts();
    client.failNext("appendRow");
    await expect(repo.createSale(sale("2026-11-30", 1, 1))).rejects.toBeTruthy();
    expect((await repo.listSales()).records).toHaveLength(0);
  });

  it("append that succeeded but lost its response is detected as saved (no false failure, no duplicate)", async () => {
    await repo.listProducts();
    client.failAfterSuccess("appendRow");
    const r = await repo.createSale(sale("2026-11-30", 20, 15));
    expect(r.totalRevenue).toBe(1475);
    expect((await repo.listSales()).records).toHaveLength(1);
  });

  it("failed update leaves the previously saved record intact", async () => {
    await repo.createSale(sale("2026-11-30", 20, 15));
    client.failNext("writeRow");
    await expect(repo.updateSale("2026-11-30", sale("2026-11-30", 1, 1))).rejects.toBeTruthy();
    expect((await repo.getSale("2026-11-30"))?.totalRevenue).toBe(1475);
  });

  it("failed delete keeps the record and reports failure; lost-response delete reports success", async () => {
    await repo.createSale(sale("2026-11-29", 1, 1));
    await repo.createSale(sale("2026-11-30", 20, 15));
    client.failNext("deleteRow");
    await expect(repo.deleteSale("2026-11-30")).rejects.toBeTruthy();
    expect(await repo.getSale("2026-11-30")).not.toBeNull();
    client.failAfterSuccess("deleteRow");
    await expect(repo.deleteSale("2026-11-30")).resolves.toBeUndefined();
    expect((await repo.listSales()).records.map((r) => r.date)).toEqual(["2026-11-29"]);
  });

  it("initialisation failure is retried on the next request", async () => {
    client.failNext("listSheets", Object.assign(new Error("x"), { code: "ENOTFOUND" }));
    expect(toAppError(await repo.listSales().catch((e) => e)).code).toBe("GOOGLE_UNREACHABLE");
    await expect(repo.listSales()).resolves.toMatchObject({ records: [] });
  });

  it("maps common Google errors to friendly messages", () => {
    expect(toAppError({ status: 404 }).code).toBe("GOOGLE_NOT_FOUND");
    expect(toAppError({ response: { status: 429 } }).code).toBe("GOOGLE_RATE_LIMIT");
    expect(toAppError({ code: 503 }).code).toBe("GOOGLE_UNAVAILABLE");
  });
});

describe("manual sheet edits are tolerated", () => {
  it("reads serial dates and flags duplicate dates without crashing", async () => {
    await repo.createSale(sale("2026-11-30", 1, 1));
    const grid = client.grids.get(SHEET_DAILY)!;
    grid.push([46356, 2, 40, 80, 0, 45, 0, 2, 80, "manual"]); // serial for 2026-11-30 => duplicate
    grid.push([46355, 3, "", "", "", "", "", "", "", ""]); // 2026-11-29, price missing -> current price
    grid.push(["not a date", 1]);
    const { records, warnings } = await repo.listSales();
    expect(records.map((r) => [r.date, r.totalRevenue])).toEqual([
      ["2026-11-30", 85],
      ["2026-11-29", 120],
    ]);
    expect(warnings.join(" ")).toMatch(/Duplicate date 2026-11-30/);
    expect(warnings.join(" ")).toMatch(/unreadable date/);
  });
});

describe("Google quota protection", () => {
  it("a full page load (settings + products + sales) costs ONE read request, and is cached", async () => {
    const cached = new SalesRepository(client); // default 15 s cache
    await cached.ensureSchema();
    client.calls = [];
    await Promise.all([cached.getSettings(), cached.listProducts(), cached.listSales()]);
    await Promise.all([cached.getSettings(), cached.listProducts(), cached.listSales()]);
    expect(client.calls.filter((c) => c === "readMany" || c === "readAll")).toHaveLength(1); // two page loads, one Google read
  });

  it("parallel loads share one in-flight request; writes always read fresh and refresh the cache", async () => {
    const cached = new SalesRepository(client);
    await cached.ensureSchema();
    await cached.createSale(sale("2026-11-30", 20, 15)); // invalidates cache
    client.calls = [];
    await Promise.all([cached.listSales(), cached.listSales(), cached.getSettings(), cached.listProducts()]);
    expect(client.calls.filter((c) => c === "readMany")).toHaveLength(1);
    client.calls = [];
    await expect(cached.createSale(sale("2026-11-30", 1, 1))).rejects.toMatchObject({ code: "DUPLICATE_DATE" });
    expect(client.calls.filter((c) => c === "readMany")).toHaveLength(1); // fresh read despite cache
    await cached.updateSale("2026-11-30", sale("2026-11-30", 10, 0));
    expect((await cached.getSale("2026-11-30"))?.totalRevenue).toBe(400); // no stale data after a write
  });
});
