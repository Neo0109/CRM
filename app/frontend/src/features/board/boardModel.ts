import { priorityRank } from "../../leadPriority";
import type { Bucket, Lead } from "../../types";

// 看板只展示还在流程里的线索；淘汰池留在旧列表里查。
export const boardBuckets: Bucket[] = ["未处理", "待评测", "测试中", "跟进中", "推进池", "观察池"];
export type BoardBucketFilter = "全部" | Bucket;

export type BoardFilters = {
  bucket: BoardBucketFilter;
  query: string;
  withCoverOnly: boolean;
};

export const emptyBoardFilters: BoardFilters = { bucket: "全部", query: "", withCoverOnly: false };

export type CardFact = { label: string; value: string; tone?: "good" | "warn" | "muted" };
export type CardCheck = { label: string; ok: boolean | null };

export function isBoardLead(lead: Lead) {
  return lead.bucket !== "淘汰池";
}

// 「全部」只放未处理和待评测；推进池、测试中、跟进中、观察池只在点对应按钮时显示（搜索时仍然能搜到）。
export const hiddenFromAllBuckets: Bucket[] = ["推进池", "测试中", "跟进中", "观察池"];

// 在 CRM 点了「提测到 TAPD」、还在排队或建单的条目，看板上按「测试中」处理，不再留在未处理里。
export function isTapdPending(lead: Lead) {
  const status = lead.tapd_submission?.status;
  return status === "queued" || status === "submitting";
}

export function boardBucket(lead: Lead): Bucket {
  return isTapdPending(lead) ? "测试中" : lead.bucket;
}

export function boardBucketLabel(lead: Lead) {
  return isTapdPending(lead) ? "提测中" : lead.bucket;
}

function inAllView(lead: Lead) {
  return !hiddenFromAllBuckets.includes(boardBucket(lead));
}

export function boardBucketCounts(leads: Lead[]): Record<BoardBucketFilter, number> {
  const counts = { 全部: 0 } as Record<BoardBucketFilter, number>;
  for (const bucket of boardBuckets) counts[bucket] = 0;
  for (const lead of leads) {
    if (!isBoardLead(lead)) continue;
    if (inAllView(lead)) counts["全部"] += 1;
    const bucket = boardBucket(lead);
    if (bucket in counts) counts[bucket] += 1;
  }
  return counts;
}

export function filterBoardLeads(leads: Lead[], filters: BoardFilters): Lead[] {
  const query = filters.query.trim().toLowerCase();
  return leads
    .filter(isBoardLead)
    .filter((lead) => filters.bucket === "全部" ? (Boolean(query) || inAllView(lead)) : boardBucket(lead) === filters.bucket)
    .filter((lead) => !filters.withCoverOnly || Boolean(leadCoverImage(lead)))
    .filter((lead) => !query || [lead.project, lead.team, lead.publisher_name, lead.genre]
      .some((value) => String(value ?? "").toLowerCase().includes(query)))
    .sort(compareBoardLeads);
}

// 看板先给还没处理的新产品：未处理、待评测在前，已经在测试、跟进、推进的排到最后。
// 同一状态内按入库日期从新到旧，同一天再看优先级和推荐数。
function compareBoardLeads(a: Lead, b: Lead) {
  return bucketRank(boardBucket(a)) - bucketRank(boardBucket(b))
    || String(b.first_seen ?? "").localeCompare(String(a.first_seen ?? ""))
    || priorityRank(a.priority) - priorityRank(b.priority)
    || (b.store_snapshot?.recommendations ?? -1) - (a.store_snapshot?.recommendations ?? -1);
}

function bucketRank(bucket: Bucket) {
  const order: Bucket[] = ["未处理", "待评测", "观察池", "推进池", "测试中", "跟进中"];
  const index = order.indexOf(bucket);
  return index === -1 ? order.length : index;
}

function steamAppId(lead: Lead) {
  const id = String(lead.steam_app_id ?? "").trim();
  return /^\d+$/.test(id) ? id : null;
}

// 新上架的 Steam 游戏封面路径带哈希，固定路径会 404；卡片加载失败后改用这个地址，由后端查 Steam 拿真实封面。
export function leadCoverFallback(lead: Lead): string | null {
  const id = steamAppId(lead);
  return id ? `/api/steam-cover/${id}` : null;
}

// 有快照用快照；没有快照但有 app id 时按 Steam 的固定路径拼 header 图，加载失败由卡片兜底。
export function leadCoverImage(lead: Lead): string | null {
  const cover = lead.store_snapshot?.cover_image;
  if (cover) return cover;
  const id = steamAppId(lead);
  return id ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg` : null;
}

export function leadScreenshots(lead: Lead): string[] {
  return lead.store_snapshot?.screenshots ?? [];
}

export function steamStoreUrl(lead: Lead): string | null {
  const id = steamAppId(lead);
  return id ? `https://store.steampowered.com/app/${id}` : null;
}

export function leadInitials(project: string) {
  const text = project.trim();
  if (!text) return "?";
  const words = text.split(/\s+/).filter(Boolean);
  if (/^[\x00-\x7F]+$/.test(text) && words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return Array.from(text).slice(0, 2).join("").toUpperCase();
}

export function formatCompactCount(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value >= 10000) return `${(value / 10000).toFixed(value >= 100000 ? 0 : 1)}万`;
  return value.toLocaleString("en-US");
}

export function leadReleaseLabel(lead: Lead) {
  const snapshot = lead.store_snapshot;
  if (snapshot?.release_date) return snapshot.coming_soon ? `${snapshot.release_date} 待发售` : snapshot.release_date;
  return lead.release_window || "—";
}

export function buildCardFacts(lead: Lead): CardFact[] {
  const snapshot = lead.store_snapshot;
  const recommendations = snapshot?.recommendations ?? null;
  return [
    { label: "全球推荐", value: formatCompactCount(recommendations), tone: recommendations == null ? "muted" : undefined },
    { label: "发售", value: leadReleaseLabel(lead), tone: snapshot?.coming_soon ? "good" : undefined },
    { label: "价格", value: snapshot?.price ?? "—", tone: snapshot?.price ? undefined : "muted" }
  ];
}

export function buildCardChecks(lead: Lead): CardCheck[] {
  const hasContact = lead.contact_methods.length > 0 || Boolean(lead.contact?.trim());
  return [
    { label: "简中", ok: lead.store_snapshot?.supports_schinese ?? null },
    { label: "联系方式", ok: hasContact },
    { label: "中国区未占用", ok: !lead.china_capability_occupied }
  ];
}

export function buildCardTags(lead: Lead): string[] {
  const snapshot = lead.store_snapshot;
  const tags = snapshot ? [...snapshot.genres, ...snapshot.tags] : String(lead.genre ?? "").split(/[\/、,，|]/);
  if (lead.early_access) tags.push("EA");
  return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 5);
}

export function teamLine(lead: Lead) {
  const team = lead.team?.trim();
  const publisher = lead.publisher_name?.trim();
  if (team && publisher && publisher !== team) return `${team} · 发行 ${publisher}`;
  return team || publisher || "团队待补充";
}
