import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectSteamReviewOpportunities } from "../jobs/steam_review_opportunity_source.mjs";
import { buildSteamReviewOpportunityArtifact, validateSteamReviewOpportunityArtifact } from "../jobs/steam_review_opportunity_artifact.mjs";
import { buildSteamReviewImportReport } from "../jobs/steam_review_opportunity_delivery.mjs";
import {
  applySteamReviewOccupancy,
  describeSteamReviewOccupancy,
  describeSteamStoreSnapshot,
  matchOrganization,
  parseSteamReleaseDate
} from "../jobs/steam_review_opportunity_occupancy.mjs";

const reportDate = "2026-12-15";
const heatReviews = { status: "available", text: "Very Positive", positiveReviews: 9000, negativeReviews: 3000, totalReviews: 12000, positiveRate: 75, language: "schinese", purchaseType: "all", sourceStatus: "steam_user_reviews_service_v1" };
const eaReviews = { ...heatReviews, positiveReviews: 1700, negativeReviews: 300, totalReviews: 2000, positiveRate: 85 };

function details(overrides = {}) {
  return {
    type: "game",
    name: "Fixture",
    developers: ["Small Studio"],
    publishers: ["Small Studio"],
    release_date: { coming_soon: false, date: "Mar 1, 2026" },
    genres: [{ id: "1", description: "Action" }],
    categories: [{ description: "Single-player" }],
    ...overrides
  };
}

async function collect(entries) {
  return collectSteamReviewOpportunities({
    reportDate,
    scanCatalogImpl: async () => ({
      summary: { scanComplete: true, pagesScanned: 1, catalogEntriesSeen: entries.length, uniqueAppsSeen: entries.length, reportedTotal: entries.length, sourceFailures: [] },
      candidates: entries.map((entry, index) => ({ appId: entry.appId, title: entry.title ?? `Game ${entry.appId}`, storeUrl: `https://store.steampowered.com/app/${entry.appId}/`, sourceIndex: index, tagIds: [], earlyAccessTag: entry.ea === true, catalogReviewSummary: { status: "available", text: "", totalReviews: 20000 } }))
    }),
    fetchReviewSummaryImpl: async (appId) => entries.find((entry) => entry.appId === appId).reviews,
    fetchAppDetailsImpl: async (appId) => entries.find((entry) => entry.appId === appId).details
  });
}

describe("lane 03/04 occupancy policy", () => {
  it("parses Steam release dates without timezone drift and rejects vague windows", () => {
    assert.equal(parseSteamReleaseDate("Mar 1, 2026"), "2026-03-01");
    assert.equal(parseSteamReleaseDate("1 Mar, 2026"), "2026-03-01");
    assert.equal(parseSteamReleaseDate("2025 年 10 月 16 日"), "2025-10-16");
    assert.equal(parseSteamReleaseDate("Coming soon"), null);
    assert.equal(parseSteamReleaseDate("Q3 2026"), null);
    assert.equal(parseSteamReleaseDate("2026"), null);
  });

  it("matches organizations on word boundaries and Chinese substrings", () => {
    assert.equal(matchOrganization(["Tencent Games"], ["tencent"]), "tencent");
    assert.equal(matchOrganization(["上海鹰角网络"], ["鹰角"]), "鹰角");
    assert.equal(matchOrganization(["Segavia Games"], ["sega"]), null);
    assert.equal(matchOrganization(["2K"], ["2k"]), "2k");
  });

  it("excludes domestic majors, drops heat products older than two years and keeps recent indie heat", async () => {
    const result = await collect([
      { appId: "1", reviews: heatReviews, details: details({ publishers: ["Tencent"], release_date: { date: "Jun 1, 2026" } }) },
      { appId: "2", reviews: heatReviews, details: details({ release_date: { date: "Aug 21, 2012" } }) },
      { appId: "3", reviews: heatReviews, details: details({ release_date: { date: "Oct 16, 2025" } }) },
      { appId: "4", reviews: heatReviews, details: details({ release_date: { date: "Coming soon" } }) },
      { appId: "5", reviews: heatReviews, details: null }
    ]);
    const byId = Object.fromEntries(result.opportunities.map((item) => [item.appId, item]));

    assert.equal(byId["1"].decision, "not_qualified");
    assert.deepEqual(byId["1"].exclusionReasons, ["domestic_major_publisher"]);
    assert.equal(byId["2"].decision, "not_qualified");
    assert.deepEqual(byId["2"].exclusionReasons, ["china_heat_release_older_than_2y"]);
    assert.equal(byId["3"].decision, "qualified");
    assert.equal(byId["3"].primaryLane, "china_heat_ops");
    assert.equal(byId["4"].decision, "needs_evidence");
    assert.deepEqual(byId["4"].missingEvidence, ["steam_release_date"]);
    assert.equal(byId["5"].decision, "needs_evidence");
    assert.deepEqual(byId["5"].missingEvidence, ["steam_app_details"]);
    assert.equal(result.summary.scanComplete, true, "heat-only AppDetails gaps must not block the weekly sync");

    const artifact = buildSteamReviewOpportunityArtifact({ reportDate, generatedAt: "2026-12-15T10:00:00+08:00", collection: result });
    assert.equal(validateSteamReviewOpportunityArtifact(artifact).ok, true);
  });

  it("keeps an old EA product in lane 03 when it also crossed the heat threshold", async () => {
    const result = await collect([
      { appId: "10", ea: true, reviews: { ...heatReviews, positiveReviews: 10200, negativeReviews: 1800, positiveRate: 85 }, details: details({ genres: [{ id: "70", description: "Early Access" }], release_date: { date: "Feb 2, 2021" } }) }
    ]);
    const [item] = result.opportunities;
    assert.equal(item.decision, "qualified");
    assert.deepEqual(item.matchedRules, ["ea_mobile_high_traction"]);
    assert.equal(item.primaryLane, "ea_mobile_high_traction");
  });

  it("flags overseas majors, free online games and domestic indie publishers without excluding them", async () => {
    const result = await collect([
      { appId: "20", reviews: heatReviews, details: details({ publishers: ["Ubisoft"] }) },
      { appId: "21", reviews: heatReviews, details: details({ is_free: true, categories: [{ description: "Online PvP" }] }) },
      { appId: "22", reviews: heatReviews, details: details({ publishers: ["2P Games"] }) }
    ]);
    assert.deepEqual(result.opportunities.map((item) => [item.decision, item.occupancy.flags]), [
      ["qualified", ["overseas_major"]],
      ["qualified", ["free_online_multiplayer"]],
      ["qualified", ["domestic_indie_publisher"]]
    ]);

    const artifact = buildSteamReviewOpportunityArtifact({ reportDate, generatedAt: "2026-12-15T10:00:00+08:00", collection: result });
    const report = buildSteamReviewImportReport({ artifact, mode: "backfill" });
    assert.match(report.push_pool[0].publisher_status, /^Ubisoft；海外大厂产品，中国区权益待确认/);
    assert.match(report.push_pool[2].risks, /已有国内独立发行商/);
    assert.equal(report.push_pool[1].team, "Small Studio");
    assert.equal(report.push_pool[1].release_window, "2026-03-01");
  });

  it("rejects artifacts that would qualify a domestic major or stale heat product", async () => {
    const result = await collect([{ appId: "30", reviews: heatReviews, details: details() }]);
    const artifact = buildSteamReviewOpportunityArtifact({ reportDate, generatedAt: "2026-12-15T10:00:00+08:00", collection: result });
    const tampered = structuredClone(artifact);
    tampered.opportunities[0].occupancy.domestic_major = "netease";
    assert.throws(() => validateSteamReviewOpportunityArtifact(tampered), /domestic major/);
    const stale = structuredClone(artifact);
    stale.opportunities[0].occupancy.days_since_release = 900;
    assert.throws(() => validateSteamReviewOpportunityArtifact(stale), /730 days/);
  });

  it("leaves non-qualified evaluations and EA-only lookups untouched", () => {
    const notQualified = { decision: "not_qualified", matchedRules: [], primaryLane: null, missingEvidence: [], exclusionReasons: ["x"] };
    assert.equal(applySteamReviewOccupancy(notQualified, null, { detailsRequested: true }), notQualified);
    const occupancy = describeSteamReviewOccupancy(details({ release_date: { date: "Feb 2, 2020" } }), { reportDate });
    const ea = { decision: "qualified", matchedRules: ["ea_mobile_high_traction"], primaryLane: "ea_mobile_high_traction", missingEvidence: [], exclusionReasons: [] };
    assert.deepEqual(applySteamReviewOccupancy(ea, occupancy, { detailsRequested: true }).matchedRules, ["ea_mobile_high_traction"]);
    assert.equal(eaReviews.totalReviews, 2000);
  });
});

