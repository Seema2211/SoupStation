"use client";

import { ArrowDownUp, CalendarSearch, Eye, History as HistoryIcon, Plus, Sigma, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { DataGate } from "@/components/features/DataGate";
import { DayOrdersList } from "@/components/features/sales/DayOrdersList";
import { colorIndexOf, MonthSelect, monthOptions, productsForDisplay } from "@/components/features/shared";
import type { AppData } from "@/components/providers/DataProvider";
import { useAppData } from "@/components/providers/DataProvider";
import { Button, Card, CardTitle, EmptyState, PageHeader, SeriesDot } from "@/components/ui/primitives";
import { filterByMonth, groupByMonth, quantityOf, summarize } from "@/lib/calc";
import { formatLongDate, formatMonth, formatShortDate } from "@/lib/dates";
import type { SaleRecord } from "@/lib/types";

function History({ data }: { data: AppData }) {
  const { today, money } = useAppData();
  const { records, products } = data;

  const [month, setMonth] = useState("all");
  const [dateQuery, setDateQuery] = useState("");
  const [newestFirst, setNewestFirst] = useState(true);
  const [viewing, setViewing] = useState<string | null>(null);

  const columns = productsForDisplay(products, records);
  const months = monthOptions(records, today);

  const filtered = useMemo(() => {
    let list = month === "all" ? records : filterByMonth(records, month);
    if (dateQuery) list = list.filter((r) => r.date === dateQuery);
    return [...list].sort((a, b) => (newestFirst ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
  }, [records, month, dateQuery, newestFirst]);

  const filteredSummary = summarize(filtered, columns);
  const overall = summarize(records, columns);
  const monthly = [...groupByMonth(records)].reverse();
  const viewingDay: SaleRecord | undefined = viewing ? records.find((r) => r.date === viewing) : undefined;
  const isFiltered = month !== "all" || !!dateQuery;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales History"
        subtitle={`${records.length} day${records.length === 1 ? "" : "s"} · ${overall.orders} orders`}
        actions={
          <Link href="/sales/new" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-soup-500 px-4 text-sm font-semibold text-white hover:bg-soup-600">
            <Plus className="size-4" aria-hidden /> Add order
          </Link>
        }
      />

      <Card>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <MonthSelect id="hist-month" value={month} options={months} onChange={setMonth} includeAll />
          <div className="flex items-center gap-2">
            <label htmlFor="hist-date" className="flex items-center gap-1 text-sm font-medium text-broth-800">
              <CalendarSearch className="size-4" aria-hidden /> Date
            </label>
            <input
              id="hist-date"
              type="date"
              value={dateQuery}
              max={today}
              onChange={(e) => setDateQuery(e.target.value)}
              className="h-10 rounded-xl border border-cream-300 bg-white px-3 text-sm focus:border-soup-400 focus:outline-none focus:ring-4 focus:ring-soup-100"
            />
          </div>
          <Button variant="secondary" onClick={() => setNewestFirst((v) => !v)} aria-label="Toggle sort order">
            <ArrowDownUp className="size-4" aria-hidden />
            {newestFirst ? "Newest first" : "Oldest first"}
          </Button>
          {isFiltered && (
            <Button
              variant="ghost"
              onClick={() => {
                setMonth("all");
                setDateQuery("");
              }}
            >
              <X className="size-4" aria-hidden /> Clear filters
            </Button>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState icon={HistoryIcon} title={records.length ? "No sales match these filters" : "No orders recorded yet"}>
            {records.length ? "Try another month or clear the date filter." : "Your saved orders will appear here, grouped by day."}
          </EmptyState>
        ) : (
          <>
            {/* Desktop / tablet table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-cream-200 text-left text-xs uppercase tracking-wide text-broth-700">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    {columns.map((p) => (
                      <th key={p.id} className="px-2 py-2 text-right font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <SeriesDot index={colorIndexOf(products, p.id)} />
                          {p.name}
                        </span>
                      </th>
                    ))}
                    <th className="px-2 py-2 text-right font-semibold">Qty</th>
                    <th className="px-2 py-2 text-right font-semibold">Orders</th>
                    <th className="px-2 py-2 text-right font-semibold">Cash</th>
                    <th className="px-2 py-2 text-right font-semibold">Online</th>
                    <th className="px-2 py-2 text-right font-semibold">Total Revenue</th>
                    <th className="py-2 pl-2 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {filtered.map((r) => (
                    <tr key={r.date} className="hover:bg-cream-50">
                      <td className="py-2.5 pr-3 font-medium text-broth-900">{formatShortDate(r.date)}</td>
                      {columns.map((p) => (
                        <td key={p.id} className="px-2 py-2.5 text-right tabular-nums">
                          {quantityOf(r, p.id)}
                        </td>
                      ))}
                      <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{r.totalQuantity}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{r.orderCount}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{money(r.payments.cash.revenue)}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{money(r.payments.online.revenue)}</td>
                      <td className="px-2 py-2.5 text-right font-semibold tabular-nums">{money(r.totalRevenue)}</td>
                      <td className="py-2.5 pl-2 text-right">
                        <button type="button" onClick={() => setViewing(r.date)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-soup-700 hover:bg-cream-200">
                          <Eye className="size-4" aria-hidden /> Orders
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-cream-300 bg-cream-50 font-bold text-broth-900">
                    <td className="py-2.5 pr-3">{isFiltered ? "Filtered total" : "Overall total"}</td>
                    {columns.map((p) => (
                      <td key={p.id} className="px-2 py-2.5 text-right tabular-nums">
                        {filteredSummary.products.find((x) => x.productId === p.id)?.quantity ?? 0}
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-right tabular-nums">{filteredSummary.totalQuantity}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{filteredSummary.orders}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{money(filteredSummary.payments.cash.revenue)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{money(filteredSummary.payments.online.revenue)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{money(filteredSummary.totalRevenue)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
              {filteredSummary.payments.unrecorded.revenue > 0 && (
                <p className="mt-2 text-xs text-broth-700">
                  {money(filteredSummary.payments.unrecorded.revenue)} was entered before payment tracking (not counted as cash or online).
                </p>
              )}
            </div>

            {/* Mobile cards */}
            <ul className="space-y-3 md:hidden">
              {filtered.map((r) => (
                <li key={r.date}>
                  <button type="button" onClick={() => setViewing(r.date)} className="w-full rounded-xl border border-cream-200 p-3 text-left hover:bg-cream-50">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-broth-900">{formatShortDate(r.date)}</p>
                        <p className="text-xs text-broth-700">
                          {r.orderCount} orders · {r.totalQuantity} soups
                        </p>
                      </div>
                      <p className="text-lg font-bold tabular-nums text-broth-900">{money(r.totalRevenue)}</p>
                    </div>
                    <div className="mt-2 space-y-0.5 text-sm">
                      {columns.map((p) => (
                        <p key={p.id} className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-broth-700">
                            <SeriesDot index={colorIndexOf(products, p.id)} />
                            {p.name}
                          </span>
                          <span className="tabular-nums">{quantityOf(r, p.id)}</span>
                        </p>
                      ))}
                    </div>
                    <p className="mt-2 flex justify-between border-t border-cream-200 pt-2 text-xs">
                      <span className="text-green-800">Cash {money(r.payments.cash.revenue)}</span>
                      <span className="text-violet-800">Online {money(r.payments.online.revenue)}</span>
                      <span className="font-semibold text-soup-700">View orders →</span>
                    </p>
                  </button>
                </li>
              ))}
              <li className="rounded-xl bg-cream-50 p-3 text-sm font-bold text-broth-900">
                <p className="flex justify-between">
                  <span>{isFiltered ? "Filtered total" : "Overall total"}</span>
                  <span className="tabular-nums">{money(filteredSummary.totalRevenue)}</span>
                </p>
                <p className="text-xs font-medium text-broth-700">
                  {filteredSummary.orders} orders · {filteredSummary.totalQuantity} soups · Cash {money(filteredSummary.payments.cash.revenue)} · Online{" "}
                  {money(filteredSummary.payments.online.revenue)}
                </p>
              </li>
            </ul>
          </>
        )}
      </Card>

      <Card>
        <CardTitle icon={Sigma}>Monthly Totals</CardTitle>
        {monthly.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-cream-200 text-left text-xs uppercase tracking-wide text-broth-700">
                  <th className="py-2 pr-3 font-semibold">Month</th>
                  <th className="px-3 py-2 text-right font-semibold">Days</th>
                  <th className="px-3 py-2 text-right font-semibold">Orders</th>
                  <th className="px-3 py-2 text-right font-semibold">Soups</th>
                  <th className="py-2 pl-3 text-right font-semibold">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {monthly.map((m) => (
                  <tr key={m.month}>
                    <td className="py-2 pr-3">
                      <button type="button" className="font-medium text-soup-700 hover:underline" onClick={() => setMonth(m.month)}>
                        {formatMonth(m.month)}
                      </button>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.days}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.orders}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{m.quantity}</td>
                    <td className="py-2 pl-3 text-right font-semibold tabular-nums">{money(m.revenue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-cream-300 font-bold">
                  <td className="py-2 pr-3">All time</td>
                  <td className="px-3 py-2 text-right tabular-nums">{overall.days}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{overall.orders}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{overall.totalQuantity}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{money(overall.totalRevenue)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <EmptyState icon={Sigma} title="No monthly totals yet" />
        )}
      </Card>

      {/* Day detail: every order with its payment method */}
      {viewing && (
        <div className="fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center">
          <div className="absolute inset-0 bg-broth-900/40" onClick={() => setViewing(null)} aria-hidden />
          <div role="dialog" aria-modal="true" aria-labelledby="view-title" className="fade-up relative max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 id="view-title" className="text-lg font-bold text-broth-900">
                  {formatLongDate(viewing)}
                </h2>
                {viewingDay && (
                  <p className="text-sm text-broth-700">
                    {viewingDay.totalQuantity} soups · {money(viewingDay.totalRevenue)}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setViewing(null)} aria-label="Close" className="rounded-lg p-1 hover:bg-cream-100">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-4">
              <DayOrdersList date={viewing} />
            </div>
            <Link
              href={`/sales/new?date=${viewing}`}
              className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-soup-500 text-sm font-semibold text-white hover:bg-soup-600"
            >
              <Plus className="size-4" aria-hidden /> Add an order for this day
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

export function HistoryPage() {
  return <DataGate>{(data) => <History data={data} />}</DataGate>;
}
