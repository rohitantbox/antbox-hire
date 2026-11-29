import Link from "next/link";
import { Children, cloneElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { Badge, cn, type Tone } from "./ui";

export function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full border-collapse text-[13.5px]", className)} {...props} />
    </div>
  );
}
export function Th({ className, right, ...props }: ComponentProps<"th"> & { right?: boolean }) {
  return <th className={cn("border-b border-line px-4 py-2.5 text-left text-[12px] font-medium whitespace-nowrap text-muted first:pl-5 last:pr-5", right && "text-right", className)} {...props} />;
}
export function Td({ className, right, ...props }: ComponentProps<"td"> & { right?: boolean }) {
  return <td className={cn("border-b border-line px-4 py-2.5 align-middle first:pl-5 last:pr-5 group-last:border-b-0", right && "text-right tabular-nums", className)} {...props} />;
}
export function Tr({ href, className, children }: { href?: string; className?: string; children: ReactNode }) {
  return <tr className={cn("group", href && "cursor-pointer hover:bg-surface-2/60", className)}>{href ? wrapCells(children, href) : children}</tr>;
}
/** Make every cell of a row a link without nesting <a> in <tr>. */
function wrapCells(children: ReactNode, href: string) {
  return Children.map(children, (c) => {
    if (!isValidElement(c)) return c;
    const el = c as ReactElement<{ children?: ReactNode }>;
    return cloneElement(el, {}, <Link href={href} className="-my-2.5 block py-2.5">{el.props.children}</Link>);
  });
}

/** Horizontal bars for counts: "where the people are". */
export function BarList({ rows, empty, suffix }: { rows: { label: ReactNode; value: number; href?: string; note?: ReactNode }[]; empty: string; suffix?: string }) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  if (!rows.length) return <p className="px-5 py-6 text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="space-y-2.5 px-5 py-4">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="min-w-0 truncate text-ink-2">{r.href ? <Link href={r.href} className="hover:text-ink hover:underline">{r.label}</Link> : r.label}</span>
            <span className="shrink-0 tabular-nums">
              {r.value}
              {suffix ? <span className="text-muted"> {suffix}</span> : null}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-brand/80" style={{ width: `${(Math.abs(r.value) / max) * 100}%` }} />
          </div>
          {r.note ? <p className="mt-0.5 text-[11.5px] text-muted">{r.note}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/** Red/Yellow/Green from a 1-10 score. */
export function RygBadge({ score, green = 8, yellow = 5 }: { score: number | null; green?: number; yellow?: number }) {
  if (score === null || Number.isNaN(score)) return <span className="text-muted">-</span>;
  const tone: Tone = score >= green ? "ok" : score >= yellow ? "warn" : "bad";
  return (
    <Badge tone={tone} dot>
      {score >= green ? "Green" : score >= yellow ? "Yellow" : "Red"} · {score.toFixed(1)}
    </Badge>
  );
}

export function Pct({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted">-</span>;
  return <span className="tabular-nums">{Math.round(value * 100)}%</span>;
}

/** "Days late" or "early" shown the same way everywhere. */
export function Lateness({ days }: { days: number | null }) {
  if (days === null) return <span className="text-muted">-</span>;
  if (days > 0) return <Badge tone="bad">{days} {days === 1 ? "day" : "days"} late</Badge>;
  return <span className="text-[12.5px] text-ok">{days === 0 ? "On time" : `${-days} early`}</span>;
}
