import { DatePipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, IonIcon, IonSpinner, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline, closeOutline, mailOutline, refreshOutline, shieldCheckmarkOutline, timeOutline } from 'ionicons/icons';

import { CaseworkBackendService, type IncomingCaseInvitation } from '../../../core/services/casework-backend.service';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({ checkmarkCircleOutline, closeOutline, mailOutline, refreshOutline, shieldCheckmarkOutline, timeOutline });

@Component({
  selector: 'app-received-invitations',
  templateUrl: './received-invitations.page.html',
  imports: [DatePipe, BackButtonComponent, BrandMarkComponent, IonContent, IonIcon, IonSpinner, IonToast],
})
export class ReceivedInvitationsPage {
  private readonly backend = inject(CaseworkBackendService);
  private readonly router = inject(Router);

  invitations: IncomingCaseInvitation[] = [];
  accountEmail = '';
  loading = true;
  loadError = '';
  busyInvitationId = '';
  toastOpen = false;
  toastMessage = '';
  private loadAttempt = 0;

  async ionViewWillEnter(): Promise<void> {
    await this.loadInvitations();
  }

  async loadInvitations(): Promise<void> {
    const attempt = ++this.loadAttempt;
    this.loading = true;
    this.loadError = '';
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        this.backend.listIncomingInvitations(),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('La carga está tardando demasiado. Revisa tu conexión e inténtalo de nuevo.')), 10_000);
        }),
      ]);
      if (attempt !== this.loadAttempt) return;
      this.invitations = result.invitations;
      this.accountEmail = result.accountEmail;
    } catch (error) {
      if (attempt !== this.loadAttempt) return;
      this.loadError = error instanceof Error ? error.message : 'No se pudieron cargar las invitaciones.';
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (attempt === this.loadAttempt) this.loading = false;
    }
  }

  isExpired(invitation: IncomingCaseInvitation): boolean {
    return new Date(invitation.expires_at).getTime() <= Date.now();
  }

  async respond(invitation: IncomingCaseInvitation, accept: boolean): Promise<void> {
    if (this.busyInvitationId) return;
    this.busyInvitationId = invitation.invitation_id;
    try {
      const caseId = await this.backend.respondToIncomingInvitation(invitation.invitation_id, accept);
      this.invitations = this.invitations.filter((item) => item.invitation_id !== invitation.invitation_id);
      this.toastMessage = accept ? 'Invitación aceptada. Ya tienes acceso al expediente.' : 'Invitación rechazada.';
      this.toastOpen = true;
      if (accept) await this.router.navigate(['/my-cases', caseId]);
    } catch (error) {
      this.toastMessage = error instanceof Error ? error.message : 'No se pudo responder a la invitación.';
      this.toastOpen = true;
      await this.loadInvitations();
    } finally {
      this.busyInvitationId = '';
    }
  }
}
