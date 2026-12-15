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
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { PublicCaseShareService } from '../../../core/services/public-case-share.service';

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
  imports: [BrandMarkComponent, IonContent, IonIcon, IonToast, RouterLink, ShareLinkDialogComponent],
})
export class CaseCreatedPage implements OnDestroy {
  private readonly draftService = inject(CaseRegistrationDraftService);
  private readonly shareService = inject(PublicCaseShareService);
  readonly draft = this.draftService.takeDraft();
  readonly caseId = (history.state as { caseId?: string }).caseId ?? '';
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';

  get formattedDate(): string {
    if (!this.draft?.disappearanceDate) return '';
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(`${this.draft.disappearanceDate}T12:00:00`));
  }

  showUnavailable(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  async shareCase(): Promise<void> {
    if (!this.draft?.caseId || !this.draft.isPublished) return;
    try {
      const result = await this.shareService.shareCase(
        this.draft.caseId,
        this.draft.isMinorCase ? 'Persona menor de edad' : this.draft.fullName,
        this.draft.city,
      );
      if (result.outcome === 'copied') this.showUnavailable('Enlace del caso copiado.');
      else if (result.outcome === 'manual') {
        this.shareLinkUrl = result.url;
        this.shareLinkOpen = true;
      } else if (result.outcome === 'unavailable' || !result.url) {
        this.showUnavailable('No se pudo crear un enlace para compartir este caso.');
      }
    } catch {
      this.showUnavailable('No se pudo abrir las opciones para compartir. Inténtalo de nuevo.');
    }
  }

  ngOnDestroy(): void {
    for (const photo of this.draft?.photos ?? []) URL.revokeObjectURL(photo);
  }
}
