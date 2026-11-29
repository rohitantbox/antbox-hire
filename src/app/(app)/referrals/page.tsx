import type { Metadata } from "next";
import Link from "next/link";
import { HeartHandshake } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { nowMs } from "@/lib/dates";
import { RELATIONS } from "@/lib/values";
import { DialogForm } from "@/components/dialog-form";
import { Field } from "@/components/field";
import { ago, OptionSelect } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows } from "@/components/kit";
import { Badge, Input, PageHeader } from "@/components/ui";
import { LinkTabs } from "@/components/tab-nav";
import { listReferrals } from "@/server/referrals";
import { rolePicker } from "@/server/roles";
import { getSettings } from "@/server/settings";
import { connected } from "@/server/outbox";
import { declineAction, takeInAction } from "./actions";

export const metadata: Metadata = { title: "Referrals" };

export default async function ReferralsPage({ searchParams }: PageProps<"/referrals">) {
  const user = await requireCapability("referrals.triage");
  const sp = await searchParams;
  const tab = sp.tab === "done" ? "done" : "waiting";
  const [rows, roles, s] = await Promise.all([listReferrals(user), rolePicker(user), getSettings()]);
  const waiting = rows.filter((r) => r.waiting);
  const now = nowMs();
  const late = waiting.filter((r) => now - r.createdAt.getTime() > s.referral_waiting_days * 86_400_000);
  const done = rows.filter((r) => !r.waiting);
  const list = tab === "waiting" ? waiting : done;
  return (
    <>
      <PageHeader
        title="Referrals"
        description={
          waiting.length ? (
            <>
              <b>{waiting.length}</b> waiting for a decision{late.length ? <>, <Flag tone="bad">{late.length} for more than {s.referral_waiting_days} days</Flag></> : null}. Referrers follow each one in AntBox People.
            </>
          ) : (
            "No referrals waiting. Employees refer people from AntBox People; roles you open for referrals show there."
          )
        }
        tabs={
          <LinkTabs
            tabs={[
              { href: "/referrals", label: "Waiting", active: tab === "waiting", count: waiting.length, alert: late.length > 0 },
              { href: "/referrals?tab=done", label: "Decided", active: tab === "done", count: done.length },
            ]}
          />
        }
      />
      {!connected("PEOPLE") ? <p className="mb-6 rounded-[12px] bg-surface-2 px-4 py-3 text-[13px] text-ink-2">Hire isn&apos;t connected to AntBox People&apos;s API yet, so referrers won&apos;t see updates until it is. Decisions wait in Settings → Connections and go out once it&apos;s set up.</p> : null}
      <Panel title={tab === "waiting" ? "To decide" : "Decided"} count={list.length}>
        {list.length ? (
          <Rows>
            {list.map((r) => (
              <Row
                key={r.referralId}
                title={
                  <span className="flex items-center gap-2">
                    {r.candidateName}
                    {r.role ? <Badge>{r.role.code}</Badge> : r.openingRef ? null : <Badge>General</Badge>}
                  </span>
                }
                why={[
                  `${r.referrerName ?? "An employee"} · ${RELATIONS[r.howTheyKnow ?? ""] ?? "knows them"}`,
                  r.candidateCurrentRole,
                  r.note ? `"${r.note.slice(0, 90)}${r.note.length > 90 ? "…" : ""}"` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                meta={r.waiting ? <span className={now - r.createdAt.getTime() > s.referral_waiting_days * 86_400_000 ? "font-medium text-bad" : ""}>{ago(r.createdAt)}</span> : r.decision ? (r.decision.decision === "TAKEN_IN" ? "Taken in" : r.decision.decision === "DUPLICATE" ? "Duplicate" : "Declined") : r.status === "WITHDRAWN" ? "Withdrawn" : "Already referred"}
                trailing={
                  r.waiting ? (
                    <span className="flex shrink-0 gap-1.5">
                      <DialogForm label="Take in" variant="primary" title={`Take in ${r.candidateName}`} action={takeInAction.bind(null, r.referralId)} submitLabel="Take in">
                        <p className="text-[13px] text-ink-2">
                          {r.candidateEmail ?? "No email"} · {r.candidateMobile ?? "no mobile"}
                          {r.candidateLinkedinUrl ? (
                            <>
                              {" "}
                              ·{" "}
                              <a href={r.candidateLinkedinUrl} target="_blank" rel="noreferrer" className="text-brand">
                                LinkedIn
                              </a>
                            </>
                          ) : null}
                        </p>
                        <Field name="roleId" label="Put them on" hint="We check email and mobile; if we already know them, the referral joins their record.">
                          <OptionSelect name="roleId" options={roles.map((x) => ({ value: x.id, label: `${x.code} · ${x.title}` }))} value={r.role?.id} placeholder="No role yet (keep as a candidate)" />
                        </Field>
                      </DialogForm>
                      <DialogForm label="Decline" variant="ghost" title={`Decline the referral of ${r.candidateName}`} action={declineAction.bind(null, r.referralId)} submitLabel="Decline">
                        <Field name="kind" label="Why">
                          <OptionSelect name="kind" options={{ DECLINED: "Not a fit right now", DUPLICATE: "We already have them" }} />
                        </Field>
                        <Field name="reason" label="For the team" hint="The referrer sees only 'not proceeding' or 'already referred', with a thank-you.">
                          <Input id="reason" name="reason" />
                        </Field>
                      </DialogForm>
                    </span>
                  ) : r.candidateCode && r.decision?.candidateId ? (
                    <Link href={`/candidates/${r.decision.candidateId}`} className="text-[12.5px] text-brand">
                      {r.candidateCode}
                    </Link>
                  ) : null
                }
              />
            ))}
          </Rows>
        ) : (
          <Empty icon={<HeartHandshake size={18} />}>{tab === "waiting" ? "Nothing to decide." : "Nothing decided yet."}</Empty>
        )}
      </Panel>
    </>
  );
}
