# AntBox Hire

Screening and hiring for AntBox's own people: intern intakes first (the IaaS bench and Academy cohorts), plus internal hires. Campuses, referrals, interviews with scorecards, offers, and the hand-over to AntBox People.

- Plan and decisions: [`docs/brief.md`](docs/brief.md). How Hire talks to the other apps: [`docs/integrations.md`](docs/integrations.md).
- Stack: the same as AntBox People, Trail and Finance. Next.js 16, TypeScript, Tailwind 4, Drizzle, Auth.js (Google, theantbox.com only), Vercel.
- Database: the shared Neon project `antbox-people` (Singapore). Hire's tables live in the `hire` schema. It reads People, Trail and Finance only through views they own, and changes People and Pit only through their internal APIs.
- Access: granted in AntBox People (Settings → Roles & access) with the `hire.*` permissions.

## Run

```bash
npm install
npm run check   # typecheck, lint, tests
npm run dev
```

**Local preview without Neon:** `node scripts/preview-db.mjs .preview-db` builds an in-process Postgres with made-up people and fake versions of the other apps' views. Then set `PGLITE_DIR=.preview-db` and `AUTH_DEV_LOGIN=true` in `.env.local`, run `npm run dev`, and sign in as `rohit@theantbox.com` (admin), `vedang@` (recruiter), `anuja@` (university relations), `ritesh@` (hiring manager) or `ishita@` (interviewer).

**New Neon branch:** run `scripts/setup-db.sql` as the owner, apply the view migrations in People, Trail and Finance, then `npm run db:migrate`.

## What's where

| Screen | What it's for |
|---|---|
| Today | Your interviews, scorecards you owe, offers to approve or send, stuck applications, referrals and campus follow-ups |
| Roles | Intern intakes and internal roles; a board per role from Applied to Hired |
| Candidates | One record per person, Proof of Work first; duplicate check against Hire and People |
| My interviews | Rounds you're on; scorecards are independent until you submit yours |
| Referrals | People's referrals: take in or decline; the referrer follows the status in People |
| Offers | Approval, sent, accepted; accepted means hired and handed to People |
| Universities | Each campus as an account: relationship, contacts, activity, its cohorts and what they add up to |
| Cohorts | Each hiring intake from a campus as an opportunity: stage, target, probability, funnel; a pipeline board per cycle |
| Numbers | Funnel, sources, campuses, speed, offers, interviewer calibration, budget (Finance) and demand (Trail) |

Never commit candidate data (`data/`, `*.xlsx`, `*.csv` are git-ignored).
