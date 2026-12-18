import { getAccessUser, json, readLeadById, writeLeads, type PagesContext } from "../../../_lib/crm";
import { queueTapdSubmission, TapdSubmissionError, type TapdRequestInput } from "../../../_lib/tapdSubmission";

export const onRequestPost = async ({ request, env, params }: PagesContext) => {
  const actor = await getAccessUser(request, env);
  if (!actor) return json({ error: "CRM login required" }, 401);
  try {
    const lead = await readLeadById(env, String(params.id));
    if (!lead) return json({ error: "Lead not found" }, 404);
    const input = (await request.json().catch(() => ({}))) as TapdRequestInput;
    const updated = queueTapdSubmission(lead, input, actor);
    await writeLeads(env, [updated]);
    return json(updated);
  } catch (error) {
    if (error instanceof TapdSubmissionError) return json({ error: error.message }, error.status);
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
};
