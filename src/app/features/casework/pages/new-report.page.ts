import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './new-report.page.html',
  imports: [IonContent, IonIcon, FormsModule, CaseworkPageHeaderComponent],
})
export class NewReportPage extends CaseworkPageState {
  get reportTargetAvailable(): boolean {
    return !!this.reportCase && !this.reportCase.isSample && /^[0-9a-f-]{36}$/i.test(this.reportCase.id);
  }

  get reportTargetUnavailableMessage(): string {
    if (!this.publicCaseId) return 'Abre “Tengo información” desde una publicación pública activa.';
    if (this.reportCase?.isSample) return 'Este caso de demostración no recibe aportes. Abre una publicación real y activa para enviar información.';
    return this.reportError || 'Esta publicación no está disponible para recibir información.';
  }

  requestReportSubmit(): void {
    if (!this.reportSubmitting) void this.submitReport();
  }
}
