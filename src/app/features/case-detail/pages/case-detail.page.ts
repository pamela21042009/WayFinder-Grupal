import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, QueryList, ViewChildren, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonModal, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  bookmarkOutline,
  calendarOutline,
  chatbubbleOutline,
  chevronBackOutline,
  chevronForwardOutline,
  closeOutline,
  flagOutline,
  heart,
  heartOutline,
  ellipsisVertical,
  informationCircleOutline,
  imagesOutline,
  locationOutline,
  personOutline,
  refreshOutline,
  shareSocialOutline,
  shieldCheckmarkOutline,
  shirtOutline,
  warningOutline,
} from 'ionicons/icons';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { PublicCaseShareService, type ShareCaseResult } from '../../../core/services/public-case-share.service';
import { SavedContentService } from '../../../core/services/saved-content.service';
import { AccountRestrictionService } from '../../../core/services/account-restriction.service';
import { publicCaseDetails, type PublicCaseDetail } from '../data/case-detail.mock';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SocialBackendService } from '../../../core/services/social-backend.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

addIcons({
  bookmarkOutline,
  calendarOutline,
  chatbubbleOutline,
  chevronBackOutline,
  chevronForwardOutline,
  closeOutline,
  flagOutline,
  ellipsisVertical,
  heart,
  heartOutline,
  informationCircleOutline,
  imagesOutline,
  locationOutline,
  personOutline,
  refreshOutline,
  shareSocialOutline,
  shieldCheckmarkOutline,
  shirtOutline,
  warningOutline,
});

