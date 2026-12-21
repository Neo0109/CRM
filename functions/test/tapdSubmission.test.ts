import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeLead } from "../_lib/leadModel.ts";
import { queueTapdSubmission, TapdSubmissionError } from "../_lib/tapdSubmission.ts";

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
