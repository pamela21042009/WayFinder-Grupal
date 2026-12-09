import { Component, inject, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  arrowForward,
  bookmarkOutline,
  calendarOutline,
  flameOutline,
  globeOutline,
  locationOutline,
  megaphoneOutline,
  notificationsOutline,
  optionsOutline,
  peopleOutline,
  refreshOutline,
  searchOutline,
  shareSocialOutline,
  starOutline,
  trendingUpOutline,
} from 'ionicons/icons';
import {
  exploreCities,
  exploreDateRanges,
  exploreFilters,
  type ExploreCase,
  type ExploreFilter,
  type ExploreProfile,
  type ExploreUpdate,
} from '../data/explore.mock';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { PublicCaseShareService, type ShareCaseResult } from '../../../core/services/public-case-share.service';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { NotificationsStore } from '../../notifications/data/notifications.store';
import { AuthService } from '../../../core/services/auth.service';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SocialBackendService } from '../../../core/services/social-backend.service';

addIcons({
  alertCircleOutline,
  arrowForward,
  bookmarkOutline,
  calendarOutline,
  flameOutline,
  globeOutline,
  locationOutline,
  megaphoneOutline,
  notificationsOutline,
  optionsOutline,
  peopleOutline,
  refreshOutline,
  searchOutline,
  shareSocialOutline,
  starOutline,
  trendingUpOutline,
});

@Component({
  selector: 'app-explore',
  templateUrl: 'explore.page.html',
  imports: [BrandMarkComponent, BottomNavigationComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink, ShareLinkDialogComponent],
})
export class ExplorePage implements OnDestroy {
  private readonly shareService = inject(PublicCaseShareService);
  private readonly notificationsStore = inject(NotificationsStore);
  readonly authService = inject(AuthService);
  private readonly publicCases = inject(PublicCasesService);
  private readonly social = inject(SocialBackendService);
  readonly profile = this.authService.currentProfile;
  searchTerm = '';

  get unreadNotificationsCount(): number { return this.notificationsStore.unreadCount(); }
  activeFilter: ExploreFilter = 'all';
  showFilters = false;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private searchRequestId = 0;
  private hasLoadedContent = false;
  loadingContent = false;
  private readonly fallbackCities = exploreCities;
  selectedCity = 'Todas las ciudades';
  selectedCountry = 'Todos los países';
  selectedDate = 'Cualquier fecha';
  selectedStatus = 'Todos los estados';
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';

  readonly filters = exploreFilters;
  get cities(): string[] {
    return [...new Set([...this.fallbackCities, ...this.cases.map((item) => item.city).filter(Boolean)])];
  }
  get countries(): string[] {
    return ['Todos los países', ...new Set(this.cases.map((item) => item.country).filter(Boolean))];
  }
  readonly dateRanges = exploreDateRanges;
  get statuses(): string[] {
    return ['Todos los estados', ...new Set(this.cases.map((item) => item.status).filter(Boolean))];
  }
  cases: ExploreCase[] = [];
  updates: ExploreUpdate[] = [];
  profiles: ExploreProfile[] = [];
  private readonly unavailableAvatarUrls = new Set<string>();

  avatarAvailable(url: string | undefined): boolean {
    return Boolean(url && !this.unavailableAvatarUrls.has(url));
  }

  markAvatarUnavailable(url: string | undefined): void {
    if (url) this.unavailableAvatarUrls.add(url);
  }

  get filteredCases(): ExploreCase[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.cases.filter((item) => {
      if (this.activeFilter === 'people' || this.activeFilter === 'updates') return false;
      const matchesQuery = !query || `${item.personName} ${item.city} ${item.country} ${item.description} ${item.publisher ?? ''} ${item.publisherUsername ?? ''}`.toLocaleLowerCase().includes(query);
      const matchesCountry = this.selectedCountry === 'Todos los países' || item.country === this.selectedCountry;
      const matchesCity = this.selectedCity === 'Todas las ciudades' || item.city === this.selectedCity;
      const matchesStatus = this.selectedStatus === 'Todos los estados' || item.status === this.selectedStatus;
      const matchesDate = this.selectedDate === 'Cualquier fecha' || (this.selectedDate === 'Últimos 7 días' ? item.publishedDaysAgo <= 7 : item.publishedDaysAgo <= 30);
      return matchesQuery && matchesCountry && matchesCity && matchesStatus && matchesDate;
    });
  }

  get filteredUpdates(): ExploreUpdate[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    if (this.activeFilter === 'cases' || this.activeFilter === 'people') return [];
    return this.updates.filter((item) => !query || `${item.author} ${item.authorUsername} ${item.caseName} ${item.message}`.toLocaleLowerCase().includes(query));
  }

  get filteredProfiles(): ExploreProfile[] {
    if (this.activeFilter === 'cases' || this.activeFilter === 'updates') return [];
    const query = this.searchTerm.trim().replace(/^@/, '').toLocaleLowerCase();
    return this.profiles
      .filter((profile) => !query || `${profile.displayName} ${profile.username} ${profile.bio}`.toLocaleLowerCase().includes(query))
      .sort((left, right) => {
        const leftValue = `${left.displayName} ${left.username}`.toLocaleLowerCase();
        const rightValue = `${right.displayName} ${right.username}`.toLocaleLowerCase();
        const leftRank = leftValue.startsWith(query) ? 0 : 1;
        const rightRank = rightValue.startsWith(query) ? 0 : 1;
        return leftRank - rightRank || left.displayName.localeCompare(right.displayName, 'es');
      });
  }

  get searchProfileSuggestions(): ExploreProfile[] {
    return this.filteredProfiles.slice(0, 5);
  }

  selectFilter(filter: ExploreFilter): void {
    this.activeFilter = filter;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    void this.loadExploreContent(this.searchTerm.trim());
  }

