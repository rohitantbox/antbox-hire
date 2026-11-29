import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ── Buttons ─────────────────────────────────────────────────────────────

type ButtonVariant = "primary" | "strong" | "secondary" | "ghost" | "danger";
type ButtonSize = "sm" | "md";

const buttonVariants: Record<ButtonVariant, string> = {
  primary: "bg-brand text-on-brand shadow-sm hover:bg-brand-strong dark:hover:bg-brand/90 border border-transparent",
  strong: "bg-strong text-on-strong shadow-sm hover:opacity-90 border border-transparent",
  secondary: "bg-surface text-ink border border-line shadow-sm hover:bg-surface-2 hover:border-line-strong",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink border border-transparent",
  danger: "bg-bad-dot text-white hover:opacity-90 border border-transparent",
};
const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-[9px]",
  md: "h-9 px-3.5 text-[13.5px] gap-2 rounded-[10px]",
};

export function buttonClass(variant: ButtonVariant = "primary", className?: string, size: ButtonSize = "md") {
  return cn(
    "inline-flex shrink-0 items-center justify-center font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-150 select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
    buttonSizes[size],
    buttonVariants[variant],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button className={buttonClass(variant, className, size)} {...props} />;
}

// ── Form controls ───────────────────────────────────────────────────────

const control =
  "w-full rounded-[10px] border border-line-strong bg-surface px-3 text-[13.5px] text-ink shadow-sm placeholder:text-muted transition-colors hover:border-muted/50 focus:border-brand focus:ring-3 focus:ring-[var(--brand-ring)] focus:outline-none disabled:bg-surface-2 disabled:text-muted aria-[invalid=true]:border-bad-dot";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "h-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-20 py-2", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return (
    <select
      className={cn(
        control,
        "h-9 appearance-none bg-[length:16px] bg-[right_8px_center] bg-no-repeat pr-8",
        "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%2371717a' stroke-width='1.5'%3E%3Cpath d='M5 6.5l3 3 3-3'/%3E%3C/svg%3E\")]",
        className,
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("text-[12px] font-medium text-ink-2", className)} {...props} />;
}

// ── Surfaces ────────────────────────────────────────────────────────────

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-[14px] border border-line bg-surface", className)} {...props} />;
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 border-b border-line px-5 py-3.5", className)}>
      <div className="min-w-0">
        <h2 className="text-[14px] font-semibold text-ink">{title}</h2>
        {description ? <p className="mt-0.5 text-[12.5px] text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function SectionLabel({ className, ...props }: ComponentProps<"p">) {
  return <p className={cn("text-[12px] font-medium text-muted", className)} {...props} />;
}

// ── Badges & status ─────────────────────────────────────────────────────

export type Tone = "neutral" | "brand" | "ok" | "warn" | "bad";

const dotTone: Record<Tone, string> = {
  neutral: "bg-muted/60",
  brand: "bg-info-dot",
  ok: "bg-ok-dot",
  warn: "bg-warn-dot",
  bad: "bg-bad-dot",
};

/** A quiet bordered tag, optionally with a status dot (Linear-style). */
export function Badge({ tone = "neutral", dot = false, className, children, ...props }: ComponentProps<"span"> & { tone?: Tone; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 text-[12px] font-medium whitespace-nowrap text-ink-2",
        tone === "brand" && !dot && "border-transparent bg-brand-soft text-brand-strong",
        tone === "warn" && !dot && "border-transparent bg-warn-soft text-warn",
        tone === "bad" && !dot && "border-transparent bg-bad-soft text-bad",
        tone === "ok" && !dot && "border-transparent bg-ok-soft text-ok",
        className,
      )}
      {...props}
    >
      {dot ? <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", dotTone[tone])} /> : null}
      {children}
    </span>
  );
}

export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-line-strong bg-surface-2 px-1 font-sans text-[10.5px] font-medium text-muted",
        className,
      )}
      {...props}
    />
  );
}

// ── Avatar ──────────────────────────────────────────────────────────────

const AVATAR_HUES = [282, 262, 300, 330, 200, 168, 24, 220, 248, 12];

export function hueFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_HUES[h % AVATAR_HUES.length]!;
}

