<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Hire rules for agents

- Rules live as pure functions in `src/lib/rules.ts` and `src/lib/values.ts`, with tests. Screens and server code call them; never re-implement a rule in a page.
- Every change goes through `src/server/*` and writes `audit_log`. Personal candidate fields are logged as "changed", never with their values.
- Other apps: read only through `src/db/views.ts`; write only through `src/server/outbox.ts`. Never touch another schema's tables.
- Inside `db.transaction`, use the transaction for every query (a second connection can deadlock a single-connection pool).
- Run `npm run check` before every push.
