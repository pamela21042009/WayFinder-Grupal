import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { bookmarkOutline, notificationsOutline, searchOutline } from 'ionicons/icons';
import type { FeedPost } from '../data/feed-posts.mock';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { PublicCaseShareService, type ShareCaseResult } from '../../../core/services/public-case-share.service';
import { PostCardComponent } from '../components/post-card/post-card.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { NotificationsStore } from '../../notifications/data/notifications.store';
import { AccountRestrictionService } from '../../../core/services/account-restriction.service';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SocialBackendService, type CaseSocialSummary } from '../../../core/services/social-backend.service';
import { SavedContentService } from '../../../core/services/saved-content.service';
import { AuthService } from '../../../core/services/auth.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

addIcons({ bookmarkOutline, notificationsOutline, searchOutline });

type FeedTab = 'for-you' | 'following' | 'recent';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  imports: [BrandMarkComponent, BottomNavigationComponent, FormsModule, IonContent, IonIcon, IonToast, PostCardComponent, RouterLink, ShareLinkDialogComponent],
})
export class HomePage implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly shareService = inject(PublicCaseShareService);
  private readonly notificationsStore = inject(NotificationsStore);
  private readonly restrictions = inject(AccountRestrictionService);
  private readonly publicCases = inject(PublicCasesService);
  private readonly social = inject(SocialBackendService);
  private readonly savedContent = inject(SavedContentService);
  private readonly liveSync = inject(LiveDataSyncService);
  readonly authService = inject(AuthService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  activeTab: FeedTab = 'for-you';
  private unavailableProfileAvatarUrl = '';
  searchTerm = '';
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';

  readonly tabs: { id: FeedTab; label: string }[] = [
    { id: 'for-you', label: 'Para ti' },
    { id: 'following', label: 'Siguiendo' },
    { id: 'recent', label: 'Recientes' },
  ];

  posts: FeedPost[] = [];

  get profileAvatarUrl(): string | undefined {
    const path = this.authService.currentProfile()?.avatar_public_path;
    return path ? this.authService.getPublicAvatarUrl(path) : undefined;
  }

  get profileAvatarAvailable(): boolean {
    const url = this.profileAvatarUrl;
    return Boolean(url && url !== this.unavailableProfileAvatarUrl);
  }

  markProfileAvatarUnavailable(): void {
    this.unavailableProfileAvatarUrl = this.profileAvatarUrl ?? '';
  }
  readonly pageSize = 12;
  loadingCases = true;
  loadingMoreCases = false;
  hasMoreCases = false;
  private nextCaseOffset = 0;
  private listRequestId = 0;
  private searchTimer?: ReturnType<typeof setTimeout>;
  private socialRefreshTimer?: ReturnType<typeof setInterval>;
  private stopLiveWatch?: () => void;
  private socialRefreshPending = false;

  ngOnInit(): void {
    void this.loadCurrentProfile();
    void this.loadPublishedCases(true);
  }

  private async loadCurrentProfile(): Promise<void> {
    try { await this.authService.getMyProfile(); } catch { /* Keep the feed available and use the initials fallback. */ }
  }

  profileInitials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'U';
  }

  ngOnDestroy(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    if (this.socialRefreshTimer) clearInterval(this.socialRefreshTimer);
    this.stopLiveWatch?.();
  }

  ionViewDidEnter(): void {
    void this.loadCurrentProfile();
    if (this.socialRefreshTimer) clearInterval(this.socialRefreshTimer);
    void this.refreshVisibleSocialSummaries();
    this.stopLiveWatch?.();
    this.stopLiveWatch = this.liveSync.watch(['feed', 'comments', 'social', 'connections', 'profile', 'resume'], (event) => {
      if (event.topic === 'feed' || event.topic === 'profile' || event.topic === 'resume') {
        void this.loadPublishedCases(true, Boolean(this.searchTerm.trim()));
      } else {
        void this.refreshVisibleSocialSummaries();
      }
    });
    this.socialRefreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) {
        void this.loadPublishedCases(true, Boolean(this.searchTerm.trim()));
      }
    }, 30_000);
  }

  ionViewWillLeave(): void {
    if (this.socialRefreshTimer) clearInterval(this.socialRefreshTimer);
    this.socialRefreshTimer = undefined;
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
  }

  private async refreshVisibleSocialSummaries(): Promise<void> {
    if (this.socialRefreshPending) return;
    const posts = this.posts.filter((post) => !post.isSample);
    if (!posts.length) return;
    this.socialRefreshPending = true;
    try {
      const summaries = await this.social.getCaseSummaries(posts.map((post) => post.id));
      let followedUsernames = new Set<string>();
      try {
        followedUsernames = await this.social.getFollowedUsernames([...new Set(posts.map((post) => post.authorUsername))]);
      } catch { /* Do not block refreshed reaction counts if profile follow state is unavailable. */ }
      for (const post of posts) {
        const summary = summaries.get(post.id);
        if (!summary) continue;
        if (!post.savedPending && !post.followingPending) this.savedContent.syncCaseSummary(post.id, summary);
        if (!post.reactionPending) post.likes = summary.like_count;
        post.comments = summary.comment_count;
        if (!post.reactionPending) post.liked = summary.is_liked;
        if (!post.followingPending) post.following = summary.is_following;
        if (!post.savedPending) post.saved = summary.is_saved;
        post.profileFollowing = followedUsernames.has(post.authorUsername.toLowerCase());
      }
      this.changeDetector.markForCheck();
    } catch {
      // Keep the currently displayed feed usable if a periodic refresh briefly fails.
    } finally {
      this.socialRefreshPending = false;
    }
  }

  searchPublishedCases(value: string): void {
    this.searchTerm = value;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.loadPublishedCases(true, Boolean(this.searchTerm.trim())), 300);
  }

  async loadMoreCases(): Promise<void> {
    await this.loadPublishedCases(false);
  }

  private async loadPublishedCases(reset: boolean, loadAllPages = false): Promise<void> {
    if (!reset && (this.loadingMoreCases || !this.hasMoreCases)) return;
    const requestId = reset ? ++this.listRequestId : this.listRequestId;
    const offset = reset ? 0 : this.nextCaseOffset;
    if (reset) {
      this.loadingCases = true;
      this.loadingMoreCases = false;
      this.posts = [];
      this.nextCaseOffset = 0;
      this.hasMoreCases = false;
    } else {
      this.loadingMoreCases = true;
    }
    this.changeDetector.markForCheck();

    try {
      let currentOffset = offset;
      let continueLoading = true;
      while (continueLoading) {
        let rows: Awaited<ReturnType<PublicCasesService['listPublished']>>;
        let followingHasMore = false;
        if (this.activeTab === 'following') {
          const [profiles, followedCaseIds] = await Promise.all([
            this.social.listFollowedProfiles(),
            this.social.getFollowedCaseIds(),
          ]);
          if (requestId !== this.listRequestId) return;
          const followingPage = await this.publicCases.listPublishedFollowing(
            profiles.map((profile) => profile.username),
            followedCaseIds,
            this.pageSize,
            currentOffset,
          );
          rows = followingPage.rows;
          followingHasMore = followingPage.hasMore;
        } else {
          rows = await this.publicCases.listPublished(this.pageSize, currentOffset);
        }
        const cases = await this.publicCases.toPublicCases(rows, 'cover');
        if (requestId !== this.listRequestId) return;
        let summaries = new Map<string, CaseSocialSummary>();
        let followed = new Set<string>();
        try { summaries = await this.social.getCaseSummaries(cases.map((item) => item.id)); } catch { /* The public feed still renders when social totals are unavailable. */ }
        if (this.activeTab !== 'following') {
          try { followed = await this.social.getFollowedUsernames([...new Set(cases.map((item) => item.publisherUsername))]); } catch { /* Keep the feed available when profile follow state is unavailable. */ }
        }
        const page = cases.map((item) => {
          const summary = summaries.get(item.id);
          if (summary) this.savedContent.syncCaseSummary(item.id, summary);
          return {
          id: item.id,
          author: item.publisher,
          authorUsername: item.publisherUsername,
          authorInitials: item.publisherInitials,
          authorAvatar: item.publisherAvatar,
          published: item.published,
          publishedAt: item.publishedAt,
          subject: item.personName,
          image: item.photos[0] ?? '',
          city: item.city,
          reported: item.reported,
          description: item.lastSeenDescription,
          likes: summary?.like_count ?? item.likes,
          comments: summary?.comment_count ?? item.comments,
          // This flag belongs to the case follow action in the card menu. Profile follows
          // are tracked separately so following a person doesn't look like following a case.
          following: summary?.is_following ?? false,
          saved: summary?.is_saved ?? false,
          profileFollowing: followed.has(item.publisherUsername.toLowerCase()),
          liked: summary?.is_liked ?? false,
        };
        });
        this.posts = reset && currentOffset === offset ? page : [...this.posts, ...page];
        currentOffset += rows.length;
        this.nextCaseOffset = currentOffset;
        this.hasMoreCases = this.activeTab === 'following' ? followingHasMore : rows.length === this.pageSize;
        continueLoading = loadAllPages && this.hasMoreCases;
        this.changeDetector.markForCheck();
      }
    } catch (error) {
      if (requestId !== this.listRequestId) return;
      console.error('No se pudieron cargar las publicaciones públicas.', error);
      this.hasMoreCases = false;
      this.showToast(reset ? 'No se pudo actualizar el feed. Revisa la conexión con Supabase.' : 'No se pudieron cargar más casos. Inténtalo de nuevo.');
    } finally {
      if (requestId === this.listRequestId) {
        this.loadingCases = false;
        this.loadingMoreCases = false;
        this.changeDetector.markForCheck();
      }
    }
  }

  get unreadNotificationsCount(): number { return this.notificationsStore.unreadCount(); }

  get visiblePosts(): FeedPost[] {
    const query = this.normalizeSearch(this.searchTerm);
    const matches = this.posts.filter((post) => {
      const searchable = this.normalizeSearch(`${post.author} ${post.subject} ${post.city} ${post.description}`);
      return !query || searchable.includes(query);
    });
    if (this.activeTab === 'for-you') {
      return matches.sort((left, right) => {
        const followPriority = Number(right.profileFollowing ?? false) - Number(left.profileFollowing ?? false);
        const engagement = (right.likes + right.comments * 2) - (left.likes + left.comments * 2);
        const recency = (Date.parse(right.publishedAt ?? '') || 0) - (Date.parse(left.publishedAt ?? '') || 0);
        return followPriority || engagement || recency;
      });
    }
    // Both general and followed queries are ordered by published_at DESC at the source.
    // Keep Recientes strictly chronological; Siguiendo keeps that order after merging sources.
    return matches;
  }

  private normalizeSearch(value: string): string {
    return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  }

  selectTab(tab: FeedTab): void {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    void this.loadPublishedCases(true, Boolean(this.searchTerm.trim()));
  }

  async toggleLike(post: FeedPost): Promise<void> {
    if (!this.restrictions.canUse('like') || post.reactionPending) return;
    const nextLiked = !post.liked;
    const previousLiked = post.liked;
    const previousLikes = post.likes;
    post.reactionPending = true;
    post.liked = nextLiked;
    post.likes = Math.max(0, previousLikes + (nextLiked ? 1 : -1));
    this.changeDetector.markForCheck();
    try {
      if (!post.isSample) {
        post.liked = await this.social.setCaseReaction(post.id, nextLiked);
        try {
          const summary = await this.social.getCaseSummary(post.id);
          if (summary) { post.likes = summary.like_count; post.comments = summary.comment_count; }
        } catch { /* The successful reaction remains visible if the counter refresh fails. */ }
      }
    } catch {
      post.liked = previousLiked;
      post.likes = previousLikes;
      this.showToast('No se pudo actualizar el Me gusta. Inténtalo de nuevo.');
    }
    finally {
      post.reactionPending = false;
      this.changeDetector.markForCheck();
    }
  }

  async sharePost(post: FeedPost): Promise<void> {
    try {
      const result = await this.shareService.shareCase(post.id, post.subject, post.city);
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

  openComplaint(post: FeedPost): void {
    void this.router.navigate(['/reports/complaint/new'], { queryParams: { caseId: post.id } });
  }

  openReport(post: FeedPost): void {
    void this.router.navigate(['/reports/new'], {
      queryParams: { caseId: post.id },
      state: {
        reportCase: {
          id: post.id,
          personName: post.subject,
          age: 0,
          status: 'Publicación activa',
          country: '',
          city: post.city,
          area: '',
          disappearanceDate: '',
          reported: post.reported,
          lastSeenDescription: post.description,
          clothingDescription: '',
          publisher: post.author,
          publisherUsername: post.authorUsername,
          publisherInitials: post.authorInitials,
          isSample: post.isSample,
          published: post.published,
          photos: post.image ? [post.image] : [],
          likes: post.likes,
          comments: post.comments,
        },
      },
    });
  }

  openComments(post: FeedPost): void {
    void this.router.navigate(['/cases', post.id, 'comments']);
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
    this.changeDetector.markForCheck();
  }
}
