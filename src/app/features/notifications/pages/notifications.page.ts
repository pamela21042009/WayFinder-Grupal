import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  checkmarkOutline,
  chatbubbleEllipsesOutline,
  chevronForwardOutline,
  heartOutline,
  megaphoneOutline,
  notificationsOutline,
  personAddOutline,
  refreshOutline,
  shieldCheckmarkOutline,
  timeOutline,
} from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { NotificationsStore, type AppNotification, type NotificationCategory } from '../data/notifications.store';

addIcons({
  alertCircleOutline,
  checkmarkOutline,
  chatbubbleEllipsesOutline,
  chevronForwardOutline,
  heartOutline,
  megaphoneOutline,
  notificationsOutline,
  personAddOutline,
  refreshOutline,
  shieldCheckmarkOutline,
  timeOutline,
});

type NotificationFilter = 'all' | NotificationCategory;

@Component({
  selector: 'app-notifications',
  templateUrl: './notifications.page.html',
  imports: [BrandMarkComponent, BottomNavigationComponent, IonContent, IonIcon, IonToast],
})
export class NotificationsPage {
  private readonly router = inject(Router);
  readonly store = inject(NotificationsStore);

  activeFilter: NotificationFilter = 'all';
  toastOpen = false;
  toastMessage = '';

  readonly filters: { id: NotificationFilter; label: string; icon?: string }[] = [
    { id: 'all', label: 'Todas', icon: 'notifications-outline' },
    { id: 'case', label: 'Casos', icon: 'megaphone-outline' },
    { id: 'social', label: 'Social', icon: 'heart-outline' },
    { id: 'system', label: 'Alertas', icon: 'shield-checkmark-outline' },
  ];

  async ionViewWillEnter(): Promise<void> {
    try { await this.store.loadFromServer(); }
    catch (error) {
      console.error('No se pudieron cargar las notificaciones.', error);
      this.showToast('No se pudieron cargar los avisos. Revisa la conexión.');
    }
  }


  get notifications(): AppNotification[] { this.store.revision(); return this.store.notifications; }

  get visibleNotifications(): AppNotification[] {
    return this.activeFilter === 'all'
      ? this.notifications
      : this.notifications.filter((notification) => notification.category === this.activeFilter);
  }

  get unreadCount(): number {
    return this.store.unreadCount();
  }

  selectFilter(filter: NotificationFilter): void {
    this.activeFilter = filter;
  }

  async markAllAsRead(): Promise<void> {
    if (!this.unreadCount) return;
    try {
      await this.store.markAllAsRead();
      this.showToast('Todos los avisos quedaron marcados como leídos.');
    } catch { this.showToast('No se pudieron actualizar los avisos. Inténtalo de nuevo.'); }
  }

  async openNotification(notification: AppNotification): Promise<void> {
    try { await this.store.markAsRead(notification.id); }
    catch { this.showToast('No se pudo actualizar el aviso, pero puedes abrir su contenido.'); }
    if (notification.route) {
      void this.router.navigate(notification.route);
      return;
    }
    this.showToast('Este aviso es informativo y no tiene una pantalla asociada.');
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
