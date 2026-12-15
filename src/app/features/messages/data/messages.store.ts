import { computed, inject, Injectable, signal } from '@angular/core';
import { PrivateMessagesService, type PrivateConversation, type PrivateMessage } from '../../../core/services/private-messages.service';

export interface Conversation {
  id: string;
  name: string;
  username: string;
  initials: string;
  preview: string;
  time: string;
  unread: number;
  online?: boolean;
  image?: string;
}

export interface MessageRequest {
  id: string;
  name: string;
  username: string;
  initials: string;
  time: string;
  image?: string;
  direction?: 'incoming' | 'outgoing';
}

export interface ChatMessage {
  id: string;
  sender: 'them' | 'me';
  text: string;
  time: string;
  caseId?: string;
  imageUrl?: string;
}

@Injectable({ providedIn: 'root' })
export class MessagesStore {
  private readonly backend = inject(PrivateMessagesService);
  readonly conversations: Conversation[] = [];
  pendingRequests: MessageRequest[] = [];
  sentRequests: MessageRequest[] = [];
  private readonly threads = new Map<string, ChatMessage[]>();
  private readonly unreadRevision = signal(0);
  private currentUserId = '';
  private lastLoadedAt = 0;
  readonly unreadMessageCount = computed(() => {
    this.unreadRevision();
    return this.conversations.reduce((total, conversation) => total + conversation.unread, 0);
  });

  async load(force = false): Promise<void> {
    if (!force && Date.now() - this.lastLoadedAt < 15_000) return;
    const [conversations, received, sent] = await Promise.all([
      this.backend.listConversations(), this.backend.listRequests('received'), this.backend.listRequests('sent'),
    ]);
    this.conversations.splice(0, this.conversations.length, ...conversations.map((row) => this.toConversation(row)));
    this.pendingRequests = received.map((row) => this.toRequest(row, 'incoming'));
    this.sentRequests = sent.map((row) => this.toRequest(row, 'outgoing'));
    this.lastLoadedAt = Date.now();
    this.unreadRevision.update((revision) => revision + 1);
  }

  getConversation(id: string): Conversation | undefined { return this.conversations.find((item) => item.id === id); }
  getConversationForUsername(username: string): Conversation | undefined {
    const key = this.normalize(username);
    return this.conversations.find((item) => this.normalize(item.username) === key);
  }
  getThread(id: string): ChatMessage[] { return this.threads.get(id) ?? []; }

  async loadThread(id: string): Promise<void> {
    this.currentUserId = await this.backend.getCurrentUserId();
    const messages = await this.backend.listMessages(id);
    this.threads.set(id, messages.map((message) => this.toChatMessage(message)));
    await this.backend.markRead(id);
    const conversation = this.getConversation(id);
    if (conversation) conversation.unread = 0;
    this.unreadRevision.update((revision) => revision + 1);
  }

  async refreshThread(id: string): Promise<void> {
    this.currentUserId = await this.backend.getCurrentUserId();
    const messages = await this.backend.listMessages(id);
    this.threads.set(id, messages.map((message) => this.toChatMessage(message)));
    this.unreadRevision.update((revision) => revision + 1);
  }

  subscribeToMessages(id: string, onMessage: () => void): () => void {
    return this.backend.subscribeToMessages(id, onMessage);
  }

  async openConversationForProfile(profile: { username: string }): Promise<{ id: string; active: boolean }> {
    const result = await this.backend.createRequest(profile.username);
    await this.load(true);
    return { id: result.conversationId, active: result.active };
  }

  hasPendingRequestTo(username: string): boolean {
    return this.sentRequests.some((request) => this.normalize(request.username) === this.normalize(username));
  }

  async acceptRequest(id: string): Promise<void> { await this.backend.acceptRequest(id); await this.load(true); }
  async declineRequest(id: string): Promise<void> { await this.backend.declineRequest(id); await this.load(true); }
  async cancelSentRequest(id: string): Promise<void> { await this.backend.cancelRequest(id); await this.load(true); }

  async markAsRead(id: string): Promise<void> {
    await this.backend.markRead(id);
    const conversation = this.getConversation(id);
    if (conversation) conversation.unread = 0;
    this.unreadRevision.update((revision) => revision + 1);
  }

  async send(id: string, text: string, image?: File): Promise<void> {
    await this.backend.sendMessage(id, text, image);
    await this.loadThread(id);
    await this.load(true);
  }

  private toConversation(row: PrivateConversation): Conversation {
    const latest = row.latest_message;
    return {
      id: row.id,
      name: row.peer.display_name,
      username: `@${row.peer.username}`,
      initials: this.initials(row.peer.display_name),
      preview: latest?.body || (latest?.attachment_path ? 'Imagen adjunta' : 'Inicia la conversación.'),
      time: this.formatTime(latest?.created_at ?? row.updated_at),
      unread: row.unread_count,
      image: this.backend.getAvatarUrl(row.peer.avatar_public_path),
    };
  }

  private toRequest(row: { id: string; created_at: string; peer: { username: string; display_name: string; avatar_public_path: string | null } }, direction: 'incoming' | 'outgoing'): MessageRequest {
    return {
      id: row.id,
      name: row.peer.display_name,
      username: `@${row.peer.username}`,
      initials: this.initials(row.peer.display_name),
      time: this.formatTime(row.created_at),
      image: this.backend.getAvatarUrl(row.peer.avatar_public_path),
      direction,
    };
  }

  private toChatMessage(row: PrivateMessage): ChatMessage {
    return {
      id: row.id,
      sender: row.sender_user_id === this.currentUserId ? 'me' : 'them',
      text: row.body ?? '',
      time: this.formatTime(row.created_at),
      imageUrl: row.attachment_url,
    };
  }

  private initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'WF';
  }

  private normalize(username: string): string { return username.trim().replace(/^@/, '').toLowerCase(); }
  private formatTime(value: string): string {
    return new Intl.DateTimeFormat('es-DO', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));
  }
}
