import { beforeEach, describe, expect, it } from "vitest";
import { AppError, toAppError } from "@/lib/server/errors";
import { FakeSheetsClient } from "@/lib/server/fake-sheets";
import { SalesRepository, SHEET_DAILY, SHEET_ORDERS, SHEET_PRODUCTS, SHEET_SETTINGS } from "@/lib/server/repository";

const MS = "manchow-soup";
const MP = "manchow-soup-papdi";
const ord = (date: string, a: number, b: number, payment: "cash" | "online" = "cash", id?: string) => ({
  ...(id ? { id } : {}),
  date,
  quantities: { [MS]: a, [MP]: b },
  payment,
});

let client: FakeSheetsClient;
let repo: SalesRepository;
let seq: number;

function makeRepo(extra: Partial<ConstructorParameters<typeof SalesRepository>[1]> = {}) {
  return new SalesRepository(client, { now: () => new Date("2026-11-30T08:00:00Z"), snapshotTtlMs: 0, newId: () => `ORD-test-${++seq}`, ...extra });
}

beforeEach(() => {
  client = new FakeSheetsClient();
  seq = 0;
  repo = makeRepo();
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

const dailyRow = (date: string) => {
  const g = client.grids.get(SHEET_DAILY)!;
  const h = g[0] as string[];
  const row = g.find((r) => r[0] === date);
  return row ? Object.fromEntries(h.map((k, i) => [k, row[i]])) : undefined;
};

describe("spreadsheet initialisation", () => {
  it("creates Orders, DailySales, Products and Settings with headers", async () => {
    const products = await repo.listProducts();
    expect(products.map((p) => [p.name, p.price])).toEqual([
      ["Manchow Soup", 40],
      ["Manchow Soup with Papdi", 45],
    ]);
    expect(client.grids.get(SHEET_ORDERS)![0]).toEqual([
      "Order ID",
      "Date",
      "Time",
      "Payment",
      "Manchow Soup Qty",
      "Manchow Soup Price",
      "Manchow Soup Revenue",
      "Manchow Soup with Papdi Qty",
      "Manchow Soup with Papdi Price",
      "Manchow Soup with Papdi Revenue",
      "Total Quantity",
      "Total Revenue",
      "Created At",
      "Last Updated",
    ]);
    expect(client.grids.get(SHEET_DAILY)![0].slice(-4)).toEqual(["Orders", "Cash Revenue", "Online Revenue", "Not Recorded Revenue"]);
    expect(client.grids.get(SHEET_PRODUCTS)![0]).toEqual(["Product ID", "Product Name", "Price", "Active"]);
    expect(await repo.getSettings()).toMatchObject({ businessName: "SoupStation", currency: "INR", timezone: "Asia/Kolkata" });
  });

  it("migrates existing daily totals (old layout) into orders with payment 'Not recorded', exactly once", async () => {
    // Old app layout, as it exists in a live spreadsheet today.
    client.grids.set(SHEET_DAILY, [
      ["Date", "Manchow Soup Qty", "Manchow Soup Price", "Manchow Soup Revenue", "Manchow Soup with Papdi Qty", "Manchow Soup with Papdi Price", "Manchow Soup with Papdi Revenue", "Total Quantity", "Total Revenue", "Last Updated"],
      ["2026-11-29", 10, 40, 400, 0, 45, 0, 10, 400, "old"],
      ["2026-11-30", 20, 38, 760, 15, 45, 675, 35, 1435, "old"],
    ]);
    client.grids.set(SHEET_PRODUCTS, [
      ["Product ID", "Product Name", "Price", "Active"],
      [MS, "Manchow Soup", 40, true],
      [MP, "Manchow Soup with Papdi", 45, true],
    ]);
    const { orders, records } = await repo.listSales();
    expect(orders.map((o) => [o.id, o.payment, o.totalRevenue])).toEqual([
      ["MIG-2026-11-29", "unrecorded", 400],
      ["MIG-2026-11-30", "unrecorded", 1435], // historical price 38 kept
    ]);
    expect(records.find((r) => r.date === "2026-11-30")!.payments.unrecorded.revenue).toBe(1435);
    expect(dailyRow("2026-11-30")).toMatchObject({ "Total Revenue": 1435, Orders: 1, "Not Recorded Revenue": 1435, "Cash Revenue": 0 });
    // A new server instance must not migrate again.
    const again = makeRepo();
    expect((await again.listSales()).orders).toHaveLength(2);
    expect(client.grids.get(SHEET_ORDERS)!.length).toBe(3);
  });

  it("never overwrites existing data when initialising again", async () => {
    await repo.createOrder(ord("2026-11-30", 20, 15));
    await repo.updateProducts([{ id: MS, price: 50, active: true }]);
    const repo2 = makeRepo();
    expect((await repo2.listSales()).orders).toHaveLength(1);
    expect((await repo2.listProducts())[0].price).toBe(50);
  });
});

describe("orders (spec tests 1-3, 6-8, 10)", () => {
  it("Test 1: an order of 20 + 15 paid in cash = 35 soups / ₹1,475, written to Orders and DailySales", async () => {
    const { order } = await repo.createOrder(ord("2026-11-30", 20, 15, "cash"));
    expect([order.totalQuantity, order.totalRevenue, order.payment, order.time]).toEqual([35, 1475, "cash", "13:30"]);
    const row = client.grids.get(SHEET_ORDERS)![1];
    expect(row.slice(0, 12)).toEqual([order.id, "2026-11-30", "13:30", "Cash", 20, 40, 800, 15, 45, 675, 35, 1475]);
    expect(dailyRow("2026-11-30")).toMatchObject({ "Total Quantity": 35, "Total Revenue": 1475, Orders: 1, "Cash Revenue": 1475, "Online Revenue": 0 });
  });

  it("Tests 2 & 3: single-product orders", async () => {
    expect((await repo.createOrder(ord("2026-11-30", 10, 0))).order.totalRevenue).toBe(400);
    expect((await repo.createOrder(ord("2026-11-30", 0, 10, "online"))).order.totalRevenue).toBe(450);
  });

  it("many orders per day: totals and cash/online split add up", async () => {
    await repo.createOrder(ord("2026-11-30", 2, 0, "cash"));
    await repo.createOrder(ord("2026-11-30", 1, 1, "online"));
    await repo.createOrder(ord("2026-11-30", 0, 3, "cash"));
    const { records } = await repo.listSales();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ orderCount: 3, totalQuantity: 7, totalRevenue: 300 });
    expect(records[0].payments.cash).toEqual({ orders: 2, quantity: 5, revenue: 215 });
    expect(records[0].payments.online).toEqual({ orders: 1, quantity: 2, revenue: 85 });
    expect(dailyRow("2026-11-30")).toMatchObject({ Orders: 3, "Total Revenue": 300, "Cash Revenue": 215, "Online Revenue": 85 });
    expect(client.grids.get(SHEET_DAILY)!.length).toBe(2); // one summary row per day
  });

  it("Tests 4 & 5 + payment: server rejects zero, negative, and missing payment", async () => {
    await expectAppError(repo.createOrder(ord("2026-11-30", 0, 0)), 400, "VALIDATION");
    await expectAppError(repo.createOrder(ord("2026-11-30", -5, 2)), 400, "VALIDATION");
    const noPay = await expectAppError(repo.createOrder({ date: "2026-11-30", quantities: { [MS]: 1 } }), 400);
    expect(noPay.message).toMatch(/Cash or Online/);
    expect((await repo.listSales()).orders).toHaveLength(0);
  });

  it("Test 6 (now): re-sending the same order id never creates a duplicate (double tap / retry)", async () => {
    const a = await repo.createOrder(ord("2026-11-30", 2, 2, "cash", "ORD-client-1"));
    const b = await repo.createOrder(ord("2026-11-30", 2, 2, "cash", "ORD-client-1"));
    expect([a.created, b.created]).toEqual([true, false]);
    const results = await Promise.all([repo.createOrder(ord("2026-11-30", 1, 0, "online", "ORD-client-2")), repo.createOrder(ord("2026-11-30", 1, 0, "online", "ORD-client-2"))]);
    expect(results.filter((r) => r.created)).toHaveLength(1);
    expect((await repo.listSales()).orders).toHaveLength(2);
  });

  it("Test 7: edit changes quantities and payment in place and keeps the original price", async () => {
    const { order } = await repo.createOrder(ord("2026-11-30", 20, 15, "cash"));
    await repo.updateProducts([{ id: MS, price: 50, active: true }]);
    const updated = await repo.updateOrder(order.id, ord("2026-11-30", 25, 0, "online"));
    expect([updated.totalQuantity, updated.totalRevenue, updated.payment]).toEqual([25, 1000, "online"]);
    expect(client.grids.get(SHEET_ORDERS)!).toHaveLength(2);
    expect(client.grids.get(SHEET_ORDERS)![1].slice(3, 10)).toEqual(["Online", 25, 40, 1000, 0, 45, 0]);
    expect(dailyRow("2026-11-30")).toMatchObject({ "Total Revenue": 1000, "Cash Revenue": 0, "Online Revenue": 1000 });
  });

  it("Test 7b: moving an order to another date updates both days' summaries", async () => {
    const { order } = await repo.createOrder(ord("2026-11-30", 1, 0));
    await repo.createOrder(ord("2026-11-29", 1, 0));
    await repo.updateOrder(order.id, ord("2026-11-29", 1, 0));
    expect(dailyRow("2026-11-30")).toBeUndefined();
    expect(dailyRow("2026-11-29")).toMatchObject({ Orders: 2, "Total Revenue": 80 });
    await expectAppError(repo.updateOrder("ORD-missing-1", ord("2026-11-30", 1, 0)), 404, "NOT_FOUND");
  });

  it("Test 8: delete removes exactly that order; last order of a day removes the summary row", async () => {
    const a = await repo.createOrder(ord("2026-11-30", 1, 0));
    const b = await repo.createOrder(ord("2026-11-30", 2, 0, "online"));
    await repo.deleteOrder(a.order.id);
    expect((await repo.listSales()).orders.map((o) => o.id)).toEqual([b.order.id]);
    expect(dailyRow("2026-11-30")).toMatchObject({ Orders: 1, "Total Revenue": 80, "Cash Revenue": 0 });
    await repo.deleteOrder(b.order.id);
    expect(dailyRow("2026-11-30")).toBeUndefined();
    await expectAppError(repo.deleteOrder(b.order.id), 404);
  });

  it("Test 10: data persists — a fresh repository reads it back", async () => {
    await repo.createOrder(ord("2026-11-30", 20, 15, "online"));
    const fresh = makeRepo();
    expect((await fresh.listSales()).records[0].payments.online.revenue).toBe(1475);
  });
});

