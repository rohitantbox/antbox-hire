import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { toCsv } from "@/lib/csv";
import { todayIST } from "@/lib/dates";
import { CANDIDATE_SOURCES, STAGES } from "@/lib/values";
import { listCandidates } from "@/server/candidates";
import { audit } from "@/server/audit";

/** CSV of a list, with the same filters as the screen. Recruiters and admins only; every export is logged. */
export async function GET(req: Request, ctx: RouteContext<"/api/export/[list]">) {
  const user = await getCurrentUser();
  const { list } = await ctx.params;
  if (!user || !can(user, "pipeline.all") || list !== "candidates") return new Response("Not found", { status: 404 });
  const sp = new URL(req.url).searchParams;
  const f = Object.fromEntries(["q", "source", "universityId", "stage", "roleId", "tag"].map((k) => [k, sp.get(k) ?? ""]));
  const rows = await listCandidates(user, { ...f, limit: 5000 });
  const csv = toCsv(
    ["Code", "Name", "Email", "Mobile", "City", "Source", "University or college", "Degree", "Branch", "Graduates", "GitHub", "Portfolio", "LinkedIn", "Roles and stages", "Added"],
    rows.map(({ c, universityName, apps }) => [
      c.code,
      c.fullName,
      c.email,
      c.mobile,
      c.city,
      CANDIDATE_SOURCES[c.source],
      universityName ?? c.collegeName,
      c.degree,
      c.branch,
      c.gradYear,
      c.githubUrl,
      c.portfolioUrl,
      c.linkedinUrl,
      apps.map((a) => `${a.roleCode}: ${STAGES[a.stage]}`).join("; "),
      c.createdAt.toISOString().slice(0, 10),
    ]),
  );
  await audit({ actorId: user.id, action: "export.candidates", entity: "export", entityId: null, changes: { rows: { from: null, to: rows.length }, filters: { from: null, to: f } } });
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="hire-candidates-${todayIST()}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
