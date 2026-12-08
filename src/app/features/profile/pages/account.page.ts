import { DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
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
import { AuthService } from '../../../core/services/auth.service';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import type { PublicCaseDetail } from '../../case-detail/data/case-detail.mock';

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
  private readonly auth = inject(AuthService);

  readonly publicCases: PublicCaseDetail[] = [];
  readonly isLoading = signal(true);
  readonly profileError = signal('');

  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';

  get profile() {
    const profile = this.auth.currentProfile();
    return {
      displayName: profile?.display_name ?? (this.isLoading() ? 'Cargando…' : 'Mi perfil'),
      username: profile?.username ?? '',
      initials: profile?.display_name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'WF',
      avatarUrl: profile?.avatar_public_path ? this.auth.getPublicAvatarUrl(profile.avatar_public_path) : undefined,
      bio: profile?.bio_public ?? '',
      publishedCases: 0,
      followers: 0,
      following: 0,
    };
  }

  async ionViewWillEnter(): Promise<void> {
    if (!this.auth.currentProfile()) this.isLoading.set(true);
    this.profileError.set('');
    try {
      await this.auth.getMyProfile();
    } catch {
      this.profileError.set('No se pudo cargar tu perfil. Intenta recargar la pantalla.');
    } finally {
      this.isLoading.set(false);
    }
  }

  selectAction(): void {
    this.showToast('La edición del perfil aún no está disponible.');
  }

  async shareProfile(): Promise<void> {
    if (!this.profile.username) {
      this.showToast('Tu perfil todavía no está disponible para compartir.');
      return;
    }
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
