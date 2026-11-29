"use client";

import { useActionState } from "react";
import { Button, cn } from "./ui";

type Result = { ok?: boolean; message?: string };

/** A one-click server action with its result shown underneath. */
export function ActionButton({
  action,
  label,
  pendingLabel,
  variant = "secondary",
  confirm,
  inline = false,
}: {
  action: () => Promise<Result>;
  label: string;
  pendingLabel: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  /** Ask before running (for destructive actions). */
  confirm?: string;
  inline?: boolean;
}) {
  const [state, run, pending] = useActionState(async () => action(), {} as Result);
  return (
    <form
      action={run}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
      className={inline ? "inline-flex items-center gap-2" : "space-y-1.5"}
    >
      <Button type="submit" variant={variant} size="sm" disabled={pending}>
        {pending ? pendingLabel : label}
      </Button>
      {state.message ? (
        <p role="status" className={cn("text-[12px]", state.ok ? "text-ok" : "text-bad")}>
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
