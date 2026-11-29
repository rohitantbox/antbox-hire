import type { Metadata } from "next";
import { requireCapability } from "@/lib/session";
import { ActionButton } from "@/components/action-button";
import { ago } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows } from "@/components/kit";
import { Badge } from "@/components/ui";
import { budgetLines, demand } from "@/server/roles";
import { connected, recentCalls, unsentCalls } from "@/server/outbox";
import { blobConnected } from "@/server/files";
import { discardAction, retryAction, runDailyAction } from "../actions";

export const metadata: Metadata = { title: "Connections" };

export default async function ConnectionsPage() {
  await requireCapability("settings.manage");
  const [waiting, recent, budget, need] = await Promise.all([unsentCalls(), recentCalls(), budgetLines(), demand()]);
  const links = [
    { name: "AntBox People", what: "Joiners, referral status, roles open for referrals", ok: connected("PEOPLE"), how: "PEOPLE_URL and INTERNAL_API_SECRET" },
    { name: "AntBox Pit", what: "To-dos: approvals, late scorecards, campus follow-ups", ok: connected("PIT"), how: "PIT_URL and PIT_API_KEY" },
    { name: "AntBox Finance", what: "Budget lines (read)", ok: budget.length > 0, how: "Finance's hire_budget_v view" },
    { name: "AntBox Trail", what: "Client demand (read)", ok: need.length > 0, how: "Trail's hire_demand_v view" },
    { name: "CV storage", what: "Private CVs in Vercel Blob", ok: blobConnected(), how: "BLOB_READ_WRITE_TOKEN" },
  ];
  return (
    <div className="space-y-12">
      <Panel title="Other apps">
        <Rows>
          {links.map((l) => (
            <Row key={l.name} title={l.name} why={l.ok ? l.what : `${l.what}. Not connected: needs ${l.how}.`} trailing={<Badge tone={l.ok ? "ok" : "warn"} dot>{l.ok ? "Connected" : "Not yet"}</Badge>} />
          ))}
        </Rows>
      </Panel>
      <Panel
        title="Waiting to go out"
        tone={waiting.length ? "warn" : undefined}
        count={waiting.length}
        description="Every call to People and Pit is kept here until it's accepted, and retried every day."
        action={
          <span className="flex gap-2">
            <ActionButton action={runDailyAction} label="Run the daily job now" pendingLabel="Running…" inline />
            {waiting.length ? <ActionButton action={retryAction} label="Retry all" pendingLabel="Retrying…" variant="primary" inline /> : null}
          </span>
        }
      >
        {waiting.length ? (
          <Rows>
            {waiting.map((w) => (
              <Row
                key={w.id}
                title={w.label}
                why={<Flag tone={w.status === "FAILED" ? "bad" : "warn"}>{w.lastError ?? "Not tried yet"}</Flag>}
                meta={`${w.target === "PEOPLE" ? "People" : "Pit"} · ${w.attempts} tr${w.attempts === 1 ? "y" : "ies"} · ${ago(w.createdAt)}`}
                trailing={w.status === "FAILED" ? <ActionButton action={discardAction.bind(null, w.id)} label="Drop" pendingLabel="…" variant="ghost" inline confirm="Drop this call? It won't be sent." /> : null}
              />
            ))}
          </Rows>
        ) : (
          <Empty>Everything went through.</Empty>
        )}
      </Panel>
      <Panel title="Sent recently" count={recent.length}>
        {recent.length ? (
          <Rows>
            {recent.map((w) => (
              <Row key={w.id} muted title={w.label} why={w.target === "PEOPLE" ? "AntBox People" : "AntBox Pit"} meta={ago(w.sentAt)} />
            ))}
          </Rows>
        ) : (
          <Empty>Nothing sent yet.</Empty>
        )}
      </Panel>
    </div>
  );
}
