CREATE SCHEMA IF NOT EXISTS "hire";
--> statement-breakpoint
CREATE TABLE "hire"."applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"candidate_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"cohort_id" uuid,
	"stage" text DEFAULT 'APPLIED' NOT NULL,
	"stage_changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"furthest_stage" text DEFAULT 'APPLIED' NOT NULL,
	"reject_reason" text,
	"reject_note" text,
	"withdrawn_by" text,
	"owner_id" uuid,
	"hired_at" timestamp with time zone,
	"override_reason" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "applications_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hire"."audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"changes" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hire"."candidates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"full_name" text NOT NULL,
	"email" text,
	"mobile" text,
	"city" text,
	"linkedin_url" text,
	"github_url" text,
	"portfolio_url" text,
	"university_id" uuid,
	"college_name" text,
	"degree" text,
	"branch" text,
	"grad_year" integer,
	"current_role" text,
	"source" text NOT NULL,
	"source_detail" text,
	"cohort_id" uuid,
	"referral_id" uuid,
	"referrer_id" uuid,
	"employee_id" uuid,
	"owner_id" uuid,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"consent_at" timestamp with time zone,
	"consent_how" text,
	"retain_until" date,
	"erased_at" timestamp with time zone,
	"cv_key" text,
	"cv_name" text,
	"cv_mime" text,
	"cv_size" integer,
	"people_cv_file_id" uuid,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "candidates_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hire"."code_counters" (
	"scope" text PRIMARY KEY NOT NULL,
	"last" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hire"."cohorts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"university_id" uuid NOT NULL,
	"name" text NOT NULL,
	"cycle" text NOT NULL,
	"track_id" uuid,
	"role_id" uuid,
	"stage" text DEFAULT 'IDENTIFIED' NOT NULL,
	"target" integer NOT NULL,
	"probability" integer NOT NULL,
	"mode" text DEFAULT 'ON_CAMPUS' NOT NULL,
	"drive_on" date,
	"join_by" date,
	"owner_id" uuid,
	"registered" integer,
	"appeared" integer,
	"next_step" text,
	"next_step_on" date,
	"closed_on" date,
	"lost_reason" text,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cohorts_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hire"."feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"interview_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"scores" jsonb NOT NULL,
	"overall" text NOT NULL,
	"strengths" text,
	"concerns" text,
	"notes" text,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"edited_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "hire"."interview_panel" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"interview_id" uuid NOT NULL,
	"interviewer_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hire"."interviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"application_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"status" text DEFAULT 'SCHEDULED' NOT NULL,
	"scheduled_at" timestamp with time zone,
	"duration_mins" integer DEFAULT 45 NOT NULL,
	"meeting_url" text,
	"brief_url" text,
	"due_on" date,
	"submission_url" text,
	"submitted_at" timestamp with time zone,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "interviews_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hire"."offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"application_id" uuid NOT NULL,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"monthly_pay" integer NOT NULL,
	"joining_date" date NOT NULL,
	"end_date" date,
	"approval_reasons" text[] DEFAULT '{}'::text[] NOT NULL,
	"approved_by_id" uuid,
	"approved_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"responded_at" timestamp with time zone,
	"decline_reason" text,
	"letter_url" text,
	"notes" text,
	"employee_id" uuid,
	"employee_code" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "offers_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hire"."outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target" text NOT NULL,
	"path" text NOT NULL,
	"body" jsonb NOT NULL,
	"idempotency_key" text NOT NULL,
	"label" text NOT NULL,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"response" jsonb,
	"by_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "outbox_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "hire"."referral_intake" (
	"referral_id" uuid PRIMARY KEY NOT NULL,
	"decision" text NOT NULL,
	"candidate_id" uuid,
	"reason" text,
	"last_status_sent" text,
	"decided_by_id" uuid,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hire"."roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"kind" text NOT NULL,
	"title" text NOT NULL,
	"track_id" uuid,
	"employment_type" text NOT NULL,
	"headcount" integer DEFAULT 1 NOT NULL,
	"cohort" text,
	"location" text,
	"work_mode" text,
	"description" text,
	"hiring_manager_id" uuid,
	"recruiter_id" uuid,
	"status" text DEFAULT 'OPEN' NOT NULL,
	"opened_on" date NOT NULL,
	"target_date" date,
	"pay_min" integer,
	"pay_max" integer,
	"rounds" jsonb NOT NULL,
	"referrals_open" boolean DEFAULT false NOT NULL,
	"headcount_from_cohorts" boolean DEFAULT false NOT NULL,
	"budget_line_id" text,
	"demand_code" text,
	"closed_reason" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hire"."settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by_id" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hire"."stage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"from_stage" text,
	"to_stage" text NOT NULL,
	"note" text,
	"by_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hire"."tracks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tracks_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "hire"."universities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"city" text,
	"state" text,
	"tier" integer,
	"stage" text DEFAULT 'INTRO' NOT NULL,
	"owner_id" uuid,
	"website" text,
	"mou_url" text,
	"mou_signed_on" date,
	"mou_renews_on" date,
	"student_pool" integer,
	"next_step" text,
	"next_step_on" date,
	"notes" text,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "universities_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "hire"."university_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"university_id" uuid NOT NULL,
	"name" text NOT NULL,
	"role" text DEFAULT 'TPO' NOT NULL,
	"title" text,
	"email" text,
	"phone" text,
	"is_primary" boolean DEFAULT false NOT NULL,
	"last_spoke_on" date,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hire"."university_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"university_id" uuid NOT NULL,
	"cohort_id" uuid,
	"happened_on" date NOT NULL,
	"kind" text DEFAULT 'NOTE' NOT NULL,
	"body" text NOT NULL,
	"by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "hire"."applications" ADD CONSTRAINT "applications_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "hire"."candidates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."applications" ADD CONSTRAINT "applications_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "hire"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."applications" ADD CONSTRAINT "applications_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "hire"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."candidates" ADD CONSTRAINT "candidates_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "hire"."universities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."candidates" ADD CONSTRAINT "candidates_cohort_id_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "hire"."cohorts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."cohorts" ADD CONSTRAINT "cohorts_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "hire"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."cohorts" ADD CONSTRAINT "cohorts_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "hire"."tracks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."cohorts" ADD CONSTRAINT "cohorts_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "hire"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."feedback" ADD CONSTRAINT "feedback_interview_id_interviews_id_fk" FOREIGN KEY ("interview_id") REFERENCES "hire"."interviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."interview_panel" ADD CONSTRAINT "interview_panel_interview_id_interviews_id_fk" FOREIGN KEY ("interview_id") REFERENCES "hire"."interviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."interviews" ADD CONSTRAINT "interviews_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "hire"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."offers" ADD CONSTRAINT "offers_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "hire"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."referral_intake" ADD CONSTRAINT "referral_intake_candidate_id_candidates_id_fk" FOREIGN KEY ("candidate_id") REFERENCES "hire"."candidates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."roles" ADD CONSTRAINT "roles_track_id_tracks_id_fk" FOREIGN KEY ("track_id") REFERENCES "hire"."tracks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."stage_events" ADD CONSTRAINT "stage_events_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "hire"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."university_contacts" ADD CONSTRAINT "university_contacts_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "hire"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hire"."university_notes" ADD CONSTRAINT "university_notes_university_id_universities_id_fk" FOREIGN KEY ("university_id") REFERENCES "hire"."universities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_role_idx" ON "hire"."applications" USING btree ("role_id","stage");--> statement-breakpoint
CREATE INDEX "applications_candidate_idx" ON "hire"."applications" USING btree ("candidate_id");--> statement-breakpoint
CREATE INDEX "applications_cohort_idx" ON "hire"."applications" USING btree ("cohort_id");--> statement-breakpoint
CREATE UNIQUE INDEX "applications_one_open_idx" ON "hire"."applications" USING btree ("candidate_id","role_id") WHERE stage not in ('REJECTED', 'WITHDRAWN');--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "hire"."audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "audit_created_idx" ON "hire"."audit_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "candidates_email_idx" ON "hire"."candidates" USING btree ("email");--> statement-breakpoint
CREATE INDEX "candidates_mobile_idx" ON "hire"."candidates" USING btree ("mobile");--> statement-breakpoint
CREATE INDEX "candidates_uni_idx" ON "hire"."candidates" USING btree ("university_id");--> statement-breakpoint
CREATE INDEX "candidates_referral_idx" ON "hire"."candidates" USING btree ("referral_id");--> statement-breakpoint
CREATE INDEX "cohorts_uni_idx" ON "hire"."cohorts" USING btree ("university_id");--> statement-breakpoint
CREATE INDEX "cohorts_stage_idx" ON "hire"."cohorts" USING btree ("stage");--> statement-breakpoint
CREATE INDEX "cohorts_cycle_idx" ON "hire"."cohorts" USING btree ("cycle");--> statement-breakpoint
CREATE INDEX "cohorts_role_idx" ON "hire"."cohorts" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_one_idx" ON "hire"."feedback" USING btree ("interview_id","author_id");--> statement-breakpoint
CREATE INDEX "feedback_author_idx" ON "hire"."feedback" USING btree ("author_id");--> statement-breakpoint
CREATE UNIQUE INDEX "interview_panel_one_idx" ON "hire"."interview_panel" USING btree ("interview_id","interviewer_id");--> statement-breakpoint
CREATE INDEX "interview_panel_person_idx" ON "hire"."interview_panel" USING btree ("interviewer_id");--> statement-breakpoint
CREATE INDEX "interviews_app_idx" ON "hire"."interviews" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "interviews_when_idx" ON "hire"."interviews" USING btree ("scheduled_at");--> statement-breakpoint
CREATE INDEX "offers_app_idx" ON "hire"."offers" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "offers_status_idx" ON "hire"."offers" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "offers_one_live_idx" ON "hire"."offers" USING btree ("application_id") WHERE status in ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT');--> statement-breakpoint
CREATE INDEX "outbox_status_idx" ON "hire"."outbox" USING btree ("status","target");--> statement-breakpoint
CREATE INDEX "roles_status_idx" ON "hire"."roles" USING btree ("status");--> statement-breakpoint
CREATE INDEX "roles_hm_idx" ON "hire"."roles" USING btree ("hiring_manager_id");--> statement-breakpoint
CREATE INDEX "stage_events_app_idx" ON "hire"."stage_events" USING btree ("application_id","at");--> statement-breakpoint
CREATE INDEX "universities_stage_idx" ON "hire"."universities" USING btree ("stage");--> statement-breakpoint
CREATE INDEX "university_contacts_uni_idx" ON "hire"."university_contacts" USING btree ("university_id");--> statement-breakpoint
CREATE INDEX "university_notes_uni_idx" ON "hire"."university_notes" USING btree ("university_id","happened_on");