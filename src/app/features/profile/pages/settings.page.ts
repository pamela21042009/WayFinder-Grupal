import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  albumsOutline,
  chevronForwardOutline,
  documentTextOutline,
  downloadOutline,
  globeOutline,
  helpCircleOutline,
  informationCircleOutline,
  lockClosedOutline,
  logOutOutline,
  mailOutline,
  moonOutline,
  notificationsOutline,
  peopleOutline,
  personOutline,
  phonePortraitOutline,
  serverOutline,
  shieldCheckmarkOutline,
  starOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AppThemeService } from '../../../core/services/app-theme.service';
import { AuthService } from '../../../core/services/auth.service';

addIcons({
  albumsOutline,
  chevronForwardOutline,
  documentTextOutline,
  downloadOutline,
  globeOutline,
  helpCircleOutline,
  informationCircleOutline,
  lockClosedOutline,
  logOutOutline,
  mailOutline,
  moonOutline,
  notificationsOutline,
  peopleOutline,
  personOutline,
  phonePortraitOutline,
  serverOutline,
  shieldCheckmarkOutline,
  starOutline,
});

type SettingsAction =
  | 'privacy'
  | 'verification'
  | 'language'
  | 'data-usage'
  | 'storage'
  | 'devices'
  | 'about'
  | 'terms'
  | 'privacy-policy'
  | 'sign-out';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, IonContent, IonIcon, IonToast, RouterLink],
})
export class SettingsPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  constructor(readonly theme: AppThemeService) {}

  toastOpen = false;
  toastMessage = '';

  async selectAction(action: SettingsAction): Promise<void> {
    if (action === 'sign-out') {
      try {
        await this.auth.signOut();
        await this.router.navigateByUrl('/auth/login', { replaceUrl: true });
      } catch (error) {
        this.toastMessage = this.auth.toUserMessage(error, 'signin');
        this.toastOpen = true;
      }
      return;
    }

    const messages: Record<SettingsAction, string> = {
      privacy: 'Las opciones de privacidad y seguridad aún no están disponibles.',
      verification: 'La verificación de cuenta aún no está disponible.',
      language: 'El cambio de idioma aún no está disponible.',
      'data-usage': 'Las opciones de uso de datos aún no están disponibles.',
      storage: 'La administración del almacenamiento aún no está disponible.',
      devices: 'La administración de dispositivos aún no está disponible.',
      about: 'La información de WayFinder aún no está disponible.',
      terms: 'Los términos y condiciones aún no están disponibles.',
      'privacy-policy': 'La política de privacidad aún no está disponible.',
      'sign-out': '',
    };
    this.toastMessage = messages[action];
    this.toastOpen = true;
  }

  toggleDarkMode(): void {
    this.theme.toggleDarkMode();
  }
}
