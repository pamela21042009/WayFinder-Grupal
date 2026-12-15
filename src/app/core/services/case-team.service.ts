import { Injectable, inject } from '@angular/core';
import { CaseworkBackendService } from './casework-backend.service';
import { SupabaseService } from './supabase.service';

export interface CaseTeamMember {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: 'Responsable' | 'Editor';
}
export interface CaseTeamInvitation { id: string; email: string; status: 'Pendiente'; createdAt: string }
export interface CaseTeamActivity { id: string; createdAt: string; action: string; detail: string }

@Injectable({ providedIn: 'root' })
export class CaseTeamService {
  private readonly supabase = inject(SupabaseService);
  private readonly backend = inject(CaseworkBackendService);

  async members(caseId: string): Promise<CaseTeamMember[]> {
    const { data, error } = await this.supabase.client.from('case_members')
      .select('user_id,case_role,membership_status').eq('case_id', caseId).eq('membership_status', 'active');
    if (error) throw error;
    const ids = (data ?? []).map((item) => item.user_id);
    const { data: profiles, error: profileError } = ids.length
      ? await this.supabase.client.from('profiles').select('user_id,display_name,username').in('user_id', ids)
      : { data: [], error: null };
    if (profileError) throw profileError;
    return (data ?? []).map((member) => {
      const profile = (profiles ?? []).find((item) => item.user_id === member.user_id);
      const name = profile?.display_name || profile?.username || 'Miembro del expediente';
      return { id: member.user_id, name, email: profile?.username ? `@${profile.username}` : '', initials: name.split(/\s+/).map((part: string) => part[0]).join('').slice(0, 2).toUpperCase(), role: member.case_role === 'owner' ? 'Responsable' : 'Editor' };
    });
  }

  async invitations(caseId: string): Promise<CaseTeamInvitation[]> {
    const { data, error } = await this.supabase.client.from('case_invitations')
      .select('id,invited_email,status,created_at').eq('case_id', caseId).eq('status', 'pending').order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((item) => ({ id: item.id, email: item.invited_email, status: 'Pendiente', createdAt: item.created_at }));
  }

  async activities(caseId: string): Promise<CaseTeamActivity[]> {
    const { data, error } = await this.supabase.client.from('case_audit_log')
      .select('id,created_at,action,safe_change_summary').eq('case_id', caseId).order('created_at', { ascending: false }).limit(50);
    if (error) throw error;
    return (data ?? []).map((item) => ({ id: String(item.id), createdAt: item.created_at, action: item.action, detail: item.safe_change_summary || 'Actividad del expediente' }));
  }

  invite(caseId: string, email: string) { return this.backend.createInvitation(caseId, email); }
  removeMember(caseId: string, member: CaseTeamMember) { return this.backend.revokeAccess(caseId, { memberId: member.id }); }
  cancelInvitation(caseId: string, invitation: CaseTeamInvitation) { return this.backend.revokeAccess(caseId, { invitationId: invitation.id }); }
}
