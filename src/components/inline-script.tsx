"use client";

/**
 * Runs synchronously during HTML parsing on full page loads. On the client it renders
 * as inert text/plain so React doesn't warn about script tags (see Next.js
 * "Preventing flash before hydration" guide).
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
