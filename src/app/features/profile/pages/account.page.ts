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
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SocialBackendService } from '../../../core/services/social-backend.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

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
  private readonly casesService = inject(PublicCasesService);
  private readonly social = inject(SocialBackendService);
  private readonly liveSync = inject(LiveDataSyncService);

  publicCases: PublicCaseDetail[] = [];
  readonly isLoading = signal(true);
  readonly profileError = signal('');
  readonly socialCounts = signal({ followers: 0, following: 0 });

  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';
  private socialPollTimer?: ReturnType<typeof setInterval>;
  private socialPollInFlight = false;
  private stopLiveWatch?: () => void;

  get profile() {
    const profile = this.auth.currentProfile();
    return {
      displayName: profile?.display_name ?? (this.isLoading() ? 'Cargando…' : 'Mi perfil'),
      username: profile?.username ?? '',
      initials: profile?.display_name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'WF',
      avatarUrl: profile?.avatar_public_path ? this.auth.getPublicAvatarUrl(profile.avatar_public_path) : undefined,
      bio: profile?.bio_public ?? '',
      publishedCases: this.publicCases.length,
      followers: this.socialCounts().followers,
      following: this.socialCounts().following,
    };
  }

  async ionViewWillEnter(): Promise<void> {
    this.stopSocialPolling();
    if (!this.auth.currentProfile()) this.isLoading.set(true);
    this.profileError.set('');
    try {
      const profile = await this.auth.getMyProfile();
      const [casesResult, socialResult] = await Promise.allSettled([
        this.casesService.listPublishedByUsername(profile.username),
        this.social.getProfileSummary(profile.username),
      ]);

      if (casesResult.status === 'fulfilled') {
        this.publicCases = casesResult.value as PublicCaseDetail[];
      } else {
        throw casesResult.reason;
      }

      if (socialResult.status === 'fulfilled') {
        this.socialCounts.set({
          followers: Number(socialResult.value?.follower_count ?? 0),
          following: Number(socialResult.value?.following_count ?? 0),
        });
      } else {
        console.error('No se pudieron cargar los contadores sociales del perfil.', socialResult.reason);
        this.profileError.set('No se pudieron actualizar los contadores de seguidores.');
      }
    } catch {
      this.profileError.set('No se pudo cargar tu perfil. Intenta recargar la pantalla.');
    } finally {
      this.isLoading.set(false);
      this.startSocialPolling();
    }
  }

  ionViewWillLeave(): void {
    this.stopSocialPolling();
  }

  private startSocialPolling(): void {
    const username = this.auth.currentProfile()?.username;
    if (!username) return;
    this.stopLiveWatch?.();
    this.stopLiveWatch = this.liveSync.watch(['connections', 'profile', 'feed', 'resume'], (event) => {
      if (event.topic === 'connections' || event.topic === 'resume') void this.refreshSocialCounts(username);
      if (event.topic === 'profile' || event.topic === 'resume') {
        void this.auth.getMyProfile().catch(() => undefined);
      }
      if (event.topic === 'feed' || event.topic === 'resume') {
        void this.casesService.listPublishedByUsername(username).then((cases) => { this.publicCases = cases as PublicCaseDetail[]; }).catch(() => undefined);
      }
    });
    this.socialPollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) {
        void this.refreshSocialCounts(username);
      }
    }, 30_000);
  }

  private stopSocialPolling(): void {
    if (this.socialPollTimer) clearInterval(this.socialPollTimer);
    this.socialPollTimer = undefined;
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
  }

  private async refreshSocialCounts(username: string): Promise<void> {
    if (this.socialPollInFlight) return;
    this.socialPollInFlight = true;
    try {
      const summary = await this.social.getProfileSummary(username);
      if (!summary) return;
      this.socialCounts.set({
        followers: Number(summary.follower_count),
        following: Number(summary.following_count),
      });
    } catch {
      // Mantiene la última cifra visible si hay una interrupción momentánea de red.
    } finally {
      this.socialPollInFlight = false;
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
