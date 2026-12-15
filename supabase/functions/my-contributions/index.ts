import { json, methodAllowed, normalizeReportTrackingCode, serviceClient, sha256, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type RequestBody = { action?: 'list' | 'claim'; token?: string };

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);

  try {
    const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json(request, { error: 'authentication_required' }, 401);
    const { data: authData, error: authError } = await userClient(request).auth.getUser(token);
    if (authError || !authData.user?.email_confirmed_at) return json(request, { error: 'authentication_required' }, 401);

    const body = await request.json() as RequestBody;
    const db = serviceClient();
    if (body.action === 'list') {
      const { data, error } = await db.rpc('list_my_case_reports', { p_user_id: authData.user.id });
      if (error) return json(request, { error: 'contributions_unavailable' }, 503);
      return json(request, { contributions: data ?? [] });
    }

    if (body.action === 'claim') {
      const privateToken = typeof body.token === 'string' ? body.token.trim() : '';
      if (privateToken.replace(/[\s-]/g, '').length < 12 || privateToken.length > 120) return json(request, { error: 'invalid_tracking_code' }, 400);
      const { error } = await db.rpc('claim_visitor_case_report', {
        p_user_id: authData.user.id,
        p_token_hash: await sha256(normalizeReportTrackingCode(privateToken)),
        p_tracking_code: privateToken,
      });
      if (error) return json(request, { error: 'report_not_claimable' }, 404);
      return json(request, { linked: true });
    }

    return json(request, { error: 'invalid_action' }, 400);
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
