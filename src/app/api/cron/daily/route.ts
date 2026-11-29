import { timingSafeEqual } from "node:crypto";
import { runDaily } from "@/server/daily";

/** Vercel cron (see vercel.json). Vercel sends CRON_SECRET as a bearer token once it's set. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || given.length !== want.length || !timingSafeEqual(Buffer.from(given), Buffer.from(want))) return new Response("Unauthorized", { status: 401 });
  try {
    const r = await runDaily();
    return Response.json({ ok: true, ...r });
  } catch (e) {
    console.error("daily job failed", e);
    return Response.json({ ok: false }, { status: 500 });
  }
}
