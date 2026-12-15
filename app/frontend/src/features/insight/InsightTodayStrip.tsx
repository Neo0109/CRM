import { ChevronDown, ChevronUp, Lightbulb } from "lucide-react";
import { useState } from "react";
import type { InsightReport } from "./insightModel";

type InsightTodayStripProps = {
  insight: InsightReport | null;
  onOpen: () => void;
};

export function InsightTodayStrip({ insight, onOpen }: InsightTodayStripProps) {
  const [open, setOpen] = useState(true);
  const briefing = insight?.briefing ?? [];
  if (!briefing.length) return null;
  const top = briefing.slice(0, 3);

  return <section className="insight-strip" aria-label="今日要点">
    <div className="insight-strip-head">
      <strong><Lightbulb size={15} />今日要点</strong>
      <span className="insight-strip-date">{insight?.report_date}{insight?.is_fallback ? "（最近一次）" : ""}</span>
      <button type="button" className="insight-strip-link" onClick={onOpen}>查看全部</button>
      <button type="button" className="insight-strip-toggle" aria-expanded={open} aria-label={open ? "收起今日要点" : "展开今日要点"} onClick={() => setOpen((value) => !value)}>
        {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
    </div>
    {open && <ol>
      {top.map((entry, index) => <li key={`${entry.headline}-${index}`}>
        <b>{entry.headline}</b><span>{entry.bd_implication}</span>
      </li>)}
    </ol>}
  </section>;
}
