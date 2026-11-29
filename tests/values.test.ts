import { describe, expect, it } from "vitest";
import { can, hasHireAccess, HIRE_PERMISSIONS, type HirePermission } from "@/lib/permissions";
import { DEFAULT_SCORECARDS, DEFAULT_SETTINGS, mergeSettings, scorecardFor, validateSetting } from "@/lib/settings";
import { INTERVIEW_KINDS, referralStatusFor, STAGES, type ApplicationStage } from "@/lib/values";

const viewer = (...p: HirePermission[]) => ({ permissions: new Set(p) });

describe("permissions", () => {
  it("gives interviewers only their interviews", () => {
    const v = viewer("hire.interviewer");
    expect(can(v, "interviews.own")).toBe(true);
    expect(can(v, "pipeline.view")).toBe(false);
    expect(can(v, "offers.view")).toBe(false);
  });
  it("keeps hiring managers to their own roles and away from approvals", () => {
    const v = viewer("hire.hiring_manager");
    expect(can(v, "pipeline.view")).toBe(true);
    expect(can(v, "pipeline.all")).toBe(false);
    expect(can(v, "offers.approve")).toBe(false);
  });
  it("lets only admins approve offers and override rules", () => {
    for (const p of Object.keys(HIRE_PERMISSIONS) as HirePermission[]) {
      expect(can(viewer(p), "offers.approve")).toBe(p === "hire.admin");
      expect(can(viewer(p), "rules.override")).toBe(p === "hire.admin");
    }
  });
  it("ignores other apps' permissions", () => {
    expect(hasHireAccess(["trail.cs_admin", "finance.admin"])).toBe(false);
    expect(hasHireAccess(["hire.campus"])).toBe(true);
  });
});

describe("referral status the referrer sees", () => {
  it("never reveals more than a coarse status", () => {
    const seen = new Set((Object.keys(STAGES) as ApplicationStage[]).map(referralStatusFor));
    expect([...seen].sort()).toEqual(["HIRED", "INTERVIEWING", "IN_REVIEW", "NOT_PROCEEDING", "OFFERED", "RECEIVED", "WITHDRAWN"]);
    expect(referralStatusFor("ASSIGNMENT")).toBe("INTERVIEWING");
  });
});

describe("settings", () => {
  it("falls back to defaults for missing or broken values", () => {
    const s = mergeSettings([{ key: "stuck_after_days", value: 10 }, { key: "retention_days", value: "lots" }, { key: "unknown", value: 1 }]);
    expect(s.stuck_after_days).toBe(10);
    expect(s.retention_days).toBe(DEFAULT_SETTINGS.retention_days);
  });
  it("has a scorecard for every kind of round, even when some are stored", () => {
    const s = mergeSettings([{ key: "scorecards", value: { SCREEN: [{ label: "Only this", guidance: "" }] } }]);
    for (const k of Object.keys(INTERVIEW_KINDS) as (keyof typeof INTERVIEW_KINDS)[]) expect(scorecardFor(s, k).length).toBeGreaterThan(0);
    expect(scorecardFor(s, "SCREEN")).toEqual([{ label: "Only this", guidance: "" }]);
    expect(scorecardFor(s, "INTERVIEW")).toEqual(DEFAULT_SCORECARDS.INTERVIEW);
  });
  it("checks the Pit space key", () => {
    expect(validateSetting("pit_space", "HCD").ok).toBe(true);
    expect(validateSetting("pit_space", "not a key!").ok).toBe(false);
  });
});
