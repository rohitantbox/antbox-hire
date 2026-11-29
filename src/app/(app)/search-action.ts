"use server";

import { and, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { cohorts, roles, universities } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { COHORT_STAGES, STAGES, ROLE_STATUSES, UNIVERSITY_STAGES } from "@/lib/values";
import { listCandidates } from "@/server/candidates";
import { visibleRoleIds } from "@/server/scope";

export type SearchHit = { kind: "Candidate" | "Role" | "University" | "Cohort"; label: string; sub: string; href: string };

/** Find a candidate, role or university by name or code. Only what the person may see. */
export async function searchAction(q: string): Promise<SearchHit[]> {
  const user = await requireUser();
  const term = q.trim();
  if (term.length < 2) return [];
  const like = `%${term.replace(/[%_]/g, "")}%`;
  const ids = await visibleRoleIds(user);
  const [people, roleRows, unis, opps] = await Promise.all([
    can(user, "pipeline.view") ? listCandidates(user, { q: term, limit: 6 }) : Promise.resolve([]),
    ids && !ids.length
      ? Promise.resolve([])
      : db
          .select({ id: roles.id, code: roles.code, title: roles.title, status: roles.status })
          .from(roles)
          .where(and(or(ilike(roles.code, like), ilike(roles.title, like), ilike(roles.cohort, like)), ids ? inArray(roles.id, ids) : undefined))
          .orderBy(sql`${roles.status} in ('FILLED','CLOSED')`, roles.code)
          .limit(5),
    can(user, "universities.view")
      ? db.select({ id: universities.id, name: universities.name, city: universities.city, stage: universities.stage }).from(universities).where(or(ilike(universities.name, like), ilike(universities.code, like), ilike(universities.city, like))).limit(5)
      : Promise.resolve([]),
    can(user, "universities.view")
      ? db
          .select({ id: cohorts.id, name: cohorts.name, code: cohorts.code, cycle: cohorts.cycle, stage: cohorts.stage, uni: universities.name })
          .from(cohorts)
          .innerJoin(universities, eq(universities.id, cohorts.universityId))
          .where(or(ilike(cohorts.name, like), ilike(cohorts.code, like), ilike(cohorts.cycle, like), ilike(universities.name, like)))
          .limit(5)
      : Promise.resolve([]),
  ]);
  return [
    ...people.map((p) => ({ kind: "Candidate" as const, label: p.c.fullName, sub: [p.c.code, p.apps[0] ? `${p.apps[0].roleCode} · ${STAGES[p.apps[0].stage]}` : null, p.universityName ?? p.c.collegeName].filter(Boolean).join(" · "), href: `/candidates/${p.c.id}` })),
    ...roleRows.map((r) => ({ kind: "Role" as const, label: r.title, sub: `${r.code} · ${ROLE_STATUSES[r.status]}`, href: `/roles/${r.id}` })),
    ...opps.map((c) => ({ kind: "Cohort" as const, label: c.name, sub: `${c.uni} · ${c.cycle} · ${COHORT_STAGES[c.stage]}`, href: `/cohorts/${c.id}` })),
    ...unis.map((u) => ({ kind: "University" as const, label: u.name, sub: [u.city, UNIVERSITY_STAGES[u.stage]].filter(Boolean).join(" · "), href: `/universities/${u.id}` })),
  ];
}
