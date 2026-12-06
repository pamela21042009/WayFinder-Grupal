import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './withdraw-information.page.html',
  imports: [IonContent, IonIcon, FormsModule, RouterLink, CaseworkPageHeaderComponent],
})
export class WithdrawInformationPage extends CaseworkPageState {
  withdrawalError = '';

  submitWithdrawalRequest(): void {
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

    this.actionSaved = true;
  }
}
