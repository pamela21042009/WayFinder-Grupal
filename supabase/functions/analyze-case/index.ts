import { json, methodAllowed, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const stopWords = new Set(['para', 'como', 'desde', 'donde', 'cuando', 'sobre', 'esta', 'este', 'entre', 'tiene', 'habia', 'hacia']);
function normalizedText(value: string): string {
  return value.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}
function words(value: string): Set<string> {
  return new Set(normalizedText(value).match(/[a-z0-9]{4,}/g)?.filter((word) => !stopWords.has(word)) ?? []);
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
      .select('id,description,report_type,created_at').eq('case_id', caseId).order('created_at', { ascending: false });
    if (reportsError) return json(request, { error: 'reports_unavailable' }, 403);
    const admin = serviceClient();
    const { data: processedReports, error: processedError } = await admin.from('analysis_run_reports')
      .select('report_id').eq('case_id', caseId);
    if (processedError) return json(request, { error: 'analysis_tracking_unavailable' }, 500);
    const processedIds = new Set((processedReports ?? []).map((row) => row.report_id));
    const allReports = reports ?? [];
    const newReports = allReports.filter((report) => !processedIds.has(report.id));
    if (!newReports.length) {
      return json(request, {
        runId: null,
        newReportCount: 0,
        suggestionCount: 0,
        noNewReports: true,
        disclaimer: 'No se encontraron aportes nuevos desde el análisis anterior.',
      });
    }
    const pairs: { source_report_id: string; compared_report_id: string; suggestion_type: 'possible_match' | 'possible_duplicate'; explanation: string }[] = [];
    const seenPairs = new Set<string>();
    for (const freshReport of newReports) {
      const freshWords = words(freshReport.description);
      for (const comparedReport of allReports) {
        if (freshReport.id === comparedReport.id) continue;
        const pairKey = [freshReport.id, comparedReport.id].sort().join(':');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        const isDuplicate = normalizedText(freshReport.description) === normalizedText(comparedReport.description);
        const comparedWords = words(comparedReport.description);
        const shared = [...freshWords].filter((word) => comparedWords.has(word));
        if (isDuplicate) pairs.push({
          source_report_id: freshReport.id,
          compared_report_id: comparedReport.id,
          suggestion_type: 'possible_duplicate',
          explanation: 'Ambos reportes contienen la misma descripción. Podrían ser aportes duplicados; revisa el contexto antes de decidir. Esta sugerencia no está verificada.',
        });
        else if (shared.length >= 3) pairs.push({
          source_report_id: freshReport.id,
          compared_report_id: comparedReport.id,
          suggestion_type: 'possible_match',
          explanation: `Las descripciones comparten ${shared.length} términos generales. Esta sugerencia automática no está verificada y requiere revisión humana.`,
        });
      }
    }
    const { data: run, error: runError } = await admin.from('analysis_runs').insert({
      case_id: caseId, started_by: user.user.id, algorithm_version: 'new-reports-v3', status: 'queued',
    }).select('id').single();
    if (runError || !run) return json(request, { error: 'analysis_failed' }, 400);
    if (pairs.length) {
      const { error } = await admin.from('analysis_suggestions').insert(pairs.map((pair) => ({
        run_id: run.id, ...pair, human_review_status: 'pending',
      })));
      if (error) {
        await admin.from('analysis_runs').delete().eq('id', run.id);
        return json(request, { error: 'analysis_failed' }, 400);
      }
    }
    const { error: trackingInsertError } = await admin.from('analysis_run_reports').insert(newReports.map((report) => ({
      run_id: run.id, report_id: report.id, case_id: caseId,
    })));
    if (trackingInsertError) {
      await admin.from('analysis_runs').delete().eq('id', run.id);
      return json(request, { error: 'analysis_tracking_save_failed' }, 400);
    }
    const completedAt = new Date().toISOString();
    const { error: completeError } = await admin.from('analysis_runs').update({ status: 'completed', completed_at: completedAt }).eq('id', run.id);
    if (completeError) {
      await admin.from('analysis_runs').delete().eq('id', run.id);
      return json(request, { error: 'analysis_failed' }, 400);
    }
    await admin.from('case_audit_log').insert({
      case_id: caseId, actor_user_id: user.user.id, action: 'analysis_suggestions_created', entity_type: 'analysis_run',
      entity_id: run.id, safe_change_summary: `${newReports.length} aportes nuevos; ${pairs.length} sugerencias para revision humana`,
    });
    return json(request, {
      runId: run.id,
      newReportCount: newReports.length,
      suggestionCount: pairs.length,
      noNewReports: false,
      disclaimer: 'Son sugerencias automáticas no verificadas; requieren revisión humana.',
    });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
