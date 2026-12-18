import { json, readLeadsByTapdStatus, requireAutomationAccess, type PagesContext } from "../../_lib/crm";

export const onRequestGet = async ({ request, env }: PagesContext) => {
  const denied = requireAutomationAccess(request, env);
  if (denied) return denied;
  try {
    const status = new URL(request.url).searchParams.get("status") === "submitting" ? "submitting" : "queued";
    return json(await readLeadsByTapdStatus(env, status));
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
};
