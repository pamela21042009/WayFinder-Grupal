import { json, methodAllowed, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const userDb = userClient(request);
    const { data: authData, error: authError } = await userDb.auth.getUser();
    if (authError || !authData.user?.email || !authData.user.email_confirmed_at) return json(request, { error: 'verified_email_required' }, 401);
    const body = await request.json() as { action?: string; caseId?: string; email?: string; invitationId?: string; memberId?: string };
    if (body.action === 'list-incoming') {
      const { data, error } = await userDb.rpc('list_my_case_invitations');
      if (error) return json(request, { error: 'invitation_list_unavailable' }, 400);
      return json(request, { invitations: data ?? [], accountEmail: authData.user.email.toLowerCase() });
    }
    if ((body.action === 'accept' || body.action === 'reject') && body.invitationId) {
      const { data, error } = await userDb.rpc('respond_my_case_invitation', {
        p_invitation_id: body.invitationId,
        p_accept: body.action === 'accept',
      });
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
    const { error } = await userDb.rpc('create_case_invitation', { p_case_id: body.caseId, p_email: body.email, p_token_hash: null });
    if (error) {
      const message = error.message.toLowerCase();
      if (message.includes('invited_user_not_found')) return json(request, { error: 'invited_user_not_found' }, 404);
      if (message.includes('invitation_already_pending')) return json(request, { error: 'invitation_already_pending' }, 409);
      return json(request, { error: 'invitation_failed' }, 400);
    }
    return json(request, { created: true, expiresInDays: 7 });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
