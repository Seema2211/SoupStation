"use client";

import { Pencil, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useAppData } from "@/components/providers/DataProvider";
import { Alert, EmptyState, PaymentBadge, Spinner } from "@/components/ui/primitives";
import { buildDay } from "@/lib/calc";
import { useDayOrders } from "@/hooks/useDayOrders";

/** All orders of one day with payment method, plus cash/online totals. Tap an order to edit or delete it. */
export function DayOrdersList({ date, limit }: { date: string; limit?: number }) {
  const { money } = useAppData();
  const { orders, loading, error } = useDayOrders(date);

  if (loading) return <Spinner label="Loading orders…" />;
  if (error) return <Alert>{error}</Alert>;
  if (!orders.length) {
    return (
      <EmptyState icon={ReceiptText} title="No orders on this day yet">
        Saved orders appear here with their payment method.
      </EmptyState>
    );
  }

  const day = buildDay(date, orders);
  const shown = limit ? [...orders].reverse().slice(0, limit) : [...orders].reverse();

  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-xl bg-cream-100 p-2">
          <p className="text-broth-700">Orders</p>
          <p className="text-base font-bold tabular-nums text-broth-900">{day.orderCount}</p>
        </div>
        <div className="rounded-xl bg-green-50 p-2">
          <p className="text-green-800">Cash</p>
          <p className="text-base font-bold tabular-nums text-broth-900">{money(day.payments.cash.revenue)}</p>
        </div>
        <div className="rounded-xl bg-violet-50 p-2">
          <p className="text-violet-800">Online</p>
          <p className="text-base font-bold tabular-nums text-broth-900">{money(day.payments.online.revenue)}</p>
        </div>
      </div>
      {day.payments.unrecorded.orders > 0 && (
        <p className="mb-2 text-xs text-broth-700">
          {money(day.payments.unrecorded.revenue)} was entered before payment tracking (payment not recorded).
        </p>
      )}
      <ul className="divide-y divide-cream-200">
        {shown.map((o) => (
          <li key={o.id}>
            <Link href={`/sales/new?order=${encodeURIComponent(o.id)}`} className="flex items-center gap-3 py-2.5 hover:bg-cream-50">
              <span className="w-12 shrink-0 text-xs tabular-nums text-broth-700">{o.time || "—"}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-broth-900">
                  {o.lines
                    .filter((l) => l.quantity > 0)
                    .map((l) => `${l.quantity} × ${l.productName}`)
                    .join(", ")}
                </span>
                <PaymentBadge method={o.payment} />
              </span>
              <span className="text-right font-bold tabular-nums text-broth-900">{money(o.totalRevenue)}</span>
              <Pencil className="size-4 shrink-0 text-broth-700" aria-label="Edit order" />
            </Link>
          </li>
        ))}
      </ul>
      {limit && orders.length > limit && <p className="mt-2 text-xs text-broth-700">Showing the latest {limit} of {orders.length} orders.</p>}
    </div>
  );
}
