import { json, methodAllowed, randomToken, serviceClient, sha256 } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type RequestInput = {
  caseId?: string; reportId?: string; type?: 'privacy' | 'withdrawal' | 'protection'; details?: string;
  email?: string; contactName?: string; turnstileToken?: string;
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
    if (Deno.env.get('APP_ORIGIN') && request.headers.get('origin') !== Deno.env.get('APP_ORIGIN')) return json(request, { error: 'origin_not_allowed' }, 403);
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > 12_000) return json(request, { error: 'payload_too_large' }, 413);
    const input = JSON.parse(raw) as RequestInput;
    const details = input.details?.trim() ?? '';
    if (!['privacy', 'withdrawal', 'protection'].includes(input.type ?? '') || details.length < 1 || details.length > 5000) return json(request, { error: 'invalid_request' }, 400);
    const targetId = input.caseId || input.reportId || '';
    if (!/^[0-9a-f-]{36}$/i.test(targetId) || (input.caseId && input.reportId && !/^[0-9a-f-]{36}$/i.test(input.reportId))) return json(request, { error: 'invalid_target' }, 400);
    const secret = Deno.env.get('TURNSTILE_SECRET_KEY');
    const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-real-ip') ?? '';
    if (!secret || !input.turnstileToken || !ip) return json(request, { error: 'bot_check_required' }, 400);
    const form = new URLSearchParams({ secret, response: input.turnstileToken, remoteip: ip });
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const result = await response.json() as { success?: boolean; hostname?: string; 'error-codes'?: string[] };
    const expectedHost = Deno.env.get('APP_ORIGIN') ? new URL(Deno.env.get('APP_ORIGIN')!).hostname : '';
    if (!result.success) {
      const code = result['error-codes']?.[0] ?? 'unknown';
      console.error('submit-protection-request turnstile rejected token', { code });
      return json(request, { error: 'turnstile_rejected', code }, 403);
    }
    if (!expectedHost || result.hostname !== expectedHost) {
      console.error('submit-protection-request turnstile hostname mismatch', { expectedHost, actualHost: result.hostname ?? 'missing' });
      return json(request, { error: 'turnstile_hostname_mismatch', expectedHost, actualHost: result.hostname ?? 'missing' }, 403);
    }
    const token = randomToken();
    const { data, error } = await serviceClient().rpc('create_visitor_protection_request', {
      p_case_id: input.caseId || null, p_report_id: input.reportId || null, p_request_type: input.type,
      p_contact_data: { name: input.contactName?.trim().slice(0, 160) || null, email: input.email?.trim().slice(0, 320) || null },
      p_sensitive_details: details, p_tracking_token_hash: await sha256(token), p_ip_digest: await digestIp(ip),
    });
    if (error) {
      const status = error.message.includes('rate_limited') ? 429 : 400;
      return json(request, { error: status === 429 ? 'rate_limited' : 'request_rejected' }, status);
    }
    return json(request, { received: true, trackingToken: token, reference: data });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
