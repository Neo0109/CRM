import { ExternalLink, X } from "lucide-react";
import { useEffect } from "react";
import { LeadEvidencePanel } from "../../LeadEvidencePanel";
import type { Lead } from "../../types";
import { ContactChips, QuickActions } from "../leads/LeadDetail";
import { TapdSubmitPanel } from "../leads/TapdSubmitPanel";
import { buildCardChecks, formatCompactCount, leadReleaseLabel, leadScreenshots, steamStoreUrl, teamLine } from "./boardModel";
import { LeadCover } from "./LeadCard";

type LeadDrawerProps = {
  lead: Lead | null;
  onClose: () => void;
  onPatch: (id: string, patch: Partial<Lead>) => Promise<void>;
};

export function LeadDrawer({ lead, onClose, onPatch }: LeadDrawerProps) {
  useEffect(() => {
    if (!lead) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lead, onClose]);

  if (!lead) return null;
  const snapshot = lead.store_snapshot;
  const shots = leadScreenshots(lead);
  const store = steamStoreUrl(lead);
  const checks = buildCardChecks(lead);
  const rows: [string, string][] = [
    ["团队 / 发行", teamLine(lead)],
    ["地区", [lead.country, lead.city].filter(Boolean).join(" · ") || "—"],
    ["发售", leadReleaseLabel(lead)],
    ["全球推荐", formatCompactCount(snapshot?.recommendations)],
    ["价格", snapshot?.price ?? "—"],
    ["类型", snapshot?.genres.join("、") || lead.genre || "—"],
    ["玩法标签", snapshot?.tags.join("、") || "—"],
    ["中国区发行", lead.china_capability_occupied ? `已占用（${lead.publisher_status}）` : lead.publisher_status || "—"],
    ["检查项", checks.map((check) => `${check.ok === null ? "?" : check.ok ? "✓" : "✗"} ${check.label}`).join("  ")],
    ["分桶 / 优先级", `${lead.bucket} · ${lead.priority ?? "未标注"}`],
    ["下一步", lead.next_action || "—"],
    ["风险", lead.risks || "—"]
  ];

  return <>
    <div className="board-drawer-mask" onClick={onClose} />
    <aside className="board-drawer" role="dialog" aria-modal="true" aria-label={lead.project}>
      <button className="board-drawer-close" type="button" onClick={onClose} aria-label="关闭"><X size={18} /></button>
      <LeadCover lead={lead} className="board-drawer-cover" />
      <div className="board-drawer-body">
        <h2>{lead.project}</h2>
        <p className="board-card-team">{teamLine(lead)}</p>
        {shots.length > 0 && <div className="board-shots">
          {shots.map((src) => <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" /></a>)}
        </div>}
        <table className="board-kv"><tbody>
          {rows.map(([label, value]) => <tr key={label}><td>{label}</td><td>{value}</td></tr>)}
        </tbody></table>
        <section className="board-drawer-section">
          <h4>联系方式与链接</h4>
          <ContactChips lead={lead} />
          {store && <a className="board-store-link" href={store} target="_blank" rel="noreferrer"><ExternalLink size={13} />Steam 商店页</a>}
        </section>
        <TapdSubmitPanel key={lead.id} lead={lead} onRefresh={() => onPatch(lead.id, {})} />
        <LeadEvidencePanel lead={lead} />
      </div>
      <div className="board-drawer-actions">
        <QuickActions lead={lead} onPatch={onPatch} />
      </div>
    </aside>
  </>;
}
