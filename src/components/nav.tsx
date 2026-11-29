"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  BarChart3,
  Briefcase,
  CalendarClock,
  GraduationCap,
  HandCoins,
  HeartHandshake,
  Menu,
  Plus,
  Sun,
  Target,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type { NavSummary } from "@/server/nav";
import { buttonClass, cn } from "./ui";

export type NavKey = "today" | "roles" | "candidates" | "interviews" | "referrals" | "offers" | "universities" | "cohorts" | "insights";

type Item = {
  key: NavKey;
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
  match: string[];
  count?: (s: NavSummary) => { n: number; label?: string; tone?: "bad" } | null;
};

const ITEMS: Item[] = [
  { key: "today", href: "/", label: "Today", icon: Sun, match: ["/"] },
  { key: "roles", href: "/roles", label: "Roles", icon: Briefcase, match: ["/roles", "/applications"] },
  { key: "candidates", href: "/candidates", label: "Candidates", short: "People", icon: Users, match: ["/candidates"] },
  {
    key: "interviews",
    href: "/interviews",
    label: "My interviews",
    short: "Interviews",
    icon: CalendarClock,
    match: ["/interviews"],
    count: (s) => (s.feedbackOwed ? { n: s.feedbackOwed, label: `${s.feedbackOwed} owed`, tone: "bad" } : s.interviews ? { n: s.interviews } : null),
  },
  { key: "referrals", href: "/referrals", label: "Referrals", icon: HeartHandshake, match: ["/referrals"], count: (s) => (s.referrals ? { n: s.referrals } : null) },
  { key: "offers", href: "/offers", label: "Offers", icon: HandCoins, match: ["/offers"], count: (s) => (s.approvals ? { n: s.approvals, label: `${s.approvals} to approve`, tone: "bad" } : null) },
  { key: "universities", href: "/universities", label: "Universities", short: "Campus", icon: GraduationCap, match: ["/universities"] },
  { key: "cohorts", href: "/cohorts", label: "Cohorts", icon: Target, match: ["/cohorts"] },
  { key: "insights", href: "/insights", label: "Numbers", icon: BarChart3, match: ["/insights"] },
];

const isActive = (it: Item, path: string) => it.match.some((h) => (h === "/" ? path === "/" : path === h || path.startsWith(`${h}/`)));

const rowClass = (active: boolean) =>
  cn(
    "relative flex h-8 w-full items-center gap-2.5 rounded-[9px] px-2.5 text-[13.5px] transition-colors",
    active
      ? "bg-surface font-medium text-ink shadow-[0_0_0_1px_var(--line)] before:absolute before:top-2 before:bottom-2 before:-left-3 before:w-[3px] before:rounded-r-full before:bg-brand"
      : "text-ink-2 hover:bg-surface/70 hover:text-ink",
  );

export type NewOption = { href: string; label: string; note: string; icon: "role" | "candidate" | "university" };
const NEW_ICON = { role: Briefcase, candidate: UserPlus, university: GraduationCap } as const;

