"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { searchAction, type SearchHit } from "@/app/(app)/search-action";
import { cn } from "./ui";

export type QuickAction = { label: string; href: string };
const OPEN = "open-search";

export function openSearch() {
  window.dispatchEvent(new Event(OPEN));
}

/** The search button in the sidebar. */
export function SearchButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={openSearch} className={cn("flex h-8 w-full items-center gap-2 rounded-[9px] border border-line bg-surface px-2.5 text-[13px] whitespace-nowrap text-muted hover:text-ink", className)}>
      <Search size={15} aria-hidden />
      <span className="flex-1 text-left">Search</span>
      <kbd className="inline-flex h-[18px] items-center rounded-[4px] border border-line-strong bg-surface-2 px-1 text-[10.5px] font-medium text-muted">⌘K</kbd>
    </button>
  );
}

/** ⌘K: find any candidate, role or university, or jump to an action. */
export function CommandPalette({ actions }: { actions: QuickAction[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [, start] = useTransition();
  const seq = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const reset = () => {
    seq.current++;
    setQ("");
    setHits([]);
    setActive(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        reset();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    const onOpen = () => {
      reset();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN, onOpen);
    };
  }, []);
  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 0);
  }, [open]);

  const shownActions = useMemo(() => actions.filter((a) => !q || a.label.toLowerCase().includes(q.toLowerCase())).slice(0, q ? 3 : 6), [actions, q]);
  const items = [...shownActions.map((a) => ({ label: a.label, sub: "Action", href: a.href, kind: "Do" })), ...hits.map((h) => ({ label: h.label, sub: h.sub, href: h.href, kind: h.kind }))];

  function change(v: string) {
    setQ(v);
    setActive(0);
    const id = ++seq.current;
    start(async () => {
      const r = await searchAction(v);
      if (id === seq.current) setHits(r);
    });
  }
  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 p-4 pt-[12vh]" onClick={() => setOpen(false)}>
      <div role="dialog" aria-label="Search" className="glass-strong animate-pop-in w-full max-w-xl overflow-hidden rounded-[14px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          <Search size={16} className="text-muted" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => change(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(items.length - 1, a + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              }
              if (e.key === "Enter" && items[active]) go(items[active].href);
            }}
            placeholder="Search or do…"
            className="h-12 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-muted"
          />
        </div>
        <ul className="max-h-[55vh] overflow-y-auto py-1.5">
          {items.map((it, i) => (
            <li key={`${it.href}-${i}`}>
              <button type="button" onMouseEnter={() => setActive(i)} onClick={() => go(it.href)} className={cn("flex w-full items-center gap-3 px-4 py-2 text-left", i === active && "bg-surface-2")}>
                <span className="w-[68px] shrink-0 text-[11.5px] text-muted">{it.kind}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px]">{it.label}</span>
                  {it.sub !== "Action" ? <span className="block truncate text-[12px] text-muted">{it.sub}</span> : null}
                </span>
                {i === active ? <CornerDownLeft size={14} className="text-muted" aria-hidden /> : null}
              </button>
            </li>
          ))}
          {q.length >= 2 && !hits.length ? <li className="px-4 py-3 text-[13px] text-muted">No matches yet…</li> : null}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
