---
name: bklit-bar-chart
description: Use when adding or editing Bklit bar charts in this project (sales-by-month, comparisons, ranked/category charts) using the locally installed chart files. Covers the DA-DI admin "Ventas por mes" value-label pattern.
---

# Bklit Bar Chart (project install)

This project uses **local** Bklit bar-chart files (not `@bklitui/ui`). Use them for categorical comparisons in admin dashboards.

## Installed files

- Charts: `src/charts/bar-chart.tsx`, `src/charts/bar.tsx`, `src/charts/bar-x-axis.tsx`, `src/charts/grid.tsx`, `src/charts/tooltip/*` (+ supporting files in `src/charts/`)
- Deps already used by project charts: `d3-shape`, `d3-scale`, `motion`, `clsx`, `tailwind-merge`

Source/refs:
- https://bklit.com/charts/bar-chart#value-labels
- https://bklit.com/docs/components/bar-chart.md

## Import rule

Import from local chart files only:

```tsx
import { BarChart } from "@/charts/bar-chart";
import { Bar } from "@/charts/bar";
import { BarXAxis } from "@/charts/bar-x-axis";
import { Grid } from "@/charts/grid";
import { ChartTooltip } from "@/charts/tooltip";
```

Do **not** import from `@bklitui/ui`.

## Value-label pattern (Ventas por mes)

```tsx
"use client";
import { BarChart } from "@/charts/bar-chart";
import { Bar } from "@/charts/bar";
import { BarXAxis } from "@/charts/bar-x-axis";
import { Grid } from "@/charts/grid";
import { ChartTooltip } from "@/charts/tooltip";

<BarChart data={chartData} xDataKey="month" margin={{ top: 24, right: 12, bottom: 28, left: 12 }}>
  <Grid horizontal />
  <Bar dataKey="total" fill="var(--color-brand)" lineCap={4} showValue valueLabelFormatter={(v) => `$${v}`} />
  <BarXAxis />
  <ChartTooltip rows={(point) => [{ label: "Ventas", value: point.total, color: "var(--color-brand)" }]} />
</BarChart>
```

## DA-DI theme notes

- Use DA-DI tokens: `--color-brand` (green) for primary bars, `--color-navy` for labels/text, `--color-amber` for secondary series.
- Keep labels in Spanish; format money with `es-AR` ARS.
- For money bars, use `valueLabelFormatter` for compact labels and tooltip rows for full values.
- `ChartTooltip` `rows` returns `{ label, value, color }`.

## Gotchas

- Chart components are client-side; wrap in a `"use client"` component when used from server pages.
- `xDataKey` must match the label field in your data.
- `showValue` hides labels that don't fit; use short formatters.
- Import paths are `@/charts/...` in this project (not `@/components/charts/...`).
