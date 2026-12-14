import { ChangeDetectorRef, Component, ElementRef, ViewChild, inject } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  chatbubbleEllipsesOutline,
  heart,
  heartOutline,
  informationCircleOutline,
  locationOutline,
  personOutline,
  sendOutline,
  warningOutline,
} from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { publicCommentsByCase, type PublicComment, type PublicCommentReply } from '../data/public-comments.mock';
import { AccountRestrictionService } from '../../../core/services/account-restriction.service';
import { SocialBackendService, type SocialCommentRow } from '../../../core/services/social-backend.service';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

addIcons({
  chatbubbleEllipsesOutline,
  heart,
  heartOutline,
  informationCircleOutline,
  locationOutline,
  personOutline,
  sendOutline,
  warningOutline,
});

@Component({
  selector: 'app-comments',
  templateUrl: './comments.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink],
})
export class CommentsPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly restrictions = inject(AccountRestrictionService);
  private readonly social = inject(SocialBackendService);
  private readonly publicCases = inject(PublicCasesService);
  private readonly liveSync = inject(LiveDataSyncService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  @ViewChild('commentInput') private commentInput?: ElementRef<HTMLTextAreaElement>;
  caseDetail: PublicCaseDetail | undefined;
  comments: PublicComment[] = [];
  readonly expandedCommentIds = new Set<string>();
  draft = '';
  replyTarget: PublicComment | null = null;
  toastOpen = false;
  toastMessage = '';
  caseLoading = false;
  commentLoading = false;
  commentLoadError = false;
  sendingComment = false;
  private readonly caseId: string;
  private readonly serverBacked: boolean;
  readonly isSampleRoute: boolean;
  private currentUserId = '';
  private commentsRefreshTimer?: ReturnType<typeof setInterval>;
  private stopLiveWatch?: () => void;
  private commentsRefreshInProgress = false;
  private commentReactionMutationPending = false;
  constructor() {
    this.caseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.serverBacked = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(this.caseId);
    const sampleCase = publicCaseDetails.find((item) => item.id === this.caseId && item.isSample);
    this.isSampleRoute = !this.serverBacked && Boolean(sampleCase && publicCommentsByCase[this.caseId]);
    this.caseDetail = this.serverBacked ? undefined : this.isSampleRoute ? sampleCase : undefined;
    this.comments = (this.isSampleRoute ? publicCommentsByCase[this.caseId] ?? [] : []).map((comment) => ({
      ...comment,
      replies: comment.replies?.map((reply) => ({ ...reply })) ?? [],
    }));
    if (this.serverBacked) {
      this.caseLoading = true;
      this.commentLoading = true;
      void this.loadServerCaseAndComments();
    }
  }

  ionViewDidEnter(): void {
    if (!this.serverBacked) return;
    if (!this.commentLoading) void this.loadServerComments(false);
    this.stopLiveWatch?.();
    this.stopLiveWatch = this.liveSync.watch(['comments', 'resume'], (event) => {
      if (event.topic === 'resume' || !event.caseId || event.caseId === this.caseId) {
        if (!this.commentLoading) void this.loadServerComments(false);
      }
    });
    this.commentsRefreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected() && !this.commentLoading) {
        void this.loadServerComments(false);
      }
    }, 30_000);
  }

  ionViewWillLeave(): void {
    if (this.commentsRefreshTimer) clearInterval(this.commentsRefreshTimer);
    this.commentsRefreshTimer = undefined;
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
  }

  private async loadServerCaseAndComments(): Promise<void> {
    try {
      const caseDetail = await this.publicCases.getPublishedCase(this.caseId);
      this.caseDetail = caseDetail as PublicCaseDetail | null ?? undefined;
      if (!this.caseDetail) {
        this.showToast('Esta publicación ya no está disponible.');
        return;
      }
      try {
        const [userId, rows] = await Promise.all([
          this.social.getCurrentUserId(),
          this.social.listComments(this.caseId),
        ]);
        this.currentUserId = userId;
        this.comments = this.toCommentTree(rows);
        this.commentLoadError = false;
      } catch (error) {
        console.error('No se pudieron cargar los comentarios públicos.', error);
        this.commentLoadError = true;
        this.showToast('No se pudieron cargar los comentarios. Revisa la conexión.');
      }
    } catch (error) {
      console.error('No se pudieron cargar los comentarios públicos.', error);
      this.showToast('No se pudieron cargar los comentarios. Revisa la conexión.');
    } finally {
      this.caseLoading = false;
      this.commentLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  private async loadServerComments(showError = true): Promise<boolean> {
    if (this.commentsRefreshInProgress || this.commentReactionMutationPending) return false;
    this.commentsRefreshInProgress = true;
    this.commentLoading = true;
    try {
      const [userId, rows] = await Promise.all([this.social.getCurrentUserId(), this.social.listComments(this.caseId)]);
      if (this.commentReactionMutationPending) return false;
      this.currentUserId = userId;
      this.comments = this.toCommentTree(rows);
      this.commentLoadError = false;
      return true;
    } catch (error) {
      console.error('No se pudieron cargar los comentarios públicos.', error);
      this.commentLoadError = true;
      if (showError) this.showToast('No se pudieron actualizar los comentarios. Revisa la conexión.');
      return false;
    } finally {
      this.commentsRefreshInProgress = false;
      this.commentLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  retryServerComments(): void {
    if (this.serverBacked && !this.commentLoading) void this.loadServerComments();
  }

  private toCommentTree(rows: SocialCommentRow[]): PublicComment[] {
    const comments = new Map<string, PublicComment>();
    const roots: PublicComment[] = [];
    for (const row of rows) {
      const name = row.author?.display_name ?? 'Usuario';
      const item: PublicComment = {
        id: row.id,
        author: row.author_user_id === this.currentUserId ? 'Tú' : name,
        username: row.author?.username,
        initials: name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'U',
        avatarUrl: this.social.getAvatarUrl(row.author?.avatar_public_path ?? null),
        published: this.relativeTime(row.created_at),
        message: row.body,
        likes: row.like_count ?? 0,
        liked: row.viewer_liked ?? false,
        replies: [],
      };
      comments.set(row.id, item);
      if (row.parent_id) comments.get(row.parent_id)?.replies?.push(item);
      else roots.push(item);
    }
    return roots;
  }

  private relativeTime(value: string): string {
    const elapsed = (Date.now() - new Date(value).getTime()) / 1000;
    const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [['day', 86400], ['hour', 3600], ['minute', 60]];
    const formatter = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
    for (const [unit, seconds] of units) if (elapsed >= seconds) return formatter.format(-Math.round(elapsed / seconds), unit);
    return 'Ahora';
  }

  get totalComments(): number {
    return this.comments.reduce((total, comment) => total + 1 + (comment.replies?.length ?? 0), 0);
  }

  goBackToCase(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    if (this.caseDetail) {
      void this.router.navigate(['/cases', this.caseDetail.id]);
      return;
    }
    void this.router.navigateByUrl('/explore');
  }

  async toggleReaction(comment: PublicComment | PublicCommentReply): Promise<void> {
    if (!this.restrictions.canUse('like') || comment.reactionPending) return;
    const nextLiked = !comment.liked;
    const previousLiked = comment.liked;
    const previousLikes = comment.likes;
    comment.reactionPending = true;
    comment.liked = nextLiked;
    comment.likes = Math.max(0, previousLikes + (nextLiked ? 1 : -1));
    this.changeDetector.markForCheck();
    if (this.serverBacked) {
      this.commentReactionMutationPending = true;
      let saved = false;
      try {
        comment.liked = await this.social.setCommentReaction(comment.id, nextLiked);
        saved = true;
      } catch {
        comment.liked = previousLiked;
        comment.likes = previousLikes;
        this.showToast('No se pudo actualizar la reacción. Inténtalo de nuevo.');
      }
      finally {
        this.commentReactionMutationPending = false;
        comment.reactionPending = false;
        if (saved) await this.loadServerComments(false);
        this.changeDetector.markForCheck();
      }
      return;
    }
    comment.reactionPending = false;
    this.changeDetector.markForCheck();
  }

  toggleReplies(comment: PublicComment): void {
    if (this.expandedCommentIds.has(comment.id)) {
      this.expandedCommentIds.delete(comment.id);
    } else {
      this.expandedCommentIds.add(comment.id);
    }
  }

  respondTo(comment: PublicComment): void {
    if (!this.restrictions.canUse('comment')) return;
    this.replyTarget = comment;
    this.draft = `@${comment.author}, `;
    this.commentInput?.nativeElement.focus();
  }

  cancelReply(): void {
    this.replyTarget = null;
    this.draft = '';
  }

  async submitComment(): Promise<void> {
    if (!this.restrictions.canUse('comment') || this.sendingComment) return;
    const message = this.draft.trim();
    if (!message || message.length > 500) return;

    if (this.serverBacked) {
      this.sendingComment = true;
      this.changeDetector.markForCheck();
      try {
        await this.social.addComment(this.caseId, message, this.replyTarget?.id);
        const wasReply = Boolean(this.replyTarget);
        this.replyTarget = null;
        this.draft = '';
        const refreshed = await this.loadServerComments(false);
        this.showToast(refreshed
          ? (wasReply ? 'Respuesta añadida.' : 'Comentario añadido.')
          : 'Se publicó, pero no se pudo actualizar la lista. Vuelve a intentarlo en un momento.');
      } catch (error) {
        this.showToast(error instanceof Error ? error.message : 'No se pudo publicar el comentario.');
      } finally {
        this.sendingComment = false;
        this.changeDetector.markForCheck();
      }
      return;
    }
    const newComment: PublicComment = {
      id: `local-${Date.now()}`,
      author: 'Tú',
      username: undefined,
      initials: 'T',
      published: 'Ahora',
      message,
      likes: 0,
      liked: false,
    };
    if (this.replyTarget) {
      const reply: PublicCommentReply = {
        ...newComment,
        id: `reply-${Date.now()}`,
      };
      this.replyTarget.replies = [...(this.replyTarget.replies ?? []), reply];
    } else {
      this.comments = [newComment, ...this.comments];
    }
    const wasReply = Boolean(this.replyTarget);
    this.replyTarget = null;
    this.draft = '';
    this.showToast(wasReply ? 'Respuesta añadida.' : 'Comentario añadido.');
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
    this.changeDetector.markForCheck();
  }
}
