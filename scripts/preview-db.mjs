// Local preview database (PGlite, in-process Postgres) so the UI can be checked without Neon.
//   node scripts/preview-db.mjs <pglite-dir>
// The other apps' views are faked as tables, and every person in here is made up. Never point this at real data.
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { randomUUID as id } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const [dir] = process.argv.slice(2);
if (!dir) throw new Error("usage: node scripts/preview-db.mjs <pglite-dir>");
rmSync(dir, { recursive: true, force: true });
const db = new PGlite(dir);
const q = (sql, params = []) => db.query(sql, params);

await db.exec(`
CREATE TABLE public.hire_people_v (id uuid PRIMARY KEY, employee_code text NOT NULL, full_name text NOT NULL, preferred_name text, work_email text NOT NULL, personal_email text, mobile text,
  type text NOT NULL, status text NOT NULL, designation text, department text, manager_id uuid, joining_date date, last_working_day date, rehire_eligible boolean, photo_url text);
CREATE TABLE public.hire_access_v (employee_id uuid NOT NULL, permission text NOT NULL);
CREATE TABLE public.hire_referrals_v (referral_id uuid PRIMARY KEY, referrer_id uuid NOT NULL, referrer_employee_code text, trail_opening_id text, candidate_name text NOT NULL,
  candidate_email text, candidate_mobile text, candidate_linkedin_url text, candidate_current_role text, how_they_know text, note text, cv_file_id uuid, consent_confirmed_at timestamptz,
  status text NOT NULL, created_at timestamptz NOT NULL);
CREATE TABLE public.hire_referral_files_v (id uuid PRIMARY KEY, referral_id uuid NOT NULL, name text NOT NULL, mime text NOT NULL, size int, data bytea);
CREATE TABLE public.hire_demand_v (code text NOT NULL, client_name text NOT NULL, function_name text NOT NULL, forecast boolean NOT NULL, confidence int, still_needed int NOT NULL, needed_by date);
CREATE TABLE public.hire_budget_v (line_id text NOT NULL, role text NOT NULL, headcount int NOT NULL, monthly_cost int NOT NULL, start_month text NOT NULL, end_month text, scenario_name text NOT NULL);
`);

for (const f of readdirSync(new URL("../drizzle", import.meta.url)).filter((f) => f.endsWith(".sql")).sort()) {
  for (const s of readFileSync(new URL(`../drizzle/${f}`, import.meta.url), "utf8").split("--> statement-breakpoint")) if (s.trim()) await db.exec(s);
}

// ── AntBox people (made up) ─────────────────────────────────────────────
let n = 1;
const person = async (full, email, perms, type = "FTE") => {
  const pid = id();
  await q("INSERT INTO hire_people_v (id, employee_code, full_name, work_email, type, status, joining_date) VALUES ($1,$2,$3,$4,$5,'ACTIVE','2025-06-01')", [pid, `ANT-${String(n++).padStart(4, "0")}`, full, email, type]);
  for (const p of perms) await q("INSERT INTO hire_access_v VALUES ($1,$2)", [pid, p]);
  return pid;
};
const rohit = await person("Rohit Kumar Singh", "rohit@theantbox.com", ["hire.admin"]);
const vedang = await person("Vedang Upadhyay", "vedang@theantbox.com", ["hire.recruiter", "hire.interviewer"]);
const anuja = await person("Anuja Mohapatra", "anuja@theantbox.com", ["hire.campus", "hire.interviewer"]);
const ritesh = await person("Ritesh Rath", "ritesh@theantbox.com", ["hire.hiring_manager", "hire.interviewer"]);
const ishita = await person("Ishita Patnaik", "ishita@theantbox.com", ["hire.interviewer"]);
const adarsh = await person("Adarsh Mohanty", "adarsh@theantbox.com", []);

