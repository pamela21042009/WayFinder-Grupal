import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export type CaseReportRow = {
  id: string;
  case_id: string;
  report_type: string;
  description: string;
  event_date_approx: string | null;
  general_area: string | null;
  report_status: string;
  created_at: string;
};

export type ReportInternalNoteRow = {
  id: string;
  case_id: string;
  report_id: string;
  author_user_id: string;
  body: string;
  created_at: string;
  updated_at: string;
};

export type IncomingCaseInvitation = {
  invitation_id: string;
  case_id: string;
  case_label: string;
  inviter_name: string;
  created_at: string;
  expires_at: string;
};

export type CaseInternalSettings = {
  internal_reference: string | null;
  internal_status: 'active' | 'paused' | 'closed' | 'located';
  can_manage: boolean;
};

@Injectable({ providedIn: 'root' })
export class CaseworkBackendService {
  private readonly supabase = inject(SupabaseService);

  async listReports(caseId: string): Promise<CaseReportRow[]> {
    const { data, error } = await this.supabase.client.from('case_reports')
      .select('id,case_id,report_type,description,event_date_approx,general_area,report_status,created_at')
      .eq('case_id', caseId).order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  }

  async addReportReview(reportId: string, classification: 'relevant' | 'not_related' | 'needs_follow_up' | 'reviewed', note?: string) {
    const { error } = await this.supabase.client.functions.invoke('casework-review', {
      body: { reportId, classification, note: note?.trim() || null },
    });
    if (error) {
      let code = '';
      const context = (error as { context?: unknown }).context;
      if (context instanceof Response) {
        try {
          const response = await context.clone().json() as { error?: unknown };
          if (typeof response.error === 'string') code = response.error;
        } catch {
          // Keep the generic message when the function response is not JSON.
        }
      }
      const messages: Record<string, string> = {
        authentication_required: 'Tu sesión venció. Cierra sesión y vuelve a entrar.',
        report_unavailable: 'No tienes acceso a este reporte o ya no está disponible.',
        case_access_required: 'Para revisar reportes necesitas ser Responsable o Editor de este expediente.',
        role_check_failed: 'Supabase no pudo comprobar tu rol en el expediente. Revisa los registros de casework-review.',
        review_save_failed: 'Supabase no pudo guardar la revisión. Revisa los registros de casework-review.',
        report_status_update_failed: 'La revisión se guardó, pero no se pudo actualizar el estado. Revisa los registros de casework-review.',
      };
      throw new Error(messages[code] ?? 'No se pudo guardar la revisión. Comprueba tu conexión y los registros de casework-review.');
    }
  }

  async getReportNotePermissions(reportId: string) {
    const [{ data: userData, error: userError }, report] = await Promise.all([
      this.supabase.client.auth.getUser(),
      this.getReport(reportId),
    ]);
    if (userError || !userData.user || !report) throw new Error('No se pudo comprobar el acceso a las notas del reporte.');
    const { data: isOwner, error } = await this.supabase.client.rpc('is_case_role_member', {
      p_case_id: report.case_id,
      p_roles: ['owner'],
    });
    if (error) throw error;
    return { userId: userData.user.id, isOwner: isOwner === true };
  }

  async listReportInternalNotes(reportId: string): Promise<ReportInternalNoteRow[]> {
    const { data, error } = await this.supabase.client.from('case_notes')
      .select('id,case_id,report_id,author_user_id,body,created_at,updated_at')
      .eq('report_id', reportId).order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  }

  async createReportInternalNote(caseId: string, reportId: string, body: string): Promise<ReportInternalNoteRow> {
    const { data: userData, error: userError } = await this.supabase.client.auth.getUser();
    if (userError || !userData.user) throw new Error('Inicia sesión para guardar una nota.');
    const { data, error } = await this.supabase.client.from('case_notes').insert({
      case_id: caseId, report_id: reportId, author_user_id: userData.user.id, body: body.trim(),
    }).select('id,case_id,report_id,author_user_id,body,created_at,updated_at').single();
    if (error || !data) throw new Error('No se pudo guardar la nota. Comprueba tu acceso al expediente e inténtalo de nuevo.');
    return data;
  }

