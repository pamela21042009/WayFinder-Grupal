import { computed, Injectable, signal } from '@angular/core';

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
  readonly notifications: AppNotification[] = [
    {
      id: 'case-update-valeria', category: 'case', title: 'Nueva actualización en un caso',
      description: 'Se compartió una nueva actualización pública del caso de Valeria Rodríguez.',
      time: 'Hace 5 min', icon: 'megaphone-outline', tone: 'green',
      image: 'assets/images/cases/case-valeria.webp', route: ['/cases', 'case-001'], unread: true,
    },
    {
      id: 'like-daniel', category: 'social', title: 'A alguien le gustó tu publicación',
      description: 'Tu publicación sobre Daniel Torres recibió un Me gusta.',
      time: 'Hace 12 min', icon: 'heart-outline', tone: 'coral',
      image: 'assets/images/cases/case-daniel.webp', route: ['/cases', 'case-002'], unread: true,
    },
    {
      id: 'comment-valeria', category: 'social', title: 'Nuevo comentario',
      description: 'Ana Torres comentó en un caso que sigues: «Espero que aparezca pronto».',
      time: 'Hace 20 min', icon: 'chatbubble-ellipses-outline', tone: 'green',
      route: ['/cases', 'case-001', 'comments'], unread: true,
    },
    {
      id: 'follow-carlos', category: 'social', title: 'Alguien te comenzó a seguir',
      description: 'Carlos M. Pérez comenzó a seguirte.',
      time: 'Hace 2 h', icon: 'person-add-outline', tone: 'sage',
      route: ['/profile/carlos-perez'], unread: false,
    },
    {
      id: 'case-alert-daniel', category: 'case', title: 'Alerta en un caso que sigues',
      description: 'Hay una nueva actualización pública del caso de Daniel Torres.',
      time: 'Hace 3 h', icon: 'alert-circle-outline', tone: 'gold',
      image: 'assets/images/cases/case-daniel.webp', route: ['/cases', 'case-002'], unread: false,
    },
    {
      id: 'invite-example', category: 'system', title: 'Invitación para colaborar',
      description: 'Tienes una invitación pendiente para colaborar en un expediente.',
      time: 'Ayer', icon: 'shield-checkmark-outline', tone: 'sage',
      route: ['/invitations', 'INV-EJEMPLO-01'], unread: false,
    },
    {
      id: 'review-update', category: 'system', title: 'Aviso sobre una solicitud',
      description: 'Hay una actualización sobre una solicitud que enviaste.',
      time: 'Ayer', icon: 'refresh-outline', tone: 'green', unread: false,
    },
  ];

  private readonly unreadRevision = signal(0);
  readonly unreadCount = computed(() => {
    this.unreadRevision();
    return this.notifications.filter((notification) => notification.unread).length;
  });

  markAsRead(id: string): void {
    const notification = this.notifications.find((item) => item.id === id);
    if (!notification?.unread) return;
    notification.unread = false;
    this.unreadRevision.update((revision) => revision + 1);
  }

  markAllAsRead(): void {
    if (!this.unreadCount()) return;
    this.notifications.forEach((notification) => notification.unread = false);
    this.unreadRevision.update((revision) => revision + 1);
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
