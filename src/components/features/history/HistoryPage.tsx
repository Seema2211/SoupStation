"use client";

import { ArrowDownUp, CalendarSearch, Eye, History as HistoryIcon, Pencil, Sigma, Trash2, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { DataGate } from "@/components/features/DataGate";
import { colorIndexOf, MonthSelect, monthOptions, productsForDisplay } from "@/components/features/shared";
import type { AppData } from "@/components/providers/DataProvider";
import { useAppData } from "@/components/providers/DataProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Button, Card, CardTitle, EmptyState, PageHeader, SeriesDot } from "@/components/ui/primitives";
import { useSalesMutations } from "@/hooks/useSalesMutations";
import { filterByMonth, groupByMonth, quantityOf, summarize } from "@/lib/calc";
import { errorMessage } from "@/lib/client/api-client";
import { formatLongDate, formatMonth, formatShortDate } from "@/lib/dates";
import type { SaleRecord } from "@/lib/types";

function History({ data }: { data: AppData }) {
  const { today, money, reload } = useAppData();
  const toast = useToast();
  const { remove, pending } = useSalesMutations();
  const { records, products } = data;

  const [month, setMonth] = useState("all");
  const [dateQuery, setDateQuery] = useState("");
  const [newestFirst, setNewestFirst] = useState(true);
  const [viewing, setViewing] = useState<SaleRecord | null>(null);
  const [deleting, setDeleting] = useState<SaleRecord | null>(null);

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

  async function confirmDelete() {
    if (!deleting) return;
    try {
      await remove(deleting.date);
      toast("success", `Deleted sales for ${formatLongDate(deleting.date)}`);
      setDeleting(null);
      setViewing(null);
      await reload();
    } catch (err) {
      toast("error", `Not deleted: ${errorMessage(err)}`);
      setDeleting(null);
    }
  }

  const isFiltered = month !== "all" || !!dateQuery;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales History"
        subtitle={`${records.length} day${records.length === 1 ? "" : "s"} recorded`}
        actions={
          <Link href="/sales/new" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-soup-500 px-4 text-sm font-semibold text-white hover:bg-soup-600">
            Add sales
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
          <EmptyState icon={HistoryIcon} title={records.length ? "No sales match these filters" : "No sales recorded yet"}>
            {records.length ? "Try another month or clear the date filter." : "Your saved days will appear here."}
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
                      <th key={p.id} className="px-3 py-2 text-right font-semibold">
                        <span className="inline-flex items-center gap-1.5">
                          <SeriesDot index={colorIndexOf(products, p.id)} />
                          {p.name}
                        </span>
                      </th>
                    ))}
                    <th className="px-3 py-2 text-right font-semibold">Total Qty</th>
                    <th className="px-3 py-2 text-right font-semibold">Total Revenue</th>
                    <th className="py-2 pl-3 text-right font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {filtered.map((r) => (
                    <tr key={r.date} className="hover:bg-cream-50">
                      <td className="py-2.5 pr-3 font-medium text-broth-900">{formatShortDate(r.date)}</td>
                      {columns.map((p) => (
                        <td key={p.id} className="px-3 py-2.5 text-right tabular-nums">
                          {quantityOf(r, p.id)}
                        </td>
                      ))}
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.totalQuantity}</td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{money(r.totalRevenue)}</td>
                      <td className="py-2.5 pl-3">
                        <RowActions record={r} onView={setViewing} onDelete={setDeleting} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-cream-300 bg-cream-50 font-bold text-broth-900">
                    <td className="py-2.5 pr-3">{isFiltered ? "Filtered total" : "Overall total"}</td>
                    {columns.map((p) => (
                      <td key={p.id} className="px-3 py-2.5 text-right tabular-nums">
                        {filteredSummary.products.find((x) => x.productId === p.id)?.quantity ?? 0}
                      </td>
                    ))}
                    <td className="px-3 py-2.5 text-right tabular-nums">{filteredSummary.totalQuantity}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{money(filteredSummary.totalRevenue)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="space-y-3 md:hidden">
              {filtered.map((r) => (
                <li key={r.date} className="rounded-xl border border-cream-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-broth-900">{formatShortDate(r.date)}</p>
                      <p className="text-xs text-broth-700">{r.totalQuantity} soups</p>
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
                  <div className="mt-2 border-t border-cream-200 pt-2">
                    <RowActions record={r} onView={setViewing} onDelete={setDeleting} />
                  </div>
                </li>
              ))}
              <li className="rounded-xl bg-cream-50 p-3 text-sm font-bold text-broth-900">
                <p className="flex justify-between">
                  <span>{isFiltered ? "Filtered total" : "Overall total"}</span>
                  <span className="tabular-nums">{money(filteredSummary.totalRevenue)}</span>
                </p>
                <p className="text-xs font-medium text-broth-700">{filteredSummary.totalQuantity} soups</p>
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
                    <td className="px-3 py-2 text-right tabular-nums">{m.quantity}</td>
                    <td className="py-2 pl-3 text-right font-semibold tabular-nums">{money(m.revenue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-cream-300 font-bold">
                  <td className="py-2 pr-3">All time</td>
                  <td className="px-3 py-2 text-right tabular-nums">{overall.days}</td>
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

      {/* View details */}
      {viewing && (
        <div className="fixed inset-0 z-40 flex items-end justify-center p-4 sm:items-center">
          <div className="absolute inset-0 bg-broth-900/40" onClick={() => setViewing(null)} aria-hidden />
          <div role="dialog" aria-modal="true" aria-labelledby="view-title" className="fade-up relative w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <h2 id="view-title" className="text-lg font-bold text-broth-900">
                {formatLongDate(viewing.date)}
              </h2>
              <button type="button" onClick={() => setViewing(null)} aria-label="Close" className="rounded-lg p-1 hover:bg-cream-100">
                <X className="size-5" />
              </button>
            </div>
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-broth-700">
                  <th className="py-1 font-semibold">Product</th>
                  <th className="py-1 text-right font-semibold">Qty</th>
                  <th className="py-1 text-right font-semibold">Price</th>
                  <th className="py-1 text-right font-semibold">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {viewing.lines.map((l) => (
                  <tr key={l.productId}>
                    <td className="py-2">{l.productName}</td>
                    <td className="py-2 text-right tabular-nums">{l.quantity}</td>
                    <td className="py-2 text-right tabular-nums">{money(l.price)}</td>
                    <td className="py-2 text-right tabular-nums">{money(l.revenue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-cream-300 font-bold">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right tabular-nums">{viewing.totalQuantity}</td>
                  <td />
                  <td className="py-2 text-right tabular-nums">{money(viewing.totalRevenue)}</td>
                </tr>
              </tfoot>
            </table>
            {viewing.lastUpdated && <p className="mt-2 text-xs text-broth-700">Last updated: {viewing.lastUpdated}</p>}
            <div className="mt-4 flex gap-2">
              <Link href={`/sales/new?date=${viewing.date}`} className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-soup-500 text-sm font-semibold text-white hover:bg-soup-600">
                <Pencil className="size-4" aria-hidden /> Edit
              </Link>
              <Button variant="secondary" className="flex-1 text-chili-600" onClick={() => setDeleting(viewing)}>
                <Trash2 className="size-4" aria-hidden /> Delete
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleting}
        title="Delete this day’s sales?"
        tone="danger"
        confirmLabel="Delete permanently"
        loading={pending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      >
        {deleting && (
          <p>
            This removes <strong>{formatLongDate(deleting.date)}</strong> ({deleting.totalQuantity} soups, {money(deleting.totalRevenue)}) from your Google Sheet. This
            cannot be undone from the app.
          </p>
        )}
      </ConfirmDialog>
    </div>
  );
}

function RowActions({ record, onView, onDelete }: { record: SaleRecord; onView: (r: SaleRecord) => void; onDelete: (r: SaleRecord) => void }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <button type="button" onClick={() => onView(record)} className="rounded-lg p-2 text-broth-700 hover:bg-cream-200" aria-label={`View ${record.date}`} title="View">
        <Eye className="size-4" />
      </button>
      <Link href={`/sales/new?date=${record.date}`} className="rounded-lg p-2 text-broth-700 hover:bg-cream-200" aria-label={`Edit ${record.date}`} title="Edit">
        <Pencil className="size-4" />
      </Link>
      <button type="button" onClick={() => onDelete(record)} className="rounded-lg p-2 text-chili-600 hover:bg-red-50" aria-label={`Delete ${record.date}`} title="Delete">
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

export function HistoryPage() {
  return <DataGate>{(data) => <History data={data} />}</DataGate>;
}
