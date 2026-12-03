import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { bookmarkOutline, notificationsOutline, searchOutline } from 'ionicons/icons';
import { feedPosts, type FeedPost } from '../data/feed-posts.mock';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { ShareLinkDialogComponent } from '../../../shared/components/share-link-dialog/share-link-dialog.component';
import { PublicCaseShareService, type ShareCaseResult } from '../../../core/services/public-case-share.service';
import { PostCardComponent } from '../components/post-card/post-card.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { NotificationsStore } from '../../notifications/data/notifications.store';
import { AccountRestrictionService } from '../../../core/services/account-restriction.service';

addIcons({ bookmarkOutline, notificationsOutline, searchOutline });

type FeedTab = 'for-you' | 'following' | 'recent';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  imports: [BrandMarkComponent, BottomNavigationComponent, FormsModule, IonContent, IonIcon, IonToast, PostCardComponent, RouterLink, ShareLinkDialogComponent],
})
export class HomePage {
  private readonly router = inject(Router);
  private readonly shareService = inject(PublicCaseShareService);
  private readonly notificationsStore = inject(NotificationsStore);
  private readonly restrictions = inject(AccountRestrictionService);
  activeTab: FeedTab = 'for-you';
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

  // Static sample content for the UI until the feed service is connected.
  readonly posts: FeedPost[] = feedPosts.map((post) => ({ ...post }));

  get unreadNotificationsCount(): number { return this.notificationsStore.unreadCount(); }

  get visiblePosts(): FeedPost[] {
    const query = this.searchTerm.trim().toLocaleLowerCase();
    return this.posts.filter((post) => {
      const matchesTab = this.activeTab !== 'following' || post.following;
      const searchable = `${post.author} ${post.subject} ${post.city} ${post.description}`.toLocaleLowerCase();
      return matchesTab && (!query || searchable.includes(query));
    });
  }

  selectTab(tab: FeedTab): void {
    this.activeTab = tab;
  }

  toggleLike(post: FeedPost): void {
    if (!this.restrictions.canUse('like')) return;
    post.liked = !post.liked;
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

  openReport(): void {
    void this.router.navigateByUrl('/reports/new');
  }

  openComments(post: FeedPost): void {
    void this.router.navigate(['/cases', post.id, 'comments']);
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
