import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkOutline, closeCircleOutline, ellipsisVertical, personAddOutline, personRemoveOutline, peopleOutline, searchOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { BlockedProfilesService } from '../../../core/services/blocked-profiles.service';
import { SavedContentService } from '../../../core/services/saved-content.service';
import { SocialBackendService } from '../../../core/services/social-backend.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';

addIcons({ checkmarkOutline, closeCircleOutline, ellipsisVertical, personAddOutline, personRemoveOutline, peopleOutline, searchOutline, shieldCheckmarkOutline });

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
  private readonly social = inject(SocialBackendService);
  private readonly liveSync = inject(LiveDataSyncService);
  private readonly refreshRevision = signal(0);
  activeTab: ConnectionsTab = 'followers';
  searchTerm = '';
  openMenuId: string | null = null;
  toastOpen = false;
  toastMessage = '';

  followers: ConnectionPerson[] = [];
  following: ConnectionPerson[] = [];
  private serverBlocked: ConnectionPerson[] = [];
  private refreshTimer?: ReturnType<typeof setInterval>;
  private stopLiveWatch?: () => void;
  private refreshInFlight = false;
  private readonly pendingFollowIds = new Set<string>();

  async ionViewWillEnter(): Promise<void> {
    this.stopAutoRefresh();
    await this.loadConnections(true);
    this.stopLiveWatch = this.liveSync.watch(['connections', 'resume'], () => void this.loadConnections(false));
    this.refreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && !this.liveSync.realtimeConnected()) void this.loadConnections(false);
    }, 30_000);
  }

  ionViewWillLeave(): void {
    this.stopAutoRefresh();
  }

  private async loadConnections(showError: boolean): Promise<void> {
    if (this.refreshInFlight || this.pendingFollowIds.size) return;
    this.refreshInFlight = true;
    try {
      const [followerIds, followingIds, blocked] = await Promise.all([
        this.social.getUserFollowsProfileIds('followers'),
        this.social.getUserFollowsProfileIds('following'),
        this.social.getBlockedProfiles(),
      ]);
      const [followerProfiles, followingProfiles] = await Promise.all([
        this.social.getProfilesByIds(followerIds), this.social.getProfilesByIds(followingIds),
      ]);
      this.followers = followerProfiles.map((profile) => this.toPerson(profile, followingIds.includes(profile.user_id)));
      this.following = followingProfiles.map((profile) => this.toPerson(profile, true));
      this.serverBlocked = blocked.map((profile) => ({ id: `blocked:${profile.username}`, name: profile.display_name, username: profile.username, initials: this.initials(profile.display_name) }));
      this.refreshRevision.update((revision) => revision + 1);
    } catch (error) {
      if (showError) {
        console.error('No se pudieron cargar tus conexiones.', error);
        this.notify('No se pudieron cargar tus conexiones. Revisa la conexión.');
      }
    } finally {
      this.refreshInFlight = false;
    }
  }

  private stopAutoRefresh(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshTimer = undefined;
    this.stopLiveWatch?.();
    this.stopLiveWatch = undefined;
  }

  get blocked(): ConnectionPerson[] {
    this.refreshRevision();
    const stored = this.blockedProfiles.profiles.map((profile) => ({ id: `blocked:${profile.username}`, name: profile.displayName, username: profile.username, initials: profile.initials }));
    return [...this.serverBlocked, ...stored.filter((item) => !this.serverBlocked.some((serverItem) => serverItem.username === item.username))];
  }

  get followerCount(): number { this.refreshRevision(); return this.followers.filter((person) => !this.blockedProfiles.isBlocked(person.username)).length; }
  get followingCount(): number { this.refreshRevision(); return this.following.filter((person) => !this.blockedProfiles.isBlocked(person.username)).length; }

  get people(): ConnectionPerson[] {
    this.refreshRevision();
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

  async toggleFollow(person: ConnectionPerson): Promise<void> {
    if (this.pendingFollowIds.has(person.id)) return;
    const shouldFollow = !Boolean(person.following);
    const previousFollowers = this.followers;
    const previousFollowing = this.following;
    this.pendingFollowIds.add(person.id);
    this.followers = this.followers.map((entry) => entry.id === person.id ? { ...entry, following: shouldFollow } : entry);
    if (!shouldFollow) {
      this.following = this.following.filter((entry) => entry.id !== person.id);
    } else if (!this.following.some((entry) => entry.id === person.id)) {
      this.following = [...this.following, { ...person, following: true }];
    }
    this.refreshRevision.update((revision) => revision + 1);
    try {
      await this.savedContent.setFollowing(person.username, shouldFollow);
      this.notify(shouldFollow ? `Ahora sigues a ${person.name}.` : `Dejaste de seguir a ${person.name}.`);
    } catch {
      this.followers = previousFollowers;
      this.following = previousFollowing;
      this.notify('No se pudo actualizar el seguimiento.');
    } finally {
      this.pendingFollowIds.delete(person.id);
      this.refreshRevision.update((revision) => revision + 1);
    }
  }

  isFollowPending(personId: string): boolean { return this.pendingFollowIds.has(personId); }

  async removeFollower(person: ConnectionPerson): Promise<void> {
    try { await this.savedContent.removeFollower(person.username); }
    catch { this.notify('No se pudo quitar a esta persona de tus seguidores.'); return; }
    this.followers = this.followers.filter((entry) => entry.id !== person.id);
    this.openMenuId = null;
    this.refreshRevision.update((revision) => revision + 1);
    this.notify(`${person.name} ya no aparece entre tus seguidores.`);
  }

  async blockPerson(person: ConnectionPerson): Promise<void> {
    try { await this.social.blockProfile(person.username, true); }
    catch { this.notify('No se pudo bloquear a esta persona.'); return; }
    this.followers = this.followers.filter((entry) => entry.id !== person.id);
    this.following = this.following.filter((entry) => entry.id !== person.id);
    this.blockedProfiles.block({ username: person.username, displayName: person.name, initials: person.initials });
    this.serverBlocked = [...this.serverBlocked.filter((entry) => entry.username !== person.username), { id: `blocked:${person.username}`, name: person.name, username: person.username, initials: person.initials }];
    this.openMenuId = null;
    this.refreshRevision.update((revision) => revision + 1);
    this.notify(`Bloqueaste a ${person.name}.`);
  }

  async unblockPerson(person: ConnectionPerson): Promise<void> {
    try { await this.social.blockProfile(person.username, false); }
    catch { this.notify('No se pudo desbloquear a esta persona.'); return; }
    this.blockedProfiles.unblock(person.username);
    this.serverBlocked = this.serverBlocked.filter((entry) => entry.username !== person.username);
    this.openMenuId = null;
    this.refreshRevision.update((revision) => revision + 1);
    this.notify(`Desbloqueaste a ${person.name}.`);
  }

  private notify(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  private toPerson(profile: { user_id: string; username: string; display_name: string }, following: boolean): ConnectionPerson {
    return { id: profile.user_id, name: profile.display_name, username: profile.username, initials: this.initials(profile.display_name), following };
  }

  private initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'U';
  }
}
