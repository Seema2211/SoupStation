"use client";

import { CalendarDays, CheckCircle2, Minus, Plus, Save } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useAppData } from "@/components/providers/DataProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { Alert, Button, cx, SeriesDot } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useSalesMutations } from "@/hooks/useSalesMutations";
import { buildLine, quantityOf, totalsOf } from "@/lib/calc";
import { errorMessage } from "@/lib/client/api-client";
import { formatLongDate } from "@/lib/dates";
import type { Product, SaleInput, SaleRecord } from "@/lib/types";
import { MAX_DAILY_QUANTITY, parseQuantity, validateSaleInput } from "@/lib/validation";

interface Props {
  initialDate?: string;
  compact?: boolean;
}

function quantitiesFrom(record: SaleRecord | undefined, products: Product[]): Record<string, string> {
  return Object.fromEntries(products.map((p) => [p.id, record ? String(quantityOf(record, p.id)) : ""]));
}

export function SalesForm({ initialDate, compact = false }: Props) {
  const { data, today, money, reload } = useAppData();
  const toast = useToast();
  const { create, update, pending } = useSalesMutations();

  const products = useMemo(() => data?.products ?? [], [data]);
  const records = useMemo(() => data?.records ?? [], [data]);
  const startDate = initialDate ?? today;

  const [date, setDate] = useState(startDate);
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    quantitiesFrom(initialDate ? records.find((r) => r.date === initialDate) : undefined, products),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState<{ existing: SaleRecord; input: SaleInput } | null>(null);
  const [saved, setSaved] = useState<SaleRecord | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const existing = records.find((r) => r.date === date);

  // Show active products, plus inactive ones that already have sales on this date.
  const visible = products.filter((p) => p.active || quantityOf(existing, p.id) > 0);

  // Preview uses the price stored on an existing record (edits keep historical prices).
  const preview = visible.map((p, i) => {
    const q = parseQuantity(quantities[p.id] ?? "");
    const storedPrice = existing?.lines.find((l) => l.productId === p.id)?.price;
    return { product: p, index: products.indexOf(p) >= 0 ? products.indexOf(p) : i, line: buildLine(p, q.ok ? q.value : 0, storedPrice ?? p.price), valid: q.ok };
  });
  const totals = totalsOf(preview.map((x) => x.line));

  function setQty(id: string, value: string) {
    setQuantities((q) => ({ ...q, [id]: value.replace(/[^\d]/g, "").slice(0, 5) }));
    setErrors((e) => ({ ...e, [id]: "", form: "" }));
    setSaved(null);
    setFailure(null);
  }

  function step(id: string, delta: number) {
    const cur = parseQuantity(quantities[id] ?? "");
    const next = Math.min(MAX_DAILY_QUANTITY, Math.max(0, (cur.ok ? cur.value : 0) + delta));
    setQty(id, String(next));
  }

  function changeDate(value: string) {
    setDate(value);
    setErrors({});
    setSaved(null);
    setFailure(null);
  }

  async function persist(input: SaleInput, mode: "create" | "update") {
    setFailure(null);
    try {
      const outcome = mode === "create" ? await create(input) : await update(input);
      if (outcome.kind === "duplicate") {
        setConfirm({ existing: outcome.existing, input });
        void reload(); // another device saved this date — sync local data
        return;
      }
      setConfirm(null);
      setSaved(outcome.record);
      toast("success", `${outcome.mode === "created" ? "Saved" : "Updated"} sales for ${formatLongDate(outcome.record.date)} — ${money(outcome.record.totalRevenue)}`);
      await reload();
    } catch (err) {
      setConfirm(null);
      const msg = errorMessage(err);
      setFailure(msg);
      toast("error", `Not saved: ${msg}`);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const result = validateSaleInput({ date, quantities }, products);
    if (!result.ok || !result.value) {
      setErrors(result.errors);
      return;
    }
    if (date > today) {
      setErrors({ date: "Sales date cannot be in the future" });
      return;
    }
    setErrors({});
    if (existing) setConfirm({ existing, input: result.value });
    else void persist(result.value, "create");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor={`date-${compact ? "q" : "f"}`} className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-broth-800">
          <CalendarDays className="size-4 text-soup-500" aria-hidden /> Sales Date
        </label>
        <input
          id={`date-${compact ? "q" : "f"}`}
          type="date"
          value={date}
          max={today}
          onChange={(e) => changeDate(e.target.value)}
          className="h-12 w-full rounded-xl border border-cream-300 bg-cream-50 px-3 text-base text-broth-900 focus:border-soup-400 focus:outline-none focus:ring-4 focus:ring-soup-100"
          aria-invalid={!!errors.date}
        />
        {errors.date && <p className="mt-1 text-sm text-chili-600">{errors.date}</p>}
        {date && <p className="mt-1 text-xs text-broth-700">{formatLongDate(date)}</p>}
      </div>

      {existing && !saved && (
        <Alert
          tone="warning"
          action={
            <button type="button" className="shrink-0 font-semibold underline" onClick={() => setQuantities(quantitiesFrom(existing, products))}>
              Load values
            </button>
          }
        >
          Sales already recorded for this date ({existing.totalQuantity} soups, {money(existing.totalRevenue)}). Saving will ask before updating it.
        </Alert>
      )}

      <div className={cx("grid gap-3", !compact && "sm:grid-cols-2")}>
        {preview.map(({ product, index, line }) => (
          <div key={product.id} className="rounded-2xl border border-cream-200 bg-cream-50 p-3">
            <label htmlFor={`qty-${compact ? "q" : "f"}-${product.id}`} className="flex items-center justify-between gap-2 text-sm font-semibold text-broth-900">
              <span className="flex items-center gap-2">
                <SeriesDot index={index} />
                {product.name}
                {!product.active && <span className="rounded bg-cream-200 px-1.5 text-[10px] uppercase">inactive</span>}
              </span>
              <span className="font-medium text-broth-700">{money(line.price)} each</span>
            </label>
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => step(product.id, -1)}
                aria-label={`Decrease ${product.name}`}
                className="grid size-12 shrink-0 place-items-center rounded-xl border border-cream-300 bg-white text-broth-800 active:scale-95"
              >
                <Minus className="size-5" />
              </button>
              <input
                id={`qty-${compact ? "q" : "f"}-${product.id}`}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="off"
                placeholder="0"
                value={quantities[product.id] ?? ""}
                onChange={(e) => setQty(product.id, e.target.value)}
                onFocus={(e) => e.target.select()}
                aria-invalid={!!errors[product.id]}
                className="h-12 w-full min-w-0 rounded-xl border border-cream-300 bg-white text-center text-2xl font-bold tabular-nums text-broth-900 focus:border-soup-400 focus:outline-none focus:ring-4 focus:ring-soup-100"
              />
              <button
                type="button"
                onClick={() => step(product.id, 1)}
                aria-label={`Increase ${product.name}`}
                className="grid size-12 shrink-0 place-items-center rounded-xl bg-soup-500 text-white active:scale-95"
              >
                <Plus className="size-5" />
              </button>
            </div>
            <p className="mt-2 text-right text-sm tabular-nums text-broth-700">
              {line.quantity} × {money(line.price)} = <span className="font-semibold text-broth-900">{money(line.revenue)}</span>
            </p>
            {errors[product.id] && <p className="mt-1 text-sm text-chili-600">{errors[product.id]}</p>}
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between rounded-2xl bg-broth-900 px-4 py-3 text-cream-100">
        <div>
          <p className="text-xs uppercase tracking-wide text-cream-300/80">Total Quantity</p>
          <p className="text-xl font-bold tabular-nums">{totals.totalQuantity}</p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wide text-cream-300/80">Total Revenue</p>
          <p className="text-2xl font-bold tabular-nums text-soup-200">{money(totals.totalRevenue)}</p>
        </div>
      </div>

      {errors.form && <Alert>{errors.form}</Alert>}
      {failure && <Alert>Not saved: {failure}</Alert>}
      {saved && (
        <div role="status" className="fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="size-5 text-emerald-600" aria-hidden />
          Saved to Google Sheets: {saved.totalQuantity} soups, {money(saved.totalRevenue)} on {formatLongDate(saved.date)}.
        </div>
      )}

      <Button type="submit" loading={pending} className="h-14 w-full text-base">
        <Save className="size-5" aria-hidden />
        {pending ? "Saving…" : existing ? "Update Daily Sales" : "Save Daily Sales"}
      </Button>

      <ConfirmDialog
        open={!!confirm}
        title="Update existing sales?"
        confirmLabel="Yes, update record"
        loading={pending}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && void persist(confirm.input, "update")}
      >
        {confirm && (
          <div className="space-y-3">
            <p>
              Sales for <strong>{formatLongDate(confirm.existing.date)}</strong> are already saved. Do you want to replace them? No duplicate entry will be
              created.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-cream-100 p-3">
                <p className="font-semibold text-broth-900">Currently saved</p>
                {confirm.existing.lines.map((l) => (
                  <p key={l.productId}>
                    {l.productName}: {l.quantity}
                  </p>
                ))}
                <p className="mt-1 font-semibold">{money(confirm.existing.totalRevenue)}</p>
              </div>
              <div className="rounded-xl bg-soup-50 p-3">
                <p className="font-semibold text-broth-900">New values</p>
                {visible.map((p) => (
                  <p key={p.id}>
                    {p.name}: {confirm.input.quantities[p.id] ?? 0}
                  </p>
                ))}
                <p className="mt-1 font-semibold">{money(totals.totalRevenue)}</p>
              </div>
            </div>
          </div>
        )}
      </ConfirmDialog>
    </form>
  );
}
