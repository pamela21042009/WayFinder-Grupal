import { Component, inject, OnInit } from '@angular/core';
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
import { SupabaseService } from '../../../core/services/supabase.service';

addIcons({ bookmarkOutline, notificationsOutline, searchOutline });

type FeedTab = 'for-you' | 'following' | 'recent';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  imports: [BrandMarkComponent, BottomNavigationComponent, FormsModule, IonContent, IonIcon, IonToast, PostCardComponent, RouterLink, ShareLinkDialogComponent],
})
export class HomePage implements OnInit {
  private readonly router = inject(Router);
  private readonly shareService = inject(PublicCaseShareService);
  private readonly notificationsStore = inject(NotificationsStore);
  private readonly restrictions = inject(AccountRestrictionService);
  private readonly publicCases = inject(PublicCasesService);
  private readonly supabase = inject(SupabaseService);
  activeTab: FeedTab = 'for-you';
  searchTerm = '';
  toastOpen = false;
  toastMessage = '';
  shareLinkOpen = false;
  shareLinkUrl = '';
  feedLoading = true;
  feedError = '';

  readonly tabs: { id: FeedTab; label: string }[] = [
    { id: 'for-you', label: 'Para ti' },
    { id: 'following', label: 'Siguiendo' },
    { id: 'recent', label: 'Recientes' },
  ];

  readonly posts: FeedPost[] = [];

  ngOnInit(): void {
    void this.loadPublishedCases();
  }

  async loadPublishedCases(): Promise<void> {
    this.feedLoading = true;
    this.feedError = '';
    try {
      if (!this.supabase.isConfigured) throw new Error('Supabase no está configurado para esta versión.');
      const records = await this.publicCases.listPublished();
      this.posts.splice(0, this.posts.length, ...records.map((record): FeedPost => {
        const publisher = record.publisher_display_name?.trim() || 'Usuario de WayFinder';
        const publishedDate = record.published_at ? new Date(record.published_at) : null;
        const reportedDate = record.last_seen_date_approx ? new Date(`${record.last_seen_date_approx}T12:00:00`) : null;
        return {
          id: record.case_id,
          author: publisher,
          authorUsername: record.publisher_username || '',
          authorInitials: publisher.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(),
          published: publishedDate && !Number.isNaN(publishedDate.getTime()) ? `Publicado ${publishedDate.toLocaleDateString('es-DO')}` : 'Publicado recientemente',
          subject: record.public_name_or_alias,
          image: this.publicCases.publicImageUrl(record.primary_image_path ?? record.public_image_paths?.[0]) ?? '',
          city: [record.city_or_general_area, record.country].filter(Boolean).join(', ') || 'Ubicación general no indicada',
          reported: reportedDate && !Number.isNaN(reportedDate.getTime()) ? reportedDate.toLocaleDateString('es-DO') : 'Fecha aproximada no indicada',
          description: record.public_description || 'Consulta la información pública disponible de este caso.',
          likes: 0,
          comments: 0,
          following: false,
          liked: false,
        };
      }));
    } catch (error) {
      this.feedError = error instanceof Error ? error.message : 'No se pudieron cargar los casos.';
    } finally {
      this.feedLoading = false;
    }
  }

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

  openReport(post: FeedPost): void {
    void this.router.navigate(['/reports/new'], { queryParams: { caseId: post.id } });
  }

  openComments(post: FeedPost): void {
    void this.router.navigate(['/cases', post.id, 'comments']);
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
