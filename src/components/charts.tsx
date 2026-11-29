import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./ui";

/**
 * Chart colors. Categorical = the reference palette's slots 1-4 in fixed order (validated: CVD and normal-vision
 * separation pass; two slots sit under 3:1 on the light surface, so every value is also printed as text).
 * Coverage is one blue ramp from most to least certain, then texture for "nobody yet". Health uses status colors,
 * always with a text label beside them.
 */
export const CATEGORICAL = ["bg-[#2a78d6] dark:bg-[#3987e5]", "bg-[#eb6834] dark:bg-[#d95926]", "bg-[#1baf7a] dark:bg-[#199e70]", "bg-[#eda100] dark:bg-[#c98500]"];
export const RAMP = ["bg-[#184f95] dark:bg-[#6da7ec]", "bg-[#2a78d6] dark:bg-[#3987e5]", "bg-[#6da7ec] dark:bg-[#256abf]", "bg-[#b7d3f6] dark:bg-[#184f95]"];
export const STATUS = { good: "bg-[#0ca30c]", warning: "bg-[#fab219]", critical: "bg-[#d03b3b]", none: "bg-line-strong" } as const;

export type Series = { key: string; label: string; cls: string };
export type BarRow = { label: ReactNode; sub?: ReactNode; href?: string; values: Record<string, number>; total?: number; right?: ReactNode };

export function Legend({ series, values, format = (n) => String(n) }: { series: Series[]; values?: Record<string, number>; format?: (n: number) => string }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2">
      {series.map((s) => (
        <span key={s.key} className="flex items-center gap-1.5">
          <span className={cn("h-2.5 w-2.5 rounded-[3px]", s.cls)} />
          {s.label}
          {values ? <b className="tabular-nums">{format(values[s.key] ?? 0)}</b> : null}
        </span>
      ))}
    </div>
  );
}

/** One horizontal stacked bar per row, on a shared scale, with the total printed at the end. */
export function StackedBars({ rows, series, format = (n) => String(n), empty = "Nothing to show." }: { rows: BarRow[]; series: Series[]; format?: (n: number) => string; empty?: string }) {
  const totals = rows.map((r) => r.total ?? series.reduce((n, s) => n + (r.values[s.key] ?? 0), 0));
  const max = Math.max(1, ...totals);
  if (!rows.length) return <p className="py-6 text-center text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r, i) => {
        const tip = series
          .filter((s) => r.values[s.key])
          .map((s) => `${s.label}: ${format(r.values[s.key])}`)
          .join(" · ");
        const label = (
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium">{r.label}</span>
            {r.sub ? <span className="block truncate text-[11px] text-muted">{r.sub}</span> : null}
          </span>
        );
        return (
          <li key={i} className="grid grid-cols-[120px_1fr_auto] items-center gap-3" title={tip}>
            {r.href ? (
              <Link href={r.href} className="min-w-0 hover:text-brand">
                {label}
              </Link>
            ) : (
              label
            )}
            <span className="flex h-3.5 gap-[2px]" style={{ width: `${Math.max(totals[i] ? 3 : 0, (totals[i] / max) * 100)}%` }}>
              {series.map((s) =>
                r.values[s.key] ? <span key={s.key} className={cn("h-full first:rounded-l-[4px] last:rounded-r-[4px]", s.cls)} style={{ flexGrow: r.values[s.key], flexBasis: 0 }} title={`${s.label}: ${format(r.values[s.key])}`} /> : null,
              )}
            </span>
            <span className="text-right text-[12.5px] font-semibold tabular-nums">{r.right ?? format(totals[i])}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Big number with a label: the dashboard's headline tiles. */
export function Kpi({ label, value, sub, tone, children, href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "warn" | "bad" | "ok"; children?: ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-[12.5px] font-medium text-muted">{label}</p>
      <p className={cn("mt-1.5 font-display text-[28px] leading-none font-semibold tabular-nums", tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : tone === "ok" ? "text-ok" : "text-ink")}>{value}</p>
      {sub ? <p className="mt-1.5 text-[12px] leading-snug text-muted">{sub}</p> : null}
      {children ? <div className="mt-auto pt-3">{children}</div> : null}
    </>
  );
  const cls = "flex h-full flex-col rounded-[14px] border border-line bg-surface p-4";
  return href ? (
    <Link href={href} className={cn(cls, "hover:border-line-strong")}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A single stacked bar for a tile (e.g. Green / Yellow / Red). */
export function MiniStack({ series, values }: { series: Series[]; values: Record<string, number> }) {
  const total = Math.max(1, series.reduce((n, s) => n + (values[s.key] ?? 0), 0));
  return (
    <span className="flex h-2 gap-[2px]">
      {series.map((s) => (values[s.key] ? <span key={s.key} className={cn("h-full first:rounded-l-[4px] last:rounded-r-[4px]", s.cls)} style={{ width: `${((values[s.key] ?? 0) / total) * 100}%` }} /> : null))}
    </span>
  );
}

/** A stacked bar inside a table cell, scaled to a shared max so rows compare. Every value is in the tooltip and the total is printed. */
export function CellBar({ series, values, max, total }: { series: Series[]; values: Record<string, number>; max: number; total?: number }) {
  const sum = total ?? series.reduce((n, s) => n + (values[s.key] ?? 0), 0);
  const tip = series.filter((s) => values[s.key]).map((s) => `${s.label}: ${values[s.key]}`).join(" · ");
  return (
    <span className="flex items-center gap-2" title={tip}>
      <span className="flex h-3 flex-1 items-center">
        <span className="flex h-full gap-[2px]" style={{ width: `${sum ? Math.max(6, (sum / Math.max(1, max)) * 100) : 0}%` }}>
          {series.map((s) => (values[s.key] ? <span key={s.key} className={cn("h-full first:rounded-l-[4px] last:rounded-r-[4px]", s.cls)} style={{ flexGrow: values[s.key], flexBasis: 0 }} /> : null))}
        </span>
      </span>
      <span className="w-6 shrink-0 text-right text-[12.5px] font-semibold tabular-nums">{sum || "-"}</span>
    </span>
  );
}