  ionViewDidEnter(): void {
    void this.loadProfile();
    if (!this.hasLoadedContent) void this.loadExploreContent('');
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }

  private async loadProfile(): Promise<void> {
    try { await this.authService.getMyProfile(); } catch { /* The avatar falls back to initials if the session/profile is unavailable. */ }
  }

  searchExplore(value: string): void {
    this.searchTerm = value;
    this.profiles = [];
    this.loadingContent = value.trim().replace(/^@/, '').length >= 2;
    this.searchRequestId++;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.loadExploreContent(value.trim()), 350);
  }

  private async loadExploreContent(query: string): Promise<void> {
    const requestId = ++this.searchRequestId;
    this.loadingContent = true;
    try {
      const usernameLookup = query.startsWith('@');
      const shouldLoadCases = !usernameLookup && (this.activeFilter === 'all' || this.activeFilter === 'cases');
      const shouldLoadProfiles = this.activeFilter === 'all' || this.activeFilter === 'people';
      const shouldLoadUpdates = !usernameLookup && (this.activeFilter === 'updates' || this.activeFilter === 'all');
      const caseRowsPromise = shouldLoadCases
        ? query.length >= 2 ? this.publicCases.searchPublished(query, 15) : this.publicCases.listPublished(18)
        : Promise.resolve([]);
      const profilesPromise = shouldLoadProfiles && query.length >= 2 ? this.social.searchPublicProfiles(query, 12) : Promise.resolve([]);
      const updatesPromise = shouldLoadUpdates
        ? this.social.searchPublicUpdates(query.length >= 2 ? query : '', 16)
        : Promise.resolve(null);
      const [caseRows, profileRows, updateRows] = await Promise.all([caseRowsPromise, profilesPromise, updatesPromise]);
      if (requestId !== this.searchRequestId) return;

      const publicCaseItems = caseRows.length ? await this.publicCases.toPublicCases(caseRows, 'cover') : [];
      const currentUpdates = updateRows ?? [];
      const [caseNames, authorRows] = currentUpdates.length ? await Promise.all([
        this.publicCases.getPublishedCaseNames([...new Set(currentUpdates.map((row) => row.case_id))]),
        this.social.getProfilesByIds([...new Set(currentUpdates.map((row) => row.author_user_id))]),
      ]) : [[], []];
      if (requestId !== this.searchRequestId) return;

      if (shouldLoadCases) this.cases = publicCaseItems.map((item) => this.asExploreCase(item));
      const authors = new Map(authorRows.map((row) => [row.user_id, row]));
      if (updateRows !== null) this.updates = currentUpdates.flatMap((row) => {
        const author = authors.get(row.author_user_id);
        if (!author) return [];
        return [{
          id: row.id,
          author: author.display_name,
          authorUsername: author.username,
          initials: this.initials(author.display_name),
          avatar: this.authService.getPublicAvatarUrl(author.avatar_public_path) ?? '',
          published: this.relativeTime(row.published_at),
          caseName: (caseNames as Map<string, string>).get(row.case_id) ?? 'Caso público',
          message: row.body_public,
        }];
      });
      if (shouldLoadProfiles) this.profiles = profileRows.map((row) => ({
        id: row.user_id,
        displayName: row.display_name,
        username: row.username,
        bio: row.bio_public ?? '',
        initials: this.initials(row.display_name),
        avatar: row.avatar_public_path ? this.authService.getPublicAvatarUrl(row.avatar_public_path) : '',
      }));
      this.hasLoadedContent = true;
      if (this.selectedCountry !== 'Todos los países' && !this.countries.includes(this.selectedCountry)) this.selectedCountry = 'Todos los países';
      if (this.selectedCity !== 'Todas las ciudades' && !this.cities.includes(this.selectedCity)) this.selectedCity = 'Todas las ciudades';
      if (!this.statuses.includes(this.selectedStatus)) this.selectedStatus = 'Todos los estados';
    } catch {
      if (requestId === this.searchRequestId) this.showToast('No se pudo cargar Explorar. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      if (requestId === this.searchRequestId) this.loadingContent = false;
    }
  }

  private asExploreCase(item: Awaited<ReturnType<PublicCasesService['toPublicCases']>>[number]): ExploreCase {
    const publishedDaysAgo = item.publishedAt ? Math.max(0, Math.floor((Date.now() - new Date(item.publishedAt).getTime()) / 86_400_000)) : 9999;
    return {
      id: item.id,
      personName: item.personName,
      image: item.photos[0] ?? '',
      city: item.city,
      country: item.country,
      reported: item.reported,
      description: item.lastSeenDescription,
      publishedDaysAgo,
      status: item.status,
      publisher: item.publisher,
      publisherUsername: item.publisherUsername,
      publisherInitials: item.publisherInitials,
      publisherAvatar: item.publisherAvatar,
    };
  }

  initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'U';
  }

  private relativeTime(value: string): string {
    const elapsed = Math.max(0, Date.now() - new Date(value).getTime());
    const minutes = Math.floor(elapsed / 60_000);
    if (minutes < 1) return 'Ahora';
    if (minutes < 60) return `Hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Hace ${hours} h`;
    const days = Math.floor(hours / 24);
    return days < 30 ? `Hace ${days} d` : new Date(value).toLocaleDateString('es-DO');
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  async shareCase(item: ExploreCase): Promise<void> {
    try {
      const result = await this.shareService.shareCase(item.id, item.personName, item.city);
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

  resetFilters(): void {
    this.selectedCountry = 'Todos los países';
    this.selectedCity = 'Todas las ciudades';
    this.selectedDate = 'Cualquier fecha';
    this.selectedStatus = 'Todos los estados';
    this.activeFilter = 'all';
  }
}
