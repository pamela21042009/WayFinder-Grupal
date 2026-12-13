import { Component, OnDestroy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowBackOutline,
  arrowForwardOutline,
  briefcaseOutline,
  calendarClearOutline,
  checkmarkCircle,
  eyeOutline,
  homeOutline,
  imageOutline,
  informationCircleOutline,
  locationOutline,
  notificationsOutline,
  shareSocialOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import { CaseRegistrationDraftService } from '../data/case-registration-draft.service';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({
  arrowBackOutline,
  arrowForwardOutline,
  briefcaseOutline,
  calendarClearOutline,
  checkmarkCircle,
  eyeOutline,
  homeOutline,
  imageOutline,
  informationCircleOutline,
  locationOutline,
  notificationsOutline,
  shareSocialOutline,
  shieldCheckmarkOutline,
});

@Component({
  selector: 'app-case-created',
  templateUrl: './case-created.page.html',
  imports: [BrandMarkComponent, IonContent, IonIcon, IonToast, RouterLink],
})
export class CaseCreatedPage implements OnDestroy {
  private readonly draftService = inject(CaseRegistrationDraftService);
  readonly draft = this.draftService.takeDraft();
  readonly caseId = (history.state as { caseId?: string }).caseId ?? '';
  toastOpen = false;
  toastMessage = '';

  get formattedDate(): string {
    if (!this.draft?.disappearanceDate) return '';
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(`${this.draft.disappearanceDate}T12:00:00`));
  }

  showUnavailable(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  ngOnDestroy(): void {
    for (const photo of this.draft?.photos ?? []) URL.revokeObjectURL(photo);
  }
}
