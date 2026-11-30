"use client";

import { Banknote, CalendarDays, CheckCircle2, Minus, Plus, Save, Smartphone, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useAppData } from "@/components/providers/DataProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Alert, Button, cx, SeriesDot } from "@/components/ui/primitives";
import { newOrderId, useOrderMutations } from "@/hooks/useOrderMutations";
import { buildLine, quantityOf, totalsOf } from "@/lib/calc";
import { errorMessage } from "@/lib/client/api-client";
import { formatLongDate } from "@/lib/dates";
import { PAYMENT_LABELS, type Order, type OrderInput } from "@/lib/types";
import { MAX_DAILY_QUANTITY, parseQuantity, validateOrderInput } from "@/lib/validation";

interface Props {
  /** Edit this order instead of creating a new one. */
  editOrder?: Order;
  initialDate?: string;
  compact?: boolean;
  /** Called after a successful update/delete in edit mode. */
  onDone?: () => void;
}

type Pay = "cash" | "online";

export function OrderForm({ editOrder, initialDate, compact = false, onDone }: Props) {
  const { data, today, money, reload } = useAppData();
  const toast = useToast();
  const { create, update, remove, pending } = useOrderMutations();
  const products = useMemo(() => data?.products ?? [], [data]);
  const editing = !!editOrder;
  const uid = compact ? "q" : "f";

  const [date, setDate] = useState(editOrder?.date ?? initialDate ?? today);
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(products.map((p) => [p.id, editOrder ? String(quantityOf(editOrder, p.id) || "") : ""])),
  );
  const [payment, setPayment] = useState<Pay | null>(editOrder && editOrder.payment !== "unrecorded" ? editOrder.payment : null);
  // One id per new order: a retried or double-tapped save can never create two orders.
  const [submissionId, setSubmissionId] = useState(newOrderId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState<Order | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const day = data?.records.find((r) => r.date === date);

  // Active products, plus inactive ones already on the order being edited.
  const visible = products.filter((p) => p.active || quantityOf(editOrder, p.id) > 0);
  const preview = visible.map((p) => {
    const q = parseQuantity(quantities[p.id] ?? "");
    const storedPrice = editOrder?.lines.find((l) => l.productId === p.id)?.price;
    return { product: p, index: products.indexOf(p), line: buildLine(p, q.ok ? q.value : 0, storedPrice ?? p.price) };
  });
  const totals = totalsOf(preview.map((x) => x.line));

  function touch() {
    setSaved(null);
    setFailure(null);
  }

  function setQty(id: string, value: string) {
    setQuantities((q) => ({ ...q, [id]: value.replace(/[^\d]/g, "").slice(0, 5) }));
    setErrors((e) => ({ ...e, [id]: "", form: "" }));
    touch();
  }

  function step(id: string, delta: number) {
    const cur = parseQuantity(quantities[id] ?? "");
    setQty(id, String(Math.min(MAX_DAILY_QUANTITY, Math.max(0, (cur.ok ? cur.value : 0) + delta))));
  }

  function choosePayment(p: Pay) {
    setPayment(p);
    setErrors((e) => ({ ...e, payment: "" }));
    touch();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const result = validateOrderInput({ date, quantities, payment: payment ?? undefined }, products);
    if (!result.ok || !result.value) return setErrors(result.errors);
    if (date > today) return setErrors({ date: "Order date cannot be in the future" });
    setErrors({});
    setFailure(null);
    const input: OrderInput = result.value;
    try {
      if (editOrder) {
        const order = await update(editOrder.id, input);
        toast("success", `Order updated — ${money(order.totalRevenue)} (${PAYMENT_LABELS[order.payment]})`);
        await reload();
        onDone?.();
      } else {
        const order = await create({ ...input, id: submissionId });
        toast("success", `Order saved — ${money(order.totalRevenue)} (${PAYMENT_LABELS[order.payment]})`);
        setSaved(order);
        // Ready for the next customer: same date, empty form, fresh id.
        setQuantities(Object.fromEntries(products.map((p) => [p.id, ""])));
        setPayment(null);
        setSubmissionId(newOrderId());
        await reload();
      }
    } catch (err) {
      const msg = errorMessage(err);
      setFailure(msg);
      toast("error", `Not saved: ${msg}`);
    }
  }

  async function onDelete() {
    if (!editOrder) return;
    try {
      await remove(editOrder.id);
      toast("success", `Order deleted (${money(editOrder.totalRevenue)})`);
      setConfirmDelete(false);
      await reload();
      onDone?.();
    } catch (err) {
      setConfirmDelete(false);
      toast("error", `Not deleted: ${errorMessage(err)}`);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <label htmlFor={`date-${uid}`} className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-broth-800">
          <CalendarDays className="size-4 text-soup-500" aria-hidden /> Order Date
        </label>
        <input
          id={`date-${uid}`}
          type="date"
          value={date}
          max={today}
          onChange={(e) => {
            setDate(e.target.value);
            setErrors({});
            touch();
          }}
          className="h-12 w-full rounded-xl border border-cream-300 bg-cream-50 px-3 text-base text-broth-900 focus:border-soup-400 focus:outline-none focus:ring-4 focus:ring-soup-100"
          aria-invalid={!!errors.date}
        />
        {errors.date && <p className="mt-1 text-sm text-chili-600">{errors.date}</p>}
        {date && (
          <p className="mt-1 text-xs text-broth-700">
            {formatLongDate(date)}
            {day ? ` · so far ${day.orderCount} order${day.orderCount === 1 ? "" : "s"}, ${money(day.totalRevenue)}` : " · no orders yet"}
          </p>
        )}
      </div>

      <div className={cx("grid gap-3", !compact && "sm:grid-cols-2")}>
        {preview.map(({ product, index, line }) => (
          <div key={product.id} className="rounded-2xl border border-cream-200 bg-cream-50 p-3">
            <label htmlFor={`qty-${uid}-${product.id}`} className="flex items-center justify-between gap-2 text-sm font-semibold text-broth-900">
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
                id={`qty-${uid}-${product.id}`}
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

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-broth-800">Payment</legend>
        <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-3">
          {(
            [
              { value: "cash", label: "Cash", icon: Banknote, on: "border-green-600 bg-green-50 text-green-800 ring-4 ring-green-100" },
              { value: "online", label: "Online", icon: Smartphone, on: "border-violet-600 bg-violet-50 text-violet-800 ring-4 ring-violet-100" },
            ] as const
          ).map((opt) => {
            const selected = payment === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => choosePayment(opt.value)}
                className={cx(
                  "flex h-14 items-center justify-center gap-2 rounded-xl border-2 text-base font-bold transition active:scale-[0.98]",
                  selected ? opt.on : "border-cream-300 bg-white text-broth-800 hover:bg-cream-50",
                )}
              >
                <opt.icon className="size-5" aria-hidden />
                {opt.label}
                {selected && <CheckCircle2 className="size-4" aria-hidden />}
              </button>
            );
          })}
        </div>
        {errors.payment && <p className="mt-1 text-sm text-chili-600">{errors.payment}</p>}
        {editOrder?.payment === "unrecorded" && !payment && (
          <p className="mt-1 text-xs text-broth-700">This entry was saved before payment tracking. Choose Cash or Online to update it.</p>
        )}
      </fieldset>

      <div className="flex items-center justify-between rounded-2xl bg-broth-900 px-4 py-3 text-cream-100">
        <div>
          <p className="text-xs uppercase tracking-wide text-cream-300/80">Soups</p>
          <p className="text-xl font-bold tabular-nums">{totals.totalQuantity}</p>
        </div>
        <div className="text-right">
          <p className="text-xs uppercase tracking-wide text-cream-300/80">Order Total</p>
          <p className="text-2xl font-bold tabular-nums text-soup-200">{money(totals.totalRevenue)}</p>
        </div>
      </div>

      {errors.form && <Alert>{errors.form}</Alert>}
      {failure && <Alert>Not saved: {failure}</Alert>}
      {saved && (
        <div role="status" className="fade-up flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="size-5 text-emerald-600" aria-hidden />
          Saved: {saved.totalQuantity} soups, {money(saved.totalRevenue)}, {PAYMENT_LABELS[saved.payment]}. Ready for the next order.
        </div>
      )}

      <div className={cx("flex gap-3", editing && "flex-col-reverse sm:flex-row")}>
        {editing && (
          <Button variant="secondary" className="h-14 text-chili-600 sm:w-44" onClick={() => setConfirmDelete(true)} disabled={pending}>
            <Trash2 className="size-5" aria-hidden /> Delete order
          </Button>
        )}
        <Button type="submit" loading={pending} className="h-14 flex-1 text-base">
          <Save className="size-5" aria-hidden />
          {pending ? "Saving…" : editing ? "Update Order" : "Save Order"}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this order?"
        tone="danger"
        confirmLabel="Delete permanently"
        loading={pending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void onDelete()}
      >
        {editOrder && (
          <p>
            Removes this {PAYMENT_LABELS[editOrder.payment].toLowerCase()} order of {money(editOrder.totalRevenue)} on {formatLongDate(editOrder.date)} from your Google Sheet.
          </p>
        )}
      </ConfirmDialog>
    </form>
  );
}
