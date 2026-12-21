import { json, readLeadById, readLeadsByProject, requireAutomationAccess, writeLeads, type PagesContext } from "../../_lib/crm";
import { applyTapdEvaluation, TapdSubmissionError, type TapdEvaluationInput } from "../../_lib/tapdSubmission";

type Body = TapdEvaluationInput & { id?: unknown; project?: unknown; team?: unknown };

/** 台式机评测回填脚本写入 TAPD 评测结果。只认自动化令牌；按 id 或项目名（可带研发名消歧）定位条目。 */
export const onRequestPost = async ({ request, env }: PagesContext) => {
  const denied = requireAutomationAccess(request, env);
  if (denied) return denied;
  try {
    const body = (await request.json().catch(() => ({}))) as Body;
    let lead = typeof body.id === "string" && body.id ? await readLeadById(env, body.id) : null;
    if (!lead && typeof body.project === "string" && body.project.trim()) {
      let found = await readLeadsByProject(env, body.project);
      const team = typeof body.team === "string" ? body.team.trim() : "";
      if (found.length > 1 && team) found = found.filter((item) => (item.team ?? "").trim() === team);
      if (found.length > 1) return json({ error: "同名条目不止一条，请传 id" , ids: found.map((item) => item.id) }, 409);
      lead = found[0] ?? null;
    }
    if (!lead) return json({ error: "Lead not found" }, 404);
    const updated = applyTapdEvaluation(lead, body);
    await writeLeads(env, [updated]);
    return json({ id: updated.id, project: updated.project, evaluation_result: updated.evaluation_result,
      evaluation_grade: updated.evaluation_grade, evaluated_at: updated.evaluated_at });
  } catch (error) {
    if (error instanceof TapdSubmissionError) return json({ error: error.message }, error.status);
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
};