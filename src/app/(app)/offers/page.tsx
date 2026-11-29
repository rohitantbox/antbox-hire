import type { Metadata } from "next";
import Link from "next/link";
import { HandCoins } from "lucide-react";
import { requireCapability } from "@/lib/session";
import { rupees } from "@/lib/rules";
import { ago, day, OfferBadge } from "@/components/hire";
import { Empty, Flag, Panel, Row, Rows } from "@/components/kit";
import { PageHeader } from "@/components/ui";
import { LinkTabs } from "@/components/tab-nav";
import { listOffers, settleHandOvers } from "@/server/pipeline";

export const metadata: Metadata = { title: "Offers" };

export default async function OffersPage({ searchParams }: PageProps<"/offers">) {
  const user = await requireCapability("offers.view");
  const sp = await searchParams;
  const all = sp.tab === "all";
  await settleHandOvers().catch((e) => console.error("hand-over retry failed", e));
  const rows = await listOffers(user, { all });
  const groups = [
    { key: "PENDING_APPROVAL", title: "Waiting for approval", tone: "bad" as const },
    { key: "APPROVED", title: "Approved: send them", tone: "warn" as const },
    { key: "SENT", title: "Sent: waiting for an answer", tone: "brand" as const },
    { key: "ACCEPTED", title: "Accepted", tone: "ok" as const },
    { key: "DRAFT", title: "Drafts", tone: undefined },
  ];
  const pending = rows.filter((r) => r.o.status === "PENDING_APPROVAL").length;
  return (
    <>
      <PageHeader
        title="Offers"
        description={pending ? <><Flag tone="bad">{pending} waiting for approval</Flag>. Approvals go to Pit too.</> : "Every live offer, from approval to joining."}
        tabs={<LinkTabs tabs={[{ href: "/offers", label: "Live", active: !all }, { href: "/offers?tab=all", label: "All", active: all }]} />}
      />
      {rows.length ? (
        <div className="space-y-10">
          {(all ? [{ key: "*", title: "Every offer", tone: undefined }] : groups).map((g) => {
            const list = g.key === "*" ? rows : rows.filter((r) => r.o.status === g.key);
            if (!list.length) return null;
            return (
              <Panel key={g.key} title={g.title} tone={g.tone} count={list.length}>
                <Rows>
                  {list.map(({ o, c, r, a }) => (
                    <Row
                      key={o.id}
                      href={`/applications/${a.id}`}
                      title={`${c.fullName} · ${r.title}`}
                      why={`${o.code} · ${rupees(o.monthlyPay)} a month · joins ${day(o.joiningDate)}${o.status === "ACCEPTED" ? (o.employeeCode ? ` · in People as ${o.employeeCode}` : " · waiting for People") : ""}`}
                      meta={ago(o.updatedAt)}
                      trailing={<OfferBadge status={o.status} />}
                    />
                  ))}
                </Rows>
              </Panel>
            );
          })}
        </div>
      ) : (
        <Empty icon={<HandCoins size={18} />}>
          No live offers. Move someone to <Link href="/roles" className="text-brand">Offer</Link> once the panel is in.
        </Empty>
      )}
    </>
  );
}
