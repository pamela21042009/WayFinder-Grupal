import { Component, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { environment } from '../../../../environments/environment';
import { TurnstileWidgetComponent } from '../../../shared/components/turnstile-widget/turnstile-widget.component';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './protection-request.page.html',
  imports: [IonContent, IonIcon, FormsModule, RouterLink, CaseworkPageHeaderComponent, TurnstileWidgetComponent],
})
export class ProtectionRequestPage extends CaseworkPageState {
  @ViewChild(TurnstileWidgetComponent) private turnstileWidget?: TurnstileWidgetComponent;
  protectionEmail = '';
  protectionRequestError = '';
  protectionTrackingToken = '';
  protectionStatus = '';
  protectionSubmitting = false;
  readonly protectionTurnstileKey = environment.turnstileSiteKey;

  async submitProtectionRequest(): Promise<void> {
    this.protectionRequestError = '';
    this.actionSaved = false;

    if (!this.protectionType) {
      this.protectionRequestError = 'Selecciona el tipo de revisión que necesitas.';
      return;
    }
    if (this.protectionDetails.trim().length < 15) {
      this.protectionRequestError = 'Describe la situación con al menos 15 caracteres.';
      return;
    }
    if (this.protectionDetails.trim().length > 1000) {
      this.protectionRequestError = 'La descripción no puede superar los 1000 caracteres.';
      return;
    }
    if (this.protectionEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.protectionEmail.trim())) {
      this.protectionRequestError = 'Escribe un correo válido o deja el campo vacío.';
      return;
    }

    if (!this.turnstileToken) { this.protectionRequestError = 'Completa la verificación anti-bots.'; return; }
    const uuid = /^[0-9a-f-]{36}$/i;
    const caseId = this.protectionTargetType === 'case' && uuid.test(this.protectionTargetId) ? this.protectionTargetId : undefined;
    if (!caseId) { this.protectionRequestError = 'Abre esta solicitud desde una publicación de caso para que el sistema pueda localizarla.'; return; }
    this.protectionSubmitting = true;
    try {
      const result = await this.caseworkBackend.createVisitorProtectionRequest({
        caseId, type: /retiro|quitar|remover/i.test(this.protectionType) ? 'withdrawal' : 'privacy',
        details: `${this.protectionType}: ${this.protectionDetails.trim()}`,
        email: this.protectionEmail.trim() || undefined, turnstileToken: this.turnstileToken,
      });
      this.protectionTrackingToken = result.trackingToken;
      this.actionSaved = true;
    } catch (error) { this.protectionRequestError = error instanceof Error ? error.message : 'No se pudo enviar la solicitud.'; }
    finally {
      this.turnstileWidget?.reset();
      this.protectionSubmitting = false;
    }
  }

  async checkProtectionStatus(): Promise<void> {
    try { this.protectionStatus = (await this.caseworkBackend.getVisitorRequestStatus(this.protectionTrackingToken)).status; }
    catch (error) { this.protectionRequestError = error instanceof Error ? error.message : 'No se pudo consultar el estado.'; }
  }
}