// ── Other apps' views ───────────────────────────────────────────────────
await q(`INSERT INTO hire_demand_v VALUES
  ('KUT-R06','Kutlerri','SDE',false,null,4,'2027-01-15'),
  ('LGT-R11','Light','Inbound & CS',false,null,6,'2027-01-05'),
  ('SKY-P02','Skydo','GTM',true,70,3,'2027-02-01')`);
await q(`INSERT INTO hire_budget_v VALUES
  ('h-cs-lead','Customer success lead',1,90000,'2027-01',null,'FY27 budget'),
  ('h-sde-interns','SDE interns (Jan cohort)',8,25000,'2027-01','2027-07','FY27 budget')`);

// ── Hire data ───────────────────────────────────────────────────────────
const track = async (name) => (await q("SELECT id FROM hire.tracks WHERE name=$1", [name])).rows[0].id;
const counter = {};
const code = (p, w) => `${p}-${String((counter[p] = (counter[p] ?? 0) + 1)).padStart(w, "0")}`;
const daysAgo = (d, h = 10) => new Date(Date.now() - d * 86_400_000 + (h - 10) * 3_600_000).toISOString();
const dateAgo = (d) => new Date(Date.now() - d * 86_400_000).toISOString().slice(0, 10);

const uni = async (name, city, stage, tier, owner, extra = {}) => {
  const uid = id();
  await q(
    `INSERT INTO hire.universities (id, code, name, city, state, stage, tier, owner_id, student_pool, next_step, next_step_on, mou_signed_on, mou_renews_on, created_at)
     VALUES ($1,$2,$3,$4,'Odisha',$5,$6,$7,$8,$9,$10,$11,$12, now() - interval '60 days')`,
    [uid, code("U", 3), name, city, stage, tier, owner, extra.pool ?? null, extra.next ?? null, extra.nextOn ?? null, extra.signed ?? null, extra.renews ?? null],
  );
  return uid;
};
const kiit = await uni("Kalinga Institute of Industrial Technology", "Bhubaneswar", "ACTIVE", 1, anuja, { pool: 2400, next: "Confirm Jan drive slots with the TPO", nextOn: dateAgo(-3), signed: dateAgo(200), renews: dateAgo(-40) });
const iiit = await uni("IIIT Bhubaneswar", "Bhubaneswar", "SIGNED", 1, anuja, { pool: 600, next: "Send the drive brief", nextOn: dateAgo(1), signed: dateAgo(30) });
const soa = await uni("Siksha 'O' Anusandhan (ITER)", "Bhubaneswar", "MOU_DRAFT", 2, anuja, { pool: 1800, next: "Legal review of the MoU", nextOn: dateAgo(-6) });
const nitr = await uni("NIT Rourkela", "Rourkela", "PITCH", 1, rohit, { pool: 900, next: "Pitch to the dean", nextOn: dateAgo(-10) });
await uni("C. V. Raman Global University", "Bhubaneswar", "INTRO", 2, anuja, { pool: 1500, next: "Intro call with placements", nextOn: dateAgo(-2) });
await uni("Silicon University", "Bhubaneswar", "INTRO", 3, null, {});

await q(`INSERT INTO hire.university_contacts (university_id, name, role, title, email, is_primary, last_spoke_on) VALUES
  ($1,'Placement Officer (demo)','TPO','Head of Training & Placement','tpo.demo@example.com',true,$3),
  ($1,'CSE Faculty (demo)','FACULTY','Associate Professor, CSE',null,false,null),
  ($2,'Placement Cell (demo)','TPO','Placement coordinator','placements.demo@example.com',true,$4)`, [kiit, iiit, dateAgo(5), dateAgo(12)]);
await q(`INSERT INTO hire.university_notes (university_id, happened_on, kind, body, by_id) VALUES
  ($1,$3,'VISIT','Campus visit with the TPO. They can give us a slot in the second week of January for final years; pre-final years in April. Asked for a 1-page brief on the SDE track.',$2),
  ($1,$4,'CALL','Agreed the MoU renewal terms in principle. Same as last year.',$2)`, [kiit, anuja, dateAgo(5), dateAgo(40)]);