  async updateReportInternalNote(noteId: string, body: string): Promise<ReportInternalNoteRow> {
    const { data, error } = await this.supabase.client.from('case_notes').update({ body: body.trim() })
      .eq('id', noteId).select('id,case_id,report_id,author_user_id,body,created_at,updated_at').maybeSingle();
    if (error || !data) throw new Error('No se pudo editar la nota. Comprueba que tengas permiso para modificarla.');
    return data;
  }

  async deleteReportInternalNote(noteId: string): Promise<void> {
    const { data, error } = await this.supabase.client.from('case_notes').delete().eq('id', noteId).select('id').maybeSingle();
    if (error || !data) throw new Error('No se pudo eliminar la nota. Comprueba que tengas permiso para eliminarla.');
  }

  async listAttachments(reportId: string) {
    const { data, error } = await this.supabase.client.from('report_attachments')
      .select('id,mime_type,byte_size,processing_status,created_at').eq('report_id', reportId).eq('processing_status', 'clean').order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  }

  async uploadReportAttachment(reportId: string, file: File) {
    const form = new FormData();
    form.append('action', 'upload');
    form.append('reportId', reportId);
    form.append('file', file);
    const { data, error } = await this.supabase.client.functions.invoke('report-files', { body: form });
    if (error || !data?.attachmentId) throw new Error('No se pudo guardar el archivo privado. Comprueba que report-files esté desplegada, que sea PNG/JPG/WebP y que no supere 5 MB.');
  }

  async getReportAttachmentPreviewUrl(reportId: string, attachmentId: string) {
    const form = new FormData();
    form.append('action', 'view');
    form.append('reportId', reportId);
    form.append('attachmentId', attachmentId);
    const { data, error } = await this.supabase.client.functions.invoke('report-files', { body: form });
    if (error || !data?.signedUrl) throw new Error('No se pudo mostrar la imagen privada. Comprueba que la función report-files esté actualizada.');
    return String(data.signedUrl);
  }