describe("products", () => {
  it("adding a product adds columns to Orders and DailySales and works for new orders", async () => {
    const p = await repo.addProduct("Sweet Corn Soup", 50);
    expect(client.grids.get(SHEET_ORDERS)![0].slice(-3)).toEqual(["Sweet Corn Soup Qty", "Sweet Corn Soup Price", "Sweet Corn Soup Revenue"]);
    expect(client.grids.get(SHEET_DAILY)![0]).toContain("Sweet Corn Soup Qty");
    const { order } = await repo.createOrder({ date: "2026-11-30", quantities: { [MS]: 1, [p.id]: 2 }, payment: "cash" });
    expect(order.totalRevenue).toBe(140);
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
  });

  it("append failure is reported and nothing is saved", async () => {
    await repo.listProducts();
    client.failNext("appendRow");
    await expect(repo.createOrder(ord("2026-11-30", 1, 1))).rejects.toBeTruthy();
    expect((await repo.listSales()).orders).toHaveLength(0);
  });

  it("append that succeeded but lost its response is detected as saved (by id) — no false failure", async () => {
    await repo.listProducts();
    client.failAfterSuccess("appendRow");
    const { order } = await repo.createOrder(ord("2026-11-30", 20, 15, "cash", "ORD-lost-1"));
    expect(order.totalRevenue).toBe(1475);
    expect((await repo.listSales()).orders).toHaveLength(1);
  });

  it("failed update leaves the saved order intact", async () => {
    const { order } = await repo.createOrder(ord("2026-11-30", 20, 15));
    client.failNext("writeRow");
    await expect(repo.updateOrder(order.id, ord("2026-11-30", 1, 1))).rejects.toBeTruthy();
    expect((await repo.getOrder(order.id))?.totalRevenue).toBe(1475);
  });

  it("failed delete keeps the order; lost-response delete reports success", async () => {
    const { order } = await repo.createOrder(ord("2026-11-30", 20, 15));
    client.failNext("deleteRow");
    await expect(repo.deleteOrder(order.id)).rejects.toBeTruthy();
    expect(await repo.getOrder(order.id)).not.toBeNull();
    client.failAfterSuccess("deleteRow");
    await expect(repo.deleteOrder(order.id)).resolves.toBeUndefined();
    expect((await repo.listSales()).orders).toHaveLength(0);
  });

  it("a DailySales summary failure never fails the order save", async () => {
    await repo.listProducts();
    client.failNext("readAll"); // summary sync reads DailySales with readAll
    const { order } = await repo.createOrder(ord("2026-11-30", 1, 0));
    expect(await repo.getOrder(order.id)).not.toBeNull();
  });

  it("initialisation failure is retried on the next request", async () => {
    client.failNext("listSheets", Object.assign(new Error("x"), { code: "ENOTFOUND" }));
    expect(toAppError(await repo.listSales().catch((e) => e)).code).toBe("GOOGLE_UNREACHABLE");
    await expect(repo.listSales()).resolves.toMatchObject({ orders: [] });
  });

  it("maps common Google errors to friendly messages", () => {
    expect(toAppError({ status: 404 }).code).toBe("GOOGLE_NOT_FOUND");
    expect(toAppError({ response: { status: 429 } }).code).toBe("GOOGLE_RATE_LIMIT");
    expect(toAppError({ code: 503 }).code).toBe("GOOGLE_UNAVAILABLE");
  });
});

