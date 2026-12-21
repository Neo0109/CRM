import type { AutomationDiagnostics, CrmSettings, ImportResult, InteractionCreateInput, InteractionCreateResult, InteractionPage, Lead, LeadAssistantPayload, LeadAssistantResult, MonthlyVisionItem, MonthlyVisionResponse, MonthlyVisionSheet, MonthlyVisionStatus, RadarReport, SourcingLearningReport, SteamTrendReport, WeeklyReport } from "./types";
import type { InsightReport } from "./features/insight/insightModel";

const tokenKey = "sourcing-crm-access-token";
const usernameKey = "sourcing-crm-username";
const displayNameKey = "sourcing-crm-display-name";
const displayNameUsernameKey = "sourcing-crm-display-name-username";
const requestTimeoutMs = 15000;

type SyncResult = ImportResult & {
  synced: boolean;
  report_date?: string;
  summary?: string;
  reason?: string;
  source?: string;
};

export type ImportJsonResult = ImportResult & {
  message: string;
  imported: number;
};

export type LoginPayload = {
  username: string;
  password: string;
};

export type LoginResult = {
  ok: boolean;
  username: string;
  display_name?: string;
  role?: string;
  permissions?: string[];
};

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getAccessToken();
  const username = getAccessUsername();
  const controller = new AbortController();
  const externalSignal = options?.signal;
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  if (externalSignal?.aborted) controller.abort();
  else externalSignal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, requestTimeoutMs);
  const response = await fetch(url, {
    ...options,
    signal: controller.signal,
    headers: {
      "Content-Type": "application/json",
      ...(username ? { "x-crm-username": username } : {}),
      ...(token ? { "x-crm-token": token } : {}),
      ...options?.headers
    }
  }).catch((error) => {
    if (error instanceof DOMException && error.name === "AbortError" && timedOut) {
      throw new Error("请求超时，请退出登录后重新进入，或清除浏览器网站数据后重试");
    }
    throw error;
  }).finally(() => {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abortFromCaller);
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ error: response.statusText })) as { error?: unknown };
    const message = typeof payload.error === "string" ? payload.error : response.statusText;
    throw new ApiError(response.status, message);
  }

  return response.json() as Promise<T>;
}

export async function loginToCrm(payload: LoginPayload) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);

  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: controller.signal
  }).catch((error) => {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("登录请求超时，请刷新页面或清除 Safari 网站数据后重试");
    }
    throw error;
  }).finally(() => {
    window.clearTimeout(timeout);
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(error.error ?? "登录失败");
  }

  const result = await response.json() as LoginResult;
  saveAccessCredentials(result.username || payload.username, payload.password, result.display_name);
  return result;
}

export function fetchLeads() {
  return request<Lead[]>("/api/leads");
}

export function fetchInteractions(leadId: string, options: {
  cursor?: string | null;
  limit?: number;
  signal?: AbortSignal;
} = {}) {
  const params = new URLSearchParams({
    lead_id: leadId,
    limit: String(options.limit ?? 50)
  });
  if (options.cursor) params.set("cursor", options.cursor);
  return request<InteractionPage>(`/api/interactions?${params.toString()}`, {
    cache: "no-store",
    signal: options.signal
  });
}

