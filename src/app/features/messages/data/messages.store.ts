import { computed, inject, Injectable, signal } from '@angular/core';
import { NotificationsStore } from '../../notifications/data/notifications.store';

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
  private readonly notifications = inject(NotificationsStore);
  readonly conversations: Conversation[] = [
    { id: 'valentina', name: 'Valentina Rodríguez', username: '@valentina_rdz', initials: 'VR', preview: 'Gracias por compartir el caso 🙏', time: '10:24 a. m.', unread: 2, online: true, image: 'assets/images/cases/case-valeria.webp' },
    { id: 'daniel', name: 'Daniel Sánchez', username: '@danielsanchez', initials: 'DS', preview: '¿Puedes dar más información?', time: '9:32 a. m.', unread: 1, image: 'assets/images/cases/case-daniel.webp' },
    { id: 'ana', name: 'Ana Torres', username: '@anatorres', initials: 'AT', preview: 'Perfecto, muchas gracias 😊', time: 'Ayer', unread: 0 },
    { id: 'maria', name: 'María López', username: '@marialopez', initials: 'ML', preview: 'Te escribo cuando tenga novedades.', time: 'Ayer', unread: 0, image: 'assets/images/cases/case-valeria.webp' },
    { id: 'jose', name: 'José Ramírez', username: '@joseramirez', initials: 'JR', preview: 'Te compartí una actualización.', time: 'Vie, 21 nov.', unread: 0, image: 'assets/images/cases/case-daniel.webp' },
    { id: 'carlos', name: 'Carlos M. Pérez', username: '@carlosperez', initials: 'CP', preview: 'Gracias por estar pendiente.', time: 'Jue, 20 nov.', unread: 0 },
  ];

  private readonly unreadRevision = signal(0);
  readonly unreadMessageCount = computed(() => {
    this.unreadRevision();
    return this.conversations.reduce((total, conversation) => total + conversation.unread, 0);
  });

  pendingRequests: MessageRequest[] = [
    { id: 'laura', name: 'Laura Gómez', username: '@lauragomez', initials: 'LG', time: 'Hace 1 h' },
    { id: 'marco', name: 'Marco Reyes', username: '@marcoreyes', initials: 'MR', time: 'Ayer' },
  ];
  sentRequests: MessageRequest[] = [];

  private readonly threads: Record<string, ChatMessage[]> = {
    valentina: [
      { id: 'v1', sender: 'them', text: '¡Hola! Gracias por seguir el caso 🙏', time: '9:12 a. m.' },
      { id: 'v2', sender: 'me', text: 'De nada, siempre estamos para ayudar 💚', time: '9:15 a. m.' },
      { id: 'v3', sender: 'them', text: 'Si tienes alguna información adicional, me avisas por aquí.', time: '9:17 a. m.' },
      { id: 'v4', sender: 'them', text: 'Este es el caso, cualquier dato puede ayudar mucho 🙏', time: '9:18 a. m.', caseId: 'case-001' },
      { id: 'v5', sender: 'me', text: 'Claro, lo tendré en cuenta 💪', time: '9:20 a. m.' },
      { id: 'v6', sender: 'them', text: 'Gracias de verdad 🙏 💚', time: '9:21 a. m.' },
    ],
    daniel: [
      { id: 'd1', sender: 'them', text: 'Hola, ¿puedes dar más información sobre el caso?', time: '9:28 a. m.' },
      { id: 'd2', sender: 'me', text: 'Claro, dime qué necesitas saber.', time: '9:30 a. m.' },
      { id: 'd3', sender: 'them', text: '¿Puedes compartir la publicación para revisarla?', time: '9:32 a. m.', caseId: 'case-002' },
    ],
    ana: [
      { id: 'a1', sender: 'me', text: 'Te compartí la actualización pública.', time: 'Ayer' },
      { id: 'a2', sender: 'them', text: 'Perfecto, muchas gracias 😊', time: 'Ayer' },
    ],
    maria: [
      { id: 'm1', sender: 'them', text: 'Te escribo cuando tenga novedades.', time: 'Ayer' },
    ],
    jose: [
      { id: 'j1', sender: 'them', text: 'Te compartí una actualización.', time: 'Vie, 21 nov.' },
    ],
    carlos: [
      { id: 'c1', sender: 'them', text: 'Gracias por estar pendiente.', time: 'Jue, 20 nov.' },
    ],
    laura: [
      { id: 'l1', sender: 'them', text: 'Hola, gracias por aceptar mi solicitud.', time: 'Ahora' },
    ],
    marco: [
      { id: 'r1', sender: 'them', text: 'Hola, quisiera conversar contigo.', time: 'Ayer' },
    ],
  };

  getConversation(id: string): Conversation | undefined {
    return this.conversations.find((conversation) => conversation.id === id);
  }

  getConversationForUsername(username: string): Conversation | undefined {
    const normalized = this.normalizeUsername(username);
    return this.conversations.find((conversation) => this.normalizeUsername(conversation.username) === normalized);
  }

  openConversationForProfile(profile: { username: string; displayName: string; initials: string; avatarUrl?: string }): string {
    const existing = this.getConversationForUsername(profile.username);
    if (existing) return existing.id;

    const id = this.normalizeUsername(profile.username) || `profile-${Date.now()}`;
    this.conversations.unshift({
      id,
      name: profile.displayName,
      username: `@${profile.username}`,
      initials: profile.initials,
      preview: 'Inicia la conversación.',
      time: 'Ahora',
      unread: 0,
      image: profile.avatarUrl,
    });
    this.threads[id] = [];
    return id;
  }

  sendRequestToProfile(profile: { username: string; displayName: string; initials: string; avatarUrl?: string }): boolean {
    if (this.getConversationForUsername(profile.username)) return false;
    const normalized = this.normalizeUsername(profile.username);
    if (this.sentRequests.some((request) => this.normalizeUsername(request.username) === normalized)) return false;

    this.sentRequests.unshift({
      id: `outgoing-${normalized}`,
      name: profile.displayName,
      username: `@${profile.username}`,
      initials: profile.initials,
      time: 'Ahora',
      image: profile.avatarUrl,
      direction: 'outgoing',
    });
    return true;
  }

  hasPendingRequestTo(username: string): boolean {
    const normalized = this.normalizeUsername(username);
    return this.sentRequests.some((request) => this.normalizeUsername(request.username) === normalized);
  }

  cancelSentRequest(id: string): void {
    this.sentRequests = this.sentRequests.filter((request) => request.id !== id);
  }

  /** Called when the messaging backend confirms the recipient accepted an outgoing request. */
  handleOutgoingRequestAccepted(username: string): string | undefined {
    const request = this.sentRequests.find((item) => this.normalizeUsername(item.username) === this.normalizeUsername(username));
    if (!request) return undefined;

    this.sentRequests = this.sentRequests.filter((item) => item.id !== request.id);
    const id = this.openConversationForProfile({
      username: request.username.replace(/^@/, ''),
      displayName: request.name,
      initials: request.initials,
      avatarUrl: request.image,
    });
    this.notifications.addMessageRequestAccepted(request.name, id);
    return id;
  }

  private normalizeUsername(username: string): string {
    return username.replace(/^@/, '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
  }

  getThread(id: string): ChatMessage[] {
    return this.threads[id] ?? (this.threads[id] = []);
  }

  markAsRead(id: string): void {
    const conversation = this.getConversation(id);
    if (conversation?.unread) {
      conversation.unread = 0;
      this.unreadRevision.update((revision) => revision + 1);
    }
  }

  acceptRequest(id: string): boolean {
    const request = this.pendingRequests.find((item) => item.id === id);
    if (!request) return false;
    this.pendingRequests = this.pendingRequests.filter((item) => item.id !== id);
    this.conversations.unshift({
      ...request,
      preview: 'Ahora pueden conversar.',
      time: 'Ahora',
      unread: 0,
    });
    return true;
  }

  declineRequest(id: string): void {
    this.pendingRequests = this.pendingRequests.filter((item) => item.id !== id);
  }

  send(id: string, text: string, imageUrl?: string): void {
    const thread = this.getThread(id);
    const time = new Intl.DateTimeFormat('es-DO', { hour: 'numeric', minute: '2-digit' }).format(new Date());
    thread.push({ id: `${id}-${Date.now()}`, sender: 'me', text: text.trim(), time, imageUrl });
    const conversation = this.getConversation(id);
    if (conversation) {
      conversation.preview = text.trim() || 'Imagen adjunta';
      conversation.time = time;
      conversation.unread = 0;
    }
  }
}
