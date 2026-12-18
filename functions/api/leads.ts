import { hasSyncedReport, json, readLeads, requireAccess, syncReportFromRepository, todayInShanghai, type PagesContext } from "../_lib/crm";

export const onRequestGet = async ({ request, env }: PagesContext) => {
  const denied = await requireAccess(request, env);
  if (denied) return denied;

  try {
    const today = todayInShanghai();
    const yesterday = offsetDate(today, -1);

    if (!(await hasSyncedReport(env, yesterday))) {
      await syncReportFromRepository(env, yesterday).catch(() => null);
    }

    if (!(await hasSyncedReport(env, today))) {
      await syncReportFromRepository(env, today).catch(() => null);
    }

    return json(await readLeads(env));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
};

function offsetDate(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days, 12, 0, 0));
  return date.toISOString().slice(0, 10);
}
