import { json, methodAllowed, normalizeReportTrackingCode, serviceClient, sha256 } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const { token, type = 'report' } = await request.json() as { token?: string; type?: 'report' | 'protection' };
    if (!token || token.length > 120) return json(request, { error: 'invalid_token' }, 400);
    const normalizedToken = normalizeReportTrackingCode(token);
    if (type !== 'report' && type !== 'protection') return json(request, { error: 'invalid_request_type' }, 400);
    const { data, error } = type === 'report'
      ? await serviceClient().rpc('get_visitor_report_status', { p_token_hash: await sha256(normalizedToken) })
      : await serviceClient().rpc('get_visitor_protection_status', { p_token_hash: await sha256(normalizedToken) });
    if (error || !data?.length) return json(request, { error: 'status_unavailable' }, 404);
    return json(request, { status: data[0].report_status ?? data[0].request_status, submittedAt: data[0].created_at });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
