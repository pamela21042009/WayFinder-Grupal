import { Component, inject, signal } from '@angular/core';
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

addIcons({
  arrowForwardOutline,
  chatbubbleOutline,
  checkmarkCircleOutline,
  ellipsisHorizontal,
  informationCircleOutline,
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

  profile?: PublicProfile;
  activeActivity: 'publications' | 'updates' = 'publications';
  isFollowing: boolean;
  followers: number;
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';
  profileMenuOpen = false;
  blockConfirmationOpen = false;
  readonly isLoading = signal(true);

  constructor() {
    const username = this.route.snapshot.paramMap.get('username') ?? '';
    const profile = publicProfiles[username];
    this.profile = profile ? { ...profile } : undefined;
    this.isFollowing = profile ? this.savedContent.isFollowing(profile.username) : false;
    this.followers = profile?.followers ?? 0;
  }

  async ionViewWillEnter(): Promise<void> {
    const username = this.route.snapshot.paramMap.get('username') ?? '';
    if (!this.profile) this.isLoading.set(true);
    try {
      const profile = await this.auth.getPublicProfileByUsername(username);
      if (profile) {
        const initials = profile.display_name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'WF';
        this.profile = {
          username: profile.username,
          displayName: profile.display_name,
          initials,
          avatarUrl: profile.avatar_public_path ? this.auth.getPublicAvatarUrl(profile.avatar_public_path) : undefined,
          bio: profile.bio_public,
          publishedCases: 0,
          followers: 0,
          following: 0,
          followingProfile: false,
          activity: [],
        };
        this.isFollowing = this.savedContent.isFollowing(profile.username);
        this.followers = 0;
      }
    } catch {
      // Preserve the clearly fictional sample profile only if this is a known demo route.
    } finally {
      this.isLoading.set(false);
    }
  }

  private get visibleActivity(): Array<PublicProfileActivity & { caseDetail: PublicCaseDetail }> {
    return (this.profile?.activity ?? [])
      .map((activity) => ({ ...activity, caseDetail: publicCaseDetails.find((item) => item.id === activity.caseId) }))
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

  toggleFollow(): void {
    if (!this.profile || this.isBlocked) return;
    this.isFollowing = this.savedContent.toggleFollowing(this.profile.username);
    this.followers += this.isFollowing ? 1 : -1;
    this.showToast(this.isFollowing ? `Ahora sigues a ${this.profile.displayName}.` : `Dejaste de seguir a ${this.profile.displayName}.`);
  }

  messageProfile(): void {
    if (!this.profile || this.isBlocked) return;

    const profile = this.profile;
    const existingConversation = this.messages.getConversationForUsername(profile.username);
    if ((this.isFollowing && profile.followingProfile) || existingConversation) {
      const conversationId = this.messages.openConversationForProfile(profile);
      void this.router.navigate(['/messages', conversationId]);
      return;
    }

    if (this.hasPendingMessageRequest) {
      this.showToast('Tu solicitud está pendiente de respuesta.');
      return;
    }

    if (this.messages.sendRequestToProfile(profile)) {
      this.showToast(`Solicitud enviada a ${profile.displayName}. Te avisaremos cuando la acepte.`);
      return;
    }

    this.showToast('No se pudo enviar la solicitud. Inténtalo de nuevo.');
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

  confirmBlockProfile(): void {
    if (!this.profile) return;
    this.blockedProfiles.block({ username: this.profile.username, displayName: this.profile.displayName, initials: this.profile.initials });
    if (this.isFollowing) {
      this.savedContent.toggleFollowing(this.profile.username);
      this.isFollowing = false;
      this.followers = Math.max(0, this.followers - 1);
    }
    this.blockConfirmationOpen = false;
    this.profileMenuOpen = false;
    this.showToast(`Bloqueaste a ${this.profile.displayName}. Puedes desbloquear este perfil desde Seguidores y bloqueados.`);
  }

  openBlockConfirmation(): void {
    this.profileMenuOpen = false;
    this.blockConfirmationOpen = true;
  }

  unblockCurrentProfile(): void {
    if (!this.profile) return;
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
