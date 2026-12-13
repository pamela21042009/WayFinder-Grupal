import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, ElementRef, OnInit, QueryList, ViewChildren, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  bookmarkOutline,
  calendarOutline,
  chatbubbleOutline,
  chevronBackOutline,
  chevronForwardOutline,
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
import { PublicCasesService } from '../../../core/services/public-cases.service';
import type { PublicCaseDetail } from '../data/case-detail.mock';

addIcons({
  bookmarkOutline,
  calendarOutline,
  chatbubbleOutline,
  chevronBackOutline,
  chevronForwardOutline,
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
  imports: [BackButtonComponent, BottomNavigationComponent, IonContent, IonIcon, IonToast, RouterLink, ShareLinkDialogComponent],
})
export class CaseDetailPage implements OnInit {
  readonly restrictions = inject(AccountRestrictionService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly publicCases = inject(PublicCasesService);
  caseDetail: PublicCaseDetail | undefined;
  caseLoading = true;
  caseLoadError = '';
  readonly photoIndex = signal(0);
  @ViewChildren('photoThumbnail') private photoThumbnails!: QueryList<ElementRef<HTMLButtonElement>>;
  liked = false;
  following = false;
  saved = false;
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';
  optionsOpen = false;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly location: Location,
    private readonly router: Router,
    private readonly shareService: PublicCaseShareService,
    private readonly savedContent: SavedContentService,
  ) {
  }

  async ngOnInit(): Promise<void> {
    const caseId = this.route.snapshot.paramMap.get('id');
    if (!caseId) {
      this.caseLoading = false;
      this.changeDetector.markForCheck();
      return;
    }
    try {
      const record = await this.publicCases.getPublished(caseId);
      if (!record) return;
      const publisher = record.publisher_display_name?.trim() || 'Usuario de WayFinder';
      const imagePaths = [...new Set([record.primary_image_path, ...(record.public_image_paths ?? [])].filter((path): path is string => Boolean(path)))];
      this.caseDetail = {
        id: record.case_id,
        personName: record.public_name_or_alias,
        age: record.is_minor_limited ? 0 : (record.age_years ?? 0),
        isMinorLimited: record.is_minor_limited,
        status: 'Publicación activa',
        country: record.country ?? '',
        city: record.city_or_general_area ?? 'Ubicación general no indicada',
        area: record.last_seen_area_general ?? 'zona general',
        disappearanceDate: record.last_seen_date_approx ?? '',
        reported: record.last_seen_date_approx ? new Date(`${record.last_seen_date_approx}T12:00:00`).toLocaleDateString('es-DO') : 'Fecha aproximada no indicada',
        lastSeenDescription: record.public_description ?? '',
        clothingDescription: record.is_minor_limited ? '' : (record.clothing_description_public ?? ''),
        publisher: publisher,
        publisherUsername: record.publisher_username ?? '',
        publisherInitials: publisher.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(),
        published: record.published_at ? new Date(record.published_at).toLocaleDateString('es-DO') : 'Publicado recientemente',
        photos: imagePaths.map((path) => this.publicCases.publicImageUrl(path)).filter((url): url is string => Boolean(url)),
        likes: 0,
        comments: 0,
      };
      this.saved = this.savedContent.isCaseSaved(this.caseDetail.id);
      this.following = this.caseDetail.publisherUsername ? this.savedContent.isFollowing(this.caseDetail.publisherUsername) : false;
    } catch (error) {
      this.caseLoadError = error instanceof Error ? error.message : 'No se pudo cargar el caso.';
    } finally {
      this.caseLoading = false;
      this.changeDetector.markForCheck();
    }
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

  formatCount(count: number, reacted = false): string {
    const total = count + (reacted ? 1 : 0);
    return total >= 1000 ? `${(total / 1000).toFixed(total % 1000 === 0 ? 0 : 1)}K` : `${total}`;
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

  toggleSaved(): void {
    if (!this.caseDetail) return;
    this.saved = this.savedContent.toggleSavedCase(this.caseDetail.id);
    this.showToast(this.saved ? 'Caso agregado a Guardados.' : 'Caso quitado de Guardados.');
  }

  toggleFollowing(): void {
    if (!this.caseDetail) return;
    this.following = this.savedContent.toggleFollowing(this.caseDetail.publisherUsername);
    this.showToast(this.following ? `Ahora sigues a ${this.caseDetail.publisher}.` : `Dejaste de seguir a ${this.caseDetail.publisher}.`);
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
