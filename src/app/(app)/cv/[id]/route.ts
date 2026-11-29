import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { applications, candidates, interviewPanel, interviews } from "@/db/schema";
import { getCurrentUser } from "@/lib/session";
import { can } from "@/lib/permissions";
import { getCandidate } from "@/server/candidates";
import { readCv } from "@/server/files";
import { referralCv } from "@/server/referrals";

/** PDFs open in the browser; anything else downloads. The type is forced and never sniffed, so a CV can never render as a page. */
const headers = (mime: string, name: string) => ({
  "content-type": mime === "application/pdf" ? mime : "application/octet-stream",
  "content-disposition": `${mime === "application/pdf" ? "inline" : "attachment"}; filename="${name.replace(/[^\w.\- ]+/g, "_")}"`,
  "cache-control": "private, no-store",
  "x-content-type-options": "nosniff",
});

/**
 * A candidate's CV, for the hiring team on their roles and for anyone interviewing them. Private Blob objects and
 * People's referral files are never linked to directly.
 */
export async function GET(_req: Request, ctx: RouteContext<"/cv/[id]">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not found", { status: 404 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  let c = can(user, "pipeline.view") ? (await getCandidate(user, id))?.c : undefined;
  if (!c) {
    const [onPanel] = await db
      .select({ c: candidates })
      .from(interviewPanel)
      .innerJoin(interviews, eq(interviews.id, interviewPanel.interviewId))
      .innerJoin(applications, eq(applications.id, interviews.applicationId))
      .innerJoin(candidates, eq(candidates.id, applications.candidateId))
      .where(and(eq(interviewPanel.interviewerId, user.id), eq(candidates.id, id)))
      .limit(1);
    c = onPanel?.c;
  }
  if (!c || c.erasedAt) return new Response("Not found", { status: 404 });
  if (c.cvKey) {
    const f = await readCv(c.cvKey).catch(() => null);
    if (!f) return new Response("Not found", { status: 404 });
    return new Response(f.stream, { headers: headers(c.cvMime ?? "application/octet-stream", c.cvName ?? `${c.code}.pdf`) });
  }
  if (c.peopleCvFileId) {
    const f = await referralCv(c.peopleCvFileId).catch(() => null);
    if (!f) return new Response("Not found", { status: 404 });
    return new Response(Buffer.from(f.b64, "base64"), { headers: headers(f.mime, f.name) });
  }
  return new Response("Not found", { status: 404 });
}
