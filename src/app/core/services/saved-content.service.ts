import { Injectable } from '@angular/core';

/** Session-only UI state for saved public cases and followed public profiles. */
@Injectable({ providedIn: 'root' })
export class SavedContentService {
  private readonly savedCaseIds = new Set<string>(['case-001', 'case-002']);
  private readonly followedUsernames = new Set<string>(['maria-fernandez', 'carlos-perez', 'maria-lopez']);
  private readonly caseNotifications = new Set<string>(['case-001']);

  isCaseSaved(caseId: string): boolean {
    return this.savedCaseIds.has(caseId);
  }

  toggleSavedCase(caseId: string): boolean {
    if (this.savedCaseIds.has(caseId)) {
      this.savedCaseIds.delete(caseId);
      this.caseNotifications.delete(caseId);
      return false;
    }
    this.savedCaseIds.add(caseId);
    return true;
  }

  getSavedCaseIds(): string[] {
    return [...this.savedCaseIds];
  }

  isFollowing(username: string): boolean {
    return this.followedUsernames.has(username);
  }

  toggleFollowing(username: string): boolean {
    if (this.followedUsernames.has(username)) {
      this.followedUsernames.delete(username);
      return false;
    }
    this.followedUsernames.add(username);
    return true;
  }

  getFollowedUsernames(): string[] {
    return [...this.followedUsernames];
  }

  hasCaseNotifications(caseId: string): boolean {
    return this.caseNotifications.has(caseId);
  }

  toggleCaseNotifications(caseId: string): boolean {
    if (this.caseNotifications.has(caseId)) {
      this.caseNotifications.delete(caseId);
      return false;
    }
    this.caseNotifications.add(caseId);
    return true;
  }
}
