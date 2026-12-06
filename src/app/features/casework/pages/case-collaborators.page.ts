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

  openMenuId: string | null = null;
  confirmation: { kind: 'member' | 'invitation'; id: string; name: string } | null = null;
  feedback = '';

  get members(): CaseTeamMember[] {
    return this.team.members(this.caseId);
  }

  get invitations(): CaseTeamInvitation[] {
    return this.team.invitations(this.caseId);
  }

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
      this.team.removeMember(this.caseId, member);
      this.feedback = `Se quitó el acceso de ${member.name}.`;
    } else {
      const invitation = this.invitations.find((item) => item.id === pending.id);
      if (!invitation) return;
      this.team.cancelInvitation(this.caseId, invitation);
      this.feedback = `Se canceló la invitación para ${invitation.email}.`;
    }
    this.confirmation = null;
  }

  prepareInvitation(): void {
    const email = this.inviteEmail.trim();
    if (!email) return;
    this.team.invite(this.caseId, email);
    this.feedback = `Invitación preparada para ${email}. En esta vista de muestra no se envía un correo real.`;
    this.inviteEmail = '';
    this.inviteSent = true;
  }

  clearFeedback(): void {
    this.feedback = '';
  }
}
