import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { environment } from '../../../../environments/environment';
import { TurnstileWidgetComponent } from '../../../shared/components/turnstile-widget/turnstile-widget.component';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './withdraw-information.page.html',
  imports: [IonContent, IonIcon, FormsModule, RouterLink, CaseworkPageHeaderComponent, TurnstileWidgetComponent],
})
export class WithdrawInformationPage extends CaseworkPageState {
  withdrawalError = '';
  withdrawalTrackingToken = '';
  withdrawalStatus = '';
  readonly withdrawalTurnstileKey = environment.turnstileSiteKey;

  async submitWithdrawalRequest(): Promise<void> {
    this.withdrawalError = '';
    this.actionSaved = false;

    if (!this.withdrawalLocation) {
      this.withdrawalError = 'Selecciona dónde aparece la información.';
      return;
    }
    if (this.withdrawalDetails.trim().length < 15) {
      this.withdrawalError = 'Describe la solicitud con al menos 15 caracteres.';
      return;
    }
    if (this.withdrawalDetails.trim().length > 1000) {
      this.withdrawalError = 'La descripción no puede superar los 1000 caracteres.';
      return;
    }
    if (this.withdrawalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.withdrawalEmail.trim())) {
      this.withdrawalError = 'Escribe un correo válido o deja el campo vacío.';
      return;
    }

    if (!this.turnstileToken) { this.withdrawalError = 'Completa la verificación anti-bots.'; return; }
    const target = this.withdrawalReference.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0];
    if (!target) { this.withdrawalError = 'Incluye el UUID del caso o reporte en el enlace o código para localizar la solicitud.'; return; }
    try {
      const isReport = this.withdrawalLocation === 'En un reporte privado';
      const result = await this.caseworkBackend.createVisitorProtectionRequest({
        ...(isReport ? { reportId: target } : { caseId: target }), type: 'withdrawal',
        details: `${this.withdrawalLocation}: ${this.withdrawalDetails.trim()}`,
        email: this.withdrawalEmail.trim() || undefined, turnstileToken: this.turnstileToken,
      });
      this.withdrawalTrackingToken = result.trackingToken;
      this.actionSaved = true;
    } catch (error) { this.withdrawalError = error instanceof Error ? error.message : 'No se pudo enviar la solicitud.'; }
  }

  async checkWithdrawalStatus(): Promise<void> {
    try { this.withdrawalStatus = (await this.caseworkBackend.getVisitorRequestStatus(this.withdrawalTrackingToken)).status; }
    catch (error) { this.withdrawalError = error instanceof Error ? error.message : 'No se pudo consultar el estado.'; }
  }
}
