import { json, methodAllowed, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type Input = { reportId?: string; classification?: 'relevant' | 'not_related' | 'needs_follow_up' | 'reviewed'; note?: string };

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  let stage = 'authentication';
  try {
    const actor = userClient(request);
    const { data: auth, error: authError } = await actor.auth.getUser();
    if (authError || !auth.user) return json(request, { error: 'authentication_required' }, 401);
    const input = await request.json() as Input;
    if (!input.reportId || !/^[0-9a-f-]{36}$/i.test(input.reportId) || !input.classification ||
      !['relevant', 'not_related', 'needs_follow_up', 'reviewed'].includes(input.classification) || (input.note?.length ?? 0) > 5000) {
      return json(request, { error: 'invalid_review' }, 400);
    }
    stage = 'report_access';
    const { data: report, error: reportError } = await actor.from('case_reports').select('id,case_id').eq('id', input.reportId).maybeSingle();
    if (reportError || !report) {
      if (reportError) console.error('casework-review database operation failed', { stage, code: reportError.code });
      return json(request, { error: 'report_unavailable' }, 404);
    }
    stage = 'role_check';
    const { data: allowed, error: roleError } = await actor.rpc('is_case_role_member', { p_case_id: report.case_id, p_roles: ['owner', 'editor'] });
    if (roleError || allowed !== true) {
      if (roleError) console.error('casework-review role check failed', { stage, code: roleError.code });
      return json(request, { error: roleError ? 'role_check_failed' : 'case_access_required' }, roleError ? 400 : 403);
    }
    const admin = serviceClient();
    const reportStatus = input.classification === 'needs_follow_up' ? 'reviewing' : input.classification;
    stage = 'review_insert';
    const { data: review, error: reviewError } = await admin.from('report_reviews').insert({
      report_id: report.id, reviewer_user_id: auth.user.id, classification: input.classification,
      internal_note: input.note?.trim() || null,
    }).select('id').single();
    if (reviewError) {
      console.error('casework-review database operation failed', { stage, code: reviewError.code });
      return json(request, { error: 'review_save_failed' }, 400);
    }
    stage = 'report_status_update';
    const { error: updateError } = await admin.from('case_reports').update({ report_status: reportStatus }).eq('id', report.id);
    if (updateError) {
      console.error('casework-review database operation failed', { stage, code: updateError.code });
      return json(request, { error: 'report_status_update_failed' }, 400);
    }
    return json(request, { saved: true, reviewId: review.id, reportStatus });
  } catch (error) {
    console.error('casework-review request failed', { stage, errorType: error instanceof Error ? error.name : 'unknown' });
    return json(request, { error: 'request_failed' }, 400);
  }
});
