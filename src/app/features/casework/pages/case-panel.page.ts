import { DecimalPipe } from '@angular/common';
import { UpperCasePipe } from '@angular/common';
import { Component, HostListener, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { closeOutline, ellipsisVertical, mailOutline, personRemoveOutline } from 'ionicons/icons';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';
import { CaseTeamService, type CaseTeamInvitation, type CaseTeamMember } from '../../../core/services/case-team.service';

import { CaseworkPageState } from './casework-page.state';

addIcons({ closeOutline, ellipsisVertical, mailOutline, personRemoveOutline });

@Component({
  selector: 'app-casework',
  templateUrl: './case-panel.page.html',
  imports: [IonContent, IonIcon, DecimalPipe, UpperCasePipe, FormsModule, RouterLink, CaseworkPageHeaderComponent],
})
export class CasePanelPage extends CaseworkPageState {
  private readonly team = inject(CaseTeamService);
  teamMembers: CaseTeamMember[] = [];
  teamInvitations: CaseTeamInvitation[] = [];
  teamActivitiesList: Awaited<ReturnType<CaseTeamService['activities']>> = [];
  invitationShareLink = '';

  openTeamMenuId: string | null = null;
  teamConfirmation: { kind: 'member' | 'invitation'; id: string; name: string } | null = null;
  teamFeedback = '';

  override ngOnInit(): void {
    super.ngOnInit();
    void this.loadTeam();
  }

  private async loadTeam(): Promise<void> {
    try {
      [this.teamMembers, this.teamInvitations, this.teamActivitiesList] = await Promise.all([
        this.team.members(this.caseId), this.team.invitations(this.caseId), this.team.activities(this.caseId),
      ]);
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo cargar el equipo del expediente.';
    }
  }

  get teamMemberCount(): string {
    return String(this.teamMembers.length).padStart(2, '0');
  }

  get teamActivities() { return this.teamActivitiesList; }

  toggleTeamMenu(id: string, event: MouseEvent): void {
    event.stopPropagation();
    this.openTeamMenuId = this.openTeamMenuId === id ? null : id;
  }

  @HostListener('document:click', ['$event'])
  closeTeamMenuOutside(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest('.team-member-actions, .team-invitation-actions')) return;
    this.openTeamMenuId = null;
  }

  @HostListener('document:keydown.escape')
  closeTeamDialogOnEscape(): void {
    this.openTeamMenuId = null;
    this.teamConfirmation = null;
  }

  requestTeamMemberRemoval(member: CaseTeamMember): void {
    if (member.role === 'Responsable') return;
    this.openTeamMenuId = null;
    this.teamConfirmation = { kind: 'member', id: member.id, name: member.name };
  }

  requestTeamInvitationCancellation(invitation: CaseTeamInvitation): void {
    this.openTeamMenuId = null;
    this.teamConfirmation = { kind: 'invitation', id: invitation.id, name: invitation.email };
  }

  async confirmTeamChange(): Promise<void> {
    const action = this.teamConfirmation;
    if (!action) return;
    if (action.kind === 'member') {
      const member = this.teamMembers.find((item) => item.id === action.id);
      if (!member || member.role === 'Responsable') return;
      try { await this.team.removeMember(this.caseId, member); await this.loadTeam(); }
      catch (error) { this.actionError = error instanceof Error ? error.message : 'No se pudo revocar el acceso.'; return; }
      this.teamFeedback = `Se quitó el acceso de ${member.name}.`;
    } else {
      const invitation = this.teamInvitations.find((item) => item.id === action.id);
      if (!invitation) return;
      try { await this.team.cancelInvitation(this.caseId, invitation); await this.loadTeam(); }
      catch (error) { this.actionError = error instanceof Error ? error.message : 'No se pudo cancelar la invitación.'; return; }
      this.teamFeedback = `Se canceló la invitación para ${invitation.email}.`;
    }
    this.teamConfirmation = null;
  }

  async prepareTeamInvitation(): Promise<void> {
    const email = this.inviteEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return;
    this.actionError = '';
    try {
      const result = await this.team.invite(this.caseId, email);
      this.invitationShareLink = result.invitationUrl || `${window.location.origin}/invitations/${encodeURIComponent(result.token)}`;
      this.teamFeedback = result.emailSent
        ? `Correo enviado a ${email}. La invitación vence en ${result.expiresInDays} días.`
        : `La invitación se guardó, pero no se pudo enviar el correo. Copia el enlace y envíaselo a ${email}.`;
      this.inviteEmail = '';
      this.inviteSent = true;
      await this.loadTeam();
    } catch (error) { this.actionError = error instanceof Error ? error.message : 'No se pudo crear la invitación.'; }
  }

  async copyTeamInvitationLink(): Promise<void> {
    try { await navigator.clipboard.writeText(this.invitationShareLink); this.teamFeedback = 'Enlace copiado. Envíalo solo al correo invitado.'; }
    catch { this.actionError = 'Selecciona y copia el enlace mostrado.'; }
  }

  clearTeamFeedback(): void {
    this.teamFeedback = '';
  }
}
