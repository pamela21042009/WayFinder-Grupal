import { createReportTrackingCode, json, methodAllowed, normalizeReportTrackingCode, serviceClient, sha256, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type ReportInput = {
  caseId?: string; type?: string; description?: string; eventDate?: string;
  generalArea?: string; fullName?: string; relationship?: string; email?: string; phone?: string;
};

function configuredOrigins(): string[] {
  const configured = Deno.env.get('APP_ORIGINS')?.trim() || Deno.env.get('APP_ORIGIN')?.trim() || '';
  const values = configured.split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return [...new Set(values.filter((value) => {
    try {
      const parsed = new URL(value);
      return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.origin === value;
    } catch {
      return false;
    }
  }))];
}

async function digestIp(ip: string): Promise<string> {
  const secret = Deno.env.get('IP_HASH_SECRET');
  if (!secret) throw new Error('server_configuration_missing');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const result = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip));
  return [...new Uint8Array(result)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function authenticatedSubmitterId(request: Request): Promise<string | null> {
  const authorization = request.headers.get('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || token === Deno.env.get('SUPABASE_ANON_KEY') || token.split('.').length !== 3) return null;
  try {
    const { data, error } = await userClient(request).auth.getUser(token);
    if (error || !data.user?.email_confirmed_at) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const allowedOrigins = configuredOrigins();
    if (!allowedOrigins.length) return json(request, { error: 'server_configuration_missing' }, 500);
    const origin = request.headers.get('origin');
    if (!origin || !allowedOrigins.includes(origin)) return json(request, { error: 'origin_not_allowed' }, 403);
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 12_000) return json(request, { error: 'payload_too_large' }, 413);
    const input = JSON.parse(rawBody) as ReportInput;
    const caseId = typeof input.caseId === 'string' ? input.caseId : '';
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    const reportType = input.type;
    if (!/^[0-9a-f-]{36}$/i.test(caseId) || description.length < 5 || description.length > 5000) return json(request, { error: 'invalid_report' }, 400);
    if (!input.fullName?.trim() || input.fullName.length > 160 || !input.email || input.email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) || !input.relationship) return json(request, { error: 'contact_required' }, 400);
    if (!['sighting', 'information', 'document', 'other'].includes(reportType ?? '')) return json(request, { error: 'invalid_report_type' }, 400);
    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-real-ip') ?? forwardedFor ?? '';
    if (!ip) return json(request, { error: 'request_not_allowed' }, 400);
    const trackingCode = createReportTrackingCode();
    const token = trackingCode.token;
    const db = serviceClient();
    const submitterUserId = await authenticatedSubmitterId(request);
    const reportRpc = submitterUserId ? 'create_account_case_report' : 'create_visitor_case_report';
    const reportArguments = {
      p_case_id: caseId, p_report_type: reportType, p_description: description,
      p_event_date_approx: input.eventDate || null, p_general_area: input.generalArea?.trim().slice(0, 300) || null,
      p_contact_name: input.fullName?.trim().slice(0, 160) || null,
      p_relationship: input.relationship === 'Lo vi personalmente' ? 'personal_witness' : input.relationship === 'Me lo contó alguien' ? 'heard_from_someone' : input.relationship ? 'other_information' : null,
      p_contact_email: input.email?.trim().slice(0, 320) || null, p_contact_phone: input.phone?.trim().slice(0, 80) || null,
      p_visitor_token_hash: await sha256(normalizeReportTrackingCode(token)), p_ip_digest: await digestIp(ip),
      ...(submitterUserId ? { p_tracking_code: trackingCode.displayCode } : {}),
      ...(submitterUserId ? { p_submitter_user_id: submitterUserId } : {}),
    };
    const { data, error } = await db.rpc(reportRpc, reportArguments);
    if (error) {
      console.error('[submit-report] Report transaction rejected:', error.code ?? 'database_error');
      const status = error.message.includes('rate_limited') ? 429 : error.message.includes('case_not_available') ? 404 : 400;
      const errorCode = error.message.includes('rate_limited') ? 'rate_limited'
        : error.message.includes('case_not_available') ? 'case_not_available'
        : error.message.includes('rate_limit_key_required') ? 'server_configuration_invalid'
        : 'report_rejected';
      return json(request, { error: errorCode }, status);
    }
    return json(request, { received: true, trackingToken: trackingCode.displayCode, reference: data });
  } catch (error) {
    console.error('[submit-report] Unexpected server failure:', error instanceof Error ? error.name : 'unknown');
    return json(request, { error: 'request_failed' }, 500);
  }
});