@Component({
  selector: 'app-case-detail',
  templateUrl: './case-detail.page.html',
  imports: [BackButtonComponent, BottomNavigationComponent, IonContent, IonIcon, IonModal, IonToast, RouterLink, ShareLinkDialogComponent],
})
export class CaseDetailPage {
  readonly restrictions = inject(AccountRestrictionService);
  caseDetail: PublicCaseDetail | undefined;
  caseLoading = false;
  readonly photoIndex = signal(0);
  @ViewChildren('photoThumbnail') private photoThumbnails!: QueryList<ElementRef<HTMLButtonElement>>;
  liked = false;
  reactionPending = false;
  savedPending = false;
  followingPending = false;
  following = false;
  saved = false;
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';
  optionsOpen = false;
  imagePreviewUrl = '';
  imagePreviewAlt = '';
  private socialRefreshTimer?: ReturnType<typeof setInterval>;
  private readonly liveSync = inject(LiveDataSyncService);
  private stopLiveWatch?: () => void;
  private socialRefreshPending = false;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly location: Location,
    private readonly router: Router,
    private readonly shareService: PublicCaseShareService,
    private readonly savedContent: SavedContentService,
    private readonly publicCases: PublicCasesService,
    private readonly social: SocialBackendService,
    private readonly changeDetector: ChangeDetectorRef,
  ) {
    if ((history.state as { caseUpdatePublished?: boolean }).caseUpdatePublished) {
      queueMicrotask(() => this.showToast('La actualización se publicó.'));
    }
    const caseId = this.route.snapshot.paramMap.get('id');
    this.caseDetail = publicCaseDetails.find((item) => item.id === caseId);
    if (!this.caseDetail && caseId) void this.loadPublishedCase(caseId);
    this.saved = this.caseDetail ? this.savedContent.isCaseSaved(this.caseDetail.id) : false;
    this.following = this.caseDetail ? this.savedContent.isFollowing(this.caseDetail.publisherUsername) : false;
    if (this.caseDetail) void this.refreshSocialState(this.caseDetail);
  }

  ionViewDidEnter(): void {
    if (this.socialRefreshTimer) clearInterval(this.socialRefreshTimer);
    if (this.caseDetail && !this.caseDetail.isSample) void this.refreshSocialState(this.caseDetail);
    this.stopLiveWatch?.();
    this.stopLiveWatch = this.liveSync.watch(['feed', 'comments', 'social', 'connections', 'saved', 'resume'], (event) => {
      if (event.topic === 'resume') {
        if (this.caseDetail && !this.caseDetail.isSample) void this.refreshSocialState(this.caseDetail);
        return;
      }
      if (event.topic === 'feed' && (!event.caseId || event.caseId === this.caseDetail?.id)) {
        if (this.caseDetail) void this.loadPublishedCase(this.caseDetail.id);
        return;
      }
      if (this.caseDetail && !this.caseDetail.isSample && (!event.caseId || event.caseId === this.caseDetail.id)) {
        void this.refreshSocialState(this.caseDetail);
      }
    });
    this.socialRefreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) {
        if (this.caseDetail && !this.caseDetail.isSample) void this.refreshSocialSummary(this.caseDetail);
      }
    }, 30_000);
  }

  ionViewWillLeave(): void {
    if (this.socialRefreshTimer) clearInterval(this.socialRefreshTimer);
    this.socialRefreshTimer = undefined;
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
  }

  private async refreshSocialSummary(item: PublicCaseDetail): Promise<void> {
    if (this.socialRefreshPending || this.reactionPending || this.savedPending || this.followingPending) return;
    this.socialRefreshPending = true;
    try {
      const summary = await this.social.getCaseSummary(item.id);
      if (summary) {
        this.liked = summary.is_liked;
        item.likes = summary.like_count;
        item.comments = summary.comment_count;
      }
      this.changeDetector.markForCheck();
    } catch {
      // Preserve current values during brief network interruptions.
    } finally {
      this.socialRefreshPending = false;
    }
  }

  private async loadPublishedCase(caseId: string): Promise<void> {
    this.caseLoading = true;
    this.changeDetector.markForCheck();
    try {
      this.caseDetail = await this.publicCases.getPublishedCase(caseId) as PublicCaseDetail | null ?? undefined;
      this.saved = this.caseDetail ? this.savedContent.isCaseSaved(this.caseDetail.id) : false;
      this.following = this.caseDetail ? this.savedContent.isFollowing(this.caseDetail.publisherUsername) : false;
      if (this.caseDetail) {
        await Promise.all([this.refreshSocialState(this.caseDetail), this.refreshLatestUpdate(this.caseDetail)]);
      }
    } catch (error) {
      console.error('No se pudo cargar el detalle del caso.', error);
    } finally {
      this.caseLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  private async refreshLatestUpdate(item: PublicCaseDetail): Promise<void> {
    if (item.isSample) return;
    try {
      const update = await this.social.getLatestPublicCaseUpdate(item.id);
      item.update = update?.body_public;
      item.updatePublishedAt = update?.published_at;
      const signedUrls = await this.publicCases.getSignedPublicImageUrls(update?.attachment_paths ?? []);
      item.updatePhotos = (update?.attachment_paths ?? []).flatMap((path) => {
        const url = signedUrls.get(path);
        return url ? [url] : [];
      });
      this.changeDetector.markForCheck();
    } catch {
      // Una falla al cargar actualizaciones no debe ocultar el detalle público del caso.
    }
  }

  formatUpdateDate(value?: string): string {
    if (!value) return 'Reciente';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Reciente';
    const age = Date.now() - date.getTime();
    if (age < 60 * 60 * 1000) return 'Hace unos minutos';
    if (age < 24 * 60 * 60 * 1000) return 'Hoy';
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short' }).format(date);
  }

  private async refreshSocialState(item: PublicCaseDetail): Promise<void> {
    if (item.isSample) return;
    try {
      const [, summary] = await Promise.all([
        this.savedContent.refreshFollow(item.publisherUsername),
        this.social.getCaseSummary(item.id),
      ]);
      if (summary) this.savedContent.syncCaseSummary(item.id, summary);
      this.saved = this.savedContent.isCaseSaved(item.id);
      this.following = this.savedContent.isFollowing(item.publisherUsername);
      if (summary) {
        this.liked = summary.is_liked;
        item.likes = summary.like_count;
        item.comments = summary.comment_count;
      }
    } catch (error) { console.warn('No se pudo cargar el estado social del caso.', error); }
    finally { this.changeDetector.markForCheck(); }
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/home');
  }

  get currentPhoto(): string | undefined {
    return this.caseDetail?.photos[this.photoIndex()];
  }

  onPublisherAvatarError(item: PublicCaseDetail): void {
    item.publisherAvatar = undefined;
    this.changeDetector.markForCheck();
  }

  formatCount(count: number): string {
    return count >= 1000 ? `${(count / 1000).toFixed(count % 1000 === 0 ? 0 : 1)}K` : `${count}`;
  }

  changePhoto(direction: -1 | 1): void {
    const photoCount = this.caseDetail?.photos.length ?? 0;
    if (photoCount > 1) this.selectPhoto((this.photoIndex() + direction + photoCount) % photoCount);
  }

  selectPhoto(index: number): void {
    const photoCount = this.caseDetail?.photos.length ?? 0;
    if (index < 0 || index >= photoCount) return;

    this.photoIndex.set(index);
    if (typeof window !== 'undefined') {
      requestAnimationFrame(() => {
        this.photoThumbnails?.get(index)?.nativeElement.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center',
        });
      });
    }
  }

  openPhoto(index = this.photoIndex()): void {
    this.selectPhoto(index);
    const photo = this.currentPhoto;
    if (!photo || !this.caseDetail) return;
    this.imagePreviewUrl = photo;
    this.imagePreviewAlt = `Fotografía pública ${index + 1} de ${this.caseDetail.personName}`;
  }

  openUpdatePhoto(url: string, index: number): void {
    this.imagePreviewUrl = url;
    this.imagePreviewAlt = `Foto ${index + 1} de la actualización del caso`;
  }

  closeImagePreview(): void {
    this.imagePreviewUrl = '';
    this.imagePreviewAlt = '';
  }

  async toggleSaved(): Promise<void> {
    if (!this.caseDetail || this.savedPending) return;
    const item = this.caseDetail;
    const previous = this.saved;
    const next = !previous;
    this.savedPending = true;
    this.saved = next;
    this.changeDetector.markForCheck();
    try {
      if (item.isSample) {
        this.showToast(next ? 'Caso agregado a Guardados.' : 'Caso quitado de Guardados.');
        return;
      }
      this.saved = await this.savedContent.setSavedCase(item.id, next);
      this.showToast(this.saved ? 'Caso agregado a Guardados.' : 'Caso quitado de Guardados.');
    } catch {
      this.saved = previous;
      this.showToast('No se pudo actualizar Guardados. Inténtalo de nuevo.');
    } finally { this.savedPending = false; this.changeDetector.markForCheck(); }
  }

  async toggleFollowing(): Promise<void> {
    if (!this.caseDetail || this.followingPending) return;
    const item = this.caseDetail;
    const previous = this.following;
    const next = !previous;
    this.followingPending = true;
    this.following = next;
    this.changeDetector.markForCheck();
    try {
      if (!item.isSample) this.following = await this.savedContent.setFollowing(item.publisherUsername, next);
      this.showToast(this.following ? `Ahora sigues a ${item.publisher}.` : `Dejaste de seguir a ${item.publisher}.`);
    } catch {
      this.following = previous;
      this.showToast('No se pudo actualizar el seguimiento. Inténtalo de nuevo.');
    } finally { this.followingPending = false; this.changeDetector.markForCheck(); }
  }

  async toggleReaction(): Promise<void> {
    if (!this.caseDetail || !this.restrictions.canUse('like') || this.reactionPending) return;
    const nextLiked = !this.liked;
    const previousLiked = this.liked;
    const previousLikes = this.caseDetail.likes;
    this.reactionPending = true;
    this.liked = nextLiked;
    this.caseDetail.likes = Math.max(0, previousLikes + (nextLiked ? 1 : -1));
    this.changeDetector.markForCheck();
    try {
      if (!this.caseDetail.isSample) {
        this.liked = await this.social.setCaseReaction(this.caseDetail.id, nextLiked);
        try {
          const summary = await this.social.getCaseSummary(this.caseDetail.id);
          if (summary) { this.caseDetail.likes = summary.like_count; this.caseDetail.comments = summary.comment_count; }
        } catch { /* Keep the confirmed reaction if refreshing totals fails. */ }
      }
    } catch {
      this.liked = previousLiked;
      this.caseDetail.likes = previousLikes;
      this.showToast('No se pudo actualizar el Me gusta. Inténtalo de nuevo.');
    }
    finally {
      this.reactionPending = false;
      this.changeDetector.markForCheck();
    }
  }

  requestPrivacyReview(): void {
    if (!this.caseDetail) return;
    this.optionsOpen = false;
    void this.router.navigate(['/protection/request'], {
      queryParams: { targetType: 'case', targetId: this.caseDetail.id },
    });
  }

  shareCaseFromMenu(): void {
    this.optionsOpen = false;
    void this.shareCase();
  }

  reportCase(): void {
    if (!this.caseDetail) return;
    this.optionsOpen = false;
    void this.router.navigate(['/reports/complaint/new'], {
      queryParams: { caseId: this.caseDetail.id },
    });
  }

  async shareCase(): Promise<void> {
    if (!this.caseDetail) return;
    try {
      const result = await this.shareService.shareCase(this.caseDetail.id, this.caseDetail.personName, this.caseDetail.city);
      this.handleShareResult(result);
    } catch {
      this.showToast('No se pudo abrir las opciones para compartir. Inténtalo de nuevo.');
    }
  }

  private handleShareResult(result: ShareCaseResult): void {
    if (result.outcome === 'copied') this.showToast('Enlace del caso copiado.');
    if (result.outcome === 'manual') {
      this.shareLinkUrl = result.url;
      this.shareLinkOpen = true;
    }
    if (result.outcome === 'unavailable' || (result.outcome === 'shared' && !result.url)) {
      this.showToast('Para compartir un enlace público, WayFinder necesita tener un dominio configurado.');
    }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
