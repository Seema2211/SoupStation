/** Shared domain types (safe for both client and server). */

export interface Product {
  id: string;
  name: string;
  /** Current selling price (INR). Used only for NEW orders. */
  price: number;
  active: boolean;
}

export interface SaleLine {
  productId: string;
  productName: string;
  quantity: number;
  /** Price captured when the order was recorded — never changes with product price updates. */
  price: number;
  revenue: number;
}

/** How an order was paid. "unrecorded" = daily totals entered before per-order tracking existed. */
export type PaymentMethod = "cash" | "online" | "unrecorded";
export const PAYMENT_METHODS: PaymentMethod[] = ["cash", "online", "unrecorded"];
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: "Cash",
  online: "Online",
  unrecorded: "Not recorded",
};

/** One customer order. Many orders per day. */
export interface Order {
  id: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  /** HH:MM (business timezone) when the order was recorded */
  time: string;
  payment: PaymentMethod;
  lines: SaleLine[];
  totalQuantity: number;
  totalRevenue: number;
  createdAt: string;
  lastUpdated: string;
}

export interface PaymentTotals {
  orders: number;
  quantity: number;
  revenue: number;
}

/** One day = the sum of that day's orders (derived, never edited directly). */
export interface SaleRecord {
  /** ISO date, YYYY-MM-DD */
  date: string;
  lines: SaleLine[];
  totalQuantity: number;
  totalRevenue: number;
  orderCount: number;
  payments: Record<PaymentMethod, PaymentTotals>;
  lastUpdated: string;
}

export type CurrencyStyle = "symbol" | "code" | "rs";

export interface AppSettings {
  businessName: string;
  currency: string;
  currencyStyle: CurrencyStyle;
  timezone: string;
}

/** Input for creating/updating one order. */
export interface OrderInput {
  /** Client-generated id, makes "save" safe to retry (no duplicate orders on double-tap / flaky network). */
  id?: string;
  date: string;
  quantities: Record<string, number>;
  payment: "cash" | "online";
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
