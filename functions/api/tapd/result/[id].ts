import { json, readLeadById, requireAutomationAccess, writeLeads, type PagesContext } from "../../../_lib/crm";
import { applyTapdResult, TapdSubmissionError, type TapdResultInput } from "../../../_lib/tapdSubmission";

export const onRequestPost = async ({ request, env, params }: PagesContext) => {
  const denied = requireAutomationAccess(request, env);
  if (denied) return denied;
  try {
    const lead = await readLeadById(env, String(params.id));
    if (!lead) return json({ error: "Lead not found" }, 404);
    const input = (await request.json().catch(() => ({}))) as TapdResultInput;
    const updated = applyTapdResult(lead, input);
    await writeLeads(env, [updated]);
    return json(updated);
  } catch (error) {
    if (error instanceof TapdSubmissionError) return json({ error: error.message }, error.status);
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
};
