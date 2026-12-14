import { Component, inject } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  bookmark,
  bookmarkOutline,
  calendarOutline,
  checkmarkOutline,
  chevronForwardOutline,
  closeOutline,
  informationCircleOutline,
  imageOutline,
  locationOutline,
  notifications,
  notificationsOffOutline,
  personOutline,
  searchOutline,
  trashOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import type { PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import type { PublicProfile } from '../../profile/data/public-profiles.mock';
import { SavedContentService } from '../../../core/services/saved-content.service';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SocialBackendService } from '../../../core/services/social-backend.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

addIcons({
  bookmark,
  bookmarkOutline,
  calendarOutline,
  checkmarkOutline,
  chevronForwardOutline,
  closeOutline,
  informationCircleOutline,
  imageOutline,
  locationOutline,
  notifications,
  notificationsOffOutline,
  personOutline,
  searchOutline,
  trashOutline,
});

type SavedTab = 'cases' | 'people';

@Component({
  selector: 'app-saved',
  templateUrl: './saved.page.html',
  imports: [BackButtonComponent, BottomNavigationComponent, BrandMarkComponent, IonContent, IonIcon, IonToast, RouterLink],
})
export class SavedPage {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly savedContent = inject(SavedContentService);
  private readonly publicCasesService = inject(PublicCasesService);
  private readonly social = inject(SocialBackendService);
  private readonly liveSync = inject(LiveDataSyncService);
  private liveSavedCases: PublicCaseDetail[] = [];
  private liveFollowedPeople: PublicProfile[] = [];
  currentTab: SavedTab = this.readInitialTab();
  toastOpen = false;
  toastMessage = '';
  private collectionRefreshTimer?: ReturnType<typeof setInterval>;
  private stopLiveWatch?: () => void;
  private collectionRefreshPending = false;
  private readonly brokenPhotoUrls = new Map<string, string>();

  async ionViewWillEnter(): Promise<void> {
    if (this.collectionRefreshTimer) clearInterval(this.collectionRefreshTimer);
    await this.refreshCollectionData(true);
    this.stopLiveWatch?.();
    this.stopLiveWatch = this.liveSync.watch(['saved', 'connections', 'feed', 'resume'], () => {
      void this.refreshCollectionData(false);
    });
    this.collectionRefreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) void this.refreshCollectionData(false);
    }, 30_000);
  }

  ionViewWillLeave(): void {
    if (this.collectionRefreshTimer) clearInterval(this.collectionRefreshTimer);
    this.collectionRefreshTimer = undefined;
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
  }

  private async refreshCollectionData(showError: boolean): Promise<void> {
    if (this.collectionRefreshPending) return;
    this.collectionRefreshPending = true;
    try {
      await this.savedContent.refreshCollections();
      const [savedCases, followingProfiles] = await Promise.all([
        this.publicCasesService.listPublishedByIds(this.savedContent.getSavedCaseIds()),
        this.social.listFollowedProfiles(),
      ]);
      this.liveSavedCases = savedCases as PublicCaseDetail[];
      this.liveFollowedPeople = followingProfiles.map((profile) => ({
        username: profile.username,
        displayName: profile.display_name,
        initials: String(profile.display_name).trim().split(/\s+/).slice(0, 2).map((part: string) => part[0] ?? '').join('').toUpperCase() || 'U',
        avatarUrl: this.social.getAvatarUrl(profile.avatar_public_path),
        bio: '', publishedCases: 0, followers: 0, following: 0, followingProfile: true, activity: [],
      }));
    }
    catch (error) {
      console.error('No se pudo cargar Guardados.', error);
      if (showError) this.showToast('No se pudo cargar tu contenido guardado. Revisa la conexión.');
    } finally {
      this.collectionRefreshPending = false;
    }
  }

  get savedCases(): PublicCaseDetail[] {
    const saved = new Set(this.savedContent.getSavedCaseIds());
    const all = new Map(this.liveSavedCases.map((item) => [item.id, item]));
    return [...saved].flatMap((id) => all.has(id) ? [all.get(id)!] : []);
  }

  get followedPeople(): PublicProfile[] {
    const followed = new Set(this.savedContent.getFollowedUsernames());
    const all = new Map(this.liveFollowedPeople.map((profile) => [profile.username, profile]));
    return [...followed].flatMap((username) => all.has(username) ? [all.get(username)!] : []);
  }

  private readInitialTab(): SavedTab {
    return this.router.url.includes('tab=people') ? 'people' : 'cases';
  }

  selectTab(tab: SavedTab): void {
    this.currentTab = tab;
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/home');
  }

  openCase(caseId: string): void {
    void this.router.navigate(['/cases', caseId]);
  }

  hasCasePhoto(item: PublicCaseDetail): boolean {
    const photoUrl = item.photos?.[0];
    return Boolean(photoUrl && this.brokenPhotoUrls.get(item.id) !== photoUrl);
  }

  onCasePhotoError(item: PublicCaseDetail): void {
    const photoUrl = item.photos?.[0];
    if (photoUrl) this.brokenPhotoUrls.set(item.id, photoUrl);
  }

  async removeCase(caseId: string): Promise<void> {
    try { await this.savedContent.toggleSavedCase(caseId); this.showToast('Caso quitado de Guardados.'); }
    catch { this.showToast('No se pudo quitar el caso de Guardados.'); }
  }

  async toggleNotifications(caseId: string): Promise<void> {
    try {
      const enabled = await this.savedContent.toggleCaseNotifications(caseId);
      this.showToast(enabled ? 'Avisos activados para este caso.' : 'Avisos desactivados para este caso.');
    } catch { this.showToast('No se pudieron actualizar los avisos de este caso.'); }
  }

  async toggleFollow(profile: PublicProfile): Promise<void> {
    try {
      const following = await this.savedContent.toggleFollowing(profile.username);
      this.showToast(following ? `Ahora sigues a ${profile.displayName}.` : `Dejaste de seguir a ${profile.displayName}.`);
    } catch { this.showToast('No se pudo actualizar el seguimiento.'); }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
