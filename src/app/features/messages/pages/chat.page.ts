import { Location } from '@angular/common';
import { Component, CUSTOM_ELEMENTS_SCHEMA, ViewChild, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonIcon, IonModal, IonSpinner, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  calendarClearOutline,
  chatbubbleEllipsesOutline,
  checkmarkDoneOutline,
  chevronForwardOutline,
  closeOutline,
  ellipsisVerticalOutline,
  happyOutline,
  imageOutline,
  locationOutline,
  notificationsOffOutline,
  notificationsOutline,
  searchOutline,
  sendOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { MessagesStore, type ChatMessage, type Conversation } from '../data/messages.store';
import 'emoji-picker-element';
import { AccountRestrictionService } from '../../../core/services/account-restriction.service';

addIcons({
  calendarClearOutline,
  chatbubbleEllipsesOutline,
  checkmarkDoneOutline,
  chevronForwardOutline,
  closeOutline,
  ellipsisVerticalOutline,
  happyOutline,
  imageOutline,
  locationOutline,
  notificationsOffOutline,
  notificationsOutline,
  searchOutline,
  sendOutline,
  shieldCheckmarkOutline,
});

@Component({
  selector: 'app-chat',
  templateUrl: './chat.page.html',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonFooter, IonIcon, IonModal, IonSpinner, IonToast, RouterLink],
})
export class ChatPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly store = inject(MessagesStore);
  readonly restrictions = inject(AccountRestrictionService);
  @ViewChild(IonContent) private content?: IonContent;

  readonly conversationId = this.route.snapshot.paramMap.get('id') ?? '';
  readonly conversation = signal<Conversation | undefined>(undefined);
  readonly isLoading = signal(true);
  readonly thread = signal<ChatMessage[]>([]);
  draft = '';
  muted = false;
  menuOpen = false;
  toastOpen = false;
  toastMessage = '';
  pendingImageUrl = '';
  private pendingImageFile?: File;
  private pollTimer?: ReturnType<typeof setInterval>;
  private unsubscribeRealtime?: () => void;
  private pollInFlight = false;
  emojiPickerOpen = false;
  imagePreviewUrl = '';
  imagePreviewAlt = '';
  readonly emojiPickerI18n = {
    categories: {
      custom: 'Personalizados',
      'smileys-emotion': 'Emoticonos y emociones',
      'people-body': 'Personas y cuerpo',
      'animals-nature': 'Animales y naturaleza',
      'food-drink': 'Comida y bebida',
      'travel-places': 'Viajes y lugares',
      activities: 'Actividades',
      objects: 'Objetos',
      symbols: 'Símbolos',
      flags: 'Banderas',
    },
    categoriesLabel: 'Categorías',
    emojiUnsupportedMessage: 'Este dispositivo no admite emojis de color.',
    favoritesLabel: 'Favoritos',
    loadingMessage: 'Cargando emojis…',
    networkErrorMessage: 'No se pudieron cargar los emojis. Revisa tu conexión.',
    regionLabel: 'Selector de emojis',
    searchDescription: 'Usa las flechas para recorrer los resultados y Enter para elegir.',
    searchLabel: 'Buscar emoji',
    searchResultsLabel: 'Resultados de búsqueda',
    skinToneDescription: 'Elige un tono de piel.',
    skinToneLabel: 'Elegir tono de piel',
    skinTones: ['Predeterminado', 'Claro', 'Claro medio', 'Medio', 'Oscuro medio', 'Oscuro'],
    skinTonesLabel: 'Tonos de piel',
  };

  ionViewWillEnter(): void {
    void this.loadConversation();
  }

  ionViewWillLeave(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = undefined;
    this.unsubscribeRealtime?.();
    this.unsubscribeRealtime = undefined;
  }

  private async loadConversation(): Promise<void> {
    try {
      // A request may have become active since the store's short-lived cache was loaded.
      // Always refresh before deciding that a deep-linked conversation is unavailable.
      await this.store.load(true);
      const conversation = this.store.getConversation(this.conversationId);
      this.conversation.set(conversation);
      if (!conversation) return;
      await this.store.loadThread(this.conversationId);
      this.thread.set(this.store.getThread(this.conversationId));
      this.startPolling();
    } catch (error) {
      console.error('No se pudo cargar la conversación.', error);
      this.showToast('No se pudo cargar el chat. Revisa la conexión.');
    } finally {
      this.isLoading.set(false);
    }
  }

  private startPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.unsubscribeRealtime?.();
    this.unsubscribeRealtime = this.store.subscribeToMessages(this.conversationId, () => void this.refreshChat());
    // Realtime delivers messages immediately; this low-frequency refresh is a
    // resilient fallback for interrupted WebSocket connections.
    this.pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible') void this.refreshChat();
    }, 30_000);
  }

  private async refreshChat(): Promise<void> {
    if (this.pollInFlight || !this.conversation()) return;
    this.pollInFlight = true;
    try {
      await Promise.all([this.store.load(true), this.store.refreshThread(this.conversationId)]);
      this.conversation.set(this.store.getConversation(this.conversationId));
      this.thread.set(this.store.getThread(this.conversationId));
    } catch (error) {
      console.error('No se pudieron actualizar los mensajes del chat.', error);
    } finally {
      this.pollInFlight = false;
    }
  }

  get canSend(): boolean {
    return this.restrictions.canUse('message') && Boolean(this.draft.trim() || this.pendingImageUrl);
  }

  caseFor(caseId?: string): PublicCaseDetail | undefined {
    return publicCaseDetails.find((item) => item.id === caseId);
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/messages');
  }

  toggleMute(): void {
    this.muted = !this.muted;
    this.menuOpen = false;
    this.showToast(this.muted ? 'Avisos silenciados para esta conversación.' : 'Avisos activados para esta conversación.');
  }

  onEmojiClick(event: Event): void {
    const emoji = (event as CustomEvent<{ unicode?: string }>).detail?.unicode;
    if (!emoji) return;
    const separator = this.draft && !/\s$/.test(this.draft) ? ' ' : '';
    this.draft = `${this.draft}${separator}${emoji}`;
  }

  openImagePreview(url: string, alt: string): void {
    this.imagePreviewUrl = url;
    this.imagePreviewAlt = alt;
  }

  closeImagePreview(): void {
    this.imagePreviewUrl = '';
    this.imagePreviewAlt = '';
  }

  selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.showToast('Elige una imagen JPG, PNG o WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      this.showToast('La imagen debe pesar 10 MB o menos.');
      return;
    }
    if (this.pendingImageUrl) URL.revokeObjectURL(this.pendingImageUrl);
    this.pendingImageUrl = URL.createObjectURL(file);
    this.pendingImageFile = file;
  }

  removePendingImage(): void {
    if (this.pendingImageUrl) URL.revokeObjectURL(this.pendingImageUrl);
    this.pendingImageUrl = '';
    this.pendingImageFile = undefined;
  }

  sendOnEnter(event: Event): void {
    if ((event as KeyboardEvent).shiftKey) return;
    event.preventDefault();
    this.sendMessage();
  }

  async sendMessage(): Promise<void> {
    if (!this.restrictions.canUse('message')) return;
    if (!this.conversation() || !this.canSend) return;
    try {
      await this.store.send(this.conversationId, this.draft, this.pendingImageFile);
      this.draft = '';
      this.removePendingImage();
      this.thread.set(this.store.getThread(this.conversationId));
      this.conversation.set(this.store.getConversation(this.conversationId));
      requestAnimationFrame(() => void this.content?.scrollToBottom(180));
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : 'No se pudo enviar el mensaje.');
    }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
