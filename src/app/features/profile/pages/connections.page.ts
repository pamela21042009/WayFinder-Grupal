import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkOutline, closeCircleOutline, ellipsisVertical, informationCircleOutline, personAddOutline, personRemoveOutline, peopleOutline, searchOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { BlockedProfilesService } from '../../../core/services/blocked-profiles.service';
import { SavedContentService } from '../../../core/services/saved-content.service';

addIcons({ checkmarkOutline, closeCircleOutline, ellipsisVertical, informationCircleOutline, personAddOutline, personRemoveOutline, peopleOutline, searchOutline, shieldCheckmarkOutline });

type ConnectionsTab = 'followers' | 'following' | 'blocked';

interface ConnectionPerson {
  id: string;
  name: string;
  username: string;
  initials: string;
  following?: boolean;
}

@Component({
  selector: 'app-connections',
  templateUrl: './connections.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonToast],
})
export class ConnectionsPage {
  private readonly blockedProfiles = inject(BlockedProfilesService);
  private readonly savedContent = inject(SavedContentService);
  activeTab: ConnectionsTab = 'followers';
  searchTerm = '';
  openMenuId: string | null = null;
  toastOpen = false;
  toastMessage = '';

  followers: ConnectionPerson[] = [
    { id: 'valentina', name: 'Valentina Rodríguez', username: 'valentina_rdz', initials: 'VR', following: true },
    { id: 'carlos', name: 'Carlos Méndez', username: 'carlosmendez_23', initials: 'CM', following: true },
    { id: 'andreina', name: 'Andreina Pérez', username: 'andreina.perez', initials: 'AP' },
    { id: 'luis', name: 'Luis Martínez', username: 'luismartinez_7', initials: 'LM' },
    { id: 'daniela', name: 'Daniela Santos', username: 'daniela.santos', initials: 'DS' },
  ];

  following: ConnectionPerson[] = [
    { id: 'valentina', name: 'Valentina Rodríguez', username: 'valentina_rdz', initials: 'VR', following: true },
    { id: 'carlos', name: 'Carlos Méndez', username: 'carlosmendez_23', initials: 'CM', following: true },
    { id: 'maria', name: 'María López', username: 'maria.lopez', initials: 'ML', following: true },
  ];

  private sampleBlocked: ConnectionPerson[] = [
    { id: 'juan', name: 'Juan Pérez', username: 'juanperez_99', initials: 'JP' },
    { id: 'maria-gomez', name: 'María Gómez', username: 'mariagomez_', initials: 'MG' },
    { id: 'diego', name: 'Diego Ramírez', username: 'diegoramirez_', initials: 'DR' },
  ];

  get blocked(): ConnectionPerson[] {
    const stored = this.blockedProfiles.profiles.map((profile) => ({ id: `blocked:${profile.username}`, name: profile.displayName, username: profile.username, initials: profile.initials }));
    return [...stored, ...this.sampleBlocked.filter((sample) => !this.blockedProfiles.isBlocked(sample.username))];
  }

  get followerCount(): number { return this.followers.filter((person) => !this.blockedProfiles.isBlocked(person.username)).length; }
  get followingCount(): number { return this.following.filter((person) => !this.blockedProfiles.isBlocked(person.username)).length; }

  get people(): ConnectionPerson[] {
    const source = this.activeTab === 'followers' ? this.followers : this.activeTab === 'following' ? this.following : this.blocked;
    const visible = this.activeTab === 'blocked' ? source : source.filter((person) => !this.blockedProfiles.isBlocked(person.username));
    const term = this.searchTerm.trim().toLocaleLowerCase();
    return term ? visible.filter((person) => `${person.name} ${person.username}`.toLocaleLowerCase().includes(term)) : visible;
  }

  get searchPlaceholder(): string {
    return this.activeTab === 'followers' ? 'Buscar seguidores...' : this.activeTab === 'following' ? 'Buscar personas que sigues...' : 'Buscar cuentas bloqueadas...';
  }

  selectTab(tab: ConnectionsTab): void {
    this.activeTab = tab;
    this.searchTerm = '';
    this.openMenuId = null;
  }

  toggleMenu(personId: string, event: MouseEvent): void {
    event.stopPropagation();
    this.openMenuId = this.openMenuId === personId ? null : personId;
  }

  closeMenu(): void {
    this.openMenuId = null;
  }

  toggleFollow(person: ConnectionPerson): void {
    const shouldFollow = !person.following;
    this.followers = this.followers.map((entry) => entry.id === person.id ? { ...entry, following: shouldFollow } : entry);
    person.following = shouldFollow;
    if (!shouldFollow) {
      this.following = this.following.filter((entry) => entry.id !== person.id);
      this.notify(`Dejaste de seguir a ${person.name}.`);
    } else {
      if (!this.following.some((entry) => entry.id === person.id)) this.following = [...this.following, { ...person }];
      this.notify(`Ahora sigues a ${person.name}.`);
    }
  }

  removeFollower(person: ConnectionPerson): void {
    this.followers = this.followers.filter((entry) => entry.id !== person.id);
    this.openMenuId = null;
    this.notify(`${person.name} ya no aparece entre tus seguidores.`);
  }

  blockPerson(person: ConnectionPerson): void {
    this.followers = this.followers.filter((entry) => entry.id !== person.id);
    this.following = this.following.filter((entry) => entry.id !== person.id);
    if (this.savedContent.isFollowing(person.username)) this.savedContent.toggleFollowing(person.username);
    this.blockedProfiles.block({ username: person.username, displayName: person.name, initials: person.initials });
    this.openMenuId = null;
    this.notify(`Bloqueaste a ${person.name} en este navegador.`);
  }

  unblockPerson(person: ConnectionPerson): void {
    this.blockedProfiles.unblock(person.username);
    this.sampleBlocked = this.sampleBlocked.filter((entry) => entry.username !== person.username);
    this.openMenuId = null;
    this.notify(`Desbloqueaste a ${person.name}.`);
  }

  private notify(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
