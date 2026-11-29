import type { ReactNode } from "react";
import { Label, PageHeader } from "./ui";
import { FieldError } from "./action-form";

/** Label, control, then the field's error (or a hint). Server-renderable. */
export function Field({ name, label, hint, children, className }: { name: string; label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={className ? `space-y-1 ${className}` : "space-y-1"}>
      <Label htmlFor={name}>{label}</Label>
      {children}
      <FieldError name={name} />
      {hint ? <p className="text-[12px] text-muted">{hint}</p> : null}
    </div>
  );
}

/** Page header in the AntBox People / Finance style. `back` is a link shown as a breadcrumb above the title. */
export function PageTitle({ title, sub, back, action, icon }: { title: ReactNode; sub?: ReactNode; back?: { href: string; label: string }; action?: ReactNode; icon?: ReactNode }) {
  return <PageHeader title={title} description={sub} actions={action} icon={icon} crumbs={back ? [{ label: back.label, href: back.href }, { label: typeof title === "string" ? title : "" }].filter((c) => c.label) : undefined} />;
}
