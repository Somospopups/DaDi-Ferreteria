---
name: bklit-sparkline
description: Use when adding or editing sparklines/KPI trend charts in this project with the locally installed Bklit chart files (AreaSparkline/LineSparkline/BarSparkline + useSparklineHover). Covers the DA-DI admin dashboard KPI card pattern.
---

# Bklit Sparkline (project install)

This project uses **local** Bklit sparkline chart files (not `@bklitui/ui`). Use them for small trend charts in admin KPI cards, tables, and dense dashboards.

## Installed files

- Charts: `src/charts/sparkline.tsx` (+ `sparkline-geometry.ts` and supporting chart files in `src/charts/`)
- Utility: `src/lib/utils.ts` (`cn`)
- Deps: `d3-shape`, `motion`, `clsx`, `tailwind-merge` (+ `@types/d3-shape` dev)

Source/refs:
- https://bklit.com/charts/sparkline#kpi-cards
- https://bklit.com/docs/components/sparkline.md

## Import rule

Import from local chart files only:

```tsx
import { AreaSparkline, LineSparkline, BarSparkline, useSparklineHover } from "@/charts/sparkline";
```

Do **not** import from `@bklitui/ui`.

## KPI card pattern (admin dashboard)

Use `useSparklineHover` so the big value reflects the hovered point; fall back to the latest datum.

```tsx
"use client";
import { AreaSparkline, useSparklineHover } from "@/charts/sparkline";

type Point = { label: string; value: number };

function KpiCard({ label, data }: { label: string; data: Point[] }) {
  const hover = useSparklineHover<Point>();
  const shown = hover.datum ?? data.at(-1);
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-2 text-2xl font-extrabold text-gray-900 tabular-nums">{shown?.value ?? 0}</p>
      <div className="mt-3">
        <AreaSparkline
          data={data}
          dataKey="value"
          height={44}
          color="var(--color-brand)"
          fill="gradient"
          {...hover.sparklineProps}
        />
      </div>
    </div>
  );
}
```

## DA-DI theme notes

- Prefer theme tokens/CSS vars: `--color-brand` (green), `--color-navy`, `--color-amber`, `--color-yellow`, `--color-danger`.
- Cards: `rounded-2xl border border-gray-100 bg-white shadow-sm` (matches admin UI).
- Keep labels/values in Spanish and use existing formatters (`fmtARS`, `toLocaleString("es-AR")`).
- `AreaSparkline` for volume/value trends; `LineSparkline` for neutral trends; `BarSparkline` for discrete counts.
- Default height 32; KPI cards usually `40-48`.

## Gotchas

- `useSparklineHover` is a client hook; components using it must be `"use client"`.
- Pass `dataKey` matching your numeric field.
- If data can be empty, render a safe fallback (no chart / `--` value).
- Keep chart files local; when updating from bklit, preserve `@/lib/utils` and local import paths.