const sde = await track("SDE"), cs = await track("Inbound & CS"), gtm = await track("GTM");
const role = async (kind, title, trackId, type, headcount, extra = {}) => {
  const rid = id();
  const rounds = kind === "INTERN"
    ? [{ kind: "ASSIGNMENT", name: "Proof of Work assignment" }, { kind: "INTERVIEW", name: "Skills interview" }, { kind: "CULTURE", name: "Culture and values" }]
    : [{ kind: "INTERVIEW", name: "Hiring manager" }, { kind: "ASSIGNMENT", name: "Work sample" }, { kind: "FOUNDER", name: "Founder chat" }];
  await q(
    `INSERT INTO hire.roles (id, code, kind, title, track_id, employment_type, headcount, cohort, location, work_mode, hiring_manager_id, recruiter_id, status, opened_on, target_date, pay_min, pay_max, rounds, referrals_open, budget_line_id, demand_code, description)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Bhubaneswar','Office',$9,$10,'OPEN',$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
    [rid, code(kind === "INTERN" ? "IN" : "AB", 3), kind, title, trackId, type, headcount, extra.cohort ?? null, extra.hm ?? null, vedang, dateAgo(extra.opened ?? 30), extra.target ?? null, extra.min ?? null, extra.max ?? null, JSON.stringify(rounds), extra.referrals ?? false, extra.budget ?? null, extra.demand ?? null, extra.desc ?? null],
  );
  return rid;
};
const rSde = await role("INTERN", "SDE intern, Jan 2027 cohort", sde, "PAID_INTERN", 8, { cohort: "Jan 2027", hm: ritesh, target: dateAgo(-30), min: 20000, max: 25000, budget: "h-sde-interns", demand: "KUT-R06", referrals: true, desc: "Final-year engineers who ship. You'll train in Academy for 4 weeks, then join a SaaS client team on Day 0." });
const rCs = await role("INTERN", "Inbound & CS intern, Jan 2027 cohort", cs, "PAID_INTERN", 6, { cohort: "Jan 2027", hm: ritesh, target: dateAgo(-20), min: 20000, max: 22000, demand: "LGT-R11", referrals: true });
await role("INTERN", "GTM intern, Feb 2027 cohort", gtm, "PAID_INTERN", 3, { cohort: "Feb 2027", target: dateAgo(-60), min: 18000, max: 22000, demand: "SKY-P02", opened: 4 });
const rLead = await role("INTERNAL", "Customer success lead", cs, "FTE", 1, { hm: rohit, target: dateAgo(-25), min: 75000, max: 90000, budget: "h-cs-lead", referrals: true, desc: "Own client health across our IaaS accounts and coach the CS interns." });

// Candidates: invented names, example.com emails, 98000-prefixed numbers.
const first = ["Aarav", "Diya", "Ishaan", "Ananya", "Kabir", "Meera", "Rohan", "Sneha", "Arjun", "Pooja", "Vikram", "Nisha", "Aditya", "Riya", "Karan", "Tanvi", "Siddharth", "Priya", "Yash", "Kavya", "Manish", "Shreya"];
const last = ["Sahoo", "Patra", "Mishra", "Das", "Nayak", "Behera", "Panda", "Rout", "Swain", "Jena", "Pradhan", "Mohanty"];
const unis = [kiit, kiit, iiit, soa, nitr, null];
let ci = 0;
const cand = async (source, extra = {}) => {
  const cid = id();
  const name = `${first[ci % first.length]} ${last[(ci * 5) % last.length]}`;
  const u = extra.uni !== undefined ? extra.uni : unis[ci % unis.length];
  await q(
    `INSERT INTO hire.candidates (id, code, full_name, email, mobile, city, github_url, portfolio_url, university_id, college_name, degree, branch, grad_year, source, referrer_id, consent_at, consent_how, tags, created_at)
     VALUES ($1,$2,$3,$4,$5,'Bhubaneswar',$6,$7,$8,$9,'B.Tech',$10,$11,$12,$13, now(), 'Campus registration form', $14, $15)`,
    [cid, code("C", 4), name, `${name.toLowerCase().replace(" ", ".")}${ci}@example.com`, `+9198000${String(10000 + ci).slice(-5)}`, ci % 3 ? `https://github.com/demo-${ci}` : null, ci % 4 === 0 ? `https://demo-${ci}.example.com` : null, u, u ? null : "Another college", ci % 2 ? "CSE" : "ECE", 2027, source, extra.referrer ?? null, extra.tags ?? "{}", daysAgo(extra.ago ?? 20)],
  );
  ci++;
  return cid;
};
const app = async (cid, rid, stage, ago, extra = {}) => {
  const aid = id();
  const order = ["APPLIED", "SCREENING", "ASSIGNMENT", "INTERVIEW", "OFFER", "HIRED"];
  const furthest = extra.furthest ?? stage;
  await q(
    `INSERT INTO hire.applications (id, code, candidate_id, role_id, stage, stage_changed_at, furthest_stage, reject_reason, withdrawn_by, owner_id, hired_at, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [aid, code("A", 4), cid, rid, stage, daysAgo(ago), furthest, extra.reason ?? null, extra.by ?? null, vedang, stage === "HIRED" ? daysAgo(ago) : null, daysAgo(ago + (extra.span ?? 14))],
  );
  let t = ago + (extra.span ?? 14);
  for (const s of order.slice(0, Math.max(1, order.indexOf(furthest) + 1))) {
    await q("INSERT INTO hire.stage_events (application_id, from_stage, to_stage, by_id, at) VALUES ($1,$2,$3,$4,$5)", [aid, s === "APPLIED" ? null : order[order.indexOf(s) - 1], s, vedang, daysAgo(t)]);
    t = Math.max(ago, t - Math.ceil((extra.span ?? 14) / 5));
  }
  if (stage === "REJECTED" || stage === "WITHDRAWN") await q("INSERT INTO hire.stage_events (application_id, from_stage, to_stage, by_id, at) VALUES ($1,$2,$3,$4,$5)", [aid, furthest, stage, vedang, daysAgo(ago)]);
  return aid;
};
const interview = async (aid, kind, name, when, status, panel, votes = []) => {
  const iid = id();
  await q(
    `INSERT INTO hire.interviews (id, code, application_id, kind, name, status, scheduled_at, due_on, meeting_url, brief_url, submission_url, submitted_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [iid, code("IV", 4), aid, kind, name, status, kind === "ASSIGNMENT" ? null : when, kind === "ASSIGNMENT" ? when.slice(0, 10) : null, kind === "ASSIGNMENT" ? null : "https://meet.google.com/demo-preview", kind === "ASSIGNMENT" ? "https://example.com/brief" : null, kind === "ASSIGNMENT" && status === "DONE" ? "https://github.com/demo/assignment" : null, kind === "ASSIGNMENT" && status === "DONE" ? when : null],
  );
  for (const p of panel) await q("INSERT INTO hire.interview_panel (interview_id, interviewer_id) VALUES ($1,$2)", [iid, p]);
  for (const [p, overall, s] of votes) {
    const scores = kind === "ASSIGNMENT" ? { "Quality of work": s, Thinking: s, Ownership: Math.min(4, s + 1) } : kind === "CULTURE" ? { Ownership: s, Coachability: s, Hunger: s } : kind === "SCREEN" ? { Communication: s, Motivation: s, Availability: 4 } : { "Skills for the role": s, "Problem solving": s, Communication: Math.max(1, s - 1), "Learning speed": s };
    await q("INSERT INTO hire.feedback (interview_id, author_id, scores, overall, strengths, concerns, submitted_at) VALUES ($1,$2,$3,$4,$5,$6,$7)", [iid, p, JSON.stringify(scores), overall, s >= 3 ? "Walked through their project clearly; handled the follow-up question on edge cases well." : null, s < 3 ? "Struggled to explain why they chose this approach." : "Needs more practice explaining trade-offs to a non-technical client.", when]);
  }
  return iid;
};

// SDE intake: a full pipeline.
for (let i = 0; i < 4; i++) await app(await cand("CAMPUS", { ago: 3 + i }), rSde, "APPLIED", 2 + i, { span: 1 });
for (let i = 0; i < 3; i++) {
  const a = await app(await cand("CAMPUS", { ago: 12 }), rSde, "SCREENING", 3 + i * 4);
  if (i === 0) await interview(a, "SCREEN", "Screening call", daysAgo(-1, 15), "SCHEDULED", [vedang]);
}
for (let i = 0; i < 3; i++) {
  const a = await app(await cand(i === 2 ? "LEADERBOARD" : "CAMPUS", { ago: 18 }), rSde, "ASSIGNMENT", 4 + i);
  await interview(a, "SCREEN", "Screening call", daysAgo(9), "DONE", [vedang], [[vedang, "YES", 3]]);
  await interview(a, "ASSIGNMENT", "Proof of Work assignment", daysAgo(i === 0 ? 1 : -3), i === 0 ? "DONE" : "SCHEDULED", [ritesh], []);
}
const ivApp = await app(await cand("CAMPUS", { ago: 25, tags: "{hackathon-winner,react}" }), rSde, "INTERVIEW", 3);
await interview(ivApp, "SCREEN", "Screening call", daysAgo(15), "DONE", [vedang], [[vedang, "STRONG_YES", 4]]);
await interview(ivApp, "ASSIGNMENT", "Proof of Work assignment", daysAgo(8), "DONE", [ritesh], [[ritesh, "YES", 3]]);
await interview(ivApp, "INTERVIEW", "Skills interview", daysAgo(0, 8), "DONE", [ritesh, rohit, ishita], [[ritesh, "YES", 3]]);
const ivApp2 = await app(await cand("ACADEMY", { ago: 22 }), rSde, "INTERVIEW", 2);
await interview(ivApp2, "INTERVIEW", "Skills interview", daysAgo(-1, 16), "SCHEDULED", [rohit, ritesh]);
const offerApp = await app(await cand("CAMPUS", { ago: 30 }), rSde, "OFFER", 1);
await interview(offerApp, "INTERVIEW", "Skills interview", daysAgo(4), "DONE", [ritesh, ishita], [[ritesh, "STRONG_YES", 4], [ishita, "YES", 3]]);
await q("INSERT INTO hire.offers (code, application_id, status, monthly_pay, joining_date, end_date, approval_reasons, created_by_id) VALUES ($1,$2,'PENDING_APPROVAL',27000,$3,'2027-07-15',$4,$5)", [code("OF", 3), offerApp, dateAgo(-35), ["Above the role's band (₹25,000 a month)", "Above the budget line in Finance (₹25,000 a month)"], vedang]);
for (let i = 0; i < 2; i++) {
  const h = await app(await cand("CAMPUS", { ago: 45 }), rSde, "HIRED", 6 + i * 3, { span: 18 });
  await q("INSERT INTO hire.offers (code, application_id, status, monthly_pay, joining_date, end_date, approval_reasons, approved_by_id, sent_at, responded_at, employee_id, employee_code) VALUES ($1,$2,'ACCEPTED',25000,$3,'2027-07-15','{}',$4, now() - interval '9 days', now() - interval '6 days', $5, $6)", [code("OF", 3), h, dateAgo(-35), rohit, id(), `ANT-${String(200 + i)}`]);
}
for (const [reason, at] of [["SKILLS", "INTERVIEW"], ["NO_SUBMISSION", "ASSIGNMENT"], ["COMMUNICATION", "SCREENING"], ["SKILLS", "ASSIGNMENT"]]) await app(await cand("CAMPUS", { ago: 40 }), rSde, "REJECTED", 10, { furthest: at, reason });
await app(await cand("JOB_BOARD", { ago: 30 }), rSde, "WITHDRAWN", 12, { furthest: "SCREENING", by: "THEM" });

// CS intake.
for (let i = 0; i < 3; i++) await app(await cand(i ? "CAMPUS" : "DIRECT", { ago: 10 }), rCs, i ? "SCREENING" : "APPLIED", 9 + i);
const csIv = await app(await cand("REFERRAL", { ago: 14, referrer: adarsh, uni: null }), rCs, "INTERVIEW", 4);
await interview(csIv, "INTERVIEW", "Skills interview", daysAgo(2, 11), "DONE", [vedang, anuja], [[anuja, "NO", 2]]);
const csHired = await app(await cand("CAMPUS", { ago: 50 }), rCs, "HIRED", 15, { span: 20 });
await q("INSERT INTO hire.offers (code, application_id, status, monthly_pay, joining_date, end_date, approval_reasons, sent_at, responded_at, employee_id, employee_code) VALUES ($1,$2,'ACCEPTED',22000,$3,'2027-07-15','{}', now() - interval '18 days', now() - interval '15 days', $4, 'ANT-0207')", [code("OF", 3), csHired, dateAgo(-35), id()]);

// Internal hire.
const lead = await app(await cand("LINKEDIN", { ago: 12, uni: null }), rLead, "INTERVIEW", 2);
await interview(lead, "INTERVIEW", "Hiring manager", daysAgo(5), "DONE", [rohit], [[rohit, "YES", 3]]);
await interview(lead, "FOUNDER", "Founder chat", daysAgo(-2, 12), "SCHEDULED", [rohit]);
await app(await cand("REFERRAL", { ago: 6, referrer: ritesh, uni: null }), rLead, "SCREENING", 5);

// Referrals waiting in People's view.
await q(`INSERT INTO hire_referrals_v (referral_id, referrer_id, referrer_employee_code, trail_opening_id, candidate_name, candidate_email, candidate_mobile, candidate_current_role, how_they_know, note, consent_confirmed_at, status, created_at) VALUES
  ($1,$2,'ANT-0006',$3,'Preview Referral One','preview.one@example.com','+919800099001','Final-year B.Tech, built a CRM for their college fest','STUDIED_TOGETHER','Ships fast, great with people.', now(), 'SUBMITTED', now() - interval '5 days'),
  ($4,$5,'ANT-0004',$6,'Preview Referral Two','preview.two@example.com',null,'SDR at a SaaS startup','WORKED_TOGETHER','Wants to move into CS.', now(), 'SUBMITTED', now() - interval '1 day'),
  ($7,$2,'ANT-0006',null,'Preview Referral Three','preview.three@example.com',null,'Pre-final year, ECE','FRIEND',null, now(), 'SUBMITTED', now() - interval '2 days')`, [id(), adarsh, rSde, id(), ritesh, rLead, id()]);

// Cohorts: the opportunities on each university account. Targets roll up into the hiring plan.
const cohort = async (uni, name, cycle, trackId, roleId, stage, target, prob, extra = {}) => {
  const cid = id();
  await q(
    `INSERT INTO hire.cohorts (id, code, university_id, name, cycle, track_id, role_id, stage, target, probability, mode, drive_on, join_by, owner_id, registered, appeared, next_step, next_step_on, lost_reason, closed_on)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
    [cid, code("CH", 3), uni, name, cycle, trackId, roleId, stage, target, prob, extra.mode ?? "ON_CAMPUS", extra.drive ?? null, extra.join ?? "2027-01-04", extra.owner ?? anuja, extra.registered ?? null, extra.appeared ?? null, extra.next ?? null, extra.nextOn ?? null, extra.lost ?? null, extra.closed ?? null],
  );
  return cid;
};
const C27 = "2027 placements";
const chKiitSde = await cohort(kiit, "SDE, Jan 2027", C27, sde, rSde, "DRIVE", 5, 90, { drive: dateAgo(3), registered: 180, appeared: 95, next: "Share the shortlist with the TPO", nextOn: dateAgo(-1) });
const chIiitSde = await cohort(iiit, "SDE, Jan 2027", C27, sde, rSde, "COMMITTED", 3, 80, { mode: "VIRTUAL", drive: dateAgo(-16), next: "Send the drive brief", nextOn: dateAgo(1) });
const chKiitCs = await cohort(kiit, "Inbound & CS, Jan 2027", C27, cs, rCs, "WON", 3, 100, { drive: dateAgo(25), registered: 120, appeared: 70, closed: dateAgo(10) });
await cohort(soa, "SDE, Jan 2027", C27, sde, rSde, "PROPOSAL", 4, 50, { next: "Follow up on the proposal", nextOn: dateAgo(-4) });
await cohort(nitr, "SDE, Jan 2027", C27, sde, rSde, "TALKING", 3, 25, { owner: rohit, next: "Pitch to the dean", nextOn: dateAgo(-10) });
await cohort(soa, "Inbound & CS, Jan 2027", C27, cs, rCs, "IDENTIFIED", 3, 10);
await cohort(iiit, "GTM, Feb 2027", C27, gtm, null, "LOST", 2, 0, { lost: "POLICY", closed: dateAgo(8) });
await cohort(kiit, "SDE, Jul 2027", "2027 summer", sde, null, "IDENTIFIED", 6, 10, { join: "2027-07-05" });
await q("UPDATE hire.roles SET headcount_from_cohorts = true WHERE id IN ($1, $2)", [rSde, rCs]);
await q(`UPDATE hire.roles r SET headcount = greatest(1, (SELECT coalesce(sum(target),0) FROM hire.cohorts c WHERE c.role_id = r.id AND c.stage <> 'LOST')) WHERE headcount_from_cohorts`);
// Tag campus candidates with their cohort.
await q("UPDATE hire.applications a SET cohort_id = $1 FROM hire.candidates c WHERE c.id = a.candidate_id AND a.role_id = $2 AND c.university_id = $3", [chKiitSde, rSde, kiit]);
await q("UPDATE hire.applications a SET cohort_id = $1 FROM hire.candidates c WHERE c.id = a.candidate_id AND a.role_id = $2 AND c.university_id = $3", [chIiitSde, rSde, iiit]);
await q("UPDATE hire.applications a SET cohort_id = $1 FROM hire.candidates c WHERE c.id = a.candidate_id AND a.role_id = $2 AND c.university_id = $3", [chKiitCs, rCs, kiit]);
await q("UPDATE hire.applications SET cohort_id = $1 WHERE id = $2", [chKiitCs, csHired]);
await q("UPDATE hire.candidates c SET cohort_id = a.cohort_id FROM hire.applications a WHERE a.candidate_id = c.id AND a.cohort_id IS NOT NULL");
await q(`INSERT INTO hire.university_notes (university_id, cohort_id, happened_on, kind, body, by_id) VALUES ($1,$2,$3,'MEETING','Drive day went well: 95 took the test, 14 cleared it. Interviews on campus next week.',$4)`, [kiit, chKiitSde, dateAgo(3), anuja]);
await q("UPDATE hire.code_counters SET last = last");
for (const [p, l] of Object.entries(counter)) await q("INSERT INTO hire.code_counters (scope, last) VALUES ($1,$2) ON CONFLICT (scope) DO UPDATE SET last = excluded.last", [p, l]);

const r = await q("SELECT (SELECT count(*) FROM hire.candidates) candidates, (SELECT count(*) FROM hire.applications) applications, (SELECT count(*) FROM hire.interviews) interviews, (SELECT count(*) FROM hire.feedback) feedback");
console.log(r.rows[0]);
await db.close();
