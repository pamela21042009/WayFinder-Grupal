import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export function corsHeaders(_request: Request): HeadersInit {
  // CORS only controls whether a browser can read a response; each function
  // still performs its own authorization and origin checks where required.
  // Wildcard CORS lets clients read those errors instead of hiding them as
  // opaque network failures when a local/LAN origin is misconfigured.
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  };
}

export function json(request: Request, body: unknown, status = 200): Response {
  if (status === 204) return new Response(null, { status, headers: corsHeaders(request) });
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(request), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  const currentSecretKey = secretKeys
    ? (JSON.parse(secretKeys) as Record<string, string>).default
    : undefined;
  const key = currentSecretKey || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('server_configuration_missing');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function userClient(request: Request): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_ANON_KEY');
  const authorization = request.headers.get('authorization');
  if (!url || !key || !authorization?.startsWith('Bearer ')) throw new Error('authentication_required');
  return createClient(url, key, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
}

export async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

const reportTrackingCodeAlphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

export function createReportTrackingCode(): { token: string; displayCode: string } {
  const values: string[] = [];
  const bytes = new Uint8Array(32);
  while (values.length < 12) {
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      // 248 is divisible by 31, avoiding modulo bias for this alphabet.
      if (byte < 248) values.push(reportTrackingCodeAlphabet[byte % reportTrackingCodeAlphabet.length]);
      if (values.length === 12) break;
    }
  }
  const token = values.join('');
  return { token, displayCode: `${token.slice(0, 4)}-${token.slice(4, 8)}-${token.slice(8, 12)}` };
}

export function normalizeReportTrackingCode(value: string): string {
  const trimmed = value.trim();
  const compact = trimmed.replace(/[\s-]/g, '');
  const validShortCode = new RegExp(`^[${reportTrackingCodeAlphabet}]{12}$`, 'i').test(compact);
  // Keep previously issued case-sensitive long tokens compatible.
  return validShortCode ? compact.toUpperCase() : trimmed;
}

export function methodAllowed(request: Request): boolean {
  return request.method === 'POST' || request.method === 'OPTIONS';
}
