import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { boardBucketCounts, buildCardChecks, buildCardFacts, buildCardTags, filterBoardLeads, formatCompactCount, leadCoverImage, leadInitials, emptyBoardFilters } from "../src/features/board/boardModel.ts";

function lead(overrides = {}) {
  return {
    id: "lead-1", project: "Demo Game", steam_app_id: null, team: "Demo Studio", team_size: null, country: "中国", region: "中国", city: null,
    region_priority: "国内优先", bucket: "未处理", stage: "new", priority: null, review_status: "未处理", reviewed_at: null, drop_reason: null,
    priority_reason: null, rule_fit: null, genre: null, gameplay: null, progress: "", release_window: null, early_access: false, narrative_heavy: false,
    india_team: false, publisher_status: "待确认", publisher_name: null, china_capability_occupied: false, traction_summary: null, public_signals: null,
    contact: null, contact_methods: [], links: [], exposure_trail: null, bilibili_fit: "", amplification: "", risks: null, verdict: "",
    evaluation_grade: null, evaluation_result: null, evaluated_at: null, next_action: null, owner: null, due_date: null, calendar_enabled: false,
    follow_up_interval: null, first_seen: "2026-12-01", notes: null, store_snapshot: null, ...overrides
  };
}
const snapshot = { cover_image: "https://cdn/x.jpg", screenshots: ["https://cdn/s1.jpg"], genres: ["动作"], tags: ["多人"], price: "$9.99", is_free: false, supports_schinese: true, recommendations: 123456, release_date: "2027-03-01", coming_soon: true, fetched_at: null };

describe("board model", () => {
  it("hides the drop pool and counts board buckets", () => {
    const leads = [lead(), lead({ id: "b", bucket: "淘汰池" }), lead({ id: "c", bucket: "推进池" })];
    assert.deepEqual(filterBoardLeads(leads, emptyBoardFilters).map((item) => item.id), ["lead-1"]);
    const counts = boardBucketCounts(leads);
    assert.equal(counts["全部"], 1);
    assert.equal(counts["推进池"], 1);
  });

  it("puts new unhandled leads first and keeps testing/follow-up out of 全部", () => {
    const leads = [
      lead({ id: "follow", bucket: "跟进中", priority: "P0", first_seen: "2026-12-20" }),
      lead({ id: "test", bucket: "测试中", priority: "P0", first_seen: "2026-12-20" }),
      lead({ id: "old", bucket: "未处理", priority: "P0", first_seen: "2026-12-01" }),
      lead({ id: "newP2", bucket: "未处理", priority: "P2", first_seen: "2026-12-19" }),
      lead({ id: "newP0", bucket: "未处理", priority: "P0", first_seen: "2026-12-19" }),
      lead({ id: "pending", bucket: "待评测", first_seen: "2026-12-20" }),
      lead({ id: "watch", bucket: "观察池", first_seen: "2026-12-20" })
    ];
    assert.deepEqual(filterBoardLeads(leads, emptyBoardFilters).map((x) => x.id), ["newP0", "newP2", "old", "pending"]);
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, bucket: "测试中" }).map((x) => x.id), ["test"]);
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, bucket: "跟进中" }).map((x) => x.id), ["follow"]);
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, query: "demo" }).map((x) => x.id), ["newP0", "newP2", "old", "pending", "watch", "test", "follow"]);
    const counts = boardBucketCounts(leads);
    assert.equal(counts["全部"], 4);
    assert.equal(counts["测试中"], 1);
    assert.equal(counts["跟进中"], 1);
    assert.equal(counts["观察池"], 1);
    assert.deepEqual(filterBoardLeads([lead({ id: "push", bucket: "推进池" })], { ...emptyBoardFilters, bucket: "推进池" }).map((x) => x.id), ["push"]);
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, bucket: "观察池" }).map((x) => x.id), ["watch"]);
  });

  it("moves leads queued for TAPD out of 全部 into 测试中", () => {
    const queued = lead({ id: "q", tapd_submission: { status: "queued" } });
    const failed = lead({ id: "f", tapd_submission: { status: "failed" } });
    const leads = [queued, failed, lead({ id: "n" })];
    assert.deepEqual(filterBoardLeads(leads, emptyBoardFilters).map((x) => x.id).sort(), ["f", "n"]);
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, bucket: "测试中" }).map((x) => x.id), ["q"]);
    const counts = boardBucketCounts(leads);
    assert.equal(counts["未处理"], 2);
    assert.equal(counts["测试中"], 1);
  });

  it("filters by bucket, query and cover", () => {
    const leads = [lead({ id: "a", project: "Alpha", steam_app_id: "10" }), lead({ id: "b", project: "Beta", bucket: "观察池", publisher_name: "Acme" })];
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, bucket: "观察池" }).map((x) => x.id), ["b"]);
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, query: "acme" }).map((x) => x.id), ["b"]);
    assert.deepEqual(filterBoardLeads(leads, { ...emptyBoardFilters, withCoverOnly: true }).map((x) => x.id), ["a"]);
  });

  it("prefers snapshot cover and falls back to the Steam header path", () => {
    assert.equal(leadCoverImage(lead({ store_snapshot: snapshot })), "https://cdn/x.jpg");
    assert.match(leadCoverImage(lead({ steam_app_id: "4115450" })), /apps\/4115450\/header\.jpg$/);
    assert.equal(leadCoverImage(lead({ steam_app_id: "abc" })), null);
  });

  it("builds card facts, checks and tags from the snapshot", () => {
    const item = lead({ store_snapshot: snapshot, early_access: true, contact_methods: [{ type: "Email", value: "a@b.c" }] });
    assert.deepEqual(buildCardFacts(item).map((f) => f.value), ["12万", "2027-03-01 待发售", "$9.99"]);
    assert.deepEqual(buildCardChecks(item).map((c) => c.ok), [true, true, true]);
    assert.deepEqual(buildCardTags(item), ["动作", "多人", "EA"]);
    assert.deepEqual(buildCardChecks(lead({ china_capability_occupied: true })).map((c) => c.ok), [null, false, false]);
  });

  it("formats counts and initials", () => {
    assert.equal(formatCompactCount(null), "—");
    assert.equal(formatCompactCount(9876), "9,876");
    assert.equal(formatCompactCount(15000), "1.5万");
    assert.equal(leadInitials("Hollow Knight"), "HK");
    assert.equal(leadInitials("影之刃零"), "影之");
  });

  it("is the default view in the app shell", () => {
    const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
    assert.match(app, /useState<View>\("board"\)/);
    assert.match(app, /<BoardPage leads=\{leads\}/);
    assert.match(readFileSync(new URL("../src/main.tsx", import.meta.url), "utf8"), /features\/board\/board\.css/);
  });
});

describe("app shell navigation (PR-D3)", () => {
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  it("shows four primary tabs plus a 新增 menu", () => {
    for (const label of ["看板", "沟通跟进", "月度视野表", "数据"]) assert.match(app, new RegExp(`/>${label}</button>`));
    assert.match(app, /className="plus-menu"/);
    assert.match(app, /<ManualLeadLauncher\s+visible\s+variant="menu"/);
  });
  it("groups Steam trends, radar, diagnostics and the old list under 数据", () => {
    assert.match(app, /const dataViews: View\[\] = \["steam", "radar", "diagnostics", "leads"\]/);
    assert.match(app, /className="data-subnav"/);
  });
  it("drops the daily quote from the header", () => {
    assert.doesNotMatch(app, /getDailyPhilosophyQuote|hero-subtitle/);
  });
});
