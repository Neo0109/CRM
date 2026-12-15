import { Search } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import type { Lead } from "../../types";
import { boardBucketCounts, boardBuckets, emptyBoardFilters, filterBoardLeads, type BoardBucketFilter, type BoardFilters } from "./boardModel";
import { LeadCard } from "./LeadCard";
import { LeadDrawer } from "./LeadDrawer";

const pageSize = 60;

type BoardPageProps = {
  leads: Lead[];
  loading: boolean;
  onLeadPatch: (id: string, patch: Partial<Lead>) => Promise<void>;
};

export function BoardPage({ leads, loading, onLeadPatch }: BoardPageProps) {
  const [filters, setFilters] = useState<BoardFilters>(emptyBoardFilters);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [limit, setLimit] = useState(pageSize);
  const counts = useMemo(() => boardBucketCounts(leads), [leads]);
  const visible = useMemo(() => filterBoardLeads(leads, filters), [leads, filters]);
  const selected = useMemo(() => leads.find((lead) => lead.id === selectedId) ?? null, [leads, selectedId]);
  const close = useCallback(() => setSelectedId(null), []);

  function update(patch: Partial<BoardFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setLimit(pageSize);
  }

  const chips: BoardBucketFilter[] = ["全部", ...boardBuckets];

  return <section className="board-page" aria-label="项目看板">
    <div className="board-bar">
      {chips.map((bucket) => <button
        key={bucket}
        type="button"
        className={`board-chip ${filters.bucket === bucket ? "active" : ""}`}
        onClick={() => update({ bucket })}
      >{bucket}<b>{counts[bucket] ?? 0}</b></button>)}
      <label className="board-cover-toggle">
        <input type="checkbox" checked={filters.withCoverOnly} onChange={(event) => update({ withCoverOnly: event.target.checked })} />只看有封面
      </label>
      <label className="board-search">
        <Search size={15} />
        <input value={filters.query} placeholder="搜索游戏 / 团队 / 发行商" onChange={(event) => update({ query: event.target.value })} />
      </label>
    </div>

    {loading && !leads.length ? <p className="board-empty">正在加载线索…</p>
      : !visible.length ? <p className="board-empty">没有符合条件的项目。</p>
      : <div className="board-grid">
        {visible.slice(0, limit).map((lead) => <LeadCard key={lead.id} lead={lead} onOpen={setSelectedId} />)}
      </div>}

    {visible.length > limit && <div className="board-more">
      <button type="button" className="ghost-button" onClick={() => setLimit((current) => current + pageSize)}>
        显示更多（还有 {visible.length - limit} 个）
      </button>
    </div>}

    <LeadDrawer lead={selected} onClose={close} onPatch={onLeadPatch} />
  </section>;
}