describe("lane 03/04 store snapshot", () => {
  const storeDetails = () => details({
    header_image: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/header.jpg",
    screenshots: Array.from({ length: 8 }, (_, index) => ({ id: index, path_thumbnail: `https://cdn/t${index}.jpg`, path_full: `https://cdn/f${index}.jpg` })),
    categories: [{ description: "Multi-player" }, { description: "Online Co-op" }, { description: "Co-op" }, { description: "Steam Achievements" }],
    supported_languages: "English, Simplified Chinese<strong>*</strong>",
    price_overview: { final_formatted: "$20.99" },
    recommendations: { total: 432518 },
    release_date: { coming_soon: false, date: "Jul 9, 2026" }
  });

  it("extracts display facts without touching admission", () => {
    const snapshot = describeSteamStoreSnapshot(storeDetails(), { fetchedAt: "2026-12-15T08:00:00.000Z" });
    assert.equal(snapshot.cover_image, "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/header.jpg");
    assert.equal(snapshot.screenshots.length, 6);
    assert.equal(snapshot.screenshots[0], "https://cdn/f0.jpg");
    assert.deepEqual(snapshot.tags, ["多人", "合作"]);
    assert.equal(snapshot.price, "$20.99");
    assert.equal(snapshot.supports_schinese, true);
    assert.equal(snapshot.recommendations, 432518);
    assert.equal(snapshot.release_date, "2026-07-09");
    assert.equal(describeSteamStoreSnapshot(details({ is_free: true, header_image: "https://x/h.jpg" })).price, "免费");
    assert.equal(describeSteamStoreSnapshot(details()), null, "no images means no snapshot");
    assert.equal(describeSteamStoreSnapshot(null), null);
  });

  it("carries the snapshot through the artifact into the imported Lead", async () => {
    const result = await collect([{ appId: "40", reviews: heatReviews, details: storeDetails() }]);
    assert.equal(result.opportunities[0].storeSnapshot.cover_image.startsWith("https://"), true);
    const artifact = buildSteamReviewOpportunityArtifact({ reportDate, generatedAt: "2026-12-15T10:00:00+08:00", collection: result });
    assert.equal(validateSteamReviewOpportunityArtifact(artifact).ok, true);
    assert.equal(artifact.opportunities[0].store_snapshot.screenshots.length, 6);
    const report = buildSteamReviewImportReport({ artifact, mode: "backfill" });
    assert.equal(report.push_pool[0].store_snapshot.recommendations, 432518);
  });
});
