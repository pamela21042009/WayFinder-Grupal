import { computed, inject, Injectable, signal } from '@angular/core';
import { SocialBackendService } from '../../../core/services/social-backend.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

export type NotificationCategory = 'case' | 'social' | 'system';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  description: string;
  time: string;
  icon: string;
  tone: 'green' | 'coral' | 'gold' | 'sage';
  image?: string;
  route?: string[];
  unread: boolean;
}

@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private readonly social = inject(SocialBackendService);
  private readonly liveSync = inject(LiveDataSyncService);
  readonly notifications: AppNotification[] = [];

  private readonly unreadRevision = signal(0);
  readonly revision = computed(() => this.unreadRevision());
  readonly unreadCount = computed(() => {
    this.unreadRevision();
    return this.notifications.filter((notification) => notification.unread).length;
  });
  private liveRefreshTimer?: ReturnType<typeof setInterval>;
  private liveRefreshInFlight = false;
  private hasLoadedOnce = false;

  async loadFromServer(): Promise<boolean> {
    const previousIds = new Set(this.notifications.map((notification) => notification.id));
    const rows = await this.social.listNotifications();
    const actorIds = [...new Set(rows.flatMap((row) => row.actor_user_id ? [row.actor_user_id] : []))];
    const profiles = await this.social.getProfilesByIds(actorIds);
    const actors = new Map(profiles.map((profile) => [profile.user_id, profile]));
    const mapped = rows.map((row): AppNotification => {
      const actor = row.actor_user_id ? actors.get(row.actor_user_id) : undefined;
      const actorName = actor?.display_name ?? 'Una persona';
      const caseRoute = row.case_id ? ['/cases', row.case_id] : undefined;
      const event = row.event_type;
      const definitions: Record<string, Pick<AppNotification, 'category' | 'title' | 'description' | 'icon' | 'tone'>> = {
        new_follower: { category: 'social', title: 'Nuevo seguidor', description: `${actorName} comenzó a seguirte.`, icon: 'person-add-outline', tone: 'sage' },
        case_followed_update: { category: 'case', title: 'Actualización en un caso que sigues', description: 'Se publicó una novedad en un caso que sigues.', icon: 'megaphone-outline', tone: 'green' },
        case_comment: { category: 'social', title: 'Nuevo comentario', description: `${actorName} comentó en uno de tus casos.`, icon: 'chatbubble-ellipses-outline', tone: 'green' },
        comment_reply: { category: 'social', title: 'Nueva respuesta', description: `${actorName} respondió a tu comentario.`, icon: 'chatbubble-ellipses-outline', tone: 'green' },
        case_reaction: { category: 'social', title: 'Nueva reacción', description: `${actorName} reaccionó a una publicación tuya.`, icon: 'heart-outline', tone: 'coral' },
        comment_reaction: { category: 'social', title: 'Nueva reacción', description: `${actorName} reaccionó a tu comentario.`, icon: 'heart-outline', tone: 'coral' },
        message_request: { category: 'social', title: 'Solicitud de mensaje', description: `${actorName} quiere iniciar una conversación contigo.`, icon: 'chatbubble-ellipses-outline', tone: 'green' },
        message_request_accepted: { category: 'social', title: 'Solicitud aceptada', description: `${actorName} aceptó tu solicitud. Ya pueden conversar.`, icon: 'chatbubble-ellipses-outline', tone: 'green' },
        new_message: { category: 'social', title: 'Nuevo mensaje', description: `Recibiste un mensaje de ${actorName}.`, icon: 'chatbubble-ellipses-outline', tone: 'green' },
        case_invitation: { category: 'case', title: 'Invitación a un expediente', description: `${actorName} te invitó a colaborar en un expediente.`, icon: 'mail-outline', tone: 'green' },
      };
      const definition = definitions[event] ?? { category: 'system' as const, title: 'Aviso', description: 'Tienes una notificación nueva.', icon: 'notifications-outline', tone: 'sage' as const };
      let route = caseRoute;
      if (event === 'case_invitation') route = ['/account/invitations'];
      if (['case_comment', 'comment_reply'].includes(event) && row.case_id) route = ['/cases', row.case_id, 'comments'];
      if (event === 'new_follower' && actor?.username) route = ['/profile', actor.username];
      if (row.conversation_id) route = event === 'message_request'
        ? ['/messages']
        : ['/messages', row.conversation_id];
      return {
        id: row.id, ...definition, time: this.relativeTime(row.created_at), route,
        unread: !row.read_at,
      };
    });
    this.notifications.splice(0, this.notifications.length, ...mapped);
    this.unreadRevision.update((revision) => revision + 1);
    const newMessageArrived = this.hasLoadedOnce && rows.some((row) => row.event_type === 'new_message' && !previousIds.has(row.id));
    this.hasLoadedOnce = true;
    return newMessageArrived;
  }

  startLiveUpdates(onNewMessage: () => Promise<void>): void {
    if (this.liveRefreshTimer) return;
    void this.refreshLiveData(onNewMessage);
    this.liveSync.watch(['notifications', 'resume'], () => {
      void this.refreshLiveData(onNewMessage);
    });
    this.liveRefreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) {
        void this.refreshLiveData(onNewMessage);
      }
    }, 30_000);
  }

  private async refreshLiveData(onNewMessage: () => Promise<void>): Promise<void> {
    if (this.liveRefreshInFlight) return;
    this.liveRefreshInFlight = true;
    try {
      const newMessageArrived = await this.loadFromServer();
      if (newMessageArrived) await onNewMessage();
    } catch (error) {
      console.warn('No se pudieron sincronizar los avisos en segundo plano.', error);
    } finally {
      this.liveRefreshInFlight = false;
    }
  }

  async markAsRead(id: string): Promise<void> {
    const notification = this.notifications.find((item) => item.id === id);
    if (!notification?.unread) return;
    await this.social.markNotificationRead(id);
    notification.unread = false;
    this.unreadRevision.update((revision) => revision + 1);
  }

  async markAllAsRead(): Promise<void> {
    if (!this.unreadCount()) return;
    await Promise.all(this.notifications.filter((item) => item.unread).map((item) => this.social.markNotificationRead(item.id)));
    this.notifications.forEach((notification) => notification.unread = false);
    this.unreadRevision.update((revision) => revision + 1);
  }

  private relativeTime(value: string): string {
    const elapsed = (Date.now() - new Date(value).getTime()) / 1000;
    const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [['day', 86400], ['hour', 3600], ['minute', 60]];
    const formatter = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
    for (const [unit, seconds] of units) if (elapsed >= seconds) return formatter.format(-Math.round(elapsed / seconds), unit);
    return 'Ahora';
  }

  addMessageRequestAccepted(name: string, conversationId: string): void {
    const id = `message-request-accepted-${conversationId}`;
    if (this.notifications.some((notification) => notification.id === id)) return;

    this.notifications.unshift({
      id,
      category: 'social',
      title: 'Solicitud de mensaje aceptada',
      description: `${name} aceptó tu solicitud. Ya puedes conversar por el chat.`,
      time: 'Ahora',
      icon: 'chatbubble-ellipses-outline',
      tone: 'green',
      route: ['/messages', conversationId],
      unread: true,
    });
    this.unreadRevision.update((revision) => revision + 1);
  }

  addAccountRestrictionNotice(restrictionId: string): void {
    const id = `account-restriction-active-${restrictionId}`;
    if (this.notifications.some((notification) => notification.id === id)) return;
    this.notifications.unshift({
      id, category: 'system', title: 'Aviso sobre tu cuenta',
      description: 'Hay una medida temporal que limita algunas funciones. Consulta los detalles y las opciones de revisión.',
      time: 'Ahora', icon: 'shield-checkmark-outline', tone: 'gold',
      route: ['/account/restricted'], unread: true,
    });
    this.unreadRevision.update((revision) => revision + 1);
  }

  addRestrictionReviewNotice(approved: boolean): void {
    const id = `restriction-review-${approved ? 'approved' : 'declined'}-${Date.now()}`;
    this.notifications.unshift({
      id, category: 'system', title: approved ? 'Restricción levantada' : 'Revisión completada',
      description: approved ? 'La revisión levantó la restricción de tu cuenta.' : 'La revisión mantuvo la restricción vigente. Puedes consultar su fecha de finalización.',
      time: 'Ahora', icon: 'information-circle-outline', tone: approved ? 'green' : 'gold',
      route: ['/account/restricted'], unread: true,
    });
    this.unreadRevision.update((revision) => revision + 1);
  }
}
