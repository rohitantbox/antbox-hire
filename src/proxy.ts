import { NextResponse } from "next/server";
import { auth } from "@/auth";

const PUBLIC_PATHS = ["/login", "/api/auth", "/api/cron"];

/**
 * Optimistic check only: send signed-out visitors to /login. Real authorization
 * happens on the server for every page and action (see lib/session.ts).
 */
export const proxy = auth((req) => {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
  if (!req.auth) {
    const url = new URL("/login", req.nextUrl.origin);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
});

export const config = {
  // Static assets only; anchored so a future route like /icons-admin isn't accidentally skipped.
  matcher: ["/((?!_next/static/|_next/image|favicon\\.ico$|icon\\.png$|apple-icon\\.png$|manifest\\.webmanifest$|brand/).*)"],
};
