import { json, methodAllowed, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const stopWords = new Set(['para', 'como', 'desde', 'donde', 'cuando', 'sobre', 'esta', 'este', 'entre', 'tiene', 'habia', 'hacia']);
function words(value: string): Set<string> {
  return new Set(value.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{4,}/g)?.filter((word) => !stopWords.has(word)) ?? []);
}

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const actor = userClient(request);
    const { data: user, error: authError } = await actor.auth.getUser();
    if (authError || !user.user) return json(request, { error: 'authentication_required' }, 401);
    const { caseId } = await request.json() as { caseId?: string };
    if (!caseId || !/^[0-9a-f-]{36}$/i.test(caseId)) return json(request, { error: 'invalid_case' }, 400);
    const { data: member, error: memberError } = await actor.rpc('is_case_role_member', { p_case_id: caseId, p_roles: ['owner', 'editor'] });
    if (memberError || member !== true) return json(request, { error: 'case_access_required' }, 403);
    const { data: reports, error: reportsError } = await actor.from('case_reports')
      .select('id,description,report_type,created_at').eq('case_id', caseId).order('created_at', { ascending: false }).limit(50);
    if (reportsError) return json(request, { error: 'reports_unavailable' }, 403);
    const pairs: { source_report_id: string; compared_report_id: string; explanation: string }[] = [];
    for (let left = 0; left < (reports ?? []).length; left++) {
      const leftWords = words(reports![left].description);
      for (let right = left + 1; right < reports!.length; right++) {
        const rightWords = words(reports![right].description);
        const shared = [...leftWords].filter((word) => rightWords.has(word));
        if (shared.length >= 3) pairs.push({
          source_report_id: reports![left].id,
          compared_report_id: reports![right].id,
          explanation: `Las descripciones comparten ${shared.length} términos generales. Esta sugerencia automática no está verificada y requiere revisión humana.`,
        });
        if (pairs.length >= 100) break;
      }
      if (pairs.length >= 100) break;
    }
    const admin = serviceClient();
    const { data: run, error: runError } = await admin.from('analysis_runs').insert({
      case_id: caseId, started_by: user.user.id, algorithm_version: 'shared-terms-v1', status: 'completed', completed_at: new Date().toISOString(),
    }).select('id').single();
    if (runError || !run) return json(request, { error: 'analysis_failed' }, 400);
    if (pairs.length) {
      const { error } = await admin.from('analysis_suggestions').insert(pairs.map((pair) => ({
        run_id: run.id, ...pair, suggestion_type: 'possible_match', human_review_status: 'pending',
      })));
      if (error) return json(request, { error: 'analysis_failed' }, 400);
    }
    await admin.from('case_audit_log').insert({
      case_id: caseId, actor_user_id: user.user.id, action: 'analysis_suggestions_created', entity_type: 'analysis_run',
      entity_id: run.id, safe_change_summary: `${pairs.length} sugerencias para revision humana`,
    });
    return json(request, { runId: run.id, suggestionCount: pairs.length, disclaimer: 'Son sugerencias automáticas no verificadas; requieren revisión humana.' });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
