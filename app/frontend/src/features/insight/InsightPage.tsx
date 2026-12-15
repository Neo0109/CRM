import { CalendarDays, ExternalLink, Lightbulb, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { ReportHistoryControls } from "../../ReportHistoryControls";
import {
  briefingItems,
  degradedSources,
  formatCalendarDate,
  groupInsightItems,
  insightAnchorId,
  insightTopicCounts,
  insightTopics,
  sortCalendar,
  type InsightReport,
  type InsightTopicFilter
} from "./insightModel";

type InsightPageProps = {
  insight: InsightReport | null;
  loading: boolean;
  error?: string | null;
  onDateChange: (date: string) => void;
};

export function InsightPage({ insight, loading, error, onDateChange }: InsightPageProps) {
  const [filter, setFilter] = useState<InsightTopicFilter>("全部");
  const items = insight?.items ?? [];
  const counts = useMemo(() => insightTopicCounts(items), [items]);
  const groups = useMemo(() => groupInsightItems(items, filter), [items, filter]);
  const calendar = useMemo(() => sortCalendar(insight?.calendar ?? []), [insight]);
  const degraded = degradedSources(insight?.sources);

  if (loading && !insight) return <section className="insight-page"><p className="insight-empty">正在加载行业 Insight…</p></section>;

  return <section className="insight-page" aria-label="行业 Insight">
    <header className="insight-head">
      <div>
        <p className="eyebrow">{insight?.report_date ?? "今日"}</p>
        <h2>行业 Insight</h2>
      </div>
      <ReportHistoryControls
        availableDates={insight?.available_dates}
        isFallback={insight?.is_fallback}
        noun="行业 Insight"
        onDateChange={onDateChange}
        reportDate={insight?.report_date}
        requestedDate={insight?.requested_date}
      />
    </header>

    {error && <div className="notice error"><strong>行业 Insight 加载失败</strong><p>{error}</p></div>}
    {degraded.length > 0 && <div className="insight-source-note"><TriangleAlert size={15} />
      <span>部分信源今天不完整：{degraded.map((source) => `${source.name}${source.note ? `（${source.note}）` : ""}`).join("；")}</span>
    </div>}

    {!items.length ? <p className="insight-empty">{insight?.summary ?? "暂无行业 Insight。每日生成后这里会显示最近一次内容。"}</p> : <>
      {insight?.briefing.length ? <section className="insight-briefing" aria-label="今日综述">
        <h3><Lightbulb size={17} />今日综述</h3>
        <ol>
          {insight.briefing.map((entry, index) => <li key={`${entry.headline}-${index}`} className="insight-brief-card">
            <strong>{entry.headline}</strong>
            <p>{entry.judgement}</p>
            <p className="insight-bd"><b>对 BD：</b>{entry.bd_implication}</p>
            {briefingItems(entry, items).length > 0 && <div className="insight-refs">
              {briefingItems(entry, items).map((item) => <a key={item.id} href={`#${insightAnchorId(item.id)}`}>{item.title}</a>)}
            </div>}
          </li>)}
        </ol>
      </section> : null}

      {insight?.weekly && <section className="insight-weekly" aria-label="本周趋势">
        <h3>本周趋势 · {insight.weekly.week}</h3>
        <ul>{insight.weekly.trends.map((trend) => <li key={trend.headline}><strong>{trend.headline}</strong><p>{trend.detail}</p></li>)}</ul>
        {insight.weekly.watchlist.length > 0 && <p className="insight-watch"><b>下周关注：</b>{insight.weekly.watchlist.join("、")}</p>}
      </section>}

      <div className="insight-layout">
        <div className="insight-feed">
          <div className="insight-filters" role="tablist" aria-label="按分类筛选">
            {(["全部", ...insightTopics] as InsightTopicFilter[]).map((topic) => <button
              key={topic}
              type="button"
              role="tab"
              aria-selected={filter === topic}
              className={`board-chip ${filter === topic ? "active" : ""}`}
              disabled={topic !== "全部" && !counts[topic]}
              onClick={() => setFilter(topic)}
            >{topic}<b>{counts[topic] ?? 0}</b></button>)}
          </div>
          {groups.map((group) => <section className="insight-group" key={group.topic}>
            <h3>{group.topic}</h3>
            {group.items.map((item) => <article className="insight-item" id={insightAnchorId(item.id)} key={item.id}>
              <div className="insight-item-head">
                <span className={`insight-impact impact-${item.impact}`}>{item.impact}</span>
                {item.link ? <a href={item.link} target="_blank" rel="noreferrer">{item.title}</a> : <strong>{item.title}</strong>}
              </div>
              <p className="insight-summary">{item.summary_zh}</p>
              <p className="insight-comment"><b>点评</b>{item.insight}</p>
              <div className="insight-meta">
                <span>{item.source}</span>
                {item.entities.slice(0, 4).map((entity) => <span className="insight-entity" key={entity}>{entity}</span>)}
                {item.link && <a href={item.link} target="_blank" rel="noreferrer" aria-label="打开原文"><ExternalLink size={13} /></a>}
              </div>
            </article>)}
          </section>)}
        </div>

        <aside className="insight-calendar" aria-label="近期日历">
          <h3><CalendarDays size={16} />近期节点</h3>
          {calendar.length ? <ul>{calendar.map((entry) => <li key={`${entry.date}-${entry.name}`}>
            <time>{formatCalendarDate(entry.date)}</time>
            <div>
              {entry.link ? <a href={entry.link} target="_blank" rel="noreferrer">{entry.name}</a> : <span>{entry.name}</span>}
              <small>{entry.type}{entry.note ? ` · ${entry.note}` : ""}</small>
            </div>
          </li>)}</ul> : <p className="insight-empty">暂无近期节点。</p>}
        </aside>
      </div>
    </>}
  </section>;
}
