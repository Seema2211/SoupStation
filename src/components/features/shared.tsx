"use client";

import { formatMonth, monthKeyOf } from "@/lib/dates";
import type { Product, SaleRecord } from "@/lib/types";

/** Months that have data, plus the current month, newest first. */
export function monthOptions(records: SaleRecord[], today: string): string[] {
  const set = new Set(records.map((r) => monthKeyOf(r.date)));
  set.add(monthKeyOf(today));
  return [...set].sort((a, b) => b.localeCompare(a));
}

export function MonthSelect({
  id,
  value,
  options,
  onChange,
  includeAll = false,
  label = "Month",
}: {
  id: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  includeAll?: boolean;
  label?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm font-medium text-broth-800">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 rounded-xl border border-cream-300 bg-white px-3 text-sm text-broth-900 focus:border-soup-400 focus:outline-none focus:ring-4 focus:ring-soup-100"
      >
        {includeAll && <option value="all">All months</option>}
        {options.map((m) => (
          <option key={m} value={m}>
            {formatMonth(m)}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Products that appear in the data or config, in config order (keeps chart colours stable). */
export function productsForDisplay(products: Product[], records: SaleRecord[]): Product[] {
  const shown = products.filter((p) => p.active || records.some((r) => r.lines.some((l) => l.productId === p.id && l.quantity > 0)));
  return shown.length ? shown : products;
}

export function colorIndexOf(products: Product[], productId: string): number {
  const i = products.findIndex((p) => p.id === productId);
  return i >= 0 ? i : products.length;
}
