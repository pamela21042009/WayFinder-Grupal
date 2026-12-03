import { DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  briefcaseOutline,
  cameraOutline,
  chevronForwardOutline,
  personOutline,
  shareSocialOutline,
  settingsOutline,
  warningOutline,
} from 'ionicons/icons';
import { PublicCaseShareService, type ShareCaseResult } from '../../../core/services/public-case-share.service';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { publicProfiles } from '../data/public-profiles.mock';

addIcons({
  briefcaseOutline,
  cameraOutline,
  chevronForwardOutline,
  personOutline,
  shareSocialOutline,
  settingsOutline,
  warningOutline,
});

@Component({
  selector: 'app-account',
  templateUrl: './account.page.html',
  imports: [BottomNavigationComponent, BrandMarkComponent, DecimalPipe, IonContent, IonIcon, IonToast, RouterLink, ShareLinkDialogComponent],
})
export class AccountPage {
  private readonly shareService = inject(PublicCaseShareService);

  readonly profile = publicProfiles['maria-fernandez'];
  readonly publicCases: PublicCaseDetail[] = this.profile.activity
    .filter((activity) => activity.kind === 'case')
    .map((activity) => publicCaseDetails.find((item) => item.id === activity.caseId))
    .filter((item): item is PublicCaseDetail => item !== undefined);

  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';

  selectAction(): void {
    this.showToast('La edición del perfil aún no está disponible.');
  }

  async shareProfile(): Promise<void> {
    try {
      const result = await this.shareService.shareProfile(this.profile.username, this.profile.displayName);
      this.handleShareResult(result);
    } catch {
      this.showToast('No se pudo abrir las opciones para compartir. Inténtalo de nuevo.');
    }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  private handleShareResult(result: ShareCaseResult): void {
    if (result.outcome === 'copied') this.showToast('Enlace del perfil copiado.');
    if (result.outcome === 'manual') {
      this.shareLinkUrl = result.url;
      this.shareLinkOpen = true;
    }
    if (result.outcome === 'unavailable' || (result.outcome === 'shared' && !result.url)) {
      this.showToast('Para compartir el perfil desde la app, configura su dominio público.');
    }
  }
}
