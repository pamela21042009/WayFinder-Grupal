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
  templateUrl: './case-collaborators.page.html',
  imports: [IonContent, IonIcon, FormsModule, RouterLink, CaseworkPageHeaderComponent],
})
export class CaseCollaboratorsPage extends CaseworkPageState {
  private readonly team = inject(CaseTeamService);
  teamMembers: CaseTeamMember[] = [];
  teamInvitations: CaseTeamInvitation[] = [];
  invitationShareLink = '';

  openMenuId: string | null = null;
  confirmation: { kind: 'member' | 'invitation'; id: string; name: string } | null = null;
  feedback = '';

  override ngOnInit(): void {
    super.ngOnInit();
    void this.loadTeam();
  }

  private async loadTeam(): Promise<void> {
    this.actionError = '';
    try {
      [this.teamMembers, this.teamInvitations] = await Promise.all([
        this.team.members(this.caseId), this.team.invitations(this.caseId),
      ]);
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo cargar el equipo del expediente.';
    }
  }

  get members(): CaseTeamMember[] { return this.teamMembers; }
  get invitations(): CaseTeamInvitation[] { return this.teamInvitations; }

  get memberCount(): string {
    return String(this.members.length).padStart(2, '0');
  }

  toggleMenu(id: string, event: MouseEvent): void {
    event.stopPropagation();
    this.openMenuId = this.openMenuId === id ? null : id;
  }

  @HostListener('document:click', ['$event'])
  closeMenuOnOutsideClick(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest('.team-member-actions, .team-invitation-actions')) return;
    this.openMenuId = null;
  }

  @HostListener('document:keydown.escape')
  closeDialogsOnEscape(): void {
    this.openMenuId = null;
    this.confirmation = null;
  }

  requestRemoveMember(member: CaseTeamMember): void {
    if (member.role === 'Responsable') return;
    this.openMenuId = null;
    this.confirmation = { kind: 'member', id: member.id, name: member.name };
  }

  requestCancelInvitation(invitation: CaseTeamInvitation): void {
    this.openMenuId = null;
    this.confirmation = { kind: 'invitation', id: invitation.id, name: invitation.email };
  }

  confirmTeamAction(): void {
    const pending = this.confirmation;
    if (!pending) return;
    if (pending.kind === 'member') {
      const member = this.members.find((item) => item.id === pending.id);
      if (!member || member.role === 'Responsable') return;
      void this.team.removeMember(this.caseId, member).then(() => this.loadTeam()).then(() => this.feedback = `Se quitó el acceso de ${member.name}.`).catch((error) => this.actionError = error instanceof Error ? error.message : 'No se pudo revocar el acceso.');
    } else {
      const invitation = this.invitations.find((item) => item.id === pending.id);
      if (!invitation) return;
      void this.team.cancelInvitation(this.caseId, invitation).then(() => this.loadTeam()).then(() => this.feedback = `Se canceló la invitación para ${invitation.email}.`).catch((error) => this.actionError = error instanceof Error ? error.message : 'No se pudo cancelar la invitación.');
    }
    this.confirmation = null;
  }

  async prepareInvitation(): Promise<void> {
    const email = this.inviteEmail.trim();
    if (!email) return;
    this.actionError = '';
    this.invitationShareLink = '';
    try {
      const result = await this.team.invite(this.caseId, email);
      this.invitationShareLink = result.invitationUrl || `${window.location.origin}/invitations/${encodeURIComponent(result.token)}`;
      this.feedback = result.emailSent
        ? `Correo enviado a ${email}. La invitación vence en ${result.expiresInDays} días.`
        : `La invitación se guardó, pero no se pudo enviar el correo. Copia el enlace y envíaselo a ${email}.`;
      this.inviteEmail = '';
      this.inviteSent = true;
      await this.loadTeam();
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo crear la invitación.';
    }
  }

  async copyInvitationLink(): Promise<void> {
    if (!this.invitationShareLink) return;
    try {
      await navigator.clipboard.writeText(this.invitationShareLink);
      this.feedback = 'Enlace copiado. Envíalo solo al correo invitado.';
    } catch {
      this.actionError = 'No se pudo copiar automáticamente. Selecciona y copia el enlace mostrado.';
    }
  }

  clearFeedback(): void {
    this.feedback = '';
  }
}
