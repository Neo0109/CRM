import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { briefingItems, degradedSources, formatCalendarDate, groupInsightItems, insightAnchorId, insightTopicCounts, sortCalendar } from "../src/features/insight/insightModel.ts";

const items = [
  { id: "a", topic: "大厂动向", title: "A", source: "S", link: "", summary_zh: "", insight: "", impact: "低", entities: [] },
  { id: "b", topic: "大厂动向", title: "B", source: "S", link: "", summary_zh: "", insight: "", impact: "高", entities: [] },
  { id: "c", topic: "B站趋势", title: "C", source: "S", link: "", summary_zh: "", insight: "", impact: "中", entities: [] }
];

describe("industry insight model", () => {
  it("groups items by fixed topic order and sorts by impact", () => {
    const groups = groupInsightItems(items);
    assert.deepEqual(groups.map((group) => group.topic), ["大厂动向", "B站趋势"]);
    assert.deepEqual(groups[0].items.map((item) => item.id), ["b", "a"]);
    assert.deepEqual(groupInsightItems(items, "B站趋势").map((group) => group.topic), ["B站趋势"]);
  });

  it("counts topics including empty ones", () => {
    const counts = insightTopicCounts(items);
    assert.equal(counts["全部"], 3);
    assert.equal(counts["大厂动向"], 2);
    assert.equal(counts["AI 与技术"], 0);
  });

  it("resolves briefing references and skips unknown ids", () => {
    assert.deepEqual(briefingItems({ headline: "h", judgement: "j", bd_implication: "b", item_ids: ["c", "x"] }, items).map((item) => item.id), ["c"]);
  });

  it("formats and sorts calendar dates", () => {
    assert.equal(formatCalendarDate("2026-12-17"), "12月17日");
    assert.equal(formatCalendarDate("2027-02"), "2027年2月");
    assert.deepEqual(sortCalendar([{ date: "2027-01", name: "b", type: "" }, { date: "2026-12-17", name: "a", type: "" }]).map((entry) => entry.name), ["a", "b"]);
  });

  it("flags degraded sources and builds safe anchors", () => {
    assert.deepEqual(degradedSources([{ name: "GameLook", status: "ok" }, { name: "游戏葡萄", status: "partial" }]).map((source) => source.name), ["游戏葡萄"]);
    assert.equal(insightAnchorId("i15_poe2"), "insight-item-i15_poe2");
    assert.equal(insightAnchorId("a b<c>"), "insight-item-abc");
  });

  it("wires the 行业 tab and the board strip in App.tsx", () => {
    const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
    assert.match(app, /switchView\("insight"\)/);
    assert.match(app, /<InsightTodayStrip/);
    assert.match(app, /from "\.\/features\/insight"/);
  });
});
