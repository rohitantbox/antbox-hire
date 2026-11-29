"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActionForm, type ActionResult } from "./action-form";
import { Modal } from "./modal";
import { Button } from "./ui";

/** A button that opens a small form in a dialog and closes it once saved. */
export function DialogForm({
  label,
  title,
  description,
  action,
  submitLabel,
  children,
  variant = "secondary",
  size = "sm",
  icon,
  triggerClassName,
  defaultOpen = false,
}: {
  label: string;
  title: string;
  /** One muted line under the title: what happens when you save. */
  description?: string;
  action: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  submitLabel: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
  icon?: ReactNode;
  /** Replaces the button look, e.g. for a small text link inside a card. */
  triggerClassName?: string;
  /** Open on arrival, e.g. from the "+ New" menu (?new=1). */
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // After a save the success message shows briefly, then the dialog closes (as in Pit).
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <>
      {triggerClassName ? (
        <button type="button" className={triggerClassName} onClick={() => setOpen(true)}>
          {icon}
          {label}
        </button>
      ) : (
        <Button type="button" variant={variant} size={size} onClick={() => setOpen(true)}>
          {icon}
          {label}
        </Button>
      )}
      {open ? (
        <Modal title={title} description={description} onClose={() => setOpen(false)}>
          <ActionForm
            action={action}
            submitLabel={submitLabel}
            onSuccess={(navigates) => {
              clearTimeout(timer.current);
              timer.current = setTimeout(() => setOpen(false), navigates ? 300 : 800);
            }}
          >
            {children}
          </ActionForm>
        </Modal>
      ) : null}
    </>
  );
}