describe("manual sheet edits are tolerated", () => {
  it("reads serial dates, payment text variants and flags duplicate ids / bad rows", async () => {
    const { order } = await repo.createOrder(ord("2026-11-30", 1, 0));
    const g = client.grids.get(SHEET_ORDERS)!;
    g.push([order.id, 46356, "", "Cash", 5, 40, 200]); // duplicate id
    g.push(["ORD-manual-1", 46355, "10:00", "upi", 2, 40, 80]); // serial date, "upi" = online
    g.push(["", "not a date"]);
    const { orders, warnings } = await repo.listSales();
    expect(orders.map((o) => [o.id, o.date, o.payment, o.totalRevenue])).toEqual([
      [order.id, "2026-11-30", "cash", 40],
      ["ORD-manual-1", "2026-11-29", "online", 80],
    ]);
    expect(warnings.join(" ")).toMatch(/appears in rows/);
    expect(warnings.join(" ")).toMatch(/row ignored/);
  });
});

describe("Google quota protection", () => {
  it("parallel page loads share one read; cached for 15 s; writes always read fresh", async () => {
    const cached = new SalesRepository(client); // default 15 s cache
    await cached.ensureSchema();
    await cached.listSales(); // first read after schema creation
    client.calls = [];
    await Promise.all([cached.getSettings(), cached.listProducts(), cached.listSales()]);
    await Promise.all([cached.getSettings(), cached.listProducts(), cached.listSales()]);
    expect(client.calls.filter((c) => c === "readMany")).toHaveLength(0); // served from cache
    client.calls = [];
    await cached.createOrder(ord("2026-11-30", 1, 0));
    expect(client.calls.filter((c) => c === "readMany")).toHaveLength(1); // fresh read before writing
    expect((await cached.listSales()).orders).toHaveLength(1); // no stale data after a write
  });
});

it("settings sheet keeps unknown rows", async () => {
  await repo.getSettings();
  client.grids.get(SHEET_SETTINGS)!.push(["custom", "x"]);
  await repo.updateSettings({ businessName: "Soup Hub", currencyStyle: "rs", timezone: "Asia/Kolkata" });
  expect(client.grids.get(SHEET_SETTINGS)!.some((r) => r[0] === "custom")).toBe(true);
  expect((await repo.getSettings()).businessName).toBe("Soup Hub");
});
