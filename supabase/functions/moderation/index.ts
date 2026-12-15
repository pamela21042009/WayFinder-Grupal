import { json, methodAllowed, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type ActionInput = {
  action?: 'assign' | 'decision' | 'contact' | 'queue'; targetType?: 'moderation_report' | 'support_request' | 'withdrawal_request' | 'report_contact';
  targetId?: string; moderatorId?: string; assignmentId?: string; outcome?: string; note?: string;
  restrictionUserId?: string; restrictionType?: string; expiresAt?: string;
};

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  try {
    const actor = userClient(request);
    const { data: auth, error: authError } = await actor.auth.getUser();
    if (authError || !auth.user) return json(request, { error: 'authentication_required' }, 401);
    const input = await request.json() as ActionInput;

    if (input.action === 'queue') {
      const { data: isAdmin, error: roleError } = await actor.rpc('is_global_role', { p_role: 'administrator' });
      if (roleError || isAdmin !== true) return json(request, { error: 'administrator_required' }, 403);
      const admin = serviceClient();
      const [reports, support, withdrawals] = await Promise.all([
        admin.from('moderation_reports').select('id,reason,status,created_at').eq('status', 'pending').is('assigned_moderator_id', null).order('created_at', { ascending: true }).limit(100),
        admin.from('support_requests').select('id,category,status,created_at').eq('status', 'pending').is('assigned_moderator_id', null).order('created_at', { ascending: true }).limit(100),
        admin.from('withdrawal_requests').select('id,request_type,status,created_at').eq('status', 'pending').is('assigned_moderator_id', null).order('created_at', { ascending: true }).limit(100),
      ]);
      if (reports.error || support.error || withdrawals.error) return json(request, { error: 'queue_unavailable' }, 503);
      return json(request, { items: [
        ...(reports.data ?? []).map((item) => ({ ...item, targetType: 'moderation_report' })),
        ...(support.data ?? []).map((item) => ({ ...item, targetType: 'support_request' })),
        ...(withdrawals.data ?? []).map((item) => ({ ...item, targetType: 'withdrawal_request' })),
      ] });
    }

    if (input.action === 'decision' && input.assignmentId && input.outcome) {
      const { data, error } = await actor.rpc('record_moderation_decision', {
        p_assignment_id: input.assignmentId, p_outcome: input.outcome, p_internal_note: input.note?.slice(0, 3000) ?? null,
        p_restriction_user_id: input.restrictionUserId ?? null, p_restriction_type: input.restrictionType ?? null,
        p_restriction_expires_at: input.expiresAt ?? null,
      });
      if (error) return json(request, { error: 'assignment_or_permission_required' }, 403);
      return json(request, { recorded: true, decisionId: data });
    }

    if (input.action === 'contact' && input.targetId) {
      const { data: assigned, error: assignmentError } = await actor.rpc('has_moderation_assignment', { p_target_type: 'report_contact', p_target_id: input.targetId });
      if (assignmentError || assigned !== true) return json(request, { error: 'assigned_review_required' }, 403);
      const admin = serviceClient();
      const { data: contact, error } = await admin.from('report_private_sources')
        .select('contact_name,source_relationship,contact_email,contact_phone').eq('report_id', input.targetId).maybeSingle();
      if (error || !contact) return json(request, { error: 'contact_unavailable' }, 404);
      const { data: report } = await admin.from('case_reports').select('case_id').eq('id', input.targetId).maybeSingle();
      if (report?.case_id) {
        const { error: auditError } = await admin.from('case_audit_log').insert({
          case_id: report.case_id, actor_user_id: auth.user.id, action: 'assigned_contact_accessed',
          entity_type: 'report_private_source', entity_id: input.targetId, safe_change_summary: 'Moderador asignado consultó el contacto',
        });
        if (auditError) return json(request, { error: 'audit_unavailable' }, 503);
      }
      return json(request, { contact });
    }

    if (input.action === 'assign' && input.targetId && input.targetType && input.moderatorId) {
      const { data: isAdmin, error: roleError } = await actor.rpc('is_global_role', { p_role: 'administrator' });
      if (roleError || isAdmin !== true) return json(request, { error: 'administrator_required' }, 403);
      const admin = serviceClient();
      const table = input.targetType === 'moderation_report' ? 'moderation_reports'
        : input.targetType === 'support_request' ? 'support_requests'
          : input.targetType === 'withdrawal_request' ? 'withdrawal_requests'
            : input.targetType === 'report_contact' ? 'case_reports' : null;
      if (!table) return json(request, { error: 'invalid_target' }, 400);
      const { data: target, error: targetError } = await admin.from(table).select('id').eq('id', input.targetId).maybeSingle();
      if (targetError || !target) return json(request, { error: 'target_unavailable' }, 404);
      const { data: moderator, error: moderatorError } = await admin.from('global_roles').select('user_id').eq('user_id', input.moderatorId).eq('role', 'moderator').maybeSingle();
      if (moderatorError || !moderator) return json(request, { error: 'moderator_required' }, 400);
      const { data: assignment, error } = await admin.from('moderation_assignments').insert({
        moderator_user_id: input.moderatorId, target_type: input.targetType, target_id: input.targetId,
        assigned_by: auth.user.id, active: true,
      }).select('id').single();
      if (error) return json(request, { error: 'assignment_failed' }, 400);
      if (input.targetType !== 'report_contact') {
        const { error: updateError } = await admin.from(table).update({ assigned_moderator_id: input.moderatorId, status: 'assigned' }).eq('id', input.targetId);
        if (updateError) return json(request, { error: 'assignment_failed' }, 400);
      }
      return json(request, { assigned: true, assignmentId: assignment.id });
    }

    return json(request, { error: 'invalid_action' }, 400);
  } catch {
    return json(request, { error: 'request_failed' }, 400);
  }
});
