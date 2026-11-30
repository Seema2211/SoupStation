import { describe, expect, it } from "vitest";
import { parseQuantity, validateOrderInput } from "@/lib/validation";

const products = [
  { id: "manchow-soup", name: "Manchow Soup" },
  { id: "manchow-soup-papdi", name: "Manchow Soup with Papdi" },
];
const v = (quantities: Record<string, unknown>, date: unknown = "2026-11-30", payment: unknown = "cash") => validateOrderInput({ date, quantities, payment }, products);

describe("order input validation", () => {
  it("payment is required and must be cash or online", () => {
    expect(v({ "manchow-soup": 1 }, "2026-11-30", null).errors.payment).toMatch(/Cash or Online/);
    expect(v({ "manchow-soup": 1 }, "2026-11-30", "card").ok).toBe(false);
    expect(v({ "manchow-soup": 1 }, "2026-11-30", "online").value?.payment).toBe("online");
  });

  it("accepts a safe client order id and rejects odd ones", () => {
    expect(validateOrderInput({ id: "ORD-123e4567-e89b", date: "2026-11-30", quantities: { "manchow-soup": 1 }, payment: "cash" }, products).value?.id).toBe("ORD-123e4567-e89b");
    expect(validateOrderInput({ id: "../../x", date: "2026-11-30", quantities: { "manchow-soup": 1 }, payment: "cash" }, products).ok).toBe(false);
  });

  it("accepts valid input", () => {
    const r = v({ "manchow-soup": 20, "manchow-soup-papdi": "15" });
    expect(r.ok).toBe(true);
    expect(r.value).toEqual({ date: "2026-11-30", quantities: { "manchow-soup": 20, "manchow-soup-papdi": 15 }, payment: "cash" });
  });

  it("treats empty quantity as zero", () => {
    const r = v({ "manchow-soup": "10", "manchow-soup-papdi": "" });
    expect(r.ok).toBe(true);
    expect(r.value?.quantities["manchow-soup-papdi"]).toBe(0);
    expect(v({ "manchow-soup": 3 }).value?.quantities["manchow-soup-papdi"]).toBe(0);
  });

  it("Test 4: zero for both products is rejected", () => {
    const r = v({ "manchow-soup": 0, "manchow-soup-papdi": 0 });
    expect(r.ok).toBe(false);
    expect(r.errors.form).toMatch(/at least one product/);
    expect(v({}).ok).toBe(false);
  });

  it("Test 5: negative quantities are rejected", () => {
    const r = v({ "manchow-soup": -1, "manchow-soup-papdi": 5 });
    expect(r.ok).toBe(false);
    expect(r.errors["manchow-soup"]).toMatch(/cannot be negative/);
    expect(v({ "manchow-soup": "-3" }).ok).toBe(false);
  });

  it("rejects decimals, text, huge numbers, unknown products and bad dates", () => {
    expect(v({ "manchow-soup": 2.5 }).errors["manchow-soup"]).toMatch(/whole number/);
    expect(v({ "manchow-soup": "abc" }).errors["manchow-soup"]).toMatch(/must be a number/);
    expect(v({ "manchow-soup": 1e9 }).ok).toBe(false);
    expect(v({ "manchow-soup": 1, hacker: 5 }).errors.form).toMatch(/Unknown product/);
    expect(v({ "manchow-soup": 1 }, "2026-13-01").errors.date).toBeDefined();
    expect(v({ "manchow-soup": 1 }, null).ok).toBe(false);
    expect(validateOrderInput(null, products).ok).toBe(false);
  });

  it("parseQuantity edge cases", () => {
    expect(parseQuantity("  7 ")).toEqual({ ok: true, value: 7 });
    expect(parseQuantity(null)).toEqual({ ok: true, value: 0 });
    expect(parseQuantity(Number.NaN).ok).toBe(false);
    expect(parseQuantity(true).ok).toBe(false);
  });
});