/** "+ New": the things Hire creates, each with what it's for. */
export function NewMenu({ options, compact = false, align = "left" }: { options: NewOption[]; compact?: boolean; align?: "left" | "right" }) {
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
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu" className={buttonClass("primary", compact ? "" : "w-full", "sm")}>
        <Plus size={15} aria-hidden /> New
      </button>
      {open ? (
        <div role="menu" className={cn("absolute z-50 mt-1.5 w-[280px] max-w-[calc(100vw-24px)] rounded-[14px] border border-line bg-surface p-1.5 shadow-lg", align === "right" ? "right-0" : "left-0")}>
          {options.map((o) => {
            const Icon = NEW_ICON[o.icon];
            return (
              <Link key={o.href} role="menuitem" href={o.href} className="flex items-start gap-3 rounded-[10px] px-2.5 py-2 hover:bg-surface-2">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-brand-soft text-brand">
                  <Icon size={15} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-medium text-ink">{o.label}</span>
                  <span className="block text-[12px] text-muted">{o.note}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function NavRow({ item, active, summary }: { item: Item; active: boolean; summary: NavSummary }) {
  const Icon = item.icon;
  const c = item.count?.(summary);
  return (
    <Link href={item.href} aria-current={active ? "page" : undefined} className={rowClass(active)}>
      <Icon size={16} strokeWidth={1.8} aria-hidden className={active ? "text-brand" : "text-muted"} />
      <span className="flex-1 truncate">{item.label}</span>
      {c ? <span className={cn("text-[12px] tabular-nums", c.tone === "bad" ? "font-semibold text-bad" : "text-muted")}>{c.label ?? c.n}</span> : null}
    </Link>
  );
}

export function SideNav({ summary, show, pitUrl }: { summary: NavSummary; show: NavKey[]; pitUrl?: string | null }) {
  const pathname = usePathname();
  const items = ITEMS.filter((i) => show.includes(i.key));
  return (
    <nav aria-label="Main" className="-mr-1 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
      <ul className="space-y-0.5">
        {items.map((it) => (
          <li key={it.href}>
            <NavRow item={it} active={isActive(it, pathname)} summary={summary} />
          </li>
        ))}
      </ul>
      {pitUrl ? (
        <ul>
          <li>
            <a href={pitUrl} target="_blank" rel="noreferrer" className={rowClass(false)}>
              <ArrowUpRight size={16} strokeWidth={1.8} aria-hidden className="text-muted" />
              <span className="flex-1">My work in Pit</span>
            </a>
          </li>
        </ul>
      ) : null}
    </nav>
  );
}

/** Phones: four main items plus More, which opens everything else in a sheet. */
export function BottomNav({ summary, show, pitUrl }: { summary: NavSummary; show: NavKey[]; pitUrl?: string | null }) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const [at, setAt] = useState(pathname);
  if (at !== pathname) {
    setAt(pathname);
    setMore(false);
  }
  const items = ITEMS.filter((i) => show.includes(i.key));
  const main = items.slice(0, 4);
  const rest = items.slice(4);
  const link = "flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14px] text-ink-2 hover:bg-surface-2";
  return (
    <>
      <nav
        aria-label="Main"
        className="glass-bar fixed inset-x-0 bottom-0 z-30 grid border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden"
        style={{ gridTemplateColumns: `repeat(${main.length + (rest.length || pitUrl ? 1 : 0)}, minmax(0, 1fr))` }}
      >
        {main.map((item) => {
          const active = isActive(item, pathname);
          const Icon = item.icon;
          const c = item.count?.(summary);
          return (
            <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("relative flex min-w-0 flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium", active ? "text-brand" : "text-ink-2")}>
              <Icon size={21} strokeWidth={active ? 2 : 1.8} aria-hidden />
              <span className="max-w-full truncate px-1">{item.short ?? item.label}</span>
              {c ? <span className={cn("absolute top-1.5 right-[calc(50%-20px)] h-2 w-2 rounded-full", c.tone === "bad" ? "bg-bad-dot" : "bg-brand")} aria-label={`${c.n}`} /> : null}
            </Link>
          );
        })}
        {rest.length || pitUrl ? (
          <button type="button" onClick={() => setMore(true)} className="flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium text-ink-2">
            <Menu size={21} strokeWidth={1.8} aria-hidden />
            More
          </button>
        ) : null}
      </nav>
      {more ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/30" onClick={() => setMore(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[18px] border-t border-line bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg">
            <div className="mb-1 flex justify-end">
              <button type="button" onClick={() => setMore(false)} aria-label="Close" className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-surface-2">
                <X size={18} aria-hidden />
              </button>
            </div>
            {rest.map((t) => {
              const c = t.count?.(summary);
              return (
                <Link key={t.href} href={t.href} className={link}>
                  <t.icon size={17} strokeWidth={1.8} aria-hidden className="text-muted" />
                  <span className="flex-1">{t.label}</span>
                  {c ? <span className={cn("text-[12.5px]", c.tone === "bad" ? "font-semibold text-bad" : "text-muted")}>{c.label ?? c.n}</span> : null}
                </Link>
              );
            })}
            {pitUrl ? (
              <a href={pitUrl} target="_blank" rel="noreferrer" className={link}>
                <ArrowUpRight size={17} strokeWidth={1.8} aria-hidden className="text-muted" />
                My work in Pit
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
