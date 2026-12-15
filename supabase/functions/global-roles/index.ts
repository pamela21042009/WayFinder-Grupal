import { json, methodAllowed, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type Input = { action?: 'list' | 'set'; userId?: string; role?: 'moderator' | 'administrator' | 'revoke' };

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const actor = userClient(request);
    const { data: auth, error: authError } = await actor.auth.getUser();
    if (authError || !auth.user) return json(request, { error: 'authentication_required' }, 401);
    const { data: adminRole, error: roleError } = await actor.rpc('is_global_role', { p_role: 'administrator' });
    if (roleError || adminRole !== true) return json(request, { error: 'administrator_required' }, 403);
    const input = await request.json() as Input;
    const admin = serviceClient();
    if (input.action === 'list') {
      const [{ data: authUsers, error: usersError }, { data: roles, error: rolesError }] = await Promise.all([
        admin.auth.admin.listUsers({ page: 1, perPage: 500 }), admin.from('global_roles').select('user_id,role,granted_by,created_at'),
      ]);
      if (usersError || rolesError) return json(request, { error: 'roles_unavailable' }, 503);
      const roleMap = new Map((roles ?? []).map((row) => [row.user_id, row.role]));
      return json(request, { accounts: authUsers.users.map((user) => ({ id: user.id, email: user.email ?? '', role: roleMap.get(user.id) ?? 'user' })) });
    }
    if (input.action !== 'set' || !input.userId || !/^[0-9a-f-]{36}$/i.test(input.userId) || !input.role || !['moderator', 'administrator', 'revoke'].includes(input.role)) {
      return json(request, { error: 'invalid_role_change' }, 400);
    }
    if (input.userId === auth.user.id && input.role === 'revoke') return json(request, { error: 'self_revoke_not_allowed' }, 400);
    if (input.role === 'revoke') {
      const { error } = await admin.from('global_roles').delete().eq('user_id', input.userId);
      if (error) return json(request, { error: 'role_update_failed' }, 400);
    } else {
      // Remove existing roles first. If the following insert fails, access is reduced rather than accidentally retained.
      const { error: clearError } = await admin.from('global_roles').delete().eq('user_id', input.userId);
      if (clearError) return json(request, { error: 'role_update_failed' }, 400);
      const { error } = await admin.from('global_roles').upsert({ user_id: input.userId, role: input.role, granted_by: auth.user.id }, { onConflict: 'user_id,role' });
      if (error) return json(request, { error: 'role_update_failed' }, 400);
    }
    return json(request, { updated: true });
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
