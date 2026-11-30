# AntBox Hire: Brief v1

29 Nov 2026 · @Rohit

Hire is where AntBox finds, screens and hires its **own** people: interns first (the IaaS bench, Academy cohorts and our own teams), plus the occasional full-time or internal hire. It took over the "AntBox hiring" and "Universities" screens that left Trail on 17 Nov (`antbox-trail@a02428d`).

## The one point

Everyone we consider, from the first touch to the day they join, lives in Hire. The day they accept, Hire hands them to People, and from then on People is the record of them and Trail places them with clients.

## Who owns what

| Fact | Owner | How Hire uses it |
|---|---|---|
| Roles we hire for, candidates, applications, interviews, scorecards, feedback, offers, universities, campus drives | **Hire** (`hire` schema) | |
| Employees, who can use Hire, referrals and the referrer | **People** | Reads `hire_people_v`, `hire_access_v`, `hire_referrals_v`, `hire_referral_files_v`. Writes only through People's internal API |
| Client requests (demand for interns) | **Trail** | Reads `hire_demand_v` to show what the bench must cover |
| The budget: hiring lines in the budget scenario | **Finance** | Reads `hire_budget_v` to compare roles and offers with the plan |
| Work and reminders | **Pit** | Sends to-dos through `POST /api/internal/items` |

Rules (same as Trail):
1. Hire reads other apps only through views they own, never their tables.
2. Hire changes another app only through that app's internal API, through an outbox that retries.
3. No other app reads the `hire` schema.

## What's in v1

1. **Roles.** Intern or internal; track (SDE, Inbound & CS, Data Analytics, GTM, RevOps, Ops & Delivery); headcount, cohort, hiring manager, recruiter, stipend band, target date; the interview rounds. Open for referrals (shows in People) and for campus.
2. **Candidates.** One record per person with Proof of Work links (GitHub, portfolio), university, degree and year, source, consent, CV (Vercel Blob, private). Duplicate check on email and mobile, against People's employees too.
3. **Pipeline.** Applied → Screening → Assignment → Interview → Offer → Hired, or Rejected / Withdrawn with a reason. A board per role. One open application per person per role.
4. **Interviews and scorecards.** Rounds with a panel, a time and a link (one-click Google Calendar invite). Each interviewer scores the round's scorecard points 1–4 and gives an overall call.
   - Independent feedback: you see the panel's feedback only after submitting yours.
   - Feedback before a decision: no offer or rejection after an interview until the panel has submitted. An admin can override with a logged reason.
   - Conflict of interest: a referrer can't sit on their candidate's panel.
   - Assignments (Proof of Work): brief link, due date, submission link.
5. **Offers.** Stipend or CTC, joining and end dates. Needs an admin's approval when it's above the role's band, over the budget line, or for a full-time hire. Accepted → **handed to People** as an onboarding joiner; the referral is marked Hired.
6. **University relations, run like a CRM.**
   - **Each university is an account:** relationship stage (Intro, Pitch, MoU draft, Signed, Active, Paused), tier, owner, next step, MoU dates, contacts (TPO, faculty, coordinators), and one activity log across everything with that campus.
   - **Each cohort is an opportunity on the account:** one hiring intake from that campus in a hiring cycle (e.g. "SDE, Jan 2027" in "2027 placements"). It has a pipeline stage (Identified → Talking → Proposal sent → Committed → Drive on → Closed: hired, or Closed: lost with a reason), a **target number of hires**, a probability (from the stage, editable), drive and joining dates, an owner, the role it fills and its own next step. Its funnel (registered, appeared, candidates, screened, interviewed, offered, hired) is worked out from the people tagged with it.
   - **Targets roll up into what we're hiring for.** Per cycle, per track, per university and per role: target (every cohort not lost; a closed-as-hired one counts what it actually hired), committed (the campus said yes), forecast (open targets × probability, plus hires made), hired, and still to hire. An intern role can take its headcount from its cohorts, so adding, growing or losing a cohort changes how many the role hires for.
   - A pipeline board of every cohort by stage, filtered by cycle, with each column's target and forecast.
7. **Referrals.** People's referrals arrive in an inbox: take in (creates the candidate and application) or decline. Every stage change sends the status the referrer sees back to People. No referral bonus, ever.
8. **Today.** The current cycle's hiring plan, my interviews, feedback I owe, referrals waiting, stuck applications, offers to approve or send, drives coming up, account and cohort follow-ups.
9. **Numbers.** The hiring plan by cycle and track, funnel, conversion by source and by university, time to hire, time in stage, offer acceptance, interviewer pass rate against the panel, demand from Trail and the budget from Finance.
10. **Privacy (DPDP).** Consent recorded per candidate. Not hired → kept for a set time (a setting, default 365 days), then flagged; "Erase" removes personal fields and the CV, and keeps only anonymous numbers.

## Access (granted in People → Roles & access)

| Permission | Can |
|---|---|
| `hire.admin` | Everything, settings, approve offers, override rules |
| `hire.recruiter` | Roles, candidates, pipeline, offers, referrals |
| `hire.campus` | Universities and cohorts; intern roles; candidates who came through a university or cohort, or that they added. No export |
| `hire.hiring_manager` | Their own roles and the people on them |
| `hire.interviewer` | Only interviews they're on, and their feedback |

Interview feedback is visible to the hiring team only: never to the candidate, their referrer (even if they're on the hiring team), or anyone in People.

Guard rails, enforced on the server:
- Hired only by accepting an offer; a closed application reopens into the process, never to Offer or Hired.
- No offer or rejection after interviews until the panel has scored (admin override, logged). A held round can't be cancelled or a panelist dropped to get around it.
- Scorecards: only after the round happened, never by the candidate's referrer, locked once anyone else on the panel has scored, and locked once the application is decided.
- Offers: one live offer per application; none beyond the role's headcount; nobody approves their own; only admins change what decides approval (pay band, budget line, type). Accepting needs the application at Offer, and closes the person's other applications.
- Retention dates for everyone not hired, including people never put on a role; erasing scrubs notes, scorecard text and their name in outgoing messages.

## Not in Hire

Payroll, invoices or any ledger (Finance). Employee records after joining, letters, onboarding (People). Placing people with clients (Trail). Emailing candidates (later).

## Open questions

| Question | Needed by |
|---|---|
| Scorecard points for each round per track (defaults are in Settings) | Go-live |
| Is the founder chat always the last round for interns, or only for full-time hires? | Go-live |
| Retention for not-hired candidates: 365 days? | Go-live |
| Pit space for hiring to-dos: `HCD` (Hiring & Client Deltas)? | Go-live |
