import { describe, expect, it } from "vitest";
import { buildLine, filterByMonth, groupByMonth, multiplyMoney, summarize, totalsOf } from "@/lib/calc";
import { daysInMonth, formatLongDate, isValidIsoDate, sheetSerialToIso, todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { SaleRecord } from "@/lib/types";

const MS = { id: "manchow-soup", name: "Manchow Soup" };
const MP = { id: "manchow-soup-papdi", name: "Manchow Soup with Papdi" };

function day(date: string, a: number, b: number, pa = 40, pb = 45): SaleRecord {
  const lines = [buildLine(MS, a, pa), buildLine(MP, b, pb)];
  return { date, lines, ...totalsOf(lines), lastUpdated: "" };
}

describe("revenue calculation (spec tests 1-3)", () => {
  it("Test 1: 20 × ₹40 + 15 × ₹45 = 35 soups, ₹1,475", () => {
    const r = day("2026-11-30", 20, 15);
    expect(r.lines[0].revenue).toBe(800);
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
