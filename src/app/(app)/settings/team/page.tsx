import type { Metadata } from "next";
import { requireCapability } from "@/lib/session";
import { HIRE_PERMISSIONS, ROLE_LABEL } from "@/lib/permissions";
import { Panel, Row, Rows, Empty } from "@/components/kit";
import { Avatar, Badge } from "@/components/ui";
import { hireTeam } from "@/server/people";
import { appUrl } from "@/server/outbox";

export const metadata: Metadata = { title: "Who has access" };

export default async function TeamPage() {
  await requireCapability("settings.manage");
  const team = await hireTeam();
  const people = appUrl("PEOPLE", "/settings");
  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_340px]">
      <Panel title="Who can use Hire" count={team.length}>
        {team.length ? (
          <Rows>
            {team.map((p) => (
              <Row
                key={p.id}
                lead={<Avatar name={p.name} src={p.photoUrl} size={30} />}
                title={p.name}
                why={p.email}
                trailing={
                  <span className="flex flex-wrap justify-end gap-1">
                    {ROLE_LABEL.filter(([k]) => p.permissions.includes(k)).map(([k, label]) => (
                      <Badge key={k} tone={k === "hire.admin" ? "brand" : "neutral"}>
                        {label}
                      </Badge>
                    ))}
                  </span>
                }
              />
            ))}
          </Rows>
        ) : (
          <Empty>No one yet.</Empty>
        )}
      </Panel>
      <aside className="rounded-[14px] border border-line bg-surface p-4 text-[13px]">
        <h2 className="mb-2 font-semibold">Granting access</h2>
        <p className="text-ink-2">
          Access is granted in AntBox People, under Settings → Roles & access, so leaving AntBox ends it everywhere at once.{" "}
          {people ? (
            <a href={people} target="_blank" rel="noreferrer" className="text-brand">
              Open People
            </a>
          ) : null}
        </p>
        <dl className="mt-4 space-y-2.5">
          {Object.entries(HIRE_PERMISSIONS).map(([k, v]) => (
            <div key={k}>
              <dt className="font-mono text-[12px] text-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
