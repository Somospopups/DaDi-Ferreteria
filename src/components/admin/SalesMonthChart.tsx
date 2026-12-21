"use client";

import { BarChart } from "@/charts/bar-chart";
import { Bar } from "@/charts/bar";
import { BarXAxis } from "@/charts/bar-x-axis";
import { Grid } from "@/charts/grid";
import { ChartTooltip } from "@/charts/tooltip";

export type SalesMonthPoint = { month: string; total: number; orders: number };

const MONTH_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function monthLabel(ym: string) {
  const mi = Number(ym.slice(5, 7)) - 1;
  return MONTH_SHORT[mi] ?? ym;
}

function compactARS(n: number) {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toLocaleString("es-AR", { maximumFractionDigits: 1 })} M`;
  if (abs >= 1_000) return `$${Math.round(n / 1_000).toLocaleString("es-AR")} k`;
  return `$${n.toLocaleString("es-AR")}`;
}

function fullARS(n: number) {
  return n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
}

export default function SalesMonthChart({ data }: { data: SalesMonthPoint[] }) {
  const chartData = data.map((m) => ({
    month: monthLabel(m.month),
    total: m.total,
    orders: m.orders,
  }));

  return (
    <BarChart data={chartData} xDataKey="month" margin={{ top: 24, right: 12, bottom: 28, left: 12 }}>
      <Grid horizontal />
      <Bar
        dataKey="total"
        fill="var(--color-yellow)"
        lineCap={4}
        showValue
        valueLabelFormatter={(v) => compactARS(v)}
        valueLabelColor="var(--color-navy)"
        valueLabelPosition="top"
      />
      <BarXAxis />
      <ChartTooltip
        rows={(point) => [
          {
            label: "Ventas",
            value: fullARS(Number(point.total ?? 0)),
            color: "var(--color-yellow-dark, #d4ae00)",
          },
          {
            label: "Pedidos",
            value: Number(point.orders ?? 0).toLocaleString("es-AR"),
            color: "var(--color-brand)",
          },
        ]}
      />
    </BarChart>
  );
}
