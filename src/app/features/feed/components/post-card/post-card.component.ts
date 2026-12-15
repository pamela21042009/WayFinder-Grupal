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
  private unavailableAuthorAvatar = '';

  get authorAvatarAvailable(): boolean {
    return Boolean(this.post.authorAvatar && this.post.authorAvatar !== this.unavailableAuthorAvatar);
  }

  markAuthorAvatarUnavailable(): void {
    this.unavailableAuthorAvatar = this.post.authorAvatar ?? '';
  }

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

  async toggleSaved(): Promise<void> {
    if (this.post.savedPending) return;
    this.menuOpen = false;
    const previous = Boolean(this.post.saved ?? this.savedContent.isCaseSaved(this.post.id));
    const next = !previous;
    this.post.saved = next;
    if (this.post.isSample) {
      this.actionMessage.emit(next ? 'Caso agregado a Guardados.' : 'Caso quitado de Guardados.');
      return;
    }
    this.post.savedPending = true;
    this.actionMessage.emit(next ? 'Guardando caso…' : 'Quitando caso de Guardados…');
    try {
      const saved = await this.savedContent.setSavedCase(this.post.id, next);
      this.post.saved = saved;
      this.actionMessage.emit(saved ? 'Caso agregado a Guardados.' : 'Caso quitado de Guardados.');
    } catch {
      this.post.saved = previous;
      this.actionMessage.emit('No se pudo actualizar Guardados. Revisa la conexión e inténtalo de nuevo.');
    } finally { this.post.savedPending = false; }
  }

  async toggleFollowing(): Promise<void> {
    if (this.post.followingPending) return;
    this.menuOpen = false;
    const previous = this.post.following;
    const next = !previous;
    this.post.following = next;
    if (this.post.isSample) {
      this.actionMessage.emit(next ? 'Ahora sigues este caso.' : 'Dejaste de seguir este caso.');
      return;
    }
    this.post.followingPending = true;
    this.actionMessage.emit(next ? 'Siguiendo caso…' : 'Dejando de seguir caso…');
    try {
      this.post.following = await this.savedContent.setFollowingCase(this.post.id, next);
      this.actionMessage.emit(this.post.following ? 'Ahora sigues este caso.' : 'Dejaste de seguir este caso.');
    } catch {
      this.post.following = previous;
      this.actionMessage.emit('No se pudo actualizar el seguimiento. Revisa la conexión e inténtalo de nuevo.');
    } finally { this.post.followingPending = false; }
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

  formatCount(count: number): string {
    return count >= 1000 ? `${(count / 1000).toFixed(count % 1000 === 0 ? 0 : 1)}K` : `${count}`;
  }
}
