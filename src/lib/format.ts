import type { CurrencyStyle } from "./types";

const numberFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export function formatNumber(n: number): string {
  return numberFmt.format(n);
}

/** Money in Indian digit grouping: ₹1,475 / INR 1,475 / Rs. 1,475 */
export function formatMoney(n: number, style: CurrencyStyle = "symbol", currency = "INR"): string {
  const sign = n < 0 ? "-" : "";
  const body = numberFmt.format(Math.abs(n));
  if (style === "code") return `${sign}${currency} ${body}`;
  if (style === "rs") return `${sign}Rs. ${body}`;
  const symbol = currency === "INR" ? "₹" : `${currency} `;
  return `${sign}${symbol}${body}`;
}
