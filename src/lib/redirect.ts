/** Only allow redirects back into this app (blocks //evil.com, /\evil.com, javascript: and friends). */
export function safeNext(next: string | undefined) {
  if (!next || !next.startsWith("/") || /[\\\u0000-\u001f]/.test(next)) return "/";
  try {
    const base = "https://people.invalid";
    const url = new URL(next, base);
    return url.origin === base ? `${url.pathname}${url.search}` : "/";
  } catch {
    return "/";
  }
}
