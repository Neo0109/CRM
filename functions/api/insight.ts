import { json, requireAccess, todayInShanghai, type PagesContext } from "../_lib/crm";
import { fetchHistoricalJson } from "../_lib/reportHistory";

const repoFullName = "Neo0109/CRM";
const branch = "main";
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export const insightTopics = ["大厂动向", "发行与投融资", "平台与渠道", "市场与爆款", "AI 与技术", "展会日历", "B站趋势"] as const;

export const onRequestGet = async ({ request, env }: PagesContext) => {
  const denied = await requireAccess(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const reportDate = url.searchParams.get("date");
  if (reportDate && !datePattern.test(reportDate)) return json({ error: "Invalid insight date" }, 400);

  try {
    const result = await fetchHistoricalJson<Record<string, unknown>>(reportDate, {
      basePath: "data/insight",
      branch,
      fallbackSummary: "暂无行业 Insight。每日生成后，这里会显示最近一次内容并支持回看。",
      repoFullName,
      today: todayInShanghai()
    });
    return json({
      ...normalizeInsightReport(result.report),
      available_dates: result.available_dates,
      is_fallback: result.is_fallback,
      requested_date: result.requested_date,
      source: result.source
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    if (message === "invalid_date") return json({ error: "Invalid insight date" }, 400);
    if (message.startsWith("fetch_failed:")) return json({ error: `Insight fetch failed: ${message.split(":")[1]}` }, 502);
    return json({ error: "Insight fetch failed" }, 502);
  }
};

export function normalizeInsightReport(report: Record<string, unknown>) {
  const items = asRecords(report.items).map(normalizeItem).filter((item) => item.id && item.title);
  const ids = new Set(items.map((item) => item.id));
  const briefing = asRecords(report.briefing).map((entry) => ({
    headline: text(entry.headline),
    judgement: text(entry.judgement),
    bd_implication: text(entry.bd_implication),
    item_ids: strings(entry.item_ids).filter((id) => ids.has(id))
  })).filter((entry) => entry.headline);
  const calendar = asRecords(report.calendar).map((entry) => ({
    date: text(entry.date),
    name: text(entry.name),
    type: text(entry.type),
    note: text(entry.note) || undefined,
    link: safeLink(entry.link) || undefined
  })).filter((entry) => entry.date && entry.name);
  const weekly = report.weekly && typeof report.weekly === "object" ? normalizeWeekly(report.weekly as Record<string, unknown>, ids) : undefined;
  const sources = asRecords(report.sources).map((entry) => ({
    name: text(entry.name),
    status: text(entry.status),
    count: typeof entry.count === "number" ? entry.count : undefined,
    note: text(entry.note) || undefined
  })).filter((entry) => entry.name);

  return {
    report_date: text(report.report_date),
    generated_at: text(report.generated_at) || undefined,
    generator: text(report.generator) || undefined,
    summary: text(report.summary) || undefined,
    briefing,
    items,
    calendar,
    sources,
    ...(weekly ? { weekly } : {})
  };
}

function normalizeItem(item: Record<string, unknown>) {
  const topic = text(item.topic);
  const impact = text(item.impact);
  return {
    id: text(item.id),
    topic: (insightTopics as readonly string[]).includes(topic) ? topic : "大厂动向",
    title: text(item.title),
    source: text(item.source),
    link: safeLink(item.link),
    published_at: text(item.published_at) || undefined,
    summary_zh: text(item.summary_zh),
    insight: text(item.insight),
    impact: impact === "高" || impact === "中" || impact === "低" ? impact : "中",
    entities: strings(item.entities)
  };
}

function normalizeWeekly(weekly: Record<string, unknown>, ids: Set<string>) {
  const trends = asRecords(weekly.trends).map((trend) => ({
    headline: text(trend.headline),
    detail: text(trend.detail),
    item_ids: strings(trend.item_ids).filter((id) => ids.has(id))
  })).filter((trend) => trend.headline);
  if (!trends.length) return undefined;
  return { week: text(weekly.week), trends, watchlist: strings(weekly.watchlist) };
}

function safeLink(value: unknown) {
  const link = text(value);
  try {
    const url = new URL(link);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (["example.com", "localhost"].includes(url.hostname)) return "";
    return link;
  } catch {
    return "";
  }
}

function asRecords(value: unknown) {
  return Array.isArray(value) ? value.filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === "object") : [];
}

function strings(value: unknown) {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string" && entry.trim() !== "").map((entry) => entry.trim()) : [];
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
