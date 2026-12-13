import { Injectable, inject } from '@angular/core';
import { SocialBackendService, type CaseSocialSummary } from './social-backend.service';

/** Thin UI cache over the server-owned follow/save state. It contains no seeded sample accounts. */
@Injectable({ providedIn: 'root' })
export class SavedContentService {
  private readonly social = inject(SocialBackendService);
  private readonly savedCaseIds = new Set<string>();
  private readonly followedUsernames = new Set<string>();
  private readonly caseNotifications = new Set<string>();

  isCaseSaved(caseId: string): boolean { return this.savedCaseIds.has(caseId); }
  isFollowing(username: string): boolean { return this.followedUsernames.has(this.normalize(username)); }
  hasCaseNotifications(caseId: string): boolean { return this.caseNotifications.has(caseId); }
  getSavedCaseIds(): string[] { return [...this.savedCaseIds]; }
  getFollowedUsernames(): string[] { return [...this.followedUsernames]; }

  async refreshCase(caseId: string): Promise<void> {
    const summary = await this.social.getCaseSummary(caseId);
    if (!summary) return;
    this.syncCaseSummary(caseId, summary);
  }

  syncCaseSummary(caseId: string, summary: CaseSocialSummary): void {
    this.setMembership(this.savedCaseIds, caseId, summary.is_saved);
    this.setMembership(this.caseNotifications, caseId, summary.notifications_enabled);
    this.setMembership(this.followingCases, caseId, summary.is_following);
  }

  async refreshFollow(username: string): Promise<void> {
    const normalized = this.normalize(username);
    this.setMembership(this.followedUsernames, normalized, await this.social.isFollowingUsername(normalized));
  }

  async refreshCollections(): Promise<void> {
    const [savedIds, followedProfiles] = await Promise.all([
      this.social.listSavedCaseIds(), this.social.listFollowedProfiles(),
    ]);
    this.savedCaseIds.clear();
    savedIds.forEach((id) => this.savedCaseIds.add(id));
    this.followedUsernames.clear();
    followedProfiles.forEach((profile) => this.followedUsernames.add(profile.username));
    this.caseNotifications.clear();
    try {
      const summaries = await this.social.getCaseSummaries(savedIds);
      summaries.forEach((summary, id) => { if (summary.notifications_enabled) this.caseNotifications.add(id); });
    } catch (error) {
      // Saved cases and follows remain available if notification-summary data is temporarily unavailable.
      console.warn('No se pudieron actualizar los avisos de los casos guardados.', error);
    }
  }

  async toggleSavedCase(caseId: string): Promise<boolean> {
    return this.setSavedCase(caseId, !this.isCaseSaved(caseId));
  }

  async setSavedCase(caseId: string, saved: boolean): Promise<boolean> {
    const previous = this.isCaseSaved(caseId);
    const previousNotifications = this.hasCaseNotifications(caseId);
    this.setMembership(this.savedCaseIds, caseId, saved);
    if (!saved) this.setMembership(this.caseNotifications, caseId, false);
    try {
      const confirmed = await this.social.setSavedCase(caseId, saved);
      this.setMembership(this.savedCaseIds, caseId, confirmed);
      return confirmed;
    } catch (error) {
      if (this.isCaseSaved(caseId) === saved) {
        this.setMembership(this.savedCaseIds, caseId, previous);
        this.setMembership(this.caseNotifications, caseId, previousNotifications);
      }
      throw error;
    }
  }

  async toggleFollowing(username: string): Promise<boolean> {
    const normalized = this.normalize(username);
    return this.setFollowing(normalized, !this.isFollowing(normalized));
  }

  async setFollowing(username: string, following: boolean): Promise<boolean> {
    const normalized = this.normalize(username);
    const previous = this.isFollowing(normalized);
    this.setMembership(this.followedUsernames, normalized, following);
    try {
      const savedState = await this.social.setFollowUsername(normalized, following);
      this.setMembership(this.followedUsernames, normalized, savedState);
      return savedState;
    } catch (error) {
      if (this.isFollowing(normalized) === following) this.setMembership(this.followedUsernames, normalized, previous);
      throw error;
    }
  }

  async toggleFollowingCase(caseId: string): Promise<boolean> {
    return this.setFollowingCase(caseId, !this.followingCases.has(caseId));
  }

  private readonly followingCases = new Set<string>();

  async setFollowingCase(caseId: string, following: boolean): Promise<boolean> {
    const previous = this.followingCases.has(caseId);
    this.setMembership(this.followingCases, caseId, following);
    try {
      return await this.social.setCaseFollow(caseId, following);
    } catch (error) {
      if (this.followingCases.has(caseId) === following) this.setMembership(this.followingCases, caseId, previous);
      throw error;
    }
  }

  async removeFollower(username: string): Promise<void> {
    await this.social.removeFollower(username);
  }

  async toggleCaseNotifications(caseId: string): Promise<boolean> {
    const enabled = await this.social.setCaseNotifications(caseId, !this.caseNotifications.has(caseId));
    this.setMembership(this.caseNotifications, caseId, enabled);
    return enabled;
  }

  private setMembership(set: Set<string>, key: string, enabled: boolean): void {
    if (enabled) set.add(key); else set.delete(key);
  }

  private normalize(username: string): string { return username.trim().replace(/^@/, '').toLowerCase(); }
}
