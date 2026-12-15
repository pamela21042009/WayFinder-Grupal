import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonModal, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowForwardOutline,
  chatbubbleOutline,
  checkmarkCircleOutline,
  ellipsisHorizontal,
  informationCircleOutline,
  imageOutline,
  megaphoneOutline,
  personAddOutline,
  personOutline,
  refreshOutline,
  flagOutline,
  shareSocialOutline,
  shieldCheckmarkOutline,
  closeCircleOutline,
  warningOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { PublicCaseShareService, type ShareCaseResult } from '../../../core/services/public-case-share.service';
import { SavedContentService } from '../../../core/services/saved-content.service';
import { MessagesStore } from '../../messages/data/messages.store';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { publicProfiles, type PublicProfile, type PublicProfileActivity } from '../data/public-profiles.mock';
import { BlockedProfilesService } from '../../../core/services/blocked-profiles.service';
import { AuthService } from '../../../core/services/auth.service';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SocialBackendService, type PublicProfileUpdate } from '../../../core/services/social-backend.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

addIcons({
  arrowForwardOutline,
  chatbubbleOutline,
  checkmarkCircleOutline,
  ellipsisHorizontal,
  informationCircleOutline,
  imageOutline,
  megaphoneOutline,
  personAddOutline,
  personOutline,
  refreshOutline,
  flagOutline,
  shareSocialOutline,
  shieldCheckmarkOutline,
  closeCircleOutline,
  warningOutline,
});

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  imports: [BackButtonComponent, BottomNavigationComponent, DecimalPipe, IonContent, IonIcon, IonModal, IonToast, RouterLink, ShareLinkDialogComponent],
})
export class ProfilePage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly shareService = inject(PublicCaseShareService);
  private readonly savedContent = inject(SavedContentService);
  private readonly messages = inject(MessagesStore);
  private readonly blockedProfiles = inject(BlockedProfilesService);
  private readonly auth = inject(AuthService);
  private readonly publicCasesService = inject(PublicCasesService);
  private readonly socialBackend = inject(SocialBackendService);
  private readonly liveSync = inject(LiveDataSyncService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private liveCaseDetails: PublicCaseDetail[] = [];
  private readonly demoProfile?: PublicProfile;
  readonly isSampleProfile: boolean;

  profile?: PublicProfile;
  activeActivity: 'publications' | 'updates' = 'publications';
  readonly isFollowing = signal(false);
  readonly followers = signal(0);
  readonly followUpdating = signal(false);
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';
  profileMenuOpen = false;
  blockConfirmationOpen = false;
  readonly isLoading = signal(true);
  readonly failedPublicationImages = signal<ReadonlySet<string>>(new Set());
  private stopLiveWatch?: () => void;
  private liveFallbackTimer?: ReturnType<typeof setInterval>;
  private liveRefreshPending = false;

  constructor() {
    const username = this.route.snapshot.paramMap.get('username') ?? '';
    this.demoProfile = publicProfiles[username];
    this.isSampleProfile = this.route.snapshot.queryParamMap.get('demo') === '1' && Boolean(this.demoProfile);
    this.profile = this.isSampleProfile && this.demoProfile ? { ...this.demoProfile } : undefined;
    this.isFollowing.set(false);
    this.followers.set(this.isSampleProfile && this.demoProfile ? this.demoProfile.followers : 0);
    if (this.isSampleProfile) this.isLoading.set(false);
  }

  async ionViewWillEnter(): Promise<void> {
    if (this.isSampleProfile) return;
    try { await this.messages.load(); } catch { /* Mensajes muestran su propio error en su pantalla. */ }
    const username = this.route.snapshot.paramMap.get('username') ?? '';
    this.isLoading.set(true);
    try {
      const profile = await this.auth.getPublicProfileByUsername(username);
      if (profile) {
        const initials = profile.display_name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'WF';
        this.liveCaseDetails = await this.publicCasesService.listPublishedByUsername(profile.username) as PublicCaseDetail[];
        this.failedPublicationImages.set(new Set());
        this.profile = {
          username: profile.username,
          displayName: profile.display_name,
          initials,
          avatarUrl: profile.avatar_public_path ? this.auth.getPublicAvatarUrl(profile.avatar_public_path) : undefined,
          bio: profile.bio_public,
          publishedCases: this.liveCaseDetails.length,
          followers: 0,
          following: 0,
          followingProfile: false,
          activity: [],
        };
        const [summary, updates] = await Promise.all([
          this.socialBackend.getProfileSummary(profile.username),
          this.socialBackend.getPublishedUpdatesByAuthor(profile.user_id).catch(() => []),
        ]);
        this.profile.activity = this.buildProfileActivity(this.liveCaseDetails, updates);
        this.isFollowing.set(summary?.viewer_follows ?? false);
        this.profile.followingProfile = summary?.viewer_followed_by ?? false;
        this.followers.set(summary?.follower_count ?? 0);
        if (summary) this.profile.following = summary.following_count;
        const blockedProfiles = await this.socialBackend.getBlockedProfiles();
        const blocked = blockedProfiles.find((item) => item.username === profile.username);
        if (blocked) this.blockedProfiles.block({ username: blocked.username, displayName: blocked.display_name, initials });
      }
    } catch {
      this.profile = undefined;
    } finally {
      this.isLoading.set(false);
      this.startLiveUpdates(username);
    }
  }

  ionViewWillLeave(): void {
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
    if (this.liveFallbackTimer) clearInterval(this.liveFallbackTimer);
    this.liveFallbackTimer = undefined;
  }

  private startLiveUpdates(username: string): void {
    this.stopLiveWatch?.();
    this.stopLiveWatch = this.liveSync.watch(['connections', 'profile', 'feed', 'resume'], () => {
      void this.refreshLiveProfile(username);
    });
    if (this.liveFallbackTimer) clearInterval(this.liveFallbackTimer);
    this.liveFallbackTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) void this.refreshLiveProfile(username);
    }, 30_000);
  }

  private async refreshLiveProfile(username: string): Promise<void> {
    if (this.liveRefreshPending || this.isSampleProfile) return;
    this.liveRefreshPending = true;
    try {
      const [profile, cases, summary] = await Promise.all([
        this.auth.getPublicProfileByUsername(username),
        this.publicCasesService.listPublishedByUsername(username),
        this.socialBackend.getProfileSummary(username),
      ]);
      const updates = profile ? await this.socialBackend.getPublishedUpdatesByAuthor(profile.user_id).catch(() => []) : [];
      if (profile) {
        const initials = profile.display_name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'WF';
        this.profile = {
          ...(this.profile ?? { username, displayName: profile.display_name, initials, bio: '', publishedCases: 0, followers: 0, following: 0, followingProfile: false, activity: [] }),
          displayName: profile.display_name,
          initials,
          avatarUrl: profile.avatar_public_path ? this.auth.getPublicAvatarUrl(profile.avatar_public_path) : undefined,
          bio: profile.bio_public,
        };
      }
      this.liveCaseDetails = cases as PublicCaseDetail[];
      if (this.profile) {
        this.profile.publishedCases = this.liveCaseDetails.length;
        this.profile.activity = this.buildProfileActivity(this.liveCaseDetails, updates);
        this.profile.following = summary?.following_count ?? this.profile.following;
        this.profile.followingProfile = summary?.viewer_followed_by ?? false;
      }
      this.isFollowing.set(summary?.viewer_follows ?? false);
      this.followers.set(summary?.follower_count ?? 0);
      this.changeDetector.markForCheck();
    } catch {
      // Mantener la última información válida si una consulta falla temporalmente.
    } finally {
      this.liveRefreshPending = false;
    }
  }

  private buildProfileActivity(cases: PublicCaseDetail[], updates: PublicProfileUpdate[]): PublicProfileActivity[] {
    const caseActivity: PublicProfileActivity[] = cases.map((item) => ({
      id: `public-case-${item.id}`,
      kind: 'case',
      caseId: item.id,
      title: 'Publicó un caso',
      message: 'Consulta la publicación pública de este caso.',
      published: item.published,
    }));
    const updateActivity: PublicProfileActivity[] = updates.map((update) => ({
      id: update.id,
      kind: 'update',
      caseId: update.case_id,
      title: 'Actualización del caso',
      message: update.body_public,
      published: this.formatActivityDate(update.published_at),
    }));
    return [...updateActivity, ...caseActivity];
  }

  private formatActivityDate(value: string): string {
    const publishedAt = new Date(value);
    if (Number.isNaN(publishedAt.getTime())) return 'Reciente';
    const elapsed = Date.now() - publishedAt.getTime();
    if (elapsed < 60 * 60 * 1000) return 'Hace unos minutos';
    if (elapsed < 24 * 60 * 60 * 1000) return 'Hoy';
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short' }).format(publishedAt);
  }

  private get visibleActivity(): Array<PublicProfileActivity & { caseDetail: PublicCaseDetail }> {
    const availableCases = this.isSampleProfile ? publicCaseDetails : this.liveCaseDetails;
    return (this.profile?.activity ?? [])
      .map((activity) => ({ ...activity, caseDetail: availableCases.find((item) => item.id === activity.caseId) }))
      .filter((activity): activity is PublicProfileActivity & { caseDetail: PublicCaseDetail } => Boolean(activity.caseDetail));
  }

  get publicCases(): Array<PublicProfileActivity & { caseDetail: PublicCaseDetail }> {
    return this.visibleActivity.filter((activity) => activity.kind === 'case');
  }

  get publicUpdates(): Array<PublicProfileActivity & { caseDetail: PublicCaseDetail }> {
    return this.visibleActivity.filter((activity) => activity.kind === 'update');
  }

  get hasPendingMessageRequest(): boolean {
    return this.profile ? this.messages.hasPendingRequestTo(this.profile.username) : false;
  }

  get isBlocked(): boolean { return this.profile ? this.blockedProfiles.isBlocked(this.profile.username) : false; }

  selectActivity(tab: 'publications' | 'updates'): void {
    this.activeActivity = tab;
  }

  markPublicationImageFailed(caseId: string): void {
    const failed = new Set(this.failedPublicationImages());
    failed.add(caseId);
    this.failedPublicationImages.set(failed);
  }

  async toggleFollow(): Promise<void> {
    if (!this.profile || this.isBlocked || this.followUpdating()) return;
    const shouldFollow = !this.isFollowing();
    const previousCount = this.followers();
    this.followUpdating.set(true);
    this.isFollowing.set(shouldFollow);
    this.followers.set(Math.max(0, previousCount + (shouldFollow ? 1 : -1)));
    try {
      this.isFollowing.set(await this.savedContent.setFollowing(this.profile.username, shouldFollow));
      try {
        const summary = await this.socialBackend.getProfileSummary(this.profile.username);
        if (summary) {
          this.followers.set(Number(summary.follower_count));
          this.profile.followingProfile = summary.viewer_followed_by;
        }
      } catch { /* Conserva el estado confirmado por la operación de seguimiento. */ }
      this.showToast(shouldFollow ? `Ahora sigues a ${this.profile.displayName}.` : `Dejaste de seguir a ${this.profile.displayName}.`);
    } catch {
      this.isFollowing.set(!shouldFollow);
      this.followers.set(previousCount);
      this.showToast('No se pudo actualizar el seguimiento. Inténtalo de nuevo.');
    } finally {
      this.followUpdating.set(false);
    }
  }

  async messageProfile(): Promise<void> {
    if (!this.profile || this.isBlocked) return;

    const profile = this.profile;
    const existingConversation = this.messages.getConversationForUsername(profile.username);
    if ((this.isFollowing() && profile.followingProfile) || existingConversation) {
      try {
        const { id } = await this.messages.openConversationForProfile(profile);
        void this.router.navigate(['/messages', id]);
      } catch { this.showToast('No se pudo abrir la conversación. Inténtalo de nuevo.'); }
      return;
    }

    if (this.hasPendingMessageRequest) {
      this.showToast('Tu solicitud está pendiente de respuesta.');
      return;
    }

    try {
      const result = await this.messages.openConversationForProfile(profile);
      if (result.active) {
        void this.router.navigate(['/messages', result.id]);
        return;
      }
      this.showToast(`Solicitud enviada a ${profile.displayName}. Te avisaremos cuando la acepte.`);
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : 'No se pudo enviar la solicitud. Inténtalo de nuevo.');
    }
  }

  reportProfile(): void {
    this.profileMenuOpen = false;
    if (!this.profile) return;
    void this.router.navigate(['/reports/complaint/new'], {
      queryParams: { targetType: 'profile', targetId: this.profile.username },
    });
  }

  requestPrivacyReview(): void {
    this.profileMenuOpen = false;
    if (!this.profile) return;
    void this.router.navigate(['/protection/request'], {
      queryParams: { targetType: 'profile', targetId: this.profile.username },
    });
  }

  async confirmBlockProfile(): Promise<void> {
    if (!this.profile) return;
    try { await this.socialBackend.blockProfile(this.profile.username, true); }
    catch { this.showToast('No se pudo bloquear este perfil. Inténtalo de nuevo.'); return; }
    this.blockedProfiles.block({ username: this.profile.username, displayName: this.profile.displayName, initials: this.profile.initials });
    if (this.isFollowing()) {
      await this.savedContent.setFollowing(this.profile.username, false);
      this.isFollowing.set(false);
      this.followers.update((count) => Math.max(0, count - 1));
    }
    this.blockConfirmationOpen = false;
    this.profileMenuOpen = false;
    this.showToast(`Bloqueaste a ${this.profile.displayName}. Puedes desbloquear este perfil desde Seguidores y bloqueados.`);
  }


  openBlockConfirmation(): void {
    this.profileMenuOpen = false;
    this.blockConfirmationOpen = true;
  }

  async unblockCurrentProfile(): Promise<void> {
    if (!this.profile) return;
    try { await this.socialBackend.blockProfile(this.profile.username, false); }
    catch { this.showToast('No se pudo desbloquear este perfil.'); return; }
    this.blockedProfiles.unblock(this.profile.username);
    this.showToast(`Desbloqueaste a ${this.profile.displayName}.`);
  }

  toggleProfileMenu(): void {
    this.profileMenuOpen = !this.profileMenuOpen;
  }

  shareProfileFromMenu(): void {
    this.profileMenuOpen = false;
    void this.shareProfile();
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/home');
  }

  async shareProfile(): Promise<void> {
    if (!this.profile) return;
    try {
      this.handleShareResult(await this.shareService.shareProfile(this.profile.username, this.profile.displayName));
    } catch {
      this.showToast('No se pudo abrir las opciones para compartir. Inténtalo de nuevo.');
    }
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

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
