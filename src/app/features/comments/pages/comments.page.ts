import { Component, ElementRef, ViewChild, inject } from '@angular/core';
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
  @ViewChild('commentInput') private commentInput?: ElementRef<HTMLTextAreaElement>;
  readonly caseDetail: PublicCaseDetail | undefined;
  comments: PublicComment[] = [];
  readonly expandedCommentIds = new Set<string>();
  draft = '';
  replyTarget: PublicComment | null = null;
  toastOpen = false;
  toastMessage = '';
  constructor() {
    const caseId = this.route.snapshot.paramMap.get('id') ?? '';
    this.caseDetail = publicCaseDetails.find((item) => item.id === caseId);
    this.comments = (publicCommentsByCase[caseId] ?? []).map((comment) => ({
      ...comment,
      replies: comment.replies?.map((reply) => ({ ...reply })) ?? [],
    }));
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

  toggleReaction(comment: PublicComment | PublicCommentReply): void {
    if (!this.restrictions.canUse('like')) return;
    comment.liked = !comment.liked;
    comment.likes += comment.liked ? 1 : -1;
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

  submitComment(): void {
    if (!this.restrictions.canUse('comment')) return;
    const message = this.draft.trim();
    if (!message || message.length > 500) return;

    const newComment: PublicComment = {
      id: `local-${Date.now()}`,
      author: 'Tú',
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
  }
}
