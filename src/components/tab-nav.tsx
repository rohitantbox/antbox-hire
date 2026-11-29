import Link from "next/link";
import { cn } from "./ui";

/** Underlined section tabs that live in the URL (?tab=), so a tab can be linked to and survives refresh. */
export function TabNav({ base, current, tabs }: { base: string; current: string; tabs: { key: string; label: string; count?: number | null; alert?: boolean }[] }) {
  return (
    <nav aria-label="Sections" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t, i) => {
        const active = t.key === current;
        return (
          <Link
            key={t.key}
            href={i === 0 ? base : `${base}?tab=${t.key}`}
            aria-current={active ? "page" : undefined}
            className={cn("relative flex shrink-0 items-center gap-1.5 px-3 pt-1 pb-2.5 text-[13.5px] whitespace-nowrap transition-colors", active ? "font-medium text-ink" : "text-muted hover:text-ink")}
          >
            {t.label}
            {t.count ? <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", t.alert ? "bg-bad-soft font-semibold text-bad" : "bg-surface-2 text-ink-2")}>{t.count}</span> : null}
            {active ? <span aria-hidden className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand" /> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** The same look, for tabs that are filters with their own links. */
export function LinkTabs({ tabs }: { tabs: { href: string; label: string; active: boolean; count?: number | null; alert?: boolean }[] }) {
  return (
    <nav aria-label="Filters" className="-mx-1 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.href + t.label}
          href={t.href}
          aria-current={t.active ? "page" : undefined}
          className={cn("relative flex shrink-0 items-center gap-1.5 px-3 pt-1 pb-2.5 text-[13.5px] whitespace-nowrap transition-colors", t.active ? "font-medium text-ink" : "text-muted hover:text-ink")}
        >
          {t.label}
          {t.count ? <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", t.alert ? "bg-bad-soft font-semibold text-bad" : "bg-surface-2 text-ink-2")}>{t.count}</span> : null}
          {t.active ? <span aria-hidden className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand" /> : null}
        </Link>
      ))}
    </nav>
  );
}
