import { json, methodAllowed, randomToken, sha256, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

async function sendInvitationEmail(to: string, invitationUrl: string): Promise<boolean> {
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('INVITATION_FROM_EMAIL');
  if (!apiKey || !from) return false;

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [to],
      subject: 'Invitación para colaborar en WayFinder',
      text: `Te invitaron a colaborar en un expediente de WayFinder. Inicia sesión con este mismo correo y acepta la invitación aquí: ${invitationUrl}\n\nEl enlace vence en 7 días. Si no esperabas esta invitación, puedes ignorar este mensaje.`,
      html: `<p>Te invitaron a colaborar en un expediente de WayFinder.</p><p>Inicia sesión con este mismo correo y acepta la invitación:</p><p><a href="${escapeHtml(invitationUrl)}">Abrir invitación</a></p><p>El enlace vence en 7 días. Si no esperabas esta invitación, puedes ignorar este mensaje.</p>`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    console.error('case-invitations email provider returned an error', { status: response.status });
    return false;
  }
  return true;
}

function publicInvitationUrl(token: string): string | null {
  const configuredUrl = Deno.env.get('APP_PUBLIC_URL');
  if (!configuredUrl) return null;
  try {
    const url = new URL(configuredUrl);
    if (url.protocol !== 'https:') return null;
    url.pathname = `${url.pathname.replace(/\/$/, '')}/invitations/${encodeURIComponent(token)}`;
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const userDb = userClient(request);
    const { data: authData, error: authError } = await userDb.auth.getUser();
    if (authError || !authData.user?.email || !authData.user.email_confirmed_at) return json(request, { error: 'verified_email_required' }, 401);
    const body = await request.json() as { action?: string; caseId?: string; email?: string; token?: string; invitationId?: string; memberId?: string };
    if ((body.action === 'accept' || body.action === 'reject') && body.token) {
      const { data, error } = await userDb.rpc('respond_case_invitation', { p_token_hash: await sha256(body.token), p_accept: body.action === 'accept' });
      if (error) return json(request, { error: 'invitation_unavailable' }, 403);
      return json(request, { accepted: body.action === 'accept', rejected: body.action === 'reject', caseId: data });
    }
    if (body.action === 'revoke' && body.caseId && (body.invitationId || body.memberId)) {
      const { error } = await userDb.rpc('revoke_case_access', {
        p_case_id: body.caseId, p_invitation_id: body.invitationId ?? null, p_member_id: body.memberId ?? null,
      });
      if (error) return json(request, { error: 'case_owner_required' }, 403);
      return json(request, { revoked: true });
    }
    if (body.action !== 'create' || !body.caseId || !body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email) || body.email.length > 320) return json(request, { error: 'invalid_invitation' }, 400);
    const token = randomToken();
    const { error } = await userDb.rpc('create_case_invitation', { p_case_id: body.caseId, p_email: body.email, p_token_hash: await sha256(token) });
    if (error) return json(request, { error: 'invitation_failed' }, 400);
    const invitationUrl = publicInvitationUrl(token);
    let emailSent = false;
    if (invitationUrl) {
      try {
        emailSent = await sendInvitationEmail(body.email.trim(), invitationUrl);
      } catch {
        console.error('case-invitations could not reach the email provider');
      }
    }
    return json(request, { created: true, token, expiresInDays: 7, emailSent, invitationUrl });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
