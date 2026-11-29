"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Button, cn } from "./ui";
import { useFormAction } from "./use-form-action";

type Result = { ok?: boolean; message?: string };

/**
 * A form posting to a server action, showing its result next to the button.
 * Fields are passed as children, so pages can render them on the server.
 */
export function SimpleForm({
  action,
  children,
  submitLabel,
  pendingLabel = "Saving…",
  resetOnSuccess = false,
  variant = "primary",
  className,
}: {
  action: (prev: Result, fd: FormData) => Promise<Result>;
  children: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  resetOnSuccess?: boolean;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const [formKey, setFormKey] = useState(0);
  const { state, pending, onSubmit } = useFormAction(async (prev: Result, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.ok && resetOnSuccess) setFormKey((k) => k + 1);
    return result;
  }, {});
  return (
    <form key={formKey} onSubmit={onSubmit} className={cn("space-y-3", className)} noValidate>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        {state.message ? (
          <p role="status" className={cn("flex items-center gap-1 text-[12.5px]", state.ok ? "text-ok" : "text-bad")}>
            {state.ok ? <Check size={14} aria-hidden /> : null}
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
