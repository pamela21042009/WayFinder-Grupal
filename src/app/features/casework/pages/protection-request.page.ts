import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './protection-request.page.html',
  imports: [IonContent, IonIcon, FormsModule, RouterLink, CaseworkPageHeaderComponent],
})
export class ProtectionRequestPage extends CaseworkPageState {
  protectionEmail = '';
  protectionRequestError = '';

  submitProtectionRequest(): void {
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

    this.actionSaved = true;
  }
}
