import { z } from "zod";
import { isValidIsoDate } from "./dates";
import type { OrderInput, Product } from "./types";

export const MAX_DAILY_QUANTITY = 10000;

export type QuantityResult = { ok: true; value: number } | { ok: false; message: string };

/**
 * Normalise a quantity coming from a form or JSON body.
 * Empty / null / undefined => 0. Anything else must be a whole number >= 0.
 */
export function parseQuantity(raw: unknown): QuantityResult {
  if (raw === undefined || raw === null) return { ok: true, value: 0 };
  let value: unknown = raw;
  if (typeof value === "string") {
    const s = value.trim();
    if (s === "") return { ok: true, value: 0 };
    if (!/^-?\d+(\.\d+)?$/.test(s)) return { ok: false, message: "must be a number" };
    value = Number(s);
  }
  if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, message: "must be a number" };
  if (value < 0) return { ok: false, message: "cannot be negative" };
  if (!Number.isInteger(value)) return { ok: false, message: "must be a whole number" };
  if (value > MAX_DAILY_QUANTITY) return { ok: false, message: `cannot exceed ${MAX_DAILY_QUANTITY}` };
  return { ok: true, value };
}

export const ORDER_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

export interface ValidationResult {
  ok: boolean;
  value?: OrderInput;
  /** field -> message. Field is "date", "payment", a productId, or "form". */
  errors: Record<string, string>;
}

/**
 * Validate an order against the known products.
 * Shared by the browser form AND the API — the server never trusts the client.
 */
export function validateOrderInput(body: unknown, products: Pick<Product, "id" | "name">[]): ValidationResult {
  const errors: Record<string, string> = {};
  const obj = (body && typeof body === "object" ? body : {}) as { id?: unknown; date?: unknown; quantities?: unknown; payment?: unknown };

  const date = typeof obj.date === "string" ? obj.date.trim() : obj.date;
  if (!isValidIsoDate(date)) errors.date = "Please choose a valid date";

  if (obj.payment !== "cash" && obj.payment !== "online") errors.payment = "Choose how the order was paid: Cash or Online";

  if (obj.id !== undefined && (typeof obj.id !== "string" || !ORDER_ID_RE.test(obj.id))) errors.form = "Invalid order id";

  const rawQty = (obj.quantities && typeof obj.quantities === "object" ? obj.quantities : {}) as Record<string, unknown>;
  const known = new Set(products.map((p) => p.id));
  const unknown = Object.keys(rawQty).filter((k) => !known.has(k));
  if (unknown.length) errors.form = `Unknown product: ${unknown.join(", ")}`;

  const quantities: Record<string, number> = {};
  for (const p of products) {
    const r = parseQuantity(rawQty[p.id]);
    if (r.ok) quantities[p.id] = r.value;
    else errors[p.id] = `${p.name} quantity ${r.message}`;
  }

  if (!Object.keys(errors).some((k) => k !== "payment") && Object.values(quantities).every((q) => q === 0)) {
    errors.form = "Enter a quantity greater than zero for at least one product";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    errors,
    value: { ...(typeof obj.id === "string" ? { id: obj.id } : {}), date: date as string, quantities, payment: obj.payment as "cash" | "online" },
  };
}

const priceSchema = z
  .number()
  .finite()
  .positive("Price must be greater than zero")
  .max(100000, "Price is too large")
  .refine((n) => Math.round(n * 100) === n * 100, "Price can have at most 2 decimals");

export const productUpdateSchema = z.object({
  products: z
    .array(z.object({ id: z.string().min(1).max(60), price: priceSchema, active: z.boolean() }))
    .min(1),
});

export const newProductSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name is too short")
    .max(60, "Name is too long")
    .regex(/^[\p{L}\p{N} &()'.,-]+$/u, "Name contains unsupported characters"),
  price: priceSchema,
});

export const settingsUpdateSchema = z.object({
  businessName: z.string().trim().min(1, "Business name is required").max(60),
  currencyStyle: z.enum(["symbol", "code", "rs"]),
  timezone: z
    .string()
    .trim()
    .refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, "Unknown timezone"),
});
