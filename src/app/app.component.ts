import { Component } from '@angular/core';
import { inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { AppThemeService } from './core/services/app-theme.service';
import { MessagesStore } from './features/messages/data/messages.store';
import { NotificationsStore } from './features/notifications/data/notifications.store';
import { LiveDataSyncService } from './core/services/live-data-sync.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  private readonly messages = inject(MessagesStore);
  private readonly notifications = inject(NotificationsStore);
  private readonly liveDataSync = inject(LiveDataSyncService);

  constructor(_theme: AppThemeService) {
    this.liveDataSync.start();
    this.notifications.startLiveUpdates(async () => {
      try { await this.messages.load(true); }
      catch (error) { console.warn('No se pudo actualizar el contador de mensajes.', error); }
    });
  }
}
