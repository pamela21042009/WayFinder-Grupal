import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  chatbubblesOutline,
  closeOutline,
  createOutline,
  personAddOutline,
  searchOutline,
} from 'ionicons/icons';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { MessagesStore, type Conversation, type MessageRequest } from '../data/messages.store';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

addIcons({ chatbubblesOutline, closeOutline, createOutline, personAddOutline, searchOutline });

type MessagesTab = 'chats' | 'requests';
type RequestDirection = 'received' | 'sent';

@Component({
  selector: 'app-messages',
  templateUrl: './messages.page.html',
  imports: [BottomNavigationComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink],
})
export class MessagesPage {
  readonly store = inject(MessagesStore);
  private readonly router = inject(Router);
  private readonly liveSync = inject(LiveDataSyncService);
  private readonly refreshRevision = signal(0);
  activeTab: MessagesTab = 'chats';
  requestDirection: RequestDirection = 'received';
  searchTerm = '';
  toastOpen = false;
  toastMessage = '';
  private pollTimer?: ReturnType<typeof setInterval>;
  private pollInFlight = false;
  private stopLiveWatch?: () => void;

  async ionViewWillEnter(): Promise<void> {
    this.stopPolling();
    try { await this.store.load(true); this.refreshRevision.update((value) => value + 1); }
    catch (error) {
      console.error('No se pudieron cargar las conversaciones.', error);
      this.showToast('No se pudieron cargar los mensajes. Revisa la conexión.');
    }
    this.stopLiveWatch = this.liveSync.watch(['notifications', 'resume'], () => void this.refreshMessages());
    this.startPolling();
  }

  ionViewWillLeave(): void {
    this.stopPolling();
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
  }

  get conversations(): Conversation[] { this.refreshRevision(); return this.store.conversations; }
  get pendingRequests(): MessageRequest[] { this.refreshRevision(); return this.store.pendingRequests; }
  get sentRequests(): MessageRequest[] { this.refreshRevision(); return this.store.sentRequests; }

  get filteredConversations(): Conversation[] {
    const term = this.searchTerm.trim().toLocaleLowerCase();
    return term ? this.conversations.filter(({ name, preview }) => `${name} ${preview}`.toLocaleLowerCase().includes(term)) : this.conversations;
  }

  get filteredRequests(): MessageRequest[] {
    const term = this.searchTerm.trim().toLocaleLowerCase();
    return term ? this.pendingRequests.filter(({ name }) => name.toLocaleLowerCase().includes(term)) : this.pendingRequests;
  }

  get filteredSentRequests(): MessageRequest[] {
    const term = this.searchTerm.trim().toLocaleLowerCase();
    return term ? this.sentRequests.filter(({ name }) => name.toLocaleLowerCase().includes(term)) : this.sentRequests;
  }

  selectTab(tab: MessagesTab): void {
    this.activeTab = tab;
    if (tab === 'requests') this.requestDirection = 'received';
    this.searchTerm = '';
  }

  selectRequestDirection(direction: RequestDirection): void {
    this.requestDirection = direction;
    this.searchTerm = '';
  }

  async acceptRequest(requestId: string): Promise<void> {
    try {
      await this.store.acceptRequest(requestId);
      await this.router.navigate(['/messages', requestId]);
    } catch (error) {
      console.error('No se pudo aceptar la solicitud de mensaje.', error);
      this.showToast('No se pudo aceptar la solicitud. Inténtalo de nuevo.');
    }
  }

  private startPolling(): void {
    this.pollTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) void this.refreshMessages();
    }, 30_000);
  }

  private stopPolling(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = undefined;
  }

  private async refreshMessages(): Promise<void> {
    if (this.pollInFlight) return;
    this.pollInFlight = true;
    try {
      await this.store.load(true);
      this.refreshRevision.update((value) => value + 1);
    } catch (error) {
      console.error('No se pudieron actualizar los mensajes.', error);
    } finally {
      this.pollInFlight = false;
    }
  }

  async declineRequest(requestId: string): Promise<void> {
    try { await this.store.declineRequest(requestId); this.showToast('Solicitud eliminada.'); }
    catch { this.showToast('No se pudo eliminar la solicitud.'); }
  }

  async cancelSentRequest(requestId: string): Promise<void> {
    try { await this.store.cancelSentRequest(requestId); this.showToast('Solicitud cancelada.'); }
    catch { this.showToast('No se pudo cancelar la solicitud.'); }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
