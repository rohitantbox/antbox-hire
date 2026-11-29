"use client";

import { Moon, Sun } from "lucide-react";
import { cn } from "./ui";

export function ThemeToggle({ className }: { className?: string }) {
  function toggle() {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    // Native menus (select options on Windows), scrollbars and pickers follow this.
    document.documentElement.style.colorScheme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {
      // Private mode: the choice just won't be remembered.
    }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="Switch light/dark mode"
      title="Switch light/dark mode"
      className={cn("inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-muted hover:bg-surface-2 hover:text-ink", className)}
    >
      <Sun size={15} className="hidden dark:block" aria-hidden />
      <Moon size={15} className="dark:hidden" aria-hidden />
    </button>
  );
}
