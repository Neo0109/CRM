import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { leadPageSize, readLeads, type Env } from "../_lib/crm.ts";
import { mergeLead, normalizeLead, normalizeStoreSnapshot } from "../_lib/leadModel.ts";

const originalFetch = globalThis.fetch;
const env: Env = { SUPABASE_URL: "https://supabase.example", SUPABASE_SECRET_KEY: "service-key" };

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function leadRow(index: number) {
  const id = `lead_${index}`;
  return { id, data: { id, project: `Game ${index}`, first_seen: "2026-07-01" } };
}

describe("readLeads pagination", () => {
  it("reads every page instead of stopping at the PostgREST max-rows limit", async () => {
    const total = leadPageSize * 2 + 37;
    const all = Array.from({ length: total }, (_, index) => leadRow(index));
    const urls: string[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = new URL(String(input));
      urls.push(url.toString());
      const offset = Number(url.searchParams.get("offset"));
      const limit = Number(url.searchParams.get("limit"));
      return Response.json(all.slice(offset, offset + limit));
    }) as typeof fetch;

    const leads = await readLeads(env);

    assert.equal(leads.length, total);
    assert.equal(new Set(leads.map((lead) => lead.id)).size, total);
    assert.equal(urls.length, 3);
    for (const url of urls) {
      assert.match(url, /id=not\.like\.__crm_\*/);
      assert.match(url, /order=updated_at\.desc,id\.desc/);
      assert.match(url, new RegExp(`limit=${leadPageSize}`));
    }
  });

  it("stops after one request when the first page is short", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls += 1;
      return Response.json([leadRow(1), leadRow(2)]);
    }) as typeof fetch;

    assert.equal((await readLeads(env)).length, 2);
    assert.equal(calls, 1);
  });

  it("still drops decision-event rows that do not use the __crm_ id prefix", async () => {
    globalThis.fetch = (async () => Response.json([
      leadRow(1),
      { id: "legacy-event", data: { id: "legacy-event", project: "x", type: "sourcing_decision_event" } }
    ])) as typeof fetch;

    assert.deepEqual((await readLeads(env)).map((lead) => lead.id), ["lead_1"]);
  });
});

describe("mergeLead human judgement fields", () => {
  const reviewed = normalizeLead({
    id: "lead-reviewed",
    project: "Reviewed Game",
    bucket: "推进池",
    review_status: "跟进中",
    verdict: "值得独代，先谈中国区",
    bilibili_fit: "高：撤离玩法适合直播",
    amplification: "可做 UP 主共创",
    publisher_status: "无发行商，已确认",
    progress: "Demo 已试玩",
    risks: "团队仅 3 人"
  }, { today: "2026-07-01" });

  it("keeps reviewed values when an automated report re-imports placeholders", () => {
    const incoming = normalizeLead({ project: "Reviewed Game", bucket: "未处理", review_status: "未处理" }, { today: "2026-12-14" });
    const merged = mergeLead(reviewed, incoming);

    assert.equal(merged.verdict, "值得独代，先谈中国区");
    assert.equal(merged.bilibili_fit, "高：撤离玩法适合直播");
    assert.equal(merged.amplification, "可做 UP 主共创");
    assert.equal(merged.publisher_status, "无发行商，已确认");
    assert.equal(merged.progress, "Demo 已试玩");
    assert.equal(merged.risks, "团队仅 3 人");
  });

  it("keeps reviewed values even when the report carries new non-placeholder text", () => {
    const incoming = normalizeLead({
      project: "Reviewed Game",
      bucket: "未处理",
      review_status: "未处理",
      verdict: "自动判断：观察",
      publisher_status: "待确认"
    }, { today: "2026-12-14" });
    const merged = mergeLead(reviewed, incoming);

    assert.equal(merged.verdict, "值得独代，先谈中国区");
    assert.equal(merged.publisher_status, "无发行商，已确认");
  });

  it("fills placeholders on reviewed Leads from new report data", () => {
    const sparse = normalizeLead({ id: "lead-sparse", project: "Sparse Game", bucket: "推进池", review_status: "跟进中" }, { today: "2026-07-01" });
    const incoming = normalizeLead({ project: "Sparse Game", progress: "Next Fest Demo", risks: "发售窗口未定" }, { today: "2026-12-14" });
    const merged = mergeLead(sparse, incoming);

    assert.equal(merged.progress, "Next Fest Demo");
    assert.equal(merged.risks, "发售窗口未定");
  });

  it("refreshes untouched inbox Leads but never replaces a real value with a placeholder", () => {
    const inbox = normalizeLead({ id: "lead-inbox", project: "Inbox Game", bucket: "未处理", review_status: "未处理", progress: "已上商店页", verdict: "旧自动判断" }, { today: "2026-07-01" });
    const incoming = normalizeLead({ project: "Inbox Game", bucket: "未处理", review_status: "未处理", verdict: "新自动判断" }, { today: "2026-12-14" });
    const merged = mergeLead(inbox, incoming);

    assert.equal(merged.verdict, "新自动判断");
    assert.equal(merged.progress, "已上商店页");
  });
});

describe("store snapshot", () => {
  const snapshot = {
    cover_image: "https://shared.akamai.steamstatic.com/header.jpg",
    screenshots: ["https://cdn/1.jpg", "http://insecure/2.jpg", "https://cdn/1.jpg", "https://cdn/3.jpg"],
    genres: ["动作", "冒险"],
    tags: ["多人"],
    price: "¥ 68.00",
    is_free: false,
    supports_schinese: true,
    recommendations: "432518",
    release_date: "2026-07-09",
    coming_soon: false,
    fetched_at: "2026-12-15T08:00:00.000Z"
  };

  it("keeps only https images, dedupes screenshots and coerces numbers", () => {
    const value = normalizeStoreSnapshot(snapshot);
    assert.ok(value);
    assert.deepEqual(value.screenshots, ["https://cdn/1.jpg", "https://cdn/3.jpg"]);
    assert.equal(value.recommendations, 432518);
    assert.equal(value.supports_schinese, true);
  });

  it("drops snapshots without any image and non-object input", () => {
    assert.equal(normalizeStoreSnapshot({ ...snapshot, cover_image: "http://x", screenshots: [] }), null);
    assert.equal(normalizeStoreSnapshot("oops"), null);
    assert.equal(normalizeStoreSnapshot(null), null);
  });

  it("defaults to null on normalized leads and survives a re-import without a snapshot", () => {
    const base = { project: "Palworld", steam_app_id: "1623730", first_seen: "2026-07-16" };
    assert.equal(normalizeLead(base).store_snapshot, null);
    const current = normalizeLead({ ...base, store_snapshot: snapshot });
    const merged = mergeLead(current, normalizeLead(base));
    assert.equal(merged.store_snapshot?.cover_image, snapshot.cover_image);
    const refreshed = mergeLead(current, normalizeLead({ ...base, store_snapshot: { ...snapshot, price: "免费" } }));
    assert.equal(refreshed.store_snapshot?.price, "免费");
  });
});
