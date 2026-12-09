import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { collectSteamReviewOpportunities, fetchSteamReviewSummary, normalizeSteamReviewSummary, parseSteamCatalogPage } from "../jobs/steam_review_opportunity_source.mjs";
import { buildSteamReviewOpportunityArtifact, validateSteamReviewOpportunityArtifact } from "../jobs/steam_review_opportunity_artifact.mjs";

const fixture = JSON.parse(readFileSync(new URL("./fixtures/steam-review-opportunity-source.json", import.meta.url), "utf8"));
const servicePayload = (summary) => ({ response: { query_summary: summary } });
const counts = { total_positive: 800, total_negative: 200, total_reviews: 1000, review_score_desc: "Very Positive" };

describe("Steam GetAppReviews migration", () => {
  it("uses the official service with explicit schinese/all purchase enums and no API key", async () => {
    let requested;
    const result = await fetchSteamReviewSummary("1003", {
      fetchJsonImpl: async (url) => { requested = new URL(url); return servicePayload(counts); }
    });
    assert.equal(requested.origin, "https://api.steampowered.com");
    assert.equal(requested.pathname, "/IUserReviewsService/GetAppReviews/v1/");
    assert.deepEqual([...requested.searchParams.keys()], ["input_json"]);
    assert.deepEqual(JSON.parse(requested.searchParams.get("input_json")), {
      appid: 1003, filter: 0, languages: ["schinese"], day_range: 365,
      cursor: "*", review_type: 0, purchase_type: 1, num_per_page: 1
    });
    assert.equal(result.status, "available");
    assert.equal(result.positiveRate, 80);
    assert.equal(result.sourceStatus, "steam_user_reviews_service_v1");
  });

  it("accepts genuine zero counts but rejects malformed or contradictory service evidence", () => {
    assert.equal(normalizeSteamReviewSummary(servicePayload({ total_positive: 0, total_negative: 0, total_reviews: 0 })).status, "available");
    for (const payload of [
      null, {}, "<!DOCTYPE html><title>Welcome to Steam</title>",
      { success: 1, query_summary: counts },
      { response: {} },
      servicePayload({ ...counts, total_positive: null }),
      servicePayload({ ...counts, total_negative: undefined }),
      servicePayload({ ...counts, total_reviews: 999 }),
      servicePayload({ ...counts, total_positive: -1 }),
      servicePayload({ ...counts, total_positive: true }),
      servicePayload({ ...counts, total_reviews: "1000" }),
      servicePayload({ ...counts, total_positive: 800.5 }),
      servicePayload({ total_positive: Number.MAX_SAFE_INTEGER + 1, total_negative: 0, total_reviews: Number.MAX_SAFE_INTEGER + 1 })
    ]) {
      const result = normalizeSteamReviewSummary(payload);
      assert.equal(result.status, "unknown", JSON.stringify(payload));
      assert.equal(result.totalReviews, null);
    }
  });

  it("preserves full fixture qualification through the real service adapter and artifact validator", async () => {
    const candidates = fixture.catalog_pages.flatMap((page) => parseSteamCatalogPage(page.payload).candidates);
    const collection = await collectSteamReviewOpportunities({
      scanCatalogImpl: async () => ({ summary: {
        scanComplete: true, pagesScanned: 3, catalogEntriesSeen: 5, uniqueAppsSeen: 5, reportedTotal: 5, sourceFailures: []
      }, candidates }),
      fetchJsonImpl: async (url) => {
        const params = JSON.parse(new URL(url).searchParams.get("input_json"));
        return servicePayload(fixture.review_responses[String(params.appid)].query_summary);
      },
      fetchAppDetailsImpl: async (appid) => fixture.appdetails[appid]
    });
    assert.equal(collection.summary.scanComplete, true);
    assert.equal(collection.summary.officialReviewsConfirmed, 4);
    assert.deepEqual(collection.opportunities.map((x) => [x.appId, x.primaryLane]), [
      ["1002", null], ["1003", "ea_mobile_high_traction"], ["1004", "china_heat_ops"], ["1005", "china_heat_ops"]
    ]);
    const artifact = buildSteamReviewOpportunityArtifact({ reportDate: "2026-12-09", generatedAt: "2026-12-09T21:00:00+08:00", collection });
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    const schema = JSON.parse(readFileSync(new URL("../../schemas/steam_review_opportunities.schema.json", import.meta.url), "utf8"));
    const validateSchema = ajv.compile(schema);
    assert.equal(validateSchema(artifact), true, JSON.stringify(validateSchema.errors));
    const validation = validateSteamReviewOpportunityArtifact(artifact);
    assert.equal(validation.ok, true, JSON.stringify(validation));
    assert.equal(artifact.opportunities[0].steam_review_summary.source_status, "steam_user_reviews_service_v1");
    const historical = structuredClone(artifact);
    for (const item of historical.opportunities) item.steam_review_summary.source_status = "steam_appreviews";
    assert.equal(validateSteamReviewOpportunityArtifact(historical).ok, true);
    assert.equal(validateSchema(historical), true, JSON.stringify(validateSchema.errors));
    const unsupported = structuredClone(artifact);
    unsupported.opportunities[0].steam_review_summary.source_status = "catalog_prefilter";
    assert.equal(validateSchema(unsupported), false);
    assert.throws(() => validateSteamReviewOpportunityArtifact(unsupported), /official Steam review source_status/);
  });

  it("keeps collection incomplete when the service returns missing evidence", async () => {
    const candidate = parseSteamCatalogPage(fixture.catalog_pages[0].payload).candidates[1];
    const collection = await collectSteamReviewOpportunities({
      scanCatalogImpl: async () => ({ summary: { scanComplete: true, sourceFailures: [] }, candidates: [candidate] }),
      fetchJsonImpl: async () => ({ response: {} }),
      fetchAppDetailsImpl: async () => { throw new Error("unknown reviews must not trigger store confirmation"); }
    });
    assert.equal(collection.summary.scanComplete, false);
    assert.equal(collection.summary.qualified, 0);
    assert.equal(collection.summary.needsEvidence, 1);
    assert.equal(collection.summary.sourceFailures[0].stage, "reviews");
  });
});
