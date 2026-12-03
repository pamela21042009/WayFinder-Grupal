import { Component, EventEmitter, HostListener, inject, Input, Output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { SavedContentService } from '../../../../core/services/saved-content.service';
import { AccountRestrictionService } from '../../../../core/services/account-restriction.service';
import {
  calendarOutline,
  bookmark,
  bookmarkOutline,
  chatbubbleOutline,
  ellipsisHorizontal,
  flagOutline,
  globeOutline,
  heart,
  heartOutline,
  informationCircle,
  locationOutline,
  megaphoneOutline,
  notificationsOffOutline,
  notificationsOutline,
  shareSocialOutline,
} from 'ionicons/icons';
import type { FeedPost } from '../../data/feed-posts.mock';

addIcons({
  bookmark,
  bookmarkOutline,
  calendarOutline,
  chatbubbleOutline,
  ellipsisHorizontal,
  flagOutline,
  globeOutline,
  heart,
  heartOutline,
  informationCircle,
  locationOutline,
  megaphoneOutline,
  notificationsOffOutline,
  notificationsOutline,
  shareSocialOutline,
});

@Component({
  selector: 'app-post-card',
  templateUrl: './post-card.component.html',
  imports: [IonIcon, RouterLink],
})
export class PostCardComponent {
  @Input({ required: true }) post!: FeedPost;
  readonly savedContent = inject(SavedContentService);
  readonly restrictions = inject(AccountRestrictionService);
  menuOpen = false;

  @Output() reactionToggled = new EventEmitter<FeedPost>();
  @Output() shareRequested = new EventEmitter<FeedPost>();
  @Output() commentsRequested = new EventEmitter<FeedPost>();
  @Output() informationRequested = new EventEmitter<FeedPost>();
  @Output() complaintRequested = new EventEmitter<FeedPost>();
  @Output() actionMessage = new EventEmitter<string>();

  toggleMenu(event: MouseEvent): void {
    event.stopPropagation();
    this.menuOpen = !this.menuOpen;
  }

  toggleSaved(): void {
    this.menuOpen = false;
    const saved = this.savedContent.toggleSavedCase(this.post.id);
    this.actionMessage.emit(saved ? 'Caso agregado a Guardados en esta sesión.' : 'Caso quitado de Guardados.');
  }

  toggleFollowing(): void {
    this.menuOpen = false;
    this.post.following = !this.post.following;
    this.savedContent.toggleCaseNotifications(this.post.id);
    this.actionMessage.emit(
      this.post.following
        ? 'Ahora sigues este caso en la pestaña Siguiendo durante esta sesión.'
        : 'Dejaste de seguir este caso durante esta sesión.',
    );
  }

  report(): void {
    this.menuOpen = false;
    this.complaintRequested.emit(this.post);
  }

  @HostListener('document:click')
  closeMenuOnOutsideClick(): void {
    this.menuOpen = false;
  }

  @HostListener('document:keydown.escape')
  closeMenuOnEscape(): void {
    this.menuOpen = false;
  }

  formatCount(count: number, liked = false): string {
    const total = count + (liked ? 1 : 0);
    return total >= 1000 ? `${(total / 1000).toFixed(total % 1000 === 0 ? 0 : 1)}K` : `${total}`;
  }
}
