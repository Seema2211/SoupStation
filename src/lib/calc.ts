import { PAYMENT_METHODS, type Order, type PaymentMethod, type PaymentTotals, type Product, type SaleLine, type SaleRecord } from "./types";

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

export function emptyPayments(): Record<PaymentMethod, PaymentTotals> {
  return {
    cash: { orders: 0, quantity: 0, revenue: 0 },
    online: { orders: 0, quantity: 0, revenue: 0 },
    unrecorded: { orders: 0, quantity: 0, revenue: 0 },
  };
}

function addPayments(target: Record<PaymentMethod, PaymentTotals>, src: Record<PaymentMethod, PaymentTotals>) {
  for (const m of PAYMENT_METHODS) {
    target[m].orders += src[m].orders;
    target[m].quantity += src[m].quantity;
    target[m].revenue = sumMoney([target[m].revenue, src[m].revenue]);
  }
}

/** Sum product lines; the shown price is the average actually charged (exact when prices didn't change). */
function mergeLines(all: SaleLine[]): SaleLine[] {
  const map = new Map<string, SaleLine>();
  for (const l of all) {
    const cur = map.get(l.productId) ?? { productId: l.productId, productName: l.productName, quantity: 0, price: l.price, revenue: 0 };
    cur.quantity += l.quantity;
    cur.revenue = sumMoney([cur.revenue, l.revenue]);
    map.set(l.productId, cur);
  }
  for (const l of map.values()) if (l.quantity > 0) l.price = Math.round((l.revenue / l.quantity) * 100) / 100;
  return [...map.values()];
}

/** Combine one day's orders into a daily record. */
export function buildDay(date: string, orders: Order[]): SaleRecord {
  const lines = mergeLines(orders.flatMap((o) => o.lines));
  const payments = emptyPayments();
  for (const o of orders) {
    const p = payments[o.payment];
    p.orders += 1;
    p.quantity += o.totalQuantity;
    p.revenue = sumMoney([p.revenue, o.totalRevenue]);
  }
  return {
    date,
    lines,
    ...totalsOf(lines),
    orderCount: orders.length,
    payments,
    lastUpdated: orders.map((o) => o.lastUpdated).sort().at(-1) ?? "",
  };
}

/** Group orders into days, newest day first. Orders inside a day are sorted by time. */
export function groupOrdersByDay(orders: Order[]): SaleRecord[] {
  const byDate = new Map<string, Order[]>();
  for (const o of orders) byDate.set(o.date, [...(byDate.get(o.date) ?? []), o]);
  return [...byDate.entries()].map(([date, list]) => buildDay(date, list)).sort((a, b) => b.date.localeCompare(a.date));
}

export function ordersOn(orders: Order[], date: string): Order[] {
  return orders.filter((o) => o.date === date).sort((a, b) => a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt));
}

export interface ProductSummary {
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
}

export interface SalesSummary {
  days: number;
  orders: number;
  totalQuantity: number;
  totalRevenue: number;
  products: ProductSummary[];
  payments: Record<PaymentMethod, PaymentTotals>;
  /** null when there are no sales or when two products tie for first place */
  bestSeller: ProductSummary | null;
  bestSellerTie: boolean;
  averageDailyRevenue: number;
  averageDailyQuantity: number;
  averageOrderValue: number;
}

/**
 * Aggregate a set of daily records. `products` defines display order and
 * ensures products with zero sales still appear.
 */
export function summarize(records: SaleRecord[], products: Pick<Product, "id" | "name">[] = []): SalesSummary {
  const map = new Map<string, ProductSummary>();
  for (const p of products) map.set(p.id, { productId: p.id, productName: p.name, quantity: 0, revenue: 0 });

  const payments = emptyPayments();
  for (const r of records) {
    addPayments(payments, r.payments);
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
  const orders = records.reduce((a, r) => a + r.orderCount, 0);
  const days = records.length;

  const sorted = [...list].sort((a, b) => b.quantity - a.quantity);
  const top = sorted[0];
  const tie = !!top && sorted.length > 1 && sorted[1].quantity === top.quantity;

  return {
    days,
    orders,
    totalQuantity,
    totalRevenue,
    products: list,
    payments,
    bestSeller: top && top.quantity > 0 && !tie ? top : null,
    bestSellerTie: !!top && top.quantity > 0 && tie,
    averageDailyRevenue: days ? Math.round((totalRevenue / days) * 100) / 100 : 0,
    averageDailyQuantity: days ? Math.round((totalQuantity / days) * 10) / 10 : 0,
    averageOrderValue: orders ? Math.round((totalRevenue / orders) * 100) / 100 : 0,
  };
}

export function filterByMonth<T extends { date: string }>(records: T[], monthKey: string): T[] {
  return records.filter((r) => r.date.startsWith(monthKey + "-"));
}

export interface MonthlyPoint {
  month: string;
  revenue: number;
  quantity: number;
  days: number;
  orders: number;
}

export function groupByMonth(records: SaleRecord[]): MonthlyPoint[] {
  const map = new Map<string, MonthlyPoint>();
  for (const r of records) {
    const m = r.date.slice(0, 7);
    const cur = map.get(m) ?? { month: m, revenue: 0, quantity: 0, days: 0, orders: 0 };
    cur.revenue = sumMoney([cur.revenue, r.totalRevenue]);
    cur.quantity += r.totalQuantity;
    cur.days += 1;
    cur.orders += r.orderCount;
    map.set(m, cur);
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export function quantityOf(record: { lines: SaleLine[] } | undefined, productId: string): number {
  return record?.lines.find((l) => l.productId === productId)?.quantity ?? 0;
}
