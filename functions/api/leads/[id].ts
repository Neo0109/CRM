import { buildDecisionEvent, parseDecisionChangeSource, writeDecisionEvent } from "../../_lib/sourcingLearning";
import { getAccessUser, json, readLeadById, writeLeads, type Lead, type PagesContext } from "../../_lib/crm";

export const onRequestPatch = async ({ request, env, params }: PagesContext) => {
  const actor = await getAccessUser(request, env);
  if (!actor) return json({ error: "CRM login required" }, 401);

  try {
    const id = String(params.id);
    // tapd_submission is only changed by the TAPD endpoints; a stale page draft must not overwrite it.
    const { tapd_submission: _ignoredTapd, ...patch } = (await request.json()) as Partial<Lead>;
    const before = await readLeadById(env, id);

    if (!before) return json({ error: "Lead not found" }, 404);

    const updated = { ...before, ...patch, id: before.id, first_seen: before.first_seen, tapd_submission: before.tapd_submission ?? null };
    const changeSource = parseDecisionChangeSource(request.headers.get("x-crm-change-source"));
    const learningEvent = buildDecisionEvent(before, updated, actor, undefined, changeSource);
    await writeLeads(env, [updated]);
    if (learningEvent) {
      try {
        await writeDecisionEvent(env, learningEvent);
      } catch (error) {
        console.warn("Failed to write sourcing learning event", error);
      }
    }
    return json(updated);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
};