  async getReport(reportId: string): Promise<CaseReportRow | null> {
    const { data, error } = await this.supabase.client.from('case_reports')
      .select('id,case_id,report_type,description,event_date_approx,general_area,report_status,created_at')
      .eq('id', reportId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async getReportContact(reportId: string) {
    const { data, error } = await this.supabase.client.from('report_private_sources')
      .select('contact_name,source_relationship,contact_email,contact_phone')
      .eq('report_id', reportId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async listTimeline(caseId: string) {
    const { data, error } = await this.supabase.client.from('case_timeline_events')
      .select('id,event_type,title,description,event_at,created_at').eq('case_id', caseId)
      .order('event_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  }

  async addTimelineEvent(input: { caseId: string; title: string; description: string; eventType?: string }) {
    const { data: userData, error: userError } = await this.supabase.client.auth.getUser();
    if (userError || !userData.user) throw new Error('Inicia sesión para agregar eventos al expediente.');
    const { data, error } = await this.supabase.client.from('case_timeline_events').insert({
      case_id: input.caseId, event_type: input.eventType ?? 'case', title: input.title.trim(),
      description: input.description.trim(), created_by: userData.user.id,
    }).select('id,case_id,event_type,title,description,event_at,created_at').single();
    if (error || !data) throw new Error(error?.message ?? 'El evento no quedó confirmado en el expediente.');
    return data;
  }

  async addClue(input: { caseId: string; title: string; description: string }) {
    const { data: userData, error: userError } = await this.supabase.client.auth.getUser();
    if (userError || !userData.user) throw new Error('Inicia sesión para guardar una pista.');
    const { error } = await this.supabase.client.from('clues').insert({
      case_id: input.caseId, title: input.title.trim(), description: input.description.trim(), created_by: userData.user.id,
    });
    if (error) throw error;
  }

  async addCaseNote(caseId: string, body: string) {
    const { data: userData, error: userError } = await this.supabase.client.auth.getUser();
    if (userError || !userData.user) throw new Error('Inicia sesión para guardar una nota.');
    const { error } = await this.supabase.client.from('case_notes').insert({ case_id: caseId, author_user_id: userData.user.id, body: body.trim() });
    if (error) throw error;
  }

  async getCaseNotes(caseId: string) {
    const { data, error } = await this.supabase.client.from('case_notes')
      .select('id,body,created_at,author_user_id').eq('case_id', caseId).order('created_at', { ascending: false }).limit(3);
    if (error) throw error;
    return data ?? [];
  }

  async updateInternalCaseStatus(caseId: string, status: 'active' | 'closed') {
    const { data, error } = await this.supabase.client.from('cases').update({ internal_status: status })
      .eq('id', caseId).select('id,internal_status').maybeSingle();
    if (error || !data) throw new Error('No se pudo actualizar el estado. Comprueba que seas miembro autorizado del expediente.');
    return data;
  }

  async getCaseInternalSettings(caseId: string): Promise<CaseInternalSettings> {
    const { data, error } = await this.supabase.client.rpc('get_case_internal_settings', { p_case_id: caseId });
    if (error) throw new Error('No se pudieron cargar los ajustes del expediente. Revisa que esté aplicada la migración de ajustes internos.');
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error('No tienes acceso a los ajustes de este expediente.');
    return row as CaseInternalSettings;
  }

  async saveCaseInternalSettings(input: { caseId: string; reference: string; status: 'active' | 'paused' | 'closed' | 'located'; note: string }): Promise<CaseInternalSettings> {
    const { data, error } = await this.supabase.client.rpc('update_case_internal_settings', {
      p_case_id: input.caseId,
      p_internal_reference: input.reference.trim(),
      p_internal_status: input.status,
      p_note: input.note.trim() || null,
    });
    if (error) {
      const message = /case_owner_required/i.test(error.message)
        ? 'Solo el Responsable puede cambiar los ajustes del expediente.'
        : 'No se pudieron guardar los ajustes. Revisa tu acceso e inténtalo de nuevo.';
      throw new Error(message);
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error('El servidor no confirmó el guardado de los ajustes.');
    return row as CaseInternalSettings;
  }

  async runAnalysis(caseId: string) {
    const { data, error } = await this.supabase.client.functions.invoke('analyze-case', { body: { caseId } });
    if (error || !data) {
      let code = '';
      const context = (error as { context?: unknown } | null)?.context;
      if (context instanceof Response) {
        try {
          const response = await context.clone().json() as { error?: unknown };
          if (typeof response.error === 'string') code = response.error;
        } catch {
          // Use the deployment or network hint if the response is not JSON.
        }
      }
      const messages: Record<string, string> = {
        authentication_required: 'Tu sesión venció. Vuelve a iniciar sesión para analizar este expediente.',
        invalid_case: 'No se pudo identificar el expediente que quieres analizar.',
        case_access_required: 'Necesitas ser Responsable o Editor para analizar los aportes de este expediente.',
        reports_unavailable: 'No se pudieron leer los aportes privados del expediente.',
        analysis_tracking_unavailable: 'Falta preparar el registro de análisis incremental en Supabase. Ejecuta la migración indicada en supabase/README.local.md.',
        analysis_tracking_save_failed: 'No se pudo registrar qué aportes fueron analizados. Revisa los permisos de la tabla de seguimiento en Supabase.',
        analysis_failed: 'El análisis no pudo guardarse. Revisa la función analyze-case y sus permisos en Supabase.',
        request_failed: 'La función analyze-case rechazó la solicitud. Revisa sus registros en Supabase.',
      };
      throw new Error(messages[code] ?? 'No se pudo ejecutar el análisis. Comprueba tu conexión y que la función analyze-case esté desplegada en Supabase.');
    }
    return data as { runId: string | null; newReportCount: number; suggestionCount: number; noNewReports: boolean; disclaimer: string };
  }

  async createSupportRequest(input: { topic: string; subject: string; message: string; contactEmail?: string }) {
    const { data: authData, error: authError } = await this.supabase.client.auth.getUser();
    if (authError || !authData.user) throw new Error('Inicia sesión para enviar una solicitud de soporte.');
    const category = input.topic === 'privacy' || input.topic === 'restriction-review' ? 'safety'
      : input.topic === 'account' ? 'account' : input.topic === 'technical' ? 'technical' : 'other';
    const message = `Asunto: ${input.subject.trim()}\n\n${input.message.trim()}${input.contactEmail?.trim() ? `\n\nCorreo para responder: ${input.contactEmail.trim()}` : ''}`;
    const { data, error } = await this.supabase.client.from('support_requests').insert({
      requester_user_id: authData.user.id, category, message: message.slice(0, 5000),
    }).select('id,created_at,status').single();
    if (error || !data) throw new Error('No se pudo guardar la solicitud en Supabase. Inténtalo de nuevo.');
    return data;
  }

  async createVisitorProtectionRequest(input: { caseId?: string; reportId?: string; type: 'privacy' | 'withdrawal' | 'protection'; details: string; email?: string; turnstileToken: string }) {
    const { data, error } = await this.supabase.client.functions.invoke('submit-protection-request', {
      body: {
        caseId: input.caseId, reportId: input.reportId, type: input.type, details: input.details,
        email: input.email, turnstileToken: input.turnstileToken,
      },
    });
    let reason = typeof data?.error === 'string' ? data.error : '';
    let diagnostic: { code?: string; expectedHost?: string; actualHost?: string } = {
      code: typeof data?.code === 'string' ? data.code : undefined,
      expectedHost: typeof data?.expectedHost === 'string' ? data.expectedHost : undefined,
      actualHost: typeof data?.actualHost === 'string' ? data.actualHost : undefined,
    };
    if (error) {
      const context = (error as { context?: unknown }).context;
      if (context instanceof Response) {
        try {
          const body = await context.clone().json() as { error?: unknown; code?: unknown; expectedHost?: unknown; actualHost?: unknown };
          if (typeof body.error === 'string') reason = body.error;
          diagnostic = {
            code: typeof body.code === 'string' ? body.code : undefined,
            expectedHost: typeof body.expectedHost === 'string' ? body.expectedHost : undefined,
            actualHost: typeof body.actualHost === 'string' ? body.actualHost : undefined,
          };
        } catch {
          // Keep the generic function error when the response is not JSON.
        }
      }
    }
    const messages: Record<string, string> = {
      origin_not_allowed: 'APP_ORIGIN no coincide con la dirección abierta. Para esta prueba debe ser http://localhost:4200.',
      bot_check_required: 'La función no recibió la verificación anti-bots. Completa Cloudflare otra vez.',
      bot_check_failed: 'Cloudflare rechazó el token. Revisa que TURNSTILE_SECRET_KEY corresponda al sitio local.',
      server_configuration_missing: 'Falta configurar un secreto requerido en Supabase para esta función.',
      request_rejected: 'Supabase rechazó la solicitud al guardarla. Revisa que la migración de solicitudes de privacidad esté aplicada.',
      rate_limited: 'Se enviaron demasiadas solicitudes seguidas. Espera un momento e inténtalo otra vez.',
      request_failed: 'La función tuvo un error interno. Abre sus registros en Supabase para ver el detalle.',
    };
    if (error || !data?.trackingToken) {
      if (reason === 'turnstile_rejected') throw new Error(`Cloudflare rechazó el token (${diagnostic.code ?? 'sin código'}).`);
      if (reason === 'turnstile_hostname_mismatch') throw new Error(`Cloudflare recibió el dominio ${diagnostic.actualHost ?? 'desconocido'} y la función espera ${diagnostic.expectedHost ?? 'desconocido'}.`);
      throw new Error(messages[reason] ?? 'No se pudo registrar. Abre Edge Functions → submit-protection-request → Logs en Supabase para ver el error.');
    }
    return data as { received: true; trackingToken: string; reference: string };
  }

  async getVisitorRequestStatus(token: string) {
    const { data, error } = await this.supabase.client.functions.invoke('report-status', {
      body: { token, type: 'protection' },
    });
    if (error || !data?.status) throw new Error('No se pudo consultar el estado de la solicitud.');
    return data as { status: string; submittedAt: string };
  }

  async listAssignedModerationItems() {
    const { data: userData, error: userError } = await this.supabase.client.auth.getUser();
    if (userError || !userData.user) throw new Error('Inicia sesión para abrir la moderación.');
    const { data: assignments, error } = await this.supabase.client.from('moderation_assignments')
      .select('id,target_type,target_id,created_at').eq('moderator_user_id', userData.user.id).eq('active', true).order('created_at', { ascending: false });
    if (error) throw error;
    const rows = await Promise.all((assignments ?? []).map(async (assignment) => {
      const table = assignment.target_type === 'moderation_report' ? 'moderation_reports'
        : assignment.target_type === 'support_request' ? 'support_requests'
          : assignment.target_type === 'withdrawal_request' ? 'withdrawal_requests' : null;
      if (!table) return null;
      const { data: target, error: targetError } = await this.supabase.client.from(table).select('*').eq('id', assignment.target_id).maybeSingle();
      if (targetError || !target) return null;
      let privateData: Record<string, unknown> = {};
      if (assignment.target_type === 'withdrawal_request') {
        const { data: privateRequest } = await this.supabase.client.from('request_private_data')
          .select('contact_data,sensitive_details').eq('request_id', assignment.target_id).maybeSingle();
        if (privateRequest) privateData = privateRequest;
      }
      return { assignmentId: assignment.id, targetType: assignment.target_type, ...target, ...privateData };
    }));
    return rows.filter((row): row is NonNullable<typeof row> => row !== null);
  }

  async recordModerationDecision(input: { assignmentId: string; outcome: string; note?: string; restrictionUserId?: string; restrictionType?: string; expiresAt?: string }) {
    const { data, error } = await this.supabase.client.functions.invoke('moderation', {
      body: { action: 'decision', ...input },
    });
    if (error || !data?.recorded) throw new Error('No se pudo guardar la decisión. Comprueba que te hayan asignado este caso.');
    return data;
  }

  async listGlobalRoleAccounts() {
    const { data, error } = await this.supabase.client.functions.invoke('global-roles', { body: { action: 'list' } });
    if (error || !Array.isArray(data?.accounts)) throw new Error('No se pudo cargar la lista de roles. Se requiere una cuenta Administradora.');
    return data.accounts as { id: string; email: string; role: 'moderator' | 'administrator' | 'user' }[];
  }

  async loadModerationAdminQueue() {
    const { data, error } = await this.supabase.client.functions.invoke('moderation', { body: { action: 'queue' } });
    if (error || !Array.isArray(data?.items)) throw new Error('No se pudo cargar la cola sin asignar. Se requiere una cuenta Administradora.');
    return data.items as { id: string; targetType: 'moderation_report' | 'support_request' | 'withdrawal_request'; reason?: string; category?: string; request_type?: string; created_at: string }[];
  }

  async assignModerationItem(input: { targetId: string; targetType: 'moderation_report' | 'support_request' | 'withdrawal_request'; moderatorId: string }) {
    const { data, error } = await this.supabase.client.functions.invoke('moderation', { body: { action: 'assign', ...input } });
    if (error || !data?.assigned) throw new Error('No se pudo asignar. Verifica los permisos de Administración y el rol de moderador.');
  }

  async setGlobalRole(userId: string, role: 'moderator' | 'administrator' | 'revoke') {
    const { data, error } = await this.supabase.client.functions.invoke('global-roles', { body: { action: 'set', userId, role } });
    if (error || !data?.updated) throw new Error('No se pudo cambiar el rol. Solo una Administradora puede hacerlo.');
  }

  async listSuggestions(caseId: string) {
    const { data, error } = await this.supabase.client.from('analysis_suggestions')
      .select('id,run_id,source_report_id,compared_report_id,suggestion_type,explanation,human_review_status,created_at,analysis_runs!inner(case_id)')
      .eq('analysis_runs.case_id', caseId).order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  }

  async reviewSuggestion(id: string, status: 'relevant' | 'not_related' | 'reviewed') {
    const { data: userData, error: userError } = await this.supabase.client.auth.getUser();
    if (userError || !userData.user) throw new Error('Inicia sesión para revisar una sugerencia.');
    const { error } = await this.supabase.client.from('analysis_suggestions').update({
      human_review_status: status, reviewed_by: userData.user.id, reviewed_at: new Date().toISOString(),
    }).eq('id', id);
    if (error) throw error;
  }

  async createInvitation(caseId: string, email: string) {
    const { data, error } = await this.supabase.client.functions.invoke('case-invitations', { body: { action: 'create', caseId, email } });
    let reason = typeof data?.error === 'string' ? data.error : '';
    if (error) {
      const context = (error as { context?: unknown }).context;
      if (context instanceof Response) {
        try {
          const body = await context.clone().json() as { error?: unknown };
          if (typeof body.error === 'string') reason = body.error;
        } catch { /* Keep the generic function error. */ }
      }
    }
    if (error || !data?.created) {
      const messages: Record<string, string> = {
        invited_user_not_found: 'No encontramos una cuenta con ese correo confirmado. Revisa que escribiste el correo asociado a su cuenta de WayFinder.',
        invitation_already_pending: 'Ya existe una invitación pendiente para ese correo en este expediente.',
        cannot_invite_self: 'No puedes invitar tu propia cuenta al expediente.',
        case_owner_required: 'Solo el Responsable puede invitar personas a este expediente.',
      };
      throw new Error(messages[reason] ?? 'No se pudo crear la invitación. Verifica que case-invitations esté desplegada y que seas responsable del caso.');
    }
    return data as { created: boolean; expiresInDays: number };
  }

  async listIncomingInvitations(): Promise<{ invitations: IncomingCaseInvitation[]; accountEmail: string }> {
    const client = this.supabase.client;
    const [sessionResult, invitationResult] = await Promise.all([
      client.auth.getSession(),
      client.rpc('list_my_case_invitations'),
    ]);
    const accountEmail = sessionResult.data.session?.user.email?.toLowerCase() ?? '';
    if (sessionResult.error || !accountEmail) throw new Error('Inicia sesión para consultar tus invitaciones.');
    const { data, error } = invitationResult;
    if (error) throw new Error('No se pudieron cargar las invitaciones. Revisa que la migración de invitaciones esté aplicada y vuelve a intentarlo.');
    return {
      invitations: (data ?? []) as IncomingCaseInvitation[],
      accountEmail,
    };
  }

  async respondToIncomingInvitation(invitationId: string, accept: boolean): Promise<string> {
    const { data, error } = await this.supabase.client.rpc('respond_my_case_invitation', {
      p_invitation_id: invitationId,
      p_accept: accept,
    });
    if (error || !data) throw new Error('La invitación venció, ya fue respondida o no pertenece al correo de tu cuenta.');
    return String(data);
  }

  async revokeAccess(caseId: string, target: { invitationId?: string; memberId?: string }) {
    const { error } = await this.supabase.client.functions.invoke('case-invitations', { body: { action: 'revoke', caseId, ...target } });
    if (error) throw new Error('No se pudo revocar el acceso. Comprueba que eres responsable del caso.');
  }

}
