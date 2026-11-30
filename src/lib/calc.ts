import type { Product, SaleLine, SaleRecord } from "./types";

/** Money math in paise to avoid floating point drift (e.g. 0.1 + 0.2). */
export function multiplyMoney(quantity: number, price: number): number {
  return Math.round(quantity * Math.round(price * 100)) / 100;
}

export function sumMoney(values: number[]): number {
  return Math.round(values.reduce((acc, v) => acc + Math.round(v * 100), 0)) / 100;
}

export function buildLine(product: Pick<Product, "id" | "name">, quantity: number, price: number): SaleLine {
  return {
    productId: product.id,
    productName: product.name,
    quantity,
    price,
    revenue: multiplyMoney(quantity, price),
  };
}

export function totalsOf(lines: SaleLine[]): { totalQuantity: number; totalRevenue: number } {
  return {
    totalQuantity: lines.reduce((acc, l) => acc + l.quantity, 0),
    totalRevenue: sumMoney(lines.map((l) => l.revenue)),
  };
}

export interface ProductSummary {
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
}

export interface SalesSummary {
  days: number;
  totalQuantity: number;
  totalRevenue: number;
  products: ProductSummary[];
  /** null when there are no sales or when two products tie for first place */
  bestSeller: ProductSummary | null;
  bestSellerTie: boolean;
  averageDailyRevenue: number;
  averageDailyQuantity: number;
}

/**
 * Aggregate a set of daily records. `products` defines display order and
 * ensures products with zero sales still appear.
 */
export function summarize(records: SaleRecord[], products: Pick<Product, "id" | "name">[] = []): SalesSummary {
  const map = new Map<string, ProductSummary>();
  for (const p of products) map.set(p.id, { productId: p.id, productName: p.name, quantity: 0, revenue: 0 });

  for (const r of records) {
    for (const l of r.lines) {
      const cur = map.get(l.productId) ?? { productId: l.productId, productName: l.productName, quantity: 0, revenue: 0 };
      cur.quantity += l.quantity;
      cur.revenue = sumMoney([cur.revenue, l.revenue]);
      map.set(l.productId, cur);
    }
  }

  const list = [...map.values()];
  const totalQuantity = records.reduce((a, r) => a + r.totalQuantity, 0);
  const totalRevenue = sumMoney(records.map((r) => r.totalRevenue));
  const days = records.length;

  const sorted = [...list].sort((a, b) => b.quantity - a.quantity);
  const top = sorted[0];
  const tie = !!top && sorted.length > 1 && sorted[1].quantity === top.quantity;

  return {
    days,
    totalQuantity,
    totalRevenue,
    products: list,
    bestSeller: top && top.quantity > 0 && !tie ? top : null,
    bestSellerTie: !!top && top.quantity > 0 && tie,
    averageDailyRevenue: days ? Math.round((totalRevenue / days) * 100) / 100 : 0,
    averageDailyQuantity: days ? Math.round((totalQuantity / days) * 10) / 10 : 0,
  };
}

export function filterByMonth(records: SaleRecord[], monthKey: string): SaleRecord[] {
  return records.filter((r) => r.date.startsWith(monthKey + "-"));
}

export interface MonthlyPoint {
  month: string;
  revenue: number;
  quantity: number;
  days: number;
}

export function groupByMonth(records: SaleRecord[]): MonthlyPoint[] {
  const map = new Map<string, MonthlyPoint>();
  for (const r of records) {
    const m = r.date.slice(0, 7);
    const cur = map.get(m) ?? { month: m, revenue: 0, quantity: 0, days: 0 };
    cur.revenue = sumMoney([cur.revenue, r.totalRevenue]);
    cur.quantity += r.totalQuantity;
    cur.days += 1;
    map.set(m, cur);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export function quantityOf(record: SaleRecord | undefined, productId: string): number {
  return record?.lines.find((l) => l.productId === productId)?.quantity ?? 0;
}
