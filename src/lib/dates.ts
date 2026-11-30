export const DEFAULT_TIMEZONE = "Asia/Kolkata";
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar date in YYYY-MM-DD form. */
export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return y >= 2000 && y <= 2100 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

function isoInZone(timezone: string, now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Today's date (YYYY-MM-DD) in the business timezone. */
export function todayIso(timezone = DEFAULT_TIMEZONE, now: Date = new Date()): string {
  try {
    return isoInZone(timezone, now);
  } catch {
    return isoInZone(DEFAULT_TIMEZONE, now);
  }
}

export function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

function toUtcDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d || 1));
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { ...opts, timeZone: "UTC" });
const longFmt = fmt({ day: "numeric", month: "long", year: "numeric" });
const shortFmt = fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
const dayMonthFmt = fmt({ day: "numeric", month: "short" });
const monthFmt = fmt({ month: "long", year: "numeric" });
const monthShortFmt = fmt({ month: "short", year: "2-digit" });

/** "30 November 2026" */
export const formatLongDate = (iso: string) => longFmt.format(toUtcDate(iso));
/** "Mon, 30 Nov 2026" */
export const formatShortDate = (iso: string) => shortFmt.format(toUtcDate(iso));
/** "30 Nov" */
export const formatDayMonth = (iso: string) => dayMonthFmt.format(toUtcDate(iso));
/** "November 2026" from "2026-11" */
export const formatMonth = (monthKey: string) => monthFmt.format(toUtcDate(`${monthKey}-01`));
/** "Nov 26" from "2026-11" */
export const formatMonthShort = (monthKey: string) => monthShortFmt.format(toUtcDate(`${monthKey}-01`));

/** Google Sheets serial day number (days since 1899-12-30) -> ISO date. */
export function sheetSerialToIso(serial: number): string {
  const ms = Math.floor(serial) * 86400000 + Date.UTC(1899, 11, 30);
  return new Date(ms).toISOString().slice(0, 10);
}

/** All ISO dates in a month, for chart x-axes. */
export function daysInMonth(monthKey: string): string[] {
  const [y, m] = monthKey.split("-").map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${monthKey}-${String(i + 1).padStart(2, "0")}`);
}
