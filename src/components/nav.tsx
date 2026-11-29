"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CalendarClock,
  ChevronDown,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Menu,
  Plus,
  Settings,
  Sun,
  Target,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { NavSummary } from "@/server/nav";
import { buttonClass, cn } from "./ui";

export type NavKey = "today" | "roles" | "candidates" | "interviews" | "referrals" | "offers" | "universities" | "cohorts" | "insights" | "settings";

type Count = { n: number; urgent?: boolean; label: string };
type Item = { key: NavKey; href: string; label: string; short?: string; icon: LucideIcon; match: string[]; count?: (s: NavSummary) => Count | null };

/** Main nav is short on purpose; campus work and tools sit in their own groups (Pit's rule). */
const MAIN: Item[] = [
  { key: "today", href: "/", label: "Today", icon: Sun, match: ["/"] },
  {
    key: "interviews",
    href: "/interviews",
    label: "My interviews",
    short: "Interviews",
    icon: CalendarClock,
    match: ["/interviews"],
    count: (s) => (s.feedbackOwed ? { n: s.feedbackOwed, urgent: true, label: `${s.feedbackOwed} scorecard${s.feedbackOwed === 1 ? "" : "s"} owed` } : s.interviews ? { n: s.interviews, label: `${s.interviews} coming up` } : null),
  },
  { key: "roles", href: "/roles", label: "Roles", icon: Briefcase, match: ["/roles", "/applications"] },
  { key: "candidates", href: "/candidates", label: "Candidates", short: "People", icon: Users, match: ["/candidates"] },
  { key: "referrals", href: "/referrals", label: "Referrals", icon: HeartHandshake, match: ["/referrals"], count: (s) => (s.referrals ? { n: s.referrals, label: `${s.referrals} waiting` } : null) },
  { key: "offers", href: "/offers", label: "Offers", icon: HandCoins, match: ["/offers"], count: (s) => (s.approvals ? { n: s.approvals, urgent: true, label: `${s.approvals} to approve` } : null) },
];
const CAMPUS: Item[] = [
  { key: "universities", href: "/universities", label: "Universities", short: "Campus", icon: GraduationCap, match: ["/universities"] },
  { key: "cohorts", href: "/cohorts", label: "Cohorts", icon: Target, match: ["/cohorts"] },
];
const TOOLS: Item[] = [
  { key: "insights", href: "/insights", label: "Numbers", icon: BarChart3, match: ["/insights"] },
  { key: "settings", href: "/settings", label: "Settings", icon: Settings, match: ["/settings"] },
];
const ALL = [...MAIN, ...CAMPUS, ...TOOLS];

const isActive = (it: Item, path: string) => it.match.some((h) => (h === "/" ? path === "/" : path === h || path.startsWith(`${h}/`)));

const rowClass = (active: boolean) =>
  cn(
    "relative flex h-8 w-full items-center gap-2.5 rounded-[9px] px-2.5 text-[13.5px] transition-colors",
    active ? "bg-surface font-semibold text-ink shadow-sm ring-1 ring-line" : "text-ink-2 hover:bg-surface/70 hover:text-ink",
  );

function NavRow({ item, active, summary }: { item: Item; active: boolean; summary: NavSummary }) {
  const Icon = item.icon;
  const c = item.count?.(summary);
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={rowClass(active)} title={c?.label}>
      <Icon size={16} strokeWidth={active ? 2 : 1.8} aria-hidden className={active ? "text-brand" : "text-muted"} />
      <span className="flex-1 truncate">{item.label}</span>
      {c ? (
        <span className="flex items-center gap-1.5 text-[12px] text-muted tabular-nums">
          {c.urgent ? <span aria-hidden className="h-[7px] w-[7px] rounded-full bg-bad-dot" /> : null}
          {c.n}
          <span className="sr-only">{c.label}</span>
        </span>
      ) : null}
    </Link>
  );
}

function Group({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="t-eyebrow flex h-7 w-full items-center px-2.5 hover:text-brand">
        <span className="flex-1 text-left">{title}</span>
        <ChevronDown size={13} aria-hidden className={cn("transition-transform", open ? "rotate-180" : "")} />
      </button>
      {open ? <ul className="space-y-0.5">{children}</ul> : null}
    </div>
  );
}

export type NewOption = { href: string; label: string; note: string; icon: "role" | "candidate" | "university" };
const NEW_ICON = { role: Briefcase, candidate: UserPlus, university: GraduationCap } as const;

