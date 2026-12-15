import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { normalizeInsightReport, onRequestGet } from "../api/insight";
import type { Env, PagesContext } from "../_lib/crm";

const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});

const env: Env = {
  SUPABASE_URL: "https://supabase.example",
  SUPABASE_SECRET_KEY: "service-role",
  CRM_USERS_JSON: JSON.stringify([{ username: "neo", password: "secret", role: "admin", permissions: ["*"] }])
};

function context(url: string, authorized = true): PagesContext {
  return {
    request: new Request(url, { headers: authorized ? { "x-crm-username": "neo", "x-crm-token": "secret" } : {} }),
    env,
    params: {}
  };
}

const sample = {
  report_date: "2026-12-15",
  generated_at: "2026-12-15T10:30:00+08:00",
  generator: "bitto",
  briefing: [{ headline: "判断", judgement: "依据", bd_implication: "动作", item_ids: ["a", "missing"] }],
  items: [
    { id: "a", topic: "大厂动向", title: "标题", source: "GameLook", link: "https://www.gamelook.com.cn/x", summary_zh: "摘要", insight: "点评", impact: "高", entities: ["腾讯"] },
    { id: "b", topic: "未知分类", title: "坏链接", source: "X", link: "javascript:alert(1)", summary_zh: "s", insight: "i", impact: "超高" }
  ],
  calendar: [{ date: "2026-12-17", name: "开服", type: "上线", link: "ftp://bad" }]
};

describe("industry insight api", () => {
  it("requires CRM login", async () => {
    const response = await onRequestGet(context("https://crm.example/api/insight", false));
    assert.equal(response.status, 401);
  });

  it("rejects malformed dates", async () => {
    const response = await onRequestGet(context("https://crm.example/api/insight?date=2026-1-1"));
    assert.equal(response.status, 400);
  });

  it("reads the requested day from data/insight and normalizes it", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("https://api.github.com/repos/Neo0109/CRM/contents/data/insight")) {
        return Response.json([{ name: "2026-12-15.json", type: "file" }, { name: "2026-12-14.json", type: "file" }]);
      }
      if (url.startsWith("https://raw.githubusercontent.com/Neo0109/CRM/main/data/insight/2026-12-15.json")) return Response.json(sample);
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    const response = await onRequestGet(context("https://crm.example/api/insight?date=2026-12-15"));
    assert.equal(response.status, 200);
    const body = await response.json() as Record<string, any>;
    assert.equal(body.report_date, "2026-12-15");
    assert.equal(body.is_fallback, false);
    assert.deepEqual(body.available_dates, ["2026-12-15", "2026-12-14"]);
    assert.deepEqual(body.briefing[0].item_ids, ["a"]);
    assert.equal(body.items[1].link, "");
    assert.equal(body.items[1].topic, "大厂动向");
    assert.equal(body.items[1].impact, "中");
    assert.equal(body.calendar[0].link, undefined);
  });

  it("returns an empty fallback when no insight has been generated yet", async () => {
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith("https://api.github.com/repos/Neo0109/CRM/contents/data/insight")) return new Response("not found", { status: 404 });
      if (url.startsWith("https://raw.githubusercontent.com/")) return new Response("not found", { status: 404 });
      throw new Error(`Unexpected fetch: ${url}`);
    }) as typeof fetch;

    const response = await onRequestGet(context("https://crm.example/api/insight?date=2026-12-15"));
    assert.equal(response.status, 200);
    const body = await response.json() as Record<string, any>;
    assert.deepEqual(body.items, []);
    assert.deepEqual(body.briefing, []);
    assert.match(body.summary, /暂无行业 Insight/);
  });

  it("keeps weekly trends only when they have content", () => {
    const withWeekly = normalizeInsightReport({ ...sample, weekly: { week: "2026-W51", trends: [{ headline: "趋势", detail: "说明", item_ids: ["a", "x"] }], watchlist: ["鸣潮"] } });
    assert.deepEqual(withWeekly.weekly?.trends[0].item_ids, ["a"]);
    const emptyWeekly = normalizeInsightReport({ ...sample, weekly: { week: "2026-W51", trends: [] } });
    assert.equal("weekly" in emptyWeekly, false);
  });
});
