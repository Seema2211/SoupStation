"use client";

import { CalendarRange, IndianRupee, Plus, Soup, TrendingUp, UtensilsCrossed, Wallet, History as HistoryIcon, PlusCircle } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { ColumnChart } from "@/components/features/charts/Charts";
import { DataGate } from "@/components/features/DataGate";
import { SalesForm } from "@/components/features/sales/SalesForm";
import { colorIndexOf } from "@/components/features/shared";
import type { AppData } from "@/components/providers/DataProvider";
import { useAppData } from "@/components/providers/DataProvider";
import { Card, CardTitle, EmptyState, SeriesDot, StatCard } from "@/components/ui/primitives";
import { SoupBowl } from "@/components/ui/SoupBowl";
import { filterByMonth, quantityOf, summarize } from "@/lib/calc";
import { daysInMonth, formatDayMonth, formatLongDate, formatMonth, formatShortDate, monthKeyOf } from "@/lib/dates";

function greeting(timezone: string): string {
  let hour = 12;
  try {
    hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: timezone }).format(new Date()));
  } catch {
    // keep default
  }
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function Dashboard({ data }: { data: AppData }) {
  const { today, money } = useAppData();
  const { products, records, settings } = data;
  const month = monthKeyOf(today);

  const todayRecord = records.find((r) => r.date === today);
  const monthRecords = useMemo(() => filterByMonth(records, month), [records, month]);
  const monthSummary = useMemo(() => summarize(monthRecords, products), [monthRecords, products]);

  const chartData = useMemo(() => {
    const byDate = new Map(monthRecords.map((r) => [r.date, r.totalRevenue]));
    return daysInMonth(month)
      .filter((d) => d <= today)
      .map((d) => ({ date: d, revenue: byDate.get(d) ?? 0 }));
  }, [monthRecords, month, today]);

  const headline = products.slice(0, 2);

  return (
    <div className="space-y-6">
      {/* Welcome header */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-soup-500 via-soup-600 to-chili-600 p-5 text-white shadow-card sm:p-7">
        <div className="relative z-10 max-w-[70%]">
          <p className="text-sm font-medium text-soup-100">{formatLongDate(today)}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {greeting(settings.timezone)}!
          </h1>
          <p className="mt-2 text-sm text-soup-50 sm:text-base">
            {todayRecord ? (
              <>
                Today at {settings.businessName}: <strong>{todayRecord.totalQuantity} soups</strong> sold for <strong>{money(todayRecord.totalRevenue)}</strong>.
              </>
            ) : (
              <>No sales recorded for today yet. Add today’s numbers when you close.</>
            )}
          </p>
          <Link
            href="/sales/new"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-soup-700 shadow-sm transition hover:bg-cream-100"
          >
            <PlusCircle className="size-4" aria-hidden /> {todayRecord ? "Edit today’s sales" : "Add today’s sales"}
          </Link>
        </div>
        <div className="absolute -right-2 bottom-0 rounded-full bg-cream-100/95 p-3 sm:right-6 sm:top-1/2 sm:-translate-y-1/2 sm:p-4">
          <SoupBowl className="size-24 sm:size-32" />
        </div>
      </section>

      {/* Summary cards */}
      <section aria-label="Sales summary" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Today’s Total Sales" value={`${todayRecord?.totalQuantity ?? 0}`} hint="soups sold today" icon={Soup} />
        <StatCard label="Today’s Revenue" value={money(todayRecord?.totalRevenue ?? 0)} hint={formatShortDate(today)} icon={IndianRupee} accent="chili" />
        {headline.map((p, i) => (
          <StatCard
            key={p.id}
            label={`${p.name} Sold`}
            value={quantityOf(todayRecord, p.id)}
            hint={`today · ${money(todayRecord?.lines.find((l) => l.productId === p.id)?.price ?? p.price)} each`}
            icon={UtensilsCrossed}
            accent={i === 0 ? "soup" : "teal"}
          />
        ))}
        <StatCard label="Revenue This Month" value={money(monthSummary.totalRevenue)} hint={formatMonth(month)} icon={Wallet} accent="broth" />
        <StatCard label="Soups Sold This Month" value={monthSummary.totalQuantity} hint={`${monthSummary.days} sales day${monthSummary.days === 1 ? "" : "s"}`} icon={CalendarRange} accent="broth" />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardTitle icon={Plus}>Quick Sales Entry</CardTitle>
          <SalesForm compact />
        </Card>

        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardTitle icon={TrendingUp} action={<Link href="/analytics" className="text-sm font-semibold text-soup-600 hover:underline">Analytics</Link>}>
              Daily Revenue · {formatMonth(month)}
            </CardTitle>
            {monthRecords.length ? (
              <ColumnChart
                data={chartData}
                xKey="date"
                yKey="revenue"
                name="Revenue"
                xFormat={(d) => String(Number(d.slice(8)))}
                titleFormat={formatShortDate}
                valueFormat={money}
                label={`Daily revenue for ${formatMonth(month)}`}
                height={220}
              />
            ) : (
              <EmptyState icon={TrendingUp} title="No sales this month yet">
                Your daily revenue chart appears after the first entry.
              </EmptyState>
            )}
          </Card>

          <Card>
            <CardTitle icon={HistoryIcon} action={<Link href="/history" className="text-sm font-semibold text-soup-600 hover:underline">View all</Link>}>
              Recent Sales
            </CardTitle>
            {records.length ? (
              <ul className="divide-y divide-cream-200">
                {records.slice(0, 5).map((r) => (
                  <li key={r.date}>
                    <Link href={`/sales/new?date=${r.date}`} className="flex items-center justify-between gap-3 py-3 hover:bg-cream-50">
                      <div>
                        <p className="font-semibold text-broth-900">{formatDayMonth(r.date)}</p>
                        <p className="flex flex-wrap gap-x-3 text-xs text-broth-700">
                          {r.lines
                            .filter((l) => l.quantity > 0)
                            .map((l) => (
                              <span key={l.productId} className="flex items-center gap-1">
                                <SeriesDot index={colorIndexOf(products, l.productId)} />
                                {l.productName}: {l.quantity}
                              </span>
                            ))}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold tabular-nums text-broth-900">{money(r.totalRevenue)}</p>
                        <p className="text-xs text-broth-700">{r.totalQuantity} soups</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={Soup} title="No sales recorded yet">
                Use Quick Sales Entry to record your first day.
              </EmptyState>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  return <DataGate>{(data) => <Dashboard data={data} />}</DataGate>;
}
