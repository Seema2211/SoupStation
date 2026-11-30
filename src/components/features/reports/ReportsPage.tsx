"use client";

import { Award, Banknote, CalendarCheck, FileText, IndianRupee, Printer, ReceiptText, Smartphone, Soup, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { DataGate } from "@/components/features/DataGate";
import { colorIndexOf, MonthSelect, monthOptions, productsForDisplay } from "@/components/features/shared";
import type { AppData } from "@/components/providers/DataProvider";
import { useAppData } from "@/components/providers/DataProvider";
import { Button, Card, CardTitle, EmptyState, PageHeader, SeriesDot, StatCard } from "@/components/ui/primitives";
import { filterByMonth, summarize } from "@/lib/calc";
import { formatMonth, formatShortDate, monthKeyOf } from "@/lib/dates";

function Report({ data }: { data: AppData }) {
  const { today, money } = useAppData();
  const { records, products } = data;
  const months = monthOptions(records, today);
  const [month, setMonth] = useState(monthKeyOf(today));

  const monthRecords = useMemo(() => filterByMonth(records, month).sort((a, b) => a.date.localeCompare(b.date)), [records, month]);
  const shown = productsForDisplay(products, monthRecords);
  const s = summarize(monthRecords, shown);
  const bestDay = monthRecords.reduce<(typeof monthRecords)[number] | null>((b, r) => (!b || r.totalRevenue > b.totalRevenue ? r : b), null);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Monthly Report"
        subtitle={formatMonth(month)}
        actions={
          <>
            <MonthSelect id="rep-month" value={month} options={months} onChange={setMonth} />
            <Button variant="secondary" onClick={() => window.print()} className="print:hidden">
              <Printer className="size-4" aria-hidden /> Print
            </Button>
          </>
        }
      />

      {monthRecords.length === 0 ? (
        <Card>
          <EmptyState icon={FileText} title={`No sales recorded in ${formatMonth(month)}`}>
            Choose another month or add sales first.
          </EmptyState>
        </Card>
      ) : (
        <>
          <section aria-label="Monthly summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total Monthly Revenue" value={money(s.totalRevenue)} hint={formatMonth(month)} icon={IndianRupee} accent="chili" />
            <StatCard label="Total Soups Sold" value={s.totalQuantity} hint="all products" icon={Soup} />
            <StatCard label="Sales Days" value={s.days} hint="days with recorded sales" icon={CalendarCheck} accent="broth" />
            <StatCard
              label="Best-Selling Product"
              value={<span className="text-lg sm:text-xl">{s.bestSeller?.productName ?? (s.bestSellerTie ? "Tie" : "—")}</span>}
              hint={s.bestSeller ? `${s.bestSeller.quantity} sold` : s.bestSellerTie ? "products sold equally" : ""}
              icon={Award}
              accent="teal"
            />
            <StatCard label="Orders" value={s.orders} hint={`avg ${money(s.averageOrderValue)} per order`} icon={ReceiptText} accent="broth" />
            <StatCard label="Cash Revenue" value={money(s.payments.cash.revenue)} hint={`${s.payments.cash.orders} cash orders`} icon={Banknote} accent="teal" />
            <StatCard label="Online Revenue" value={money(s.payments.online.revenue)} hint={`${s.payments.online.orders} online orders`} icon={Smartphone} accent="soup" />
            <StatCard label="Avg Daily Revenue" value={money(s.averageDailyRevenue)} hint="per sales day" icon={TrendingUp} accent="broth" />
            <StatCard label="Avg Daily Quantity" value={s.averageDailyQuantity} hint="soups per sales day" icon={TrendingUp} accent="broth" />
            {bestDay && (
              <StatCard label="Best Day" value={money(bestDay.totalRevenue)} hint={formatShortDate(bestDay.date)} icon={Award} accent="soup" />
            )}
          </section>

          <Card>
            <CardTitle icon={FileText}>Product Breakdown</CardTitle>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-cream-200 text-left text-xs uppercase tracking-wide text-broth-700">
                    <th className="py-2 pr-3 font-semibold">Product</th>
                    <th className="px-3 py-2 text-right font-semibold">Quantity Sold</th>
                    <th className="px-3 py-2 text-right font-semibold">Share</th>
                    <th className="py-2 pl-3 text-right font-semibold">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {s.products.map((p) => (
                    <tr key={p.productId}>
                      <td className="py-2.5 pr-3">
                        <span className="flex items-center gap-2 font-medium">
                          <SeriesDot index={colorIndexOf(products, p.productId)} /> {p.productName}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{p.quantity}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{s.totalQuantity ? ((p.quantity / s.totalQuantity) * 100).toFixed(1) : "0.0"}%</td>
                      <td className="py-2.5 pl-3 text-right font-semibold tabular-nums">{money(p.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-cream-300 font-bold">
                    <td className="py-2.5 pr-3">Total</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{s.totalQuantity}</td>
                    <td className="px-3 py-2.5 text-right">100%</td>
                    <td className="py-2.5 pl-3 text-right tabular-nums">{money(s.totalRevenue)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          {s.payments.unrecorded.revenue > 0 && (
            <p className="px-1 text-xs text-broth-700">
              {money(s.payments.unrecorded.revenue)} this month was entered before payment tracking (not counted as cash or online).
            </p>
          )}

          <Card>
            <CardTitle icon={CalendarCheck}>Daily Records</CardTitle>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-cream-200 text-left text-xs uppercase tracking-wide text-broth-700">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    {shown.map((p) => (
                      <th key={p.id} className="px-3 py-2 text-right font-semibold">
                        {p.name}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-right font-semibold">Qty</th>
                    <th className="px-3 py-2 text-right font-semibold">Orders</th>
                    <th className="px-3 py-2 text-right font-semibold">Cash</th>
                    <th className="px-3 py-2 text-right font-semibold">Online</th>
                    <th className="py-2 pl-3 text-right font-semibold">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {monthRecords.map((r) => (
                    <tr key={r.date}>
                      <td className="py-2 pr-3">{formatShortDate(r.date)}</td>
                      {shown.map((p) => (
                        <td key={p.id} className="px-3 py-2 text-right tabular-nums">
                          {r.lines.find((l) => l.productId === p.id)?.quantity ?? 0}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right tabular-nums">{r.totalQuantity}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.orderCount}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(r.payments.cash.revenue)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(r.payments.online.revenue)}</td>
                      <td className="py-2 pl-3 text-right font-semibold tabular-nums">{money(r.totalRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

export function ReportsPage() {
  return <DataGate>{(data) => <Report data={data} />}</DataGate>;
}
