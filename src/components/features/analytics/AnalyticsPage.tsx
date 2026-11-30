"use client";

import { Award, BarChart3, CalendarDays, IndianRupee, PieChart as PieIcon, Soup, TrendingUp, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { ColumnChart, DistributionChart, MultiLineChart, PaymentSplit } from "@/components/features/charts/Charts";
import { DataGate } from "@/components/features/DataGate";
import { colorIndexOf, MonthSelect, monthOptions, productsForDisplay } from "@/components/features/shared";
import type { AppData } from "@/components/providers/DataProvider";
import { useAppData } from "@/components/providers/DataProvider";
import { Card, CardTitle, EmptyState, PageHeader, StatCard } from "@/components/ui/primitives";
import { filterByMonth, groupByMonth, quantityOf, summarize } from "@/lib/calc";
import { daysInMonth, formatDayMonth, formatMonth, formatMonthShort, formatShortDate, monthKeyOf } from "@/lib/dates";

function Analytics({ data }: { data: AppData }) {
  const { today, money } = useAppData();
  const { records, products } = data;
  const [month, setMonth] = useState(monthKeyOf(today));

  const shown = productsForDisplay(products, records);
  const months = monthOptions(records, today);
  const overall = useMemo(() => summarize(records, shown), [records, shown]);

  const scoped = useMemo(() => {
    if (month !== "all") return filterByMonth(records, month);
    return records.slice(0, 31); // last 31 recorded days (records are newest first)
  }, [records, month]);
  const scopedSummary = summarize(scoped, shown);

  const dailyData = useMemo(() => {
    const byDate = new Map(scoped.map((r) => [r.date, r]));
    const dates = month === "all" ? [...byDate.keys()].sort() : daysInMonth(month).filter((d) => d <= today);
    return dates.map((date) => {
      const r = byDate.get(date);
      const row: Record<string, string | number> = { date, revenue: r?.totalRevenue ?? 0 };
      for (const p of shown) row[p.id] = quantityOf(r, p.id);
      return row;
    });
  }, [scoped, month, today, shown]);

  const monthly = useMemo(() => groupByMonth(records), [records]);
  const scopeLabel = month === "all" ? "last 31 sales days" : formatMonth(month);
  const xFormat = month === "all" ? formatDayMonth : (d: string) => String(Number(d.slice(8)));

  const best = overall.bestSeller;

  return (
    <div className="space-y-6">
      <PageHeader title="Analytics" subtitle="How SoupStation is doing, at a glance." />

      <section aria-label="Total sales summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total Soups Sold" value={overall.totalQuantity.toLocaleString("en-IN")} hint="all time" icon={Soup} />
        <StatCard label="Total Revenue" value={money(overall.totalRevenue)} hint="all time" icon={IndianRupee} accent="chili" />
        <StatCard
          label="Best-Selling Product"
          value={<span className="text-lg sm:text-xl">{best ? best.productName : overall.bestSellerTie ? "Tie" : "—"}</span>}
          hint={best ? `${best.quantity} sold` : overall.bestSellerTie ? "products sold equally" : "no sales yet"}
          icon={Award}
          accent="teal"
        />
        <StatCard label="Sales Days" value={overall.days} hint={`avg ${money(overall.averageDailyRevenue)} / day`} icon={CalendarDays} accent="broth" />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cream-200 bg-white px-4 py-3 shadow-card">
        <p className="text-sm text-broth-700">
          Daily charts & distribution for <strong className="text-broth-900">{scopeLabel}</strong>
        </p>
        <MonthSelect id="an-month" value={month} options={months} onChange={setMonth} includeAll />
      </div>

      {scoped.length === 0 ? (
        <Card>
          <EmptyState icon={BarChart3} title={`No sales in ${scopeLabel}`}>
            Pick another month, or add sales to see charts.
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="lg:col-span-2">
            <CardTitle icon={TrendingUp}>Daily Revenue</CardTitle>
            <ColumnChart
              data={dailyData}
              xKey="date"
              yKey="revenue"
              name="Revenue"
              xFormat={xFormat}
              titleFormat={formatShortDate}
              valueFormat={money}
              label={`Daily revenue, ${scopeLabel}`}
            />
            <p className="mt-2 text-xs text-broth-700">
              {scopedSummary.days} sales days · total {money(scopedSummary.totalRevenue)} · average {money(scopedSummary.averageDailyRevenue)} per sales day
            </p>
          </Card>

          <Card>
            <CardTitle icon={BarChart3}>Daily Soup Sales</CardTitle>
            <MultiLineChart
              data={dailyData}
              xKey="date"
              series={shown.map((p) => ({ key: p.id, name: p.name, colorIndex: colorIndexOf(products, p.id) }))}
              xFormat={xFormat}
              titleFormat={formatShortDate}
              label={`Daily quantity per product, ${scopeLabel}`}
            />
          </Card>

          <Card>
            <CardTitle icon={PieIcon}>Product Sales Distribution</CardTitle>
            <DistributionChart
              items={scopedSummary.products.map((p) => ({ name: p.productName, quantity: p.quantity, revenue: p.revenue, colorIndex: colorIndexOf(products, p.productId) }))}
              valueFormat={money}
            />
          </Card>

          <Card className="lg:col-span-2">
            <CardTitle icon={Wallet}>Cash vs Online</CardTitle>
            <PaymentSplit payments={scopedSummary.payments} valueFormat={money} />
          </Card>
        </div>
      )}

      <Card>
        <CardTitle icon={TrendingUp}>Monthly Revenue</CardTitle>
        {monthly.length ? (
          <ColumnChart
            data={monthly.map((m) => ({ month: m.month, revenue: m.revenue }))}
            xKey="month"
            yKey="revenue"
            name="Revenue"
            xFormat={formatMonthShort}
            titleFormat={formatMonth}
            valueFormat={money}
            label="Revenue per month"
          />
        ) : (
          <EmptyState icon={TrendingUp} title="No monthly data yet" />
        )}
      </Card>
    </div>
  );
}

export function AnalyticsPage() {
  return <DataGate>{(data) => <Analytics data={data} />}</DataGate>;
}
