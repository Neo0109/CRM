import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeLead } from "../_lib/leadModel.ts";
import { applyTapdEvaluation, queueTapdSubmission, TapdSubmissionError } from "../_lib/tapdSubmission.ts";

const actor = { username: "neo", display_name: "Neo" };
const base = normalizeLead({ id: "lead-t", project: "Demo", team: null, first_seen: "2026-12-21" });

describe("queueTapdSubmission", () => {
  it("accepts the team filled in the submit form and saves it to the lead", () => {
    const out = queueTapdSubmission(base, { team: "  XieMiao  ", platforms: ["PC"] }, actor);
    assert.equal(out.team, "XieMiao");
    assert.equal(out.tapd_submission?.status, "queued");
  });

  it("still rejects when no team is known", () => {
    assert.throws(() => queueTapdSubmission(base, {}, actor), (e: unknown) => e instanceof TapdSubmissionError && e.status === 400);
  });

  it("keeps the existing team when the form leaves it empty", () => {
    const out = queueTapdSubmission({ ...base, team: "Studio A" }, { team: "" }, actor);
    assert.equal(out.team, "Studio A");
  });
});

describe("applyTapdEvaluation", () => {
  const lead = normalizeLead({ id: "lead-e", project: "Demo", team: "T", bucket: "测试中", first_seen: "2026-12-01" });

  it("writes the three evaluation fields and keeps the board status", () => {
    const out = applyTapdEvaluation(lead, { result: "达冈 C/放弃", grade: "c", evaluated_at: "2026-12-08 17:32:42" });
    assert.equal(out.evaluation_result, "达冈 C/放弃");
    assert.equal(out.evaluation_grade, "C");
    assert.ok(out.evaluated_at?.startsWith("2026-12-08"));
    assert.equal(out.bucket, "测试中");
  });

  it("ignores an unknown grade and keeps the old one", () => {
    const out = applyTapdEvaluation({ ...lead, evaluation_grade: "B" }, { result: "运营 放弃", grade: "放弃" });
    assert.equal(out.evaluation_grade, "B");
  });

  it("rejects an empty result", () => {
    assert.throws(() => applyTapdEvaluation(lead, { result: " " }), (e: unknown) => e instanceof TapdSubmissionError && e.status === 400);
  });
});