/** "+ New": the things Hire creates, each with what it's for. A popover on wide screens, a bottom sheet on phones. */
export function NewMenu({ options, compact = false }: { options: NewOption[]; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [at, setAt] = useState(pathname);
  if (at !== pathname) {
    setAt(pathname);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  if (!options.length) return null;
  const rows = options.map((o) => {
    const Icon = NEW_ICON[o.icon];
    return (
      <Link key={o.href} role="menuitem" href={o.href} className="flex min-h-9 items-start gap-3 rounded-[8px] px-2.5 py-2 hover:bg-surface-2">
        <Icon size={16} aria-hidden className="mt-0.5 shrink-0 text-brand" />
        <span className="min-w-0">
          <span className="block text-[13.5px] text-ink">{o.label}</span>
          <span className="block text-[11.5px] text-muted">{o.note}</span>
        </span>
      </Link>
    );
  });
  return (
    <div ref={ref} className="relative">
      {compact ? (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" aria-label="New" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-ink hover:bg-surface-2">
          <Plus size={18} aria-hidden />
        </button>
      ) : (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={buttonClass("primary", "w-full", "sm")}>
          <Plus size={15} aria-hidden /> New
        </button>
      )}
      {open ? (
        <>
          {/* Phones: a bottom sheet. */}
          <div className="fixed inset-0 z-40 bg-black/30 md:hidden" aria-hidden onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="animate-pop-in fixed inset-x-0 bottom-0 z-50 rounded-t-[20px] border-t border-line bg-surface p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg md:absolute md:inset-x-auto md:bottom-auto md:left-0 md:mt-1.5 md:w-[320px] md:max-w-[calc(100vw-32px)] md:rounded-[12px] md:border md:p-1.5"
          >
            {rows}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function SideNav({ summary, show, pitUrl }: { summary: NavSummary; show: NavKey[]; pitUrl?: string | null }) {
  const pathname = usePathname();
  const pick = (list: Item[]) => list.filter((i) => show.includes(i.key));
  const campus = pick(CAMPUS);
  const tools = pick(TOOLS);
  return (
    <nav aria-label="Main" className="-mr-1 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
      <ul className="space-y-0.5">
        {pick(MAIN).map((it) => (
          <li key={it.href}>
            <NavRow item={it} active={isActive(it, pathname)} summary={summary} />
          </li>
        ))}
      </ul>
      {campus.length ? (
        <Group title="Campus">
          {campus.map((it) => (
            <li key={it.href}>
              <NavRow item={it} active={isActive(it, pathname)} summary={summary} />
            </li>
          ))}
        </Group>
      ) : null}
      {tools.length || pitUrl ? (
        <Group title="Tools" defaultOpen={tools.some((t) => isActive(t, pathname))}>
          {tools.map((it) => (
            <li key={it.href}>
              <NavRow item={it} active={isActive(it, pathname)} summary={summary} />
            </li>
          ))}
          {pitUrl ? (
            <li>
              <a href={pitUrl} target="_blank" rel="noreferrer" className={rowClass(false)}>
                <ArrowUpRight size={16} strokeWidth={1.8} aria-hidden className="text-muted" />
                <span className="flex-1">My work in Pit</span>
              </a>
            </li>
          ) : null}
        </Group>
      ) : null}
    </nav>
  );
}

/** Phones: up to four tabs plus More, which opens the rest as a "Go to" grid in a bottom sheet. */
export function BottomNav({ summary, show, pitUrl }: { summary: NavSummary; show: NavKey[]; pitUrl?: string | null }) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const [at, setAt] = useState(pathname);
  if (at !== pathname) {
    setAt(pathname);
    setMore(false);
  }
  const items = ALL.filter((i) => show.includes(i.key));
  const tabs = items.slice(0, 4);
  const rest = items.slice(4);
  const hasMore = rest.length > 0 || !!pitUrl;
  const restUrgent = rest.some((r) => r.count?.(summary)?.urgent);
  return (
    <>
      <nav
        aria-label="Main"
        className="glass-bar fixed inset-x-0 bottom-0 z-30 grid border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${tabs.length + (hasMore ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        {tabs.map((item) => {
          const active = isActive(item, pathname);
          const Icon = item.icon;
          const c = item.count?.(summary);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("relative flex min-h-[52px] min-w-0 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium", active ? "text-brand" : "text-ink-2")}>
              <Icon size={22} strokeWidth={active ? 2 : 1.8} aria-hidden />
              <span className="max-w-full truncate px-1">{item.short ?? item.label}</span>
              {c ? (
                <span className={cn("absolute top-1 left-[calc(50%+6px)] min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold text-white tabular-nums", c.urgent ? "bg-bad-dot" : "bg-brand")}>
                  {c.n}
                  <span className="sr-only"> {c.label}</span>
                </span>
              ) : null}
            </Link>
          );
        })}
        {hasMore ? (
          <button type="button" onClick={() => setMore(true)} className="relative flex min-h-[52px] flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium text-ink-2">
            <Menu size={22} strokeWidth={1.8} aria-hidden />
            More
            {restUrgent ? <span aria-label="Something needs you" className="absolute top-2 left-[calc(50%+6px)] h-2 w-2 rounded-full bg-bad-dot" /> : null}
          </button>
        ) : null}
      </nav>
      {more ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Go to">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/30" onClick={() => setMore(false)} />
          <div className="animate-pop-in absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[20px] border-t border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[19px] font-semibold">Go to</h2>
              <button type="button" onClick={() => setMore(false)} aria-label="Close" className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-muted hover:bg-surface-2">
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {rest.map((t) => {
                const c = t.count?.(summary);
                return (
                  <Link key={t.href} href={t.href} className="flex min-h-[64px] flex-col justify-between rounded-[12px] border border-line p-3">
                    <t.icon size={18} aria-hidden className="text-brand" />
                    <span className="mt-2 flex items-center justify-between gap-2 text-[14px] font-medium">
                      {t.label}
                      {c ? <span className={cn("text-[12px] tabular-nums", c.urgent ? "font-semibold text-bad" : "text-muted")}>{c.n}</span> : null}
                    </span>
                  </Link>
                );
              })}
              {pitUrl ? (
                <a href={pitUrl} target="_blank" rel="noreferrer" className="flex min-h-[64px] flex-col justify-between rounded-[12px] border border-line p-3">
                  <ArrowUpRight size={18} aria-hidden className="text-brand" />
                  <span className="mt-2 text-[14px] font-medium">My work in Pit</span>
                </a>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
