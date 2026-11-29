"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button, cn } from "./ui";
import { useFormAction } from "./use-form-action";

export type ActionResult = { ok?: boolean; message?: string; fieldErrors?: Record<string, string>; redirectTo?: string };

const ErrorsContext = createContext<Record<string, string>>({});

/** Shows the error for one field, next to it. Use inside an ActionForm. */
export function FieldError({ name }: { name: string }) {
  const msg = useContext(ErrorsContext)[name];
  return msg ? <p className="text-[12px] text-bad">{msg}</p> : null;
}

/**
 * A form posting to a server action. Keeps what was typed when validation fails, shows each field's
 * error beside it, and follows `redirectTo` on success.
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel = "Saving…",
  variant = "primary",
  className,
  footerClassName,
  onSuccess,
}: {
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  children: ReactNode;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
  footerClassName?: string;
  /** Called after a successful save, e.g. to close a dialog. `navigates` is true when it's about to open what was made. */
  onSuccess?: (navigates: boolean) => void;
}) {
  const router = useRouter();
  const { state, pending, onSubmit } = useFormAction(async (prev: ActionResult, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.ok && result.redirectTo) router.push(result.redirectTo);
    if (result.ok) {
      onSuccess?.(Boolean(result.redirectTo));
      router.refresh();
    }
    return result;
  }, {} as ActionResult);
  return (
    <ErrorsContext.Provider value={state.fieldErrors ?? {}}>
      <form onSubmit={onSubmit} noValidate className={cn("space-y-4", className)}>
        {children}
        <div className={cn("flex flex-wrap items-center gap-3", footerClassName)}>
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
    </ErrorsContext.Provider>
  );
}
