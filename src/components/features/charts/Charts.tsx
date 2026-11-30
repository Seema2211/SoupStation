"use client";

import type { ReactElement } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { PAYMENT_COLORS, seriesColor } from "@/components/ui/primitives";
import { PAYMENT_LABELS, PAYMENT_METHODS, type PaymentMethod, type PaymentTotals } from "@/lib/types";

const GRID = "#f3e4d2";
const AXIS_TEXT = { fill: "#5b3a29", fontSize: 11 };
const SURFACE = "#ffffff";

export function compactNumber(n: number): string {
  if (Math.abs(n) >= 100000) return `${Math.round(n / 1000)}K`;
  if (Math.abs(n) >= 10000) return `${(n / 1000).toFixed(0)}K`;
  return new Intl.NumberFormat("en-IN").format(n);
}

interface TipRow {
  name: string;
  value: string;
  color: string;
}

function TooltipBox({ title, rows }: { title: string; rows: TipRow[] }) {
  return (
    <div className="rounded-xl border border-cream-200 bg-white px-3 py-2 text-xs shadow-card">
      <p className="mb-1 font-semibold text-broth-900">{title}</p>
      {rows.map((r) => (
        <p key={r.name} className="flex items-center gap-2 text-broth-800">
          <span className="inline-block size-2.5 rounded-full" style={{ background: r.color }} aria-hidden />
          <span className="flex-1">{r.name}</span>
          <span className="font-semibold tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

function makeTooltip(titleFor: (label: string) => string, valueFor: (v: number, key: string) => string) {
  function ChartTooltip({ active, payload, label }: TooltipContentProps) {
    if (!active || !payload?.length) return null;
    return (
      <TooltipBox
        title={titleFor(String(label))}
        rows={payload.map((p) => ({
          name: String(p.name),
          value: valueFor(Number(p.value), String(p.dataKey)),
          color: String(p.color ?? p.payload?.fill ?? "#999"),
        }))}
      />
    );
  }
  return ChartTooltip;
}

export function ChartFrame({ children, height = 260, label }: { children: ReactElement; height?: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}

/** Single-series columns (revenue per day / per month). */
export function ColumnChart({
  data,
  xKey,
  yKey,
  name,
  xFormat,
  titleFormat,
  valueFormat,
  label,
  color = seriesColor(0),
  height,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  yKey: string;
  name: string;
  xFormat: (v: string) => string;
  titleFormat: (v: string) => string;
  valueFormat: (v: number) => string;
  label: string;
  color?: string;
  height?: number;
}) {
  return (
    <ChartFrame label={label} height={height}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: -8, bottom: 0 }} barCategoryGap="20%">
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} tickFormatter={xFormat} tick={AXIS_TEXT} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={12} />
        <YAxis tickFormatter={compactNumber} tick={AXIS_TEXT} tickLine={false} axisLine={false} width={52} allowDecimals={false} />
        <Tooltip cursor={{ fill: "#fff4ec" }} content={makeTooltip(titleFormat, (v) => valueFormat(v))} />
        <Bar dataKey={yKey} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ChartFrame>
  );
}

/** Multi-series lines (product quantities per day). */
export function MultiLineChart({
  data,
  xKey,
  series,
  xFormat,
  titleFormat,
  label,
  height,
}: {
  data: Record<string, string | number>[];
  xKey: string;
  series: { key: string; name: string; colorIndex: number }[];
  xFormat: (v: string) => string;
  titleFormat: (v: string) => string;
  label: string;
  height?: number;
}) {
  return (
    <ChartFrame label={label} height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey={xKey} tickFormatter={xFormat} tick={AXIS_TEXT} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={12} />
        <YAxis tick={AXIS_TEXT} tickLine={false} axisLine={false} width={52} allowDecimals={false} tickFormatter={compactNumber} />
        <Tooltip cursor={{ stroke: "#c9b3a0", strokeWidth: 1 }} content={makeTooltip(titleFormat, (v) => `${v} sold`)} />
        <Legend iconType="circle" iconSize={10} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} formatter={(value) => <span className="text-broth-800">{value}</span>} />
        {series.map((s) => (
          <Line
            key={s.key}
            type="monotone"
            dataKey={s.key}
            name={s.name}
            stroke={seriesColor(s.colorIndex)}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            dot={data.length <= 16 ? { r: 4, strokeWidth: 2, stroke: SURFACE, fill: seriesColor(s.colorIndex) } : false}
            activeDot={{ r: 6, strokeWidth: 2, stroke: SURFACE }}
          />
        ))}
      </LineChart>
    </ChartFrame>
  );
}

/** Share of soups sold per product, with a legend table (so identity is never colour-only). */
export function DistributionChart({
  items,
  valueFormat,
}: {
  items: { name: string; quantity: number; revenue: number; colorIndex: number }[];
  valueFormat: (n: number) => string;
}) {
  const total = items.reduce((a, i) => a + i.quantity, 0);
  const data = items.filter((i) => i.quantity > 0);
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
      <div role="img" aria-label="Product sales distribution donut chart" className="mx-auto size-44">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="quantity" nameKey="name" innerRadius="58%" outerRadius="100%" paddingAngle={data.length > 1 ? 2 : 0} stroke={SURFACE} strokeWidth={2} isAnimationActive>
              {data.map((d) => (
                <Cell key={d.name} fill={seriesColor(d.colorIndex)} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={String(payload[0].name)}
                    rows={[
                      {
                        name: "Share",
                        value: `${total ? ((Number(payload[0].value) / total) * 100).toFixed(1) : 0}%`,
                        color: String(payload[0].payload?.fill ?? "#999"),
                      },
                    ]}
                  />
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-2">
        {items.map((i) => {
          const pct = total ? (i.quantity / total) * 100 : 0;
          return (
            <li key={i.name} className="rounded-xl bg-cream-50 p-3">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-2 font-medium text-broth-900">
                  <span className="inline-block size-2.5 rounded-full" style={{ background: seriesColor(i.colorIndex) }} aria-hidden />
                  {i.name}
                </span>
                <span className="font-bold tabular-nums text-broth-900">{pct.toFixed(1)}%</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream-200">
                <div className="h-full rounded-full" style={{ width: `${pct}%`, background: seriesColor(i.colorIndex) }} />
              </div>
              <p className="mt-1 text-xs text-broth-700 tabular-nums">
                {i.quantity} soups · {valueFormat(i.revenue)}
              </p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Share of revenue by payment method, as labelled bars (identity never colour-only). */
export function PaymentSplit({ payments, valueFormat }: { payments: Record<PaymentMethod, PaymentTotals>; valueFormat: (n: number) => string }) {
  const total = PAYMENT_METHODS.reduce((a, m) => a + payments[m].revenue, 0);
  const rows = PAYMENT_METHODS.filter((m) => m !== "unrecorded" || payments[m].orders > 0);
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {rows.map((m) => {
        const pct = total ? (payments[m].revenue / total) * 100 : 0;
        return (
          <li key={m} className="rounded-xl bg-cream-50 p-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="flex items-center gap-2 font-medium text-broth-900">
                <span className="inline-block size-2.5 rounded-full" style={{ background: PAYMENT_COLORS[m] }} aria-hidden />
                {PAYMENT_LABELS[m]}
              </span>
              <span className="font-bold tabular-nums text-broth-900">{pct.toFixed(1)}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-cream-200">
              <div className="h-full rounded-full" style={{ width: `${pct}%`, background: PAYMENT_COLORS[m] }} />
            </div>
            <p className="mt-1 text-xs tabular-nums text-broth-700">
              {valueFormat(payments[m].revenue)} · {payments[m].orders} order{payments[m].orders === 1 ? "" : "s"}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
