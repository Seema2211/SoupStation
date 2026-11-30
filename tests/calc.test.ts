import { describe, expect, it } from "vitest";
import { buildDay, buildLine, filterByMonth, groupByMonth, groupOrdersByDay, multiplyMoney, summarize, totalsOf } from "@/lib/calc";
import { daysInMonth, formatLongDate, isValidIsoDate, sheetSerialToIso, todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { Order, PaymentMethod, SaleRecord } from "@/lib/types";

const MS = { id: "manchow-soup", name: "Manchow Soup" };
const MP = { id: "manchow-soup-papdi", name: "Manchow Soup with Papdi" };

function order(date: string, a: number, b: number, payment: PaymentMethod = "cash", pa = 40, pb = 45, id = `${date}-${a}-${b}-${payment}`): Order {
  const lines = [buildLine(MS, a, pa), buildLine(MP, b, pb)].filter((l) => l.quantity > 0);
  return { id, date, time: "12:00", payment, lines, ...totalsOf(lines), createdAt: "", lastUpdated: "" };
}
function day(date: string, a: number, b: number, pa = 40, pb = 45): SaleRecord {
  return buildDay(date, [order(date, a, b, "cash", pa, pb)]);
}

describe("revenue calculation (spec tests 1-3)", () => {
  it("Test 1: 20 × ₹40 + 15 × ₹45 = 35 soups, ₹1,475", () => {
    const r = day("2026-11-30", 20, 15);
    expect(r.lines[0].revenue).toBe(800);
    expect(r.lines[1].revenue).toBe(675);
    expect(r.lines[1].revenue).toBe(675);
    expect(r.totalQuantity).toBe(35);
    expect(r.totalRevenue).toBe(1475);
    expect(formatMoney(r.totalRevenue)).toBe("₹1,475");
  });
  it("Test 2: 10 Manchow, 0 Papdi = 10 soups, ₹400", () => {
    const r = day("2026-11-30", 10, 0);
    expect([r.totalQuantity, r.totalRevenue]).toEqual([10, 400]);
  });
  it("Test 3: 0 Manchow, 10 Papdi = 10 soups, ₹450", () => {
    const r = day("2026-11-30", 0, 10);
    expect([r.totalQuantity, r.totalRevenue]).toEqual([10, 450]);
  });
  it("handles decimal prices without floating point drift", () => {
    expect(multiplyMoney(3, 0.1)).toBe(0.3);
    expect(multiplyMoney(7, 42.35)).toBe(296.45);
  });
});

describe("summaries (spec test 9)", () => {
  const records = [day("2026-11-01", 20, 15), day("2026-11-02", 10, 0), day("2026-11-03", 0, 10), day("2026-10-31", 5, 5)];

  it("monthly totals equal the sum of the daily records", () => {
    const nov = filterByMonth(records, "2026-11");
    const s = summarize(nov, [MS, MP]);
    expect(s.days).toBe(3);
    expect(s.totalQuantity).toBe(35 + 10 + 10);
    expect(s.totalRevenue).toBe(1475 + 400 + 450);
    expect(s.products.find((p) => p.productId === MS.id)).toMatchObject({ quantity: 30, revenue: 1200 });
    expect(s.products.find((p) => p.productId === MP.id)).toMatchObject({ quantity: 25, revenue: 1125 });
    expect(s.averageDailyRevenue).toBe(775);
    expect(s.averageDailyQuantity).toBe(18.3);
    expect(s.bestSeller?.productId).toBe(MS.id);
  });

  it("reports a tie instead of picking an arbitrary best seller", () => {
    const s = summarize([day("2026-11-01", 5, 5)], [MS, MP]);
    expect(s.bestSeller).toBeNull();
    expect(s.bestSellerTie).toBe(true);
  });

  it("empty month has zero averages and no best seller", () => {
    const s = summarize([], [MS, MP]);
    expect(s).toMatchObject({ days: 0, totalRevenue: 0, averageDailyRevenue: 0, bestSeller: null, bestSellerTie: false });
  });

  it("groups by month in chronological order", () => {
    expect(groupByMonth(records).map((m) => [m.month, m.revenue, m.days])).toEqual([
      ["2026-10", 425, 1],
      ["2026-11", 2325, 3],
    ]);
  });

  it("historical price is respected in totals", () => {
    const old = day("2026-01-01", 10, 10, 35, 40); // earlier prices
    expect(old.totalRevenue).toBe(750);
  });
});

describe("orders & payments", () => {
  it("a day is the sum of its orders, split by payment", () => {
    const d = buildDay("2026-11-30", [order("2026-11-30", 2, 1, "cash"), order("2026-11-30", 1, 0, "online"), order("2026-11-30", 0, 2, "online")]);
    expect(d.orderCount).toBe(3);
    expect([d.totalQuantity, d.totalRevenue]).toEqual([6, 255]);
    expect(d.payments.cash).toEqual({ orders: 1, quantity: 3, revenue: 125 });
    expect(d.payments.online).toEqual({ orders: 2, quantity: 3, revenue: 130 });
    expect(d.lines.find((l) => l.productId === MS.id)).toMatchObject({ quantity: 3, revenue: 120, price: 40 });
  });

  it("groups orders into days and summarises payments and average order value", () => {
    const days = groupOrdersByDay([order("2026-11-29", 1, 0, "cash"), order("2026-11-30", 2, 0, "online"), order("2026-11-30", 0, 1, "cash")]);
    expect(days.map((d) => [d.date, d.orderCount, d.totalRevenue])).toEqual([
      ["2026-11-30", 2, 125],
      ["2026-11-29", 1, 40],
    ]);
    const s = summarize(days, [MS, MP]);
    expect(s.orders).toBe(3);
    expect(s.payments.cash.revenue).toBe(85);
    expect(s.payments.online.revenue).toBe(80);
    expect(s.averageOrderValue).toBe(55);
    expect(groupByMonth(days)[0].orders).toBe(3);
  });

  it("different prices in one day give a correct total and average price", () => {
    const d = buildDay("2026-11-30", [order("2026-11-30", 1, 0, "cash", 40), order("2026-11-30", 1, 0, "cash", 50, 45, "x2")]);
    expect(d.totalRevenue).toBe(90);
    expect(d.lines[0].price).toBe(45);
  });
});

describe("dates & formatting", () => {
  it("validates ISO dates strictly", () => {
    expect(isValidIsoDate("2026-11-30")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("30/11/2026")).toBe(false);
    expect(isValidIsoDate(20261130)).toBe(false);
  });
  it("computes today in India time", () => {
    // 2026-11-30 20:00 UTC is already 1 Dec in India
    expect(todayIso("Asia/Kolkata", new Date("2026-11-30T20:00:00Z"))).toBe("2026-12-01");
    expect(todayIso("Not/AZone", new Date("2026-11-30T10:00:00Z"))).toBe("2026-11-30");
  });
  it("converts Google Sheets serial dates", () => {
    expect(sheetSerialToIso(46356)).toBe("2026-11-30");
  });
  it("formats", () => {
    expect(formatLongDate("2026-11-30")).toBe("30 November 2026");
    expect(formatMoney(147500)).toBe("₹1,47,500");
    expect(formatMoney(1475, "code")).toBe("INR 1,475");
    expect(formatMoney(1475, "rs")).toBe("Rs. 1,475");
    expect(daysInMonth("2026-02")).toHaveLength(28);
  });
});
