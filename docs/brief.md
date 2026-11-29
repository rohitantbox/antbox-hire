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
6. **University relations.** Universities by stage (Intro, Pitch, MoU draft, Signed, Active, Paused), tier, owner and next step; contacts (TPO, faculty, coordinators); a conversation log; MoU dates; campus drives with a funnel (registered, appeared, then shortlisted, offers and joins worked out from applications). Yield per university.
7. **Referrals.** People's referrals arrive in an inbox: take in (creates the candidate and application) or decline. Every stage change sends the status the referrer sees back to People. No referral bonus, ever.
8. **Today.** My interviews, feedback I owe, referrals waiting, stuck applications, offers to approve or send, university follow-ups.
9. **Numbers.** Funnel, conversion by source and by university, time to hire, time in stage, offer acceptance, interviewer pass rate against the panel, demand from Trail and the budget from Finance.
10. **Privacy (DPDP).** Consent recorded per candidate. Not hired → kept for a set time (a setting, default 365 days), then flagged; "Erase" removes personal fields and the CV, and keeps only anonymous numbers.

## Access (granted in People → Roles & access)

| Permission | Can |
|---|---|
| `hire.admin` | Everything, settings, approve offers, override rules |
| `hire.recruiter` | Roles, candidates, pipeline, offers, referrals |
| `hire.campus` | Universities, drives and campus candidates |
| `hire.hiring_manager` | Their own roles and the people on them |
| `hire.interviewer` | Only interviews they're on, and their feedback |

Interview feedback is visible to the hiring team only: never to the candidate, their referrer, or anyone in People.

## Not in Hire

Payroll, invoices or any ledger (Finance). Employee records after joining, letters, onboarding (People). Placing people with clients (Trail). Emailing candidates (later).

## Open questions

| Question | Needed by |
|---|---|
| Scorecard points for each round per track (defaults are in Settings) | Go-live |
| Is the founder chat always the last round for interns, or only for full-time hires? | Go-live |
| Retention for not-hired candidates: 365 days? | Go-live |
| Pit space for hiring to-dos: `HCD` (Hiring & Client Deltas)? | Go-live |
