import { Injectable } from '@angular/core';

export interface BlockedProfile {
  username: string;
  displayName: string;
  initials: string;
}

const STORAGE_KEY = 'wayfinder.blockedProfiles';

@Injectable({ providedIn: 'root' })
export class BlockedProfilesService {
  profiles: BlockedProfile[] = this.load();

  isBlocked(username: string): boolean {
    return this.profiles.some((profile) => profile.username === username);
  }

  block(profile: BlockedProfile): void {
    if (this.isBlocked(profile.username)) return;
    this.profiles = [profile, ...this.profiles];
    this.persist();
  }

  unblock(username: string): void {
    this.profiles = this.profiles.filter((profile) => profile.username !== username);
    this.persist();
  }

  private load(): BlockedProfile[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
      if (!Array.isArray(value)) return [];
      return value.filter((item): item is BlockedProfile =>
        Boolean(item && typeof item.username === 'string' && typeof item.displayName === 'string' && typeof item.initials === 'string'),
      );
    } catch {
      return [];
    }
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profiles)); } catch { /* Keep this session usable if storage is disabled. */ }
  }
}
