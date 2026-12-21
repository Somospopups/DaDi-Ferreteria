type DateFormatter = ((d: Date) => string) & { format: (d: Date) => string };

function makeDateFormatter(fmt: (d: Date) => string): DateFormatter {
  const fn = ((d: Date) => fmt(d)) as DateFormatter;
  fn.format = fmt;
  return fn;
}

export const intFmt = (n: number): string =>
  Math.round(n).toLocaleString("en-US");

export const shortDateFmt = makeDateFormatter((d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", day: "numeric" })
);

export const weekdayDateFmt = makeDateFormatter((d: Date) =>
  d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
);

export function formatBandRange(
  a: number | Record<string, unknown>,
  b: number | string,
  c?: string
): string | null {
  if (typeof a === "number" && typeof b === "number") {
    return `${intFmt(a)} – ${intFmt(b)}`;
  }
  const point = a as Record<string, unknown>;
  const upper = point[String(b)] as number | undefined;
  const lower = point[String(c)] as number | undefined;
  if (upper == null || lower == null) return null;
  return `${intFmt(lower)} – ${intFmt(upper)}`;
}

export const valueLabelFmt = (n: number): string => intFmt(n);
