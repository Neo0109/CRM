import { normalizeLead, tapdStoryKeys, type Lead, type TapdStoryKey, type TapdSubmission } from "./leadModel";

export type TapdRequestInput = {
  round?: unknown;
  platforms?: unknown;
  completion?: unknown;
  license?: unknown;
  regions?: unknown;
  team?: unknown;
};

export type TapdResultInput = {
  ok?: unknown;
  stories?: unknown;
  error?: unknown;
};

const platformOptions = ["PC", "手游", "小游戏"];
const licenseOptions = ["未办理", "办理中", "已有"];
const regionOptions = ["大陆", "港澳台", "日韩", "东南亚", "欧美", "其他"];

export class TapdSubmissionError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function pick(input: unknown, allowed: string[], fallback: string[]) {
  if (!Array.isArray(input)) return fallback;
  const values = input.filter((item): item is string => typeof item === "string" && allowed.includes(item));
  return values.length ? [...new Set(values)] : fallback;
}

function shortText(input: unknown, fallback: string, max = 40) {
  return typeof input === "string" && input.trim() ? input.trim().slice(0, max) : fallback;
}

export function queueTapdSubmission(lead: Lead, input: TapdRequestInput, actor: { username: string; display_name: string }, now = new Date()): Lead {
  const current = lead.tapd_submission;
  const round = shortText(input.round, "首评", 10);
  if (current && (current.status === "queued" || current.status === "submitting")) {
    throw new TapdSubmissionError(409, "这条已在提测队列中");
  }
  if (current?.status === "done" && current.round === round) {
    throw new TapdSubmissionError(409, `这条已提测过${round}，如需再次提测请选择其他轮次（如复评）`);
  }
  // 提测表单里可以补填或修正团队名，提交时一并写回条目
  const team = shortText(input.team, lead.team?.trim() ?? "", 80);
  if (!team) throw new TapdSubmissionError(400, "缺少研发/团队名，请在提测表单里填写");
  const license = shortText(input.license, "未办理", 10);
  const at = now.toISOString();
  const submission: TapdSubmission = {
    status: "queued",
    round,
    platforms: pick(input.platforms, platformOptions, ["PC"]),
    completion: shortText(input.completion, "demo"),
    license: licenseOptions.includes(license) ? license : "未办理",
    regions: pick(input.regions, regionOptions, ["大陆"]),
    requested_at: at,
    requested_by: { username: actor.username, display_name: actor.display_name },
    stories: {},
    error: null,
    updated_at: at
  };
  return normalizeLead({ ...lead, team, tapd_submission: submission });
}

export function claimTapdSubmission(lead: Lead, now = new Date()): Lead {
  const current = lead.tapd_submission;
  if (!current || current.status !== "queued") throw new TapdSubmissionError(409, "这条不在待提测状态");
  return normalizeLead({ ...lead, tapd_submission: { ...current, status: "submitting", updated_at: now.toISOString() } });
}

function addDaysIso(days: number, now: Date) {
  const date = new Date(now.getTime() + days * 86400000);
  return date.toISOString().slice(0, 10);
}

export function applyTapdResult(lead: Lead, input: TapdResultInput, now = new Date()): Lead {
  const current = lead.tapd_submission;
  if (!current || current.status !== "submitting") throw new TapdSubmissionError(409, "这条不在建单中，不能写回结果");
  const at = now.toISOString();
  if (input.ok !== true) {
    const error = shortText(input.error, "建单失败，原因未知", 500);
    return normalizeLead({ ...lead, tapd_submission: { ...current, status: "failed", error, updated_at: at } });
  }
  const raw = input.stories && typeof input.stories === "object" && !Array.isArray(input.stories) ? input.stories as Record<string, unknown> : {};
  const stories: Partial<Record<TapdStoryKey, string>> = {};
  for (const key of tapdStoryKeys) {
    const url = raw[key];
    if (typeof url === "string" && /^https:\/\/www\.tapd\.cn\//.test(url)) stories[key] = url;
  }
  if (!stories["达冈"] || !stories["HOW"] || !stories["飞鸟"]) {
    throw new TapdSubmissionError(400, "结果缺少达冈、HOW 或飞鸟的需求链接");
  }
  const day = at.slice(0, 10);
  const linkText = tapdStoryKeys.filter((key) => stories[key]).map((key) => `${key} ${stories[key]}`).join("；");
  const note = `${day} 已在 TAPD 提测${current.round}（${current.platforms.join("、")}）：${linkText}`;
  return normalizeLead({
    ...lead,
    bucket: "测试中",
    stage: "active",
    review_status: "跟进中",
    reviewed_at: at,
    due_date: addDaysIso(14, now),
    calendar_enabled: true,
    links: [...new Set([...lead.links, ...Object.values(stories)])],
    notes: lead.notes ? `${lead.notes}\n${note}` : note,
    tapd_submission: { ...current, status: "done", stories, error: null, updated_at: at }
  });
}

export type TapdEvaluationInput = {
  result?: unknown;
  grade?: unknown;
  evaluated_at?: unknown;
};

const gradeOptions = ["S", "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-"];

/** 只写评测结果三个字段，不动看板状态（bucket/stage/review_status）。 */
export function applyTapdEvaluation(lead: Lead, input: TapdEvaluationInput, now = new Date()): Lead {
  const result = typeof input.result === "string" ? input.result.trim().slice(0, 1000) : "";
  if (!result) throw new TapdSubmissionError(400, "缺少评测结果");
  const rawGrade = typeof input.grade === "string" ? input.grade.trim().toUpperCase() : "";
  const grade = gradeOptions.includes(rawGrade) ? rawGrade : null;
  const rawAt = typeof input.evaluated_at === "string" ? input.evaluated_at.trim() : "";
  const at = rawAt && !Number.isNaN(Date.parse(rawAt)) ? new Date(rawAt).toISOString() : now.toISOString();
  return normalizeLead({
    ...lead,
    evaluation_result: result,
    evaluation_grade: (grade ?? lead.evaluation_grade) as Lead["evaluation_grade"],
    evaluated_at: at
  });
}