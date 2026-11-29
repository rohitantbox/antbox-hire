# How Hire talks to People, Trail, Finance and Pit

Hire never reads another app's tables and never writes to another app's database. It **reads views** the other app owns and grants to `hire_app`, and it **calls internal APIs** through its outbox (`hire.outbox`). Every outgoing call is stored first, sent, and retried daily until accepted. Waiting and refused calls are listed in Settings → Connections.

```
            reads views                          calls APIs (outbox, retried)
People  ──hire_people_v, hire_access_v──▶  Hire  ──/api/internal/openings──────────▶ People
        ──hire_referrals_v (+ files)────▶        ──/api/internal/referrals/:id/status▶ People
Trail   ──cs.hire_demand_v──────────────▶        ──/api/internal/referrals/:id/hired─▶ People
Finance ──finance.hire_budget_v─────────▶        ──/api/internal/joiners (to build)──▶ People
                                                 ──/api/internal/items───────────────▶ Pit
```

## Views (ready, in `docs/companion/*.patch`)

| App | View | What Hire uses it for | Patch |
|---|---|---|---|
| People | `hire_people_v` | Sign-in, pickers (owners, panels), duplicate check against employees | `antbox-people-hire-views.patch` (migration 0031) |
| People | `hire_access_v` | Who holds `hire.*`, granted directly or through an access role | same |
| People | `hire_referrals_v`, `hire_referral_files_v` | The referrals inbox and referral CVs | same |
| Trail | `cs.hire_demand_v` | Open client requests and projected demand, to plan intakes and show coverage | `antbox-trail-hire-demand.patch` (migration 0014) |
| Finance | `finance.hire_budget_v` | Budget lines: roles link to a line, offers above it need approval | `antbox-finance-hire-budget.patch` (migration 0013) |

The People patch also adds the `hire.*` permission keys (grouped under "Hire" on the grant screens, never part of a base role) and lets the internal API tell Trail and Hire apart in its audit log (`x-caller-app: hire`). Checked: People's typecheck, lint and 125 tests pass with it, and all five views were run against stub tables.

Hire works without any of these: a missing view shows as "Not connected" and the screens that need it say so.

## People internal API

Same shared secret as Trail (`INTERNAL_API_SECRET`), same idempotency rules. Hire sends `x-caller-app: hire` and the person as `x-trail-user`.

| Call | When | Exists in People |
|---|---|---|
| `POST /api/internal/openings` | A role is saved with "Open for referrals" (or closed). `trail_opening_id` = Hire's role id | Yes |
| `POST /api/internal/referrals/{id}/status` | Taken in (RECEIVED), each stage change (IN_REVIEW, INTERVIEWING, OFFERED), declined (NOT_PROCEEDING / DUPLICATE), withdrawn | Yes |
| `POST /api/internal/referrals/{id}/hired` | After People has created the joiner | Yes |
| `POST /api/internal/joiners` | An offer is accepted | **No, still to build** |

### `POST /api/internal/joiners` (to build in People)

Hire sends:

```json
{
  "source": "hire",
  "hire_offer_code": "OF-012",
  "hire_candidate_code": "C-0041",
  "existing_employee_id": null,
  "full_name": "…",
  "personal_email": "…",
  "mobile": "+91…",
  "type": "PAID_INTERN",
  "designation": "SDE intern, Jan 2027 cohort",
  "cohort": "Jan 2027",
  "manager_id": "<People employee id or null>",
  "joining_date": "2027-01-04",
  "internship_start": "2027-01-04",
  "internship_end": "2027-07-15",
  "monthly_pay": 25000,
  "bench": true,
  "referral_id": "<People referral id or null>",
  "idempotency_key": "joiner:<offer id>"
}
```

and expects `{ "id": "<employee id>", "employee_code": "ANT-0207" }` back. Hire stores both on the offer, then calls `/referrals/{id}/hired`.

Suggested behaviour, matching Trail's brief: match an existing employee on personal email or mobile (refuse if `rehire_eligible` is false), otherwise create an ONBOARDING employee and start the onboarding workflow. `existing_employee_id` set means an internal move: update designation, type and manager instead of creating anyone. `bench: true` sets the current client to the Bench account.

**Decision needed before building it:** `createEmployee` requires a company work email, and a new intern doesn't have one on the day they accept. The options are: People generates one (`firstname.lastname@`), the joiner is created with a placeholder and HR sets it during onboarding, or the joiner lands as a request HR completes. Until this exists, accepted offers wait in Settings → Connections as "People answered 404"; nothing is lost, and they go through by themselves once the endpoint ships.

## Pit

`POST /api/internal/items` with Hire's key (`hire:<key>` in Pit's `INTERNAL_API_KEYS`). Each to-do is sent once (the outbox key), into the space in Settings (default `HCD`, Hiring & Client Deltas):

| To-do | Owner | When |
|---|---|---|
| Approve the offer for X | The approver in Settings (or triage) | An offer needs approval |
| Feedback for X: round | The interviewer | Their scorecard is past the due hours (daily job) |
| University: next step | The relationship owner | The account's next step date arrives (daily job) |
| University, cohort: next step | The cohort's owner | A cohort's next step date arrives (daily job) |

Pit has no "close from the calling app" yet, so these are closed in Pit. If Pit adds an upsert like Trail's `PUT /api/internal/todos`, Hire can switch to it so done work closes by itself.

## Deploying

1. Neon: run `scripts/setup-db.sql` as `people_owner` (creates `hire_app`, the `hire` schema and the `hire_login` user).
2. Apply the three companion migrations in People, Trail and Finance (each grants its views to `hire_app`).
3. `npm run db:migrate` in Hire with `DIRECT_DATABASE_URL` set to `hire_login`.
4. Vercel project `antbox-hire`: env vars from `.env.example`, a private Blob store for CVs, the cron in `vercel.json`, and `https://<hire-domain>/api/auth/callback/google` added to People's Google OAuth client.
5. Grant `hire.admin` to yourself in People. Pit: add `hire:<key>` to `INTERNAL_API_KEYS`.
