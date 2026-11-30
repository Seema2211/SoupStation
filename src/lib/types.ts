/** Shared domain types (safe for both client and server). */

export interface Product {
  id: string;
  name: string;
  /** Current selling price (INR). Used only for NEW sales. */
  price: number;
  active: boolean;
}

export interface SaleLine {
  productId: string;
  productName: string;
  quantity: number;
  /** Price captured when the sale was recorded — never changes with product price updates. */
  price: number;
  revenue: number;
}

export interface SaleRecord {
  /** ISO date, YYYY-MM-DD */
  date: string;
  lines: SaleLine[];
  totalQuantity: number;
  totalRevenue: number;
  lastUpdated: string;
}

export type CurrencyStyle = "symbol" | "code" | "rs";

export interface AppSettings {
  businessName: string;
  currency: string;
  currencyStyle: CurrencyStyle;
  timezone: string;
}

/** Input for creating/updating one day's sales. */
export interface SaleInput {
  date: string;
  quantities: Record<string, number>;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
