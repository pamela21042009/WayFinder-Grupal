import { DecimalPipe } from '@angular/common';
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
  imports: [IonContent, IonIcon, DecimalPipe, FormsModule, RouterLink, CaseworkPageHeaderComponent],
})
export class CasePanelPage extends CaseworkPageState {
  private readonly team = inject(CaseTeamService);

  openTeamMenuId: string | null = null;
  teamConfirmation: { kind: 'member' | 'invitation'; id: string; name: string } | null = null;
  teamFeedback = '';

  get teamMembers(): CaseTeamMember[] {
    return this.team.members(this.caseId);
  }

  get teamInvitations(): CaseTeamInvitation[] {
    return this.team.invitations(this.caseId);
  }

  get teamMemberCount(): string {
    return String(this.teamMembers.length).padStart(2, '0');
  }

  get teamActivities() {
    return this.team.activities(this.caseId);
  }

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

  confirmTeamChange(): void {
    const action = this.teamConfirmation;
    if (!action) return;
    if (action.kind === 'member') {
      const member = this.teamMembers.find((item) => item.id === action.id);
      if (!member || member.role === 'Responsable') return;
      this.team.removeMember(this.caseId, member);
      this.teamFeedback = `Se quitó el acceso de ${member.name}.`;
    } else {
      const invitation = this.teamInvitations.find((item) => item.id === action.id);
      if (!invitation) return;
      this.team.cancelInvitation(this.caseId, invitation);
      this.teamFeedback = `Se canceló la invitación para ${invitation.email}.`;
    }
    this.teamConfirmation = null;
  }

  prepareTeamInvitation(): void {
    const email = this.inviteEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return;
    this.team.invite(this.caseId, email);
    this.teamFeedback = `Invitación preparada para ${email}. En esta vista de muestra no se envía un correo real.`;
    this.inviteEmail = '';
    this.inviteSent = true;
  }

  clearTeamFeedback(): void {
    this.teamFeedback = '';
  }
}
