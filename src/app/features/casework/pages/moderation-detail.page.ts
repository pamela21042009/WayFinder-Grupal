import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon } from '@ionic/angular';

import { DateTimePickerComponent } from '../../../shared/components/date-time-picker/date-time-picker.component';
import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './moderation-detail.page.html',
  imports: [IonContent, IonIcon, FormsModule, DateTimePickerComponent, CaseworkPageHeaderComponent],
})
export class ModerationDetailPage extends CaseworkPageState {
  override ngOnInit(): void {
    super.ngOnInit();
    void this.loadAssignment();
  }

  private async loadAssignment(): Promise<void> {
    if (!this.moderationAssignmentId) {
      this.actionError = 'Abre esta tarea desde la cola de moderación asignada a tu cuenta.';
      return;
    }
    try {
      const item = await this.caseworkBackend.listAssignedModerationItems();
      this.moderationTarget = item.find((row) => row.assignmentId === this.moderationAssignmentId) ?? null;
      if (!this.moderationTarget) this.actionError = 'La tarea no está asignada a tu cuenta o ya fue cerrada.';
      else if (this.moderationTarget.targetType === 'withdrawal_request') this.moderationNote = '';
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo cargar la tarea asignada.';
    }
  }
}
