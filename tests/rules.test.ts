import { describe, expect, it } from "vitest";
import { approvalReasons, calendarLink, canMove, canMoveCohort, cohortPlan, furthest, headcountFromCohorts, median, missingFeedback, nextStage, normaliseMobile, normaliseUrl, phoneKey, retainUntil, unheld } from "@/lib/rules";

describe("contact details", () => {
  it("normalises Indian mobiles the same way People does", () => {
    expect(normaliseMobile("98765 43210")).toBe("+919876543210");
    expect(normaliseMobile("098765-43210")).toBe("+919876543210");
    expect(normaliseMobile("+91 98765 43210")).toBe("+919876543210");
    expect(normaliseMobile("12345")).toBeNull();
  });
  it("compares phones on the last ten digits", () => {
    expect(phoneKey("+91 98765 43210")).toBe(phoneKey("9876543210"));
    expect(phoneKey("123")).toBeNull();
  });
  it("adds https to bare links and rejects non-links", () => {
    expect(normaliseUrl("github.com/someone")).toBe("https://github.com/someone");
    expect(normaliseUrl("not a link")).toBeNull();
    expect(normaliseUrl("javascript:alert(1)")).toBeNull();
  });
});

describe("stage moves", () => {
  it("moves forward any number of steps and back one", () => {
    expect(canMove("APPLIED", "INTERVIEW")).toBe(true);
    expect(canMove("INTERVIEW", "ASSIGNMENT")).toBe(true);
    expect(canMove("INTERVIEW", "APPLIED")).toBe(false);
  });
  it("only hires through an accepted offer", () => {
    expect(canMove("OFFER", "HIRED")).toBe(false);
  });
  it("ends any open application and reopens ended ones, but never undoes a hire", () => {
    expect(canMove("SCREENING", "REJECTED")).toBe(true);
    expect(canMove("REJECTED", "SCREENING")).toBe(true);
    // A closed application never jumps to Offer or Hired.
    expect(canMove("REJECTED", "HIRED")).toBe(false);
    expect(canMove("WITHDRAWN", "HIRED")).toBe(false);
    expect(canMove("REJECTED", "OFFER")).toBe(false);
    expect(canMove("HIRED", "REJECTED")).toBe(false);
    expect(canMove("HIRED", "INTERVIEW")).toBe(false);
  });
  it("knows the next stage and the furthest reached", () => {
    expect(nextStage("APPLIED")).toBe("SCREENING");
    expect(nextStage("INTERVIEW")).toBe("OFFER");
    expect(nextStage("OFFER")).toBeNull();
    expect(furthest("INTERVIEW", "SCREENING")).toBe("INTERVIEW");
  });
});

describe("feedback before a decision", () => {
  it("lists who still owes feedback on held interviews only", () => {
    const out = missingFeedback([
      { id: "1", name: "Skills", status: "DONE", panel: ["a", "b"], submitted: ["a"] },
      { id: "2", name: "Culture", status: "SCHEDULED", panel: ["c"], submitted: [] },
      { id: "3", name: "Screen", status: "DONE", panel: ["a"], submitted: ["a"] },
    ]);
    expect(out).toEqual([{ id: "1", name: "Skills", missing: ["b"] }]);
  });
  it("counts interviews past their time and not marked done", () => {
    const now = new Date("2026-12-01T10:00:00Z");
    expect(unheld([{ status: "SCHEDULED", scheduledAt: new Date("2026-11-30T10:00:00Z") }, { status: "SCHEDULED", scheduledAt: new Date("2026-12-02T10:00:00Z") }, { status: "DONE", scheduledAt: new Date("2026-11-29T10:00:00Z") }], now)).toBe(1);
  });
});

describe("offer approvals", () => {
  const base = { monthlyPay: 24000, employmentType: "PAID_INTERN" as const, payMax: 25000, budgetMonthly: 25000, approvalAbove: 0, approveAllFte: true };
  it("lets an in-band intern offer go without approval", () => {
    expect(approvalReasons(base)).toEqual([]);
  });
  it("asks for approval above the band or the budget line", () => {
    const r = approvalReasons({ ...base, monthlyPay: 27000 });
    expect(r).toHaveLength(2);
    expect(r[0]).toContain("band");
    expect(r[1]).toContain("budget");
  });
  it("always asks for full-time offers when the setting says so", () => {
    expect(approvalReasons({ ...base, employmentType: "FTE" })).toHaveLength(1);
    expect(approvalReasons({ ...base, employmentType: "FTE", approveAllFte: false })).toHaveLength(0);
  });
  it("respects the always-approve threshold", () => {
    expect(approvalReasons({ ...base, approvalAbove: 20000 })).toHaveLength(1);
  });
});

describe("privacy and helpers", () => {
  it("works out the retention date", () => {
    expect(retainUntil("2026-01-01", 365)).toBe("2027-01-01");
  });
  it("builds a Google Calendar link with guests", () => {
    const url = new URL(calendarLink({ title: "Skills interview", start: new Date("2026-12-01T05:30:00Z"), minutes: 45, guests: ["a@example.com"] }));
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe("20261201T053000Z/20261201T061500Z");
    expect(url.searchParams.get("add")).toBe("a@example.com");
  });
  it("takes medians", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(3);
  });
});

describe("cohorts (campus opportunities)", () => {
  it("moves like a CRM opportunity", () => {
    expect(canMoveCohort("IDENTIFIED", "COMMITTED")).toBe(true);
    expect(canMoveCohort("COMMITTED", "PROPOSAL")).toBe(true);
    expect(canMoveCohort("COMMITTED", "IDENTIFIED")).toBe(false);
    expect(canMoveCohort("DRIVE", "LOST")).toBe(true);
    expect(canMoveCohort("LOST", "TALKING")).toBe(true);
    expect(canMoveCohort("WON", "LOST")).toBe(false);
  });
  it("adds targets up into the hiring plan", () => {
    const p = cohortPlan([
      { stage: "DRIVE", target: 5, probability: 90, hired: 1 },
      { stage: "PROPOSAL", target: 4, probability: 50, hired: 0 },
      { stage: "WON", target: 3, probability: 100, hired: 4 },
      { stage: "LOST", target: 10, probability: 0, hired: 0 },
    ]);
    // Lost doesn't count; a closed-as-hired cohort counts what it actually hired.
    expect(p.target).toBe(5 + 4 + 4);
    expect(p.committed).toBe(5 + 4);
    // 5 × 90% + 4 × 50% + 4 hired = 4.5 + 2 + 4
    expect(p.weighted).toBe(11);
    expect(p.hired).toBe(5);
    expect(p.gap).toBe(8);
    expect(p.open).toBe(2);
  });
  it("doesn't count a closed cohort's shortfall as still to hire", () => {
    const p = cohortPlan([{ stage: "WON", target: 3, probability: 100, hired: 1 }]);
    expect(p.target).toBe(1);
    expect(p.gap).toBe(0);
  });
  it("sets a role's headcount from its cohorts, never below one", () => {
    expect(headcountFromCohorts([{ stage: "COMMITTED", target: 5 }, { stage: "LOST", target: 9 }, { stage: "IDENTIFIED", target: 2 }])).toBe(7);
    expect(headcountFromCohorts([])).toBe(1);
  });
});