export function Avatar({ name, src, size = 28, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />;
  }
  const hue = hueFor(name);
  return (
    <span
      aria-hidden
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold", className)}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(9, size * 0.38),
        background: `oklch(0.93 0.045 ${hue})`,
        color: `oklch(0.42 0.12 ${hue})`,
      }}
    >
      {initials || "?"}
    </span>
  );
}

// ── Page chrome ─────────────────────────────────────────────────────────

export type Crumb = { label: string; href?: string };

export function PageHeader({
  title,
  description,
  actions,
  crumbs,
  eyebrow,
  tabs,
}: {
  /** Kept for older call sites; the minimal header shows no icon. */
  icon?: ReactNode;
  title: ReactNode;
  /** One plain sentence on what needs attention, with the key number in bold or red. */
  description?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
  /** A small line above the title: the date, or where you are. */
  eyebrow?: ReactNode;
  tabs?: ReactNode;
}) {
  return (
    <div className="mb-8">
      {crumbs?.length ? (
        <nav aria-label="Breadcrumb" className="mb-1 flex items-center gap-1.5 text-[13px] text-muted">
          {crumbs.map((c, i) => (
            <span key={i} className="flex min-w-0 items-center gap-1.5">
              {c.href ? (
                <Link href={c.href} className="hover:text-ink">
                  {c.label}
                </Link>
              ) : (
                <span className="truncate">{c.label}</span>
              )}
              {i < crumbs.length - 1 ? <span aria-hidden className="text-line-strong">/</span> : null}
            </span>
          ))}
        </nav>
      ) : eyebrow ? (
        <p className="mb-1 text-[13px] text-muted">{eyebrow}</p>
      ) : null}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.025em] text-ink md:text-[28px]">{title}</h1>
          {description ? <div className="mt-2 max-w-[680px] text-[14.5px] leading-relaxed text-ink-2">{description}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {tabs ? <div className="mt-6">{tabs}</div> : null}
    </div>
  );
}

/**
 * One number with its label: the same tile everywhere (leave balances, attendance, dashboards).
 * `tone` colours the value when it needs attention; `dot` is the class of a small colour key before the label.
 */
export function Stat({
  label,
  value,
  unit,
  note,
  tone,
  dot,
  href,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  note?: ReactNode;
  tone?: "ok" | "warn" | "bad";
  dot?: string;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-[12.5px] text-muted">
        {dot ? <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", dot)} /> : null}
        <span className="truncate">{label}</span>
      </p>
      <p className={cn("mt-1.5 font-display text-[24px] leading-none font-semibold tabular-nums", tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : tone === "ok" ? "text-ok" : "text-ink")}>
        {value}
        {unit ? <span className="ml-1 font-sans text-[12.5px] font-normal text-muted">{unit}</span> : null}
      </p>
      {note ? <p className="mt-1.5 truncate text-[12px] text-muted">{note}</p> : null}
    </>
  );
  const cls = cn("block min-w-0 rounded-[14px] border border-line bg-surface p-4", href && "lift", className);
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function EmptyState({ title, children, icon }: { title: string; children?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      {icon ? <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">{icon}</div> : null}
      <p className="font-display text-[14px] font-semibold text-ink">{title}</p>
      {children ? <div className="mt-1 text-[13px] text-muted">{children}</div> : null}
    </div>
  );
}

/** Label/value row for side "properties" panels. */
export function Property({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[104px_1fr] items-center gap-3 py-1.5">
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="min-w-0 truncate text-[13px] text-ink">{children}</dd>
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-3", className)} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
    </div>
  );
}

export type ChipTone = "brand" | "blue" | "amber" | "green" | "rose";

const CHIP: Record<ChipTone, string> = {
  brand: "bg-brand-soft text-brand",
  blue: "bg-[oklch(0.95_0.03_250)] text-[oklch(0.5_0.14_255)] dark:bg-[oklch(0.3_0.05_255)] dark:text-[oklch(0.8_0.1_255)]",
  amber: "bg-warn-soft text-warn",
  green: "bg-ok-soft text-ok",
  rose: "bg-bad-soft text-bad",
};

/** A small rounded square holding an icon, used beside section titles. */
export function IconChip({ tone = "brand", size = 28, className, children }: { tone?: ChipTone; size?: number; className?: string; children: ReactNode }) {
  return (
    <span aria-hidden className={cn("inline-flex shrink-0 items-center justify-center rounded-[9px]", CHIP[tone], className)} style={{ width: size, height: size }}>
      {children}
    </span>
  );
}