export function createInteraction(payload: InteractionCreateInput) {
  return request<InteractionCreateResult>("/api/interactions", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function isApiErrorStatus(error: unknown, status: number) {
  return error instanceof ApiError && error.status === status;
}

export function fetchRadar(date?: string) {
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  return request<RadarReport>(`/api/radar${query}`);
}

export function fetchInsight(date?: string) {
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  return request<InsightReport>(`/api/insight${query}`);
}

export function fetchSteamTrends(date?: string) {
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  return request<SteamTrendReport>(`/api/steam-trends${query}`);
}

export function fetchWeeklyReport(date?: string) {
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  return request<WeeklyReport>(`/api/reports/weekly${query}`);
}

export function fetchAutomationDiagnostics(date?: string) {
  const query = date ? `?date=${encodeURIComponent(date)}` : "";
  return request<AutomationDiagnostics>(`/api/automation-diagnostics${query}`);
}

export function fetchSourcingLearning() {
  return request<SourcingLearningReport>("/api/sourcing-learning");
}

export function fetchSettings() {
  return request<CrmSettings>("/api/settings");
}

export function fetchMonthlyVision(month: string) {
  return request<MonthlyVisionResponse>(`/api/monthly-vision?month=${encodeURIComponent(month)}`);
}

export function saveMonthlyVision(month: string, status: MonthlyVisionStatus, items: MonthlyVisionItem[]) {
  return request<MonthlyVisionSheet>(`/api/monthly-vision?month=${encodeURIComponent(month)}`, {
    method: "PUT",
    body: JSON.stringify({ status, items })
  });
}

export function syncAccessCookies() {
  const username = getAccessUsername().trim();
  const token = getAccessToken();
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  if (username) document.cookie = `crm_username=${encodeURIComponent(username)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  if (token) document.cookie = `crm_access_token=${encodeURIComponent(token)}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

export function runLeadAssistant(payload: LeadAssistantPayload) {
  return request<LeadAssistantResult>("/api/lead-assistant", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function importJsonLeads(payload: unknown) {
  return request<ImportJsonResult>("/api/import-json", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export function syncLatestReport(date?: string, force = false) {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (force) params.set("force", "1");
  const query = params.toString() ? `?${params.toString()}` : "";
  return request<SyncResult>(`/api/reports/sync${query}`, { method: "POST" });
}

export function updateLead(id: string, patch: Partial<Lead>) {
  return request<Lead>(`/api/leads/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(patch)
  });
}

export type TapdSubmitInput = {
  round: string;
  platforms: string[];
  completion: string;
  license: string;
  regions: string[];
  team: string;
};

export function submitLeadToTapd(id: string, input: TapdSubmitInput) {
  return request<Lead>(`/api/leads/${encodeURIComponent(id)}/tapd-submit`, {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export function excelExportUrl(password: string, options?: { scope: "monthly-vision"; month: string }) {
  const params = new URLSearchParams({ password });
  if (options) {
    params.set("scope", options.scope);
    params.set("month", options.month);
  }
  return `/api/export/excel?${params.toString()}`;
}

export function getAccessToken() {
  return window.localStorage.getItem(tokenKey) ?? "";
}

export function getAccessUsername() {
  return window.localStorage.getItem(usernameKey) ?? "";
}

export function getAccessDisplayName() {
  const username = getAccessUsername();
  const savedDisplayName = window.localStorage.getItem(displayNameKey) ?? "";
  const displayNameSavedFor = window.localStorage.getItem(displayNameUsernameKey) ?? "";
  const mappedDisplayName = displayNameForUsername(username);

  if (savedDisplayName && displayNameSavedFor === username) return savedDisplayName;
  if (savedDisplayName && !displayNameSavedFor && !isStaleNeoDisplayName(username, savedDisplayName)) return savedDisplayName;
  return mappedDisplayName;
}

export function hasSavedCredentials() {
  return Boolean(getAccessUsername() && getAccessToken());
}

export function saveAccessCredentials(username: string, token: string, displayName?: string) {
  const cleanUsername = username.trim();
  const cleanDisplayName = (displayName ?? "").trim() || displayNameForUsername(cleanUsername);
  window.localStorage.setItem(usernameKey, cleanUsername);
  window.localStorage.setItem(displayNameUsernameKey, cleanUsername);
  window.localStorage.setItem(displayNameKey, cleanDisplayName);
  window.localStorage.setItem(tokenKey, token);
  syncAccessCookies();
}

export function saveAccessToken(token: string) {
  saveAccessCredentials(getAccessUsername(), token, getAccessDisplayName());
}

export function clearAccessToken() {
  window.localStorage.removeItem(usernameKey);
  window.localStorage.removeItem(displayNameUsernameKey);
  window.localStorage.removeItem(displayNameKey);
  window.localStorage.removeItem(tokenKey);
  document.cookie = "crm_username=; Path=/; Max-Age=0; SameSite=Lax";
  document.cookie = "crm_access_token=; Path=/; Max-Age=0; SameSite=Lax";
}

function displayNameForUsername(username: string) {
  const names: Record<string, string> = {
    neo: "Neo",
    neo0109: "Neo",
    jojo: "Jojo",
    nanyuan: "南鸢",
    yuyang: "于老板"
  };
  return names[username.trim().toLowerCase()] ?? username.trim();
}

function isStaleNeoDisplayName(username: string, displayName: string) {
  const cleanUsername = username.trim().toLowerCase();
  if (!cleanUsername || cleanUsername === "neo" || cleanUsername === "neo0109") return false;
  return displayName.trim().toLowerCase() === "neo";
}
