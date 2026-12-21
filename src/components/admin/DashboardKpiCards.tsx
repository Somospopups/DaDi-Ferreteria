"use client";

import { DollarSign, ShoppingCart, Package, Users, TrendingUp, type LucideIcon } from "lucide-react";
import { AreaSparkline, useSparklineHover } from "@/charts/sparkline";

export type KpiPoint = { label: string; value: number };
export type KpiIcon = "dollar" | "cart" | "package" | "users" | "trend";

const ICONS: Record<KpiIcon, LucideIcon> = {
  dollar: DollarSign,
  cart: ShoppingCart,
  package: Package,
  users: Users,
  trend: TrendingUp,
};

export type KpiCardDef = {
  key: string;
  label: string;
  value: string;
  sub: string;
  icon: KpiIcon;
  color: string;
  series?: KpiPoint[];
  seriesColor?: string;
  format?: "ars" | "number";
  /** When true, hovering the sparkline replaces the headline with the hovered value (default: true). */
  hoverValue?: boolean;
};

function formatValue(value: number, format?: "ars" | "number") {
  if (format === "ars") {
    return value.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  }
  return value.toLocaleString("es-AR");
}

function KpiCard({ def }: { def: KpiCardDef }) {
  const hover = useSparklineHover<KpiPoint>();
  const series = def.series ?? [];
  const hasSeries = series.length > 1;
  const active = hasSeries && hover.datum ? hover.datum : undefined;
  const hoverValue = def.hoverValue !== false;
  const displayValue = hoverValue && active && def.format ? formatValue(active.value, def.format) : def.value;
  const displaySub = active?.label
    ? hoverValue
      ? `${def.sub} · ${active.label}`
      : `${active.label} · ${formatValue(active.value, def.format)}`
    : def.sub;

  return (
    <div className="card overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">{def.label}</p>
          <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-gray-900 tabular-nums">
            {displayValue}
          </p>
          <p className="mt-0.5 truncate text-xs text-gray-500">{displaySub}</p>
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${def.color}`}>
          {(() => {
            const Icon = ICONS[def.icon];
            return <Icon className="h-5 w-5" />;
          })()}
        </span>
      </div>

      {hasSeries ? (
        <div className="mt-4 -mb-1">
          <AreaSparkline
            data={series}
            dataKey="value"
            height={44}
            color={def.seriesColor ?? "var(--color-brand)"}
            fill="gradient"
            {...hover.sparklineProps}
          />
        </div>
      ) : null}
    </div>
  );
}

export default function DashboardKpiCards({ cards }: { cards: KpiCardDef[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((c) => (
        <KpiCard key={c.key} def={c} />
      ))}
    </div>
  );
}
