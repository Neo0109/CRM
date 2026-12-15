import { daysUntil } from "./online_daily_v4_source_utils.mjs";

// Lanes 03/04 occupancy policy (Neo, 2026-12-15):
// - exclude when a domestic major studio/publisher develops or publishes the product;
// - lane 04 (china_heat_ops) only keeps products first released within the last 730 days;
// - overseas majors, free online multiplayer and existing domestic indie publishers stay, with a risk flag.
export const CHINA_HEAT_MAX_DAYS_SINCE_RELEASE = 730;

export const DOMESTIC_MAJOR_ORGANIZATIONS = [
  "tencent", "腾讯", "level infinite", "proxima beta", "timi studio", "lightspeed studios", "天美工作室群", "光子工作室群",
  "netease", "网易", "雷火",
  "mihoyo", "hoyoverse", "米哈游",
  "x.d. network", "xd network", "xd inc", "心动网络", "心动游戏",
  "bilibili", "哔哩哔哩",
  "perfect world", "完美世界",
  "seasun", "西山居", "kingsoft",
  "papergames", "叠纸",
  "hypergryph", "gryphline", "鹰角",
  "kuro games", "库洛",
  "lilith games", "莉莉丝",
  "37games", "37 interactive", "三七互娱",
  "century huatong", "世纪华通",
  "giant network", "巨人网络",
  "youzu", "游族",
  "4399",
  "shengqu", "盛趣",
  "duoyi", "多益",
  "g-bits", "吉比特", "雷霆游戏",
  "cmge", "中手游",
  "zulong", "祖龙",
  "moonton", "沐瞳",
  "bytedance", "字节跳动", "朝夕光年", "nuverse"
];

export const OVERSEAS_MAJOR_ORGANIZATIONS = [
  "valve", "electronic arts", "ubisoft", "activision", "blizzard", "take-two", "2k", "rockstar games",
  "xbox game studios", "microsoft", "bethesda", "sony interactive", "playstation publishing", "nintendo",
  "capcom", "bandai namco", "square enix", "sega", "konami", "krafton", "nexon", "ncsoft", "epic games",
  "embracer", "plaion", "deep silver", "warner bros", "cd projekt"
];

export const DOMESTIC_INDIE_PUBLISHERS = ["2p games", "gamera", "indienova", "轻语"];

export const OCCUPANCY_FLAG_LABELS = {
  overseas_major: "海外大厂产品，中国区权益待确认",
  free_online_multiplayer: "免费多人网游，商务空间需人工判断",
  domestic_indie_publisher: "已有国内独立发行商，需确认中国区权益"
};

export function describeSteamReviewOccupancy(details, { reportDate } = {}) {
  if (!details || typeof details !== "object") return null;
  const developers = stringList(details.developers);
  const publishers = stringList(details.publishers);
  const organizations = [...developers, ...publishers];
  const releaseDate = parseSteamReleaseDate(details.release_date?.date);
  const remaining = releaseDate && reportDate ? daysUntil(releaseDate, reportDate) : null;
  const flags = [];
  if (matchOrganization(organizations, OVERSEAS_MAJOR_ORGANIZATIONS)) flags.push("overseas_major");
  if (details.is_free === true && isOnlineMultiplayer(details)) flags.push("free_online_multiplayer");
  if (matchOrganization(publishers, DOMESTIC_INDIE_PUBLISHERS)) flags.push("domestic_indie_publisher");
  return {
    developers,
    publishers,
    release_date: releaseDate,
    days_since_release: typeof remaining === "number" ? -remaining : null,
    domestic_major: matchOrganization(organizations, DOMESTIC_MAJOR_ORGANIZATIONS),
    flags
  };
}

export function applySteamReviewOccupancy(evaluation, occupancy, { detailsRequested } = {}) {
  if (evaluation?.decision !== "qualified" || !detailsRequested) return evaluation;
  if (!occupancy) {
    return { decision: "needs_evidence", matchedRules: [], primaryLane: null, missingEvidence: ["steam_app_details"], exclusionReasons: [] };
  }
  if (occupancy.domestic_major) {
    return { decision: "not_qualified", matchedRules: [], primaryLane: null, missingEvidence: [], exclusionReasons: ["domestic_major_publisher"] };
  }

  let matchedRules = [...evaluation.matchedRules];
  const missingEvidence = [];
  const exclusionReasons = [];
  if (matchedRules.includes("china_heat_ops")) {
    if (occupancy.days_since_release === null) {
      matchedRules = matchedRules.filter((rule) => rule !== "china_heat_ops");
      missingEvidence.push("steam_release_date");
    } else if (occupancy.days_since_release > CHINA_HEAT_MAX_DAYS_SINCE_RELEASE) {
      matchedRules = matchedRules.filter((rule) => rule !== "china_heat_ops");
      exclusionReasons.push("china_heat_release_older_than_2y");
    }
  }

  if (matchedRules.length) {
    return {
      decision: "qualified",
      matchedRules,
      primaryLane: matchedRules.includes("china_heat_ops") ? "china_heat_ops" : "ea_mobile_high_traction",
      missingEvidence: [],
      exclusionReasons: []
    };
  }
  if (missingEvidence.length) {
    return { decision: "needs_evidence", matchedRules: [], primaryLane: null, missingEvidence, exclusionReasons };
  }
  return { decision: "not_qualified", matchedRules: [], primaryLane: null, missingEvidence: [], exclusionReasons };
}

