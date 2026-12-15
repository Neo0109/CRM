export const insightTopics = ["大厂动向", "发行与投融资", "平台与渠道", "市场与爆款", "AI 与技术", "展会日历", "B站趋势"] as const;
export type InsightTopic = typeof insightTopics[number];
export type InsightTopicFilter = InsightTopic | "全部";
export type InsightImpact = "高" | "中" | "低";

export type InsightItem = {
  id: string;
  topic: InsightTopic | string;
  title: string;
  source: string;
  link: string;
  published_at?: string;
  summary_zh: string;
  insight: string;
  impact: InsightImpact | string;
  entities: string[];
};

export type InsightBriefing = { headline: string; judgement: string; bd_implication: string; item_ids: string[] };
export type InsightCalendarEntry = { date: string; name: string; type: string; note?: string; link?: string };
export type InsightSourceStatus = { name: string; status: string; count?: number; note?: string };
export type InsightWeekly = { week: string; trends: { headline: string; detail: string; item_ids: string[] }[]; watchlist: string[] };

export type InsightReport = {
  report_date: string;
  generated_at?: string;
  generator?: string;
  summary?: string;
  briefing: InsightBriefing[];
  items: InsightItem[];
  calendar: InsightCalendarEntry[];
  sources?: InsightSourceStatus[];
  weekly?: InsightWeekly;
  available_dates?: string[];
  is_fallback?: boolean;
  requested_date?: string;
  source?: string;
};

const impactOrder: Record<string, number> = { 高: 0, 中: 1, 低: 2 };

export function sortByImpact(items: InsightItem[]) {
  return [...items].sort((a, b) => (impactOrder[a.impact] ?? 1) - (impactOrder[b.impact] ?? 1));
}

export function insightTopicCounts(items: InsightItem[]) {
  const counts: Record<string, number> = { 全部: items.length };
  for (const topic of insightTopics) counts[topic] = 0;
  for (const item of items) counts[item.topic] = (counts[item.topic] ?? 0) + 1;
  return counts;
}

export function groupInsightItems(items: InsightItem[], filter: InsightTopicFilter = "全部") {
  const topics = filter === "全部" ? [...insightTopics] : [filter];
  return topics
    .map((topic) => ({ topic, items: sortByImpact(items.filter((item) => item.topic === topic)) }))
    .filter((group) => group.items.length > 0);
}

export function briefingItems(entry: InsightBriefing, items: InsightItem[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  return entry.item_ids.map((id) => byId.get(id)).filter((item): item is InsightItem => Boolean(item));
}

export function sortCalendar(entries: InsightCalendarEntry[]) {
  return [...entries].sort((a, b) => a.date.localeCompare(b.date));
}

export function formatCalendarDate(value: string) {
  const full = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (full) return `${Number(full[2])}月${Number(full[3])}日`;
  const month = value.match(/^(\d{4})-(\d{2})$/);
  if (month) return `${month[1]}年${Number(month[2])}月`;
  return value;
}

export function degradedSources(sources: InsightSourceStatus[] | undefined) {
  return (sources ?? []).filter((source) => source.status !== "ok");
}

export function insightAnchorId(itemId: string) {
  return `insight-item-${itemId.replace(/[^A-Za-z0-9_-]/g, "")}`;
}
