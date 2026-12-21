import { useState } from "react";
import type { Lead } from "../../types";
import { boardBucket, boardBucketLabel, buildCardChecks, buildCardFacts, buildCardTags, leadCoverFallback, leadCoverImage, leadInitials, teamLine } from "./boardModel";

export function LeadCover({ lead, className = "board-cover" }: { lead: Lead; className?: string }) {
  const [attempt, setAttempt] = useState(0);
  const primary = leadCoverImage(lead);
  const fallback = leadCoverFallback(lead);
  const src = attempt === 0 ? primary : attempt === 1 && fallback && fallback !== primary ? fallback : null;
  if (!src) return <div className={`${className} board-cover-placeholder`} aria-hidden="true">{leadInitials(lead.project)}</div>;
  return <img key={src} className={className} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setAttempt((n) => n + 1)} />;
}

export function LeadCard({ lead, onOpen }: { lead: Lead; onOpen: (id: string) => void }) {
  const facts = buildCardFacts(lead);
  const checks = buildCardChecks(lead);
  const tags = buildCardTags(lead);
  const open = () => onOpen(lead.id);

  return <article
    className="board-card"
    role="button"
    tabIndex={0}
    aria-label={`查看 ${lead.project}`}
    onClick={open}
    onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); } }}
  >
    <div className="board-card-cover">
      <LeadCover lead={lead} />
      <span className={`board-bucket bucket-${boardBucket(lead)}`}>{boardBucketLabel(lead)}</span>
      {lead.priority && <span className="board-priority">{lead.priority}</span>}
    </div>
    <div className="board-card-body">
      <h3 className="board-card-title">{lead.project}</h3>
      <p className="board-card-team">{teamLine(lead)}</p>
      {tags.length > 0 && <div className="board-tags">{tags.map((tag) => <span key={tag}>{tag}</span>)}</div>}
      <div className="board-facts">
        {facts.map((fact) => <div key={fact.label}><small>{fact.label}</small><b className={fact.tone ?? ""}>{fact.value}</b></div>)}
      </div>
      <div className="board-checks">
        {checks.map((check) => <span key={check.label} className={check.ok === null ? "unknown" : check.ok ? "yes" : "no"}>
          {check.ok === null ? "?" : check.ok ? "✓" : "✗"} {check.label}
        </span>)}
      </div>
      <div className="board-card-foot">
        <span>{lead.owner ? `负责 ${lead.owner}` : "未分配"}</span>
        {lead.next_action && <span className="board-next" title={lead.next_action}>{lead.next_action}</span>}
      </div>
    </div>
  </article>;
}