export function matchOrganization(names, candidates) {
  const text = stringList(names).map((name) => name.toLowerCase()).join(" | ");
  if (!text) return null;
  for (const candidate of candidates) {
    const needle = candidate.toLowerCase();
    const hit = /[^\x00-\x7f]/.test(needle)
      ? text.includes(needle)
      : new RegExp(`(^|[^a-z0-9])${escapeRegExp(needle)}($|[^a-z0-9])`).test(text);
    if (hit) return candidate;
  }
  return null;
}

// Steam AppDetails dates such as "Mar 1, 2026" are calendar dates. Parse them as UTC so the
// result does not shift by a day with the runner's local timezone.
export function parseSteamReleaseDate(value) {
  const text = String(value ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const chinese = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (chinese) return `${chinese[1]}-${chinese[2].padStart(2, "0")}-${chinese[3].padStart(2, "0")}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  if (!/\d{4}/.test(text) || !/\b\d{1,2}\b/.test(text.replace(/\d{4}/, ""))) return null;
  const parsed = Date.parse(`${text} 00:00 UTC`);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString().slice(0, 10);
}

function isOnlineMultiplayer(details) {
  const categories = Array.isArray(details.categories) ? details.categories : [];
  return categories.some((item) => /mmo|online pvp|online co-op|multi-player|多人|在线/i.test(String(item?.description ?? "")));
}

function stringList(value) {
  return Array.isArray(value) ? value.map((item) => String(item ?? "").trim()).filter(Boolean) : [];
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const STORE_TAG_CATEGORIES = new Map([
  ["Multi-player", "多人"],
  ["Co-op", "合作"],
  ["Online Co-op", "合作"],
  ["Online PvP", "PvP"],
  ["PvP", "PvP"],
  ["MMO", "MMO"],
  ["Cross-Platform Multiplayer", "跨平台"],
  ["Steam Workshop", "创意工坊"]
]);

// Display-only facts for the CRM board. They never feed admission decisions.
export function describeSteamStoreSnapshot(details, { fetchedAt } = {}) {
  if (!details || typeof details !== "object") return null;
  const httpsOnly = (value) => (typeof value === "string" && /^https:\/\//i.test(value.trim()) ? value.trim() : null);
  const coverImage = httpsOnly(details.header_image);
  const screenshots = (Array.isArray(details.screenshots) ? details.screenshots : [])
    .map((item) => httpsOnly(item?.path_full) ?? httpsOnly(item?.path_thumbnail))
    .filter(Boolean)
    .slice(0, 6);
  if (!coverImage && !screenshots.length) return null;
  const categories = Array.isArray(details.categories) ? details.categories : [];
  const tags = [...new Set(categories.map((item) => STORE_TAG_CATEGORIES.get(String(item?.description ?? ""))).filter(Boolean))];
  const recommendations = Number(details.recommendations?.total);
  const languages = String(details.supported_languages ?? "");
  return {
    cover_image: coverImage,
    screenshots,
    genres: stringList((Array.isArray(details.genres) ? details.genres : []).map((item) => item?.description)).slice(0, 8),
    tags: tags.slice(0, 8),
    price: details.is_free === true ? "免费" : (typeof details.price_overview?.final_formatted === "string" ? details.price_overview.final_formatted : null),
    is_free: details.is_free === true,
    supports_schinese: languages ? /simplified chinese|简体中文/i.test(languages) : null,
    recommendations: Number.isFinite(recommendations) && recommendations >= 0 ? Math.round(recommendations) : null,
    release_date: parseSteamReleaseDate(details.release_date?.date),
    coming_soon: typeof details.release_date?.coming_soon === "boolean" ? details.release_date.coming_soon : null,
    fetched_at: typeof fetchedAt === "string" ? fetchedAt : null
  };
}
