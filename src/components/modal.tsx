"use client";

import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const noop = () => () => {};

/**
 * A dialog over the page, as in Pit: centred, min(560, screen - 32) wide, radius 18, 24 padding, a 19 px title.
 * On phones it's a bottom sheet with rounded top corners that respects the safe area. Rendered into <body> so
 * animated parents can't clip it. Closes on Escape, backdrop tap or the close button; focus stays inside.
 */
export function Modal({ title, description, onClose, children }: { title: string; description?: string; onClose: () => void; children: ReactNode }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      // Keep Tab inside the dialog.
      if (e.key === "Tab" && box.current) {
        const f = box.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Focus the first field, or the dialog itself.
    const firstField = box.current?.querySelector<HTMLElement>("input:not([type=hidden]), select, textarea");
    (firstField ?? box.current)?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.();
    };
  }, [onClose]);
  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-black/30 backdrop-blur-[1px] sm:items-start sm:p-4 sm:pt-[8vh]" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="animate-pop-in max-h-[92dvh] w-full overflow-y-auto rounded-t-[20px] border border-line bg-surface p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-ink shadow-lg outline-none sm:mb-8 sm:max-h-none sm:w-[min(560px,calc(100vw-32px))] sm:rounded-[18px] sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-[19px] font-semibold">
              {title}
            </h2>
            {description ? <p className="mt-1 text-[13px] text-muted">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] text-muted hover:bg-surface-2 hover:text-ink">
            <X size={16} aria-hidden />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
