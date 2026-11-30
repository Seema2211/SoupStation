"use client";

import { CalendarRange, IndianRupee, Plus, ReceiptText, Soup, TrendingUp, UtensilsCrossed, Wallet, PlusCircle } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { ColumnChart } from "@/components/features/charts/Charts";
import { DataGate } from "@/components/features/DataGate";
import { DayOrdersList } from "@/components/features/sales/DayOrdersList";
import { OrderForm } from "@/components/features/sales/OrderForm";
import type { AppData } from "@/components/providers/DataProvider";
import { useAppData } from "@/components/providers/DataProvider";
import { Card, CardTitle, EmptyState, StatCard } from "@/components/ui/primitives";
import { SoupBowl } from "@/components/ui/SoupBowl";
import { filterByMonth, quantityOf, summarize } from "@/lib/calc";
import { daysInMonth, formatLongDate, formatMonth, formatShortDate, monthKeyOf } from "@/lib/dates";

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
                Today at {settings.businessName}: <strong>{todayRecord.orderCount} orders</strong>, <strong>{todayRecord.totalQuantity} soups</strong>, <strong>{money(todayRecord.totalRevenue)}</strong>.
              </>
            ) : (
              <>No orders recorded today yet. Add each order as it comes in.</>
            )}
          </p>
          <Link
            href="/sales/new"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-soup-700 shadow-sm transition hover:bg-cream-100"
          >
            <PlusCircle className="size-4" aria-hidden /> Add an order
          </Link>
        </div>
        <div className="absolute -right-2 bottom-0 rounded-full bg-cream-100/95 p-3 sm:right-6 sm:top-1/2 sm:-translate-y-1/2 sm:p-4">
          <SoupBowl className="size-24 sm:size-32" />
        </div>
      </section>

      {/* Summary cards */}
      <section aria-label="Sales summary" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Today’s Total Sales" value={`${todayRecord?.totalQuantity ?? 0}`} hint={`soups · ${todayRecord?.orderCount ?? 0} orders`} icon={Soup} />
        <StatCard
          label="Today’s Revenue"
          value={money(todayRecord?.totalRevenue ?? 0)}
          hint={`Cash ${money(todayRecord?.payments.cash.revenue ?? 0)} · Online ${money(todayRecord?.payments.online.revenue ?? 0)}`}
          icon={IndianRupee}
          accent="chili"
        />
        {headline.map((p, i) => (
          <StatCard
            key={p.id}
            label={`${p.name} Sold`}
            value={quantityOf(todayRecord, p.id)}
            hint={`today · ${money(p.price)} each`}
            icon={UtensilsCrossed}
            accent={i === 0 ? "soup" : "teal"}
          />
        ))}
        <StatCard
          label="Revenue This Month"
          value={money(monthSummary.totalRevenue)}
          hint={`Cash ${money(monthSummary.payments.cash.revenue)} · Online ${money(monthSummary.payments.online.revenue)}`}
          icon={Wallet}
          accent="broth"
        />
        <StatCard label="Soups Sold This Month" value={monthSummary.totalQuantity} hint={`${monthSummary.days} sales day${monthSummary.days === 1 ? "" : "s"}`} icon={CalendarRange} accent="broth" />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardTitle icon={Plus}>Quick Order Entry</CardTitle>
          <OrderForm compact />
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
            <CardTitle icon={ReceiptText} action={<Link href="/history" className="text-sm font-semibold text-soup-600 hover:underline">History</Link>}>
              Today’s Orders
            </CardTitle>
            <DayOrdersList date={today} limit={8} />
          </Card>
        </div>
      </div>
    </div>
  );
}

export function DashboardPage() {
  return <DataGate>{(data) => <Dashboard data={data} />}</DataGate>;
}
