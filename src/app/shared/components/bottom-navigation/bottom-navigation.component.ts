import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, compass, compassOutline, home, mailOutline, personOutline } from 'ionicons/icons';
import { MessagesStore } from '../../../features/messages/data/messages.store';

addIcons({ add, compass, compassOutline, home, mailOutline, personOutline });

export type MainNavigationSection = 'home' | 'explore' | 'notifications' | 'messages' | 'profile' | 'none';

@Component({
  selector: 'app-bottom-navigation',
  templateUrl: './bottom-navigation.component.html',
  styleUrl: './bottom-navigation.component.scss',
  imports: [IonIcon, IonToast, RouterLink],
})
export class BottomNavigationComponent implements OnInit {
  private readonly messagesStore = inject(MessagesStore);
  @Input({ required: true }) activeSection!: MainNavigationSection;
  @Output() homeSelected = new EventEmitter<void>();

  toastOpen = false;
  toastMessage = '';

  ngOnInit(): void {
    void this.messagesStore.load().catch((error) => console.warn('No se pudo actualizar el contador de mensajes.', error));
  }

  get unreadMessagesCount(): number {
    return this.messagesStore.unreadMessageCount();
  }

  get unreadMessagesLabel(): string {
    return this.unreadMessagesCount > 0 ? `Mensajes, ${this.unreadMessagesCount} sin leer` : 'Mensajes';
  }

  onHomeSelected(): void {
    if (this.activeSection === 'home') {
      this.homeSelected.emit();
    }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
