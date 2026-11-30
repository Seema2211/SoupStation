import { AlertTriangle, Banknote, HelpCircle, Loader2, Smartphone, type LucideIcon } from "lucide-react";
import { PAYMENT_LABELS, type PaymentMethod } from "@/lib/types";
import type { ComponentProps, ReactNode } from "react";

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx("rounded-2xl border border-cream-200 bg-white p-4 shadow-card sm:p-5", className)}>{children}</section>;
}

export function CardTitle({ children, icon: Icon, action }: { children: ReactNode; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-base font-semibold text-broth-900">
        {Icon && <Icon className="size-5 text-soup-500" aria-hidden />}
        {children}
      </h2>
      {action}
    </div>
  );
}

type Variant = "primary" | "secondary" | "danger" | "ghost";
const variants: Record<Variant, string> = {
  primary: "bg-soup-500 text-white hover:bg-soup-600 focus-visible:ring-soup-400 shadow-sm",
  secondary: "border border-cream-300 bg-white text-broth-800 hover:bg-cream-100 focus-visible:ring-soup-200",
  danger: "bg-chili-600 text-white hover:bg-chili-500 focus-visible:ring-red-300",
  ghost: "text-broth-700 hover:bg-cream-200 focus-visible:ring-soup-200",
};

export function Button({
  variant = "primary",
  loading = false,
  className,
  children,
  disabled,
  ...rest
}: ComponentProps<"button"> & { variant?: Variant; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={cx(
        "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60",
        variants[variant],
        className,
      )}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-broth-700">
      <Loader2 className="size-5 animate-spin text-soup-500" aria-hidden />
      {label}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-xl bg-cream-200", className)} aria-hidden />;
}

export function Alert({ children, tone = "error", action }: { children: ReactNode; tone?: "error" | "warning" | "info"; action?: ReactNode }) {
  const styles = {
    error: "border-red-200 bg-red-50 text-red-900",
    warning: "border-amber-200 bg-amber-50 text-amber-900",
    info: "border-soup-100 bg-soup-50 text-broth-800",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", styles)}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="flex-1">{children}</div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-broth-900 sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-broth-700">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <div className="rounded-full bg-soup-50 p-3">
        <Icon className="size-6 text-soup-500" aria-hidden />
      </div>
      <p className="font-semibold text-broth-900">{title}</p>
      {children && <div className="max-w-sm text-sm text-broth-700">{children}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = "soup",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  accent?: "soup" | "teal" | "chili" | "broth";
}) {
  const accentCls = {
    soup: "bg-soup-50 text-soup-600",
    teal: "bg-teal-50 text-teal-700",
    chili: "bg-red-50 text-chili-600",
    broth: "bg-cream-200 text-broth-800",
  }[accent];
  return (
    <div className="fade-up rounded-2xl border border-cream-200 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium uppercase tracking-wide text-broth-700">{label}</p>
        <span className={cx("rounded-lg p-1.5", accentCls)}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums text-broth-900 sm:text-[1.7rem]">{value}</p>
      {hint && <p className="mt-1 text-xs text-broth-700">{hint}</p>}
    </div>
  );
}

export function SeriesDot({ index }: { index: number }) {
  return <span aria-hidden className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: seriesColor(index) }} />;
}

/** Validated categorical order (orange, teal, violet, amber, pink). Fixed order, never cycled by rank. */
export const SERIES_COLORS = ["#ea580c", "#0d9488", "#7c3aed", "#ca8a04", "#db2777"];
export function seriesColor(index: number): string {
  return SERIES_COLORS[index] ?? "#8a7a70";
}

/** Payment colours (validated pair, distinct from product colours). Always shown with a text label. */
export const PAYMENT_COLORS: Record<PaymentMethod, string> = { cash: "#16a34a", online: "#7c3aed", unrecorded: "#8a7a70" };

export function PaymentBadge({ method }: { method: PaymentMethod }) {
  const Icon = method === "cash" ? Banknote : method === "online" ? Smartphone : HelpCircle;
  const cls = {
    cash: "bg-green-50 text-green-800 ring-green-200",
    online: "bg-violet-50 text-violet-800 ring-violet-200",
    unrecorded: "bg-cream-100 text-broth-700 ring-cream-300",
  }[method];
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1", cls)}>
      <Icon className="size-3.5" aria-hidden />
      {PAYMENT_LABELS[method]}
    </span>
  );
}
