import { json, methodAllowed, randomToken, serviceClient, sha256 } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type ReportInput = {
  caseId?: string; type?: string; description?: string; eventDate?: string;
  generalArea?: string; fullName?: string; relationship?: string; email?: string; phone?: string; turnstileToken?: string;
};

async function digestIp(ip: string): Promise<string> {
  const secret = Deno.env.get('IP_HASH_SECRET');
  if (!secret) throw new Error('server_configuration_missing');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const result = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip));
  return [...new Uint8Array(result)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const origin = request.headers.get('origin');
    if (Deno.env.get('APP_ORIGIN') && origin !== Deno.env.get('APP_ORIGIN')) return json(request, { error: 'origin_not_allowed' }, 403);
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 12_000) return json(request, { error: 'payload_too_large' }, 413);
    const input = JSON.parse(rawBody) as ReportInput;
    const caseId = typeof input.caseId === 'string' ? input.caseId : '';
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    const reportType = input.type;
    if (!/^[0-9a-f-]{36}$/i.test(caseId) || description.length < 5 || description.length > 5000) return json(request, { error: 'invalid_report' }, 400);
    if (!input.fullName?.trim() || input.fullName.length > 160 || !input.email || input.email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) || !input.relationship) return json(request, { error: 'contact_required' }, 400);
    if (!['sighting', 'information', 'document', 'other'].includes(reportType ?? '')) return json(request, { error: 'invalid_report_type' }, 400);
    const turnstileSecret = Deno.env.get('TURNSTILE_SECRET_KEY');
    if (!turnstileSecret || !input.turnstileToken) return json(request, { error: 'bot_check_required' }, 400);
    const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-real-ip') ?? '';
    if (!ip) return json(request, { error: 'request_not_allowed' }, 400);
    const form = new URLSearchParams({ secret: turnstileSecret, response: input.turnstileToken, remoteip: ip });
    const turnstileResponse = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const turnstile = await turnstileResponse.json() as { success?: boolean; hostname?: string };
    const expectedHost = Deno.env.get('APP_ORIGIN') ? new URL(Deno.env.get('APP_ORIGIN')!).hostname : '';
    if (!turnstile.success || !expectedHost || turnstile.hostname !== expectedHost) return json(request, { error: 'bot_check_failed' }, 403);
    const token = randomToken();
    const db = serviceClient();
    const { data, error } = await db.rpc('create_visitor_case_report', {
      p_case_id: caseId, p_report_type: reportType, p_description: description,
      p_event_date_approx: input.eventDate || null, p_general_area: input.generalArea?.trim().slice(0, 300) || null,
      p_contact_name: input.fullName?.trim().slice(0, 160) || null,
      p_relationship: input.relationship === 'Lo vi personalmente' ? 'personal_witness' : input.relationship === 'Me lo contó alguien' ? 'heard_from_someone' : input.relationship ? 'other_information' : null,
      p_contact_email: input.email?.trim().slice(0, 320) || null, p_contact_phone: input.phone?.trim().slice(0, 80) || null,
      p_visitor_token_hash: await sha256(token), p_ip_digest: await digestIp(ip),
    });
    if (error) {
      const status = error.message.includes('rate_limited') ? 429 : error.message.includes('case_not_available') ? 404 : 400;
      return json(request, { error: status === 429 ? 'rate_limited' : status === 404 ? 'case_not_available' : 'report_rejected' }, status);
    }
    return json(request, { received: true, trackingToken: token, reference: data });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
