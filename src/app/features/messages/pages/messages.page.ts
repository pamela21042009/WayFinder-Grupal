import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
  activeTab: MessagesTab = 'chats';
  requestDirection: RequestDirection = 'received';
  searchTerm = '';
  toastOpen = false;
  toastMessage = '';

  get conversations(): Conversation[] { return this.store.conversations; }
  get pendingRequests(): MessageRequest[] { return this.store.pendingRequests; }
  get sentRequests(): MessageRequest[] { return this.store.sentRequests; }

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

  acceptRequest(requestId: string): void {
    if (!this.store.acceptRequest(requestId)) return;
    this.activeTab = 'chats';
    this.showToast('Solicitud aceptada.');
  }

  declineRequest(requestId: string): void {
    this.store.declineRequest(requestId);
    this.showToast('Solicitud eliminada.');
  }

  cancelSentRequest(requestId: string): void {
    this.store.cancelSentRequest(requestId);
    this.showToast('Solicitud cancelada.');
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
