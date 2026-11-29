import Link from "next/link";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./ui";

/**
 * Hire's page building blocks, in AntBox Pit's style: quiet sections over rows that sit on the page,
 * two-line rows (what it is, then why it matters), and dense number tables where only exceptions are coloured.
 */

export type Tone = "bad" | "warn" | "brand" | "ok" | "neutral";

const DOT: Record<Tone, string> = { bad: "bg-bad-dot", warn: "bg-warn-dot", brand: "bg-brand", ok: "bg-ok-dot", neutral: "bg-line-strong" };
const TEXT: Record<Tone, string> = { bad: "text-bad", warn: "text-warn", brand: "text-brand", ok: "text-ok", neutral: "text-muted" };

export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-[7px] w-[7px] shrink-0 rounded-full", DOT[tone], className)} />;
}

/** The risky part of a "why" line. */
export function Flag({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={cn(TEXT[tone], tone !== "neutral" && "font-medium")}>{children}</span>;
}

/** A titled section: small semibold title, muted count, optional dot, action link on the right. No box by default. */
export function Panel({
  title,
  description,
  action,
  count,
  tone,
  card = false,
  pane = false,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  count?: number;
  tone?: Tone;
  card?: boolean;
  /** A frosted pane (Pit's Home sections): rows sit inside it. */
  pane?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const head = (
    <div className={cn("flex items-end justify-between gap-4", card ? "border-b border-line px-5 py-3.5" : "px-4 pb-2 md:px-5")}>
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-[13.5px] font-semibold text-ink">
          {tone ? <Dot tone={tone} /> : null}
          {title}
          {count !== undefined ? <span className="font-sans text-[13px] font-normal text-muted tabular-nums">{count}</span> : null}
        </h2>
        {description ? <p className="mt-0.5 text-[12.5px] text-muted">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0 text-[12.5px]">{action}</div> : null}
    </div>
  );
  if (pane)
    return (
      <section className={cn("pane overflow-hidden px-0 pt-4 pb-2", className)}>
        {head}
        {children}
      </section>
    );
  return card ? (
    <section className={cn("overflow-hidden rounded-[14px] border border-line bg-surface", className)}>
      {head}
      {children}
    </section>
  ) : (
    <section className={cn("-mx-4 md:-mx-5", className)}>
      {head}
      {children}
    </section>
  );
}

export function TextLink({ href, children, external }: { href: string; children: ReactNode; external?: boolean }) {
  const cls = "text-[12.5px] whitespace-nowrap text-brand hover:underline";
  return external ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

/** A calm sentence, a small icon, and the one next action. */
export function Empty({ children, icon, action }: { children: ReactNode; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-8 text-center">
      {icon ? <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-full bg-surface-2 text-muted">{icon}</div> : null}
      <p className="text-[13px] text-muted">{children}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={className}>{children}</ul>;
}

/**
 * One thing: title on top, a muted "why" line under it, meta on the right, extra actions on hover.
 * Hairline dividers are inset 20px and fade on hover.
 */
export function Row({
  title,
  why,
  href,
  external,
  lead,
  meta,
  hover,
  trailing,
  muted,
}: {
  title: ReactNode;
  why?: ReactNode;
  href?: string;
  external?: boolean;
  lead?: ReactNode;
  meta?: ReactNode;
  /** Shown only on hover (desktop). */
  hover?: ReactNode;
  trailing?: ReactNode;
  muted?: boolean;
}) {
  const text = (
    <>
      <span className={cn("block truncate text-[15px] leading-snug font-medium text-ink", muted && "text-muted")}>{title}</span>
      {why ? <span className="mt-0.5 block truncate text-[13px] text-muted">{why}</span> : null}
    </>
  );
  return (
    <li className="group relative flex items-center gap-3.5 rounded-[12px] px-4 py-3.5 transition-colors hover:bg-surface-2/70 md:px-5 [&+li]:before:absolute [&+li]:before:inset-x-4 [&+li]:before:top-0 [&+li]:before:h-px [&+li]:before:bg-line md:[&+li]:before:inset-x-5 hover:before:opacity-0 [&:hover+li]:before:opacity-0">
      {lead}
      {href ? (
        external ? (
          <a href={href} target="_blank" rel="noreferrer" className="min-w-0 flex-1">
            {text}
          </a>
        ) : (
          <Link href={href} className="min-w-0 flex-1">
            {text}
          </Link>
        )
      ) : (
        <span className="min-w-0 flex-1">{text}</span>
      )}
      {hover ? <span className="hidden shrink-0 items-center gap-1 md:group-hover:inline-flex">{hover}</span> : null}
      {meta ? <span className="shrink-0 text-[12.5px] whitespace-nowrap text-ink-2 tabular-nums">{meta}</span> : null}
      {trailing}
    </li>
  );
}

/** Right-hand meta coloured by tone. */
export function Meta({ tone, children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cn("text-[12.5px] whitespace-nowrap tabular-nums", tone ? cn(TEXT[tone], "font-medium") : "text-ink-2")}>{children}</span>;
}

/** Dense number table: sticky header, hairline rows, right-aligned tabular numbers. Scrolls sideways on phones only. */
export function DataTable({ children, minWidth = 720, className }: { children: ReactNode; minWidth?: number; className?: string }) {
  return (
    <div className={cn("mx-0 max-h-[70vh] overflow-auto rounded-[14px] border border-line bg-surface", className)}>
      <table className="w-full border-collapse text-[13px]" style={{ minWidth }}>
        {children}
      </table>
    </div>
  );
}

export const th = "sticky top-0 z-[1] border-b border-line bg-surface px-3.5 py-2.5 text-right text-[11.5px] font-medium whitespace-nowrap text-muted first:pl-5 first:text-left last:pr-5";
export const td = "border-b border-line px-3.5 py-2.5 text-right text-ink-2 tabular-nums first:pl-5 first:text-left first:text-ink last:pr-5 [tr:last-child_&]:border-b-0";
/** A number cell: only exceptions are coloured, zeros fade. */
export function Num({ value, tone, format = (n: number) => String(n) }: { value: number | null | undefined; tone?: Tone; format?: (n: number) => string }) {
  if (value === null || value === undefined) return <td className={cn(td, "text-line-strong")}>-</td>;
  return <td className={cn(td, value === 0 ? "text-line-strong" : tone ? cn(TEXT[tone], "font-semibold") : undefined)}>{format(value)}</td>;
}

/** The one green line a section shows when it's clear, instead of an empty box. */
export function AllClear({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 px-1 text-[13.5px] text-ok">
      <Check size={15} aria-hidden />
      {children}
    </p>
  );
}
