import { Injectable } from '@angular/core';

export type AccountRestrictionStatus = 'active' | 'review-requested' | 'released';
export type RestrictionAction = 'search' | 'publish-case' | 'publish-update' | 'comment' | 'message' | 'like';

export interface AccountRestriction {
  id: string;
  reason: string;
  startsAt: string;
  endsAt: string;
  restrictedActions: RestrictionAction[];
  status: AccountRestrictionStatus;
  reviewRequestId?: string;
}

const STORAGE_KEY = 'wayfinder.accountRestriction';

@Injectable({ providedIn: 'root' })
export class AccountRestrictionService {
  restriction: AccountRestriction | null = this.load();

  get isActive(): boolean {
    if (!this.restriction || this.restriction.status === 'released') return false;
    if (new Date(this.restriction.endsAt).getTime() <= Date.now()) {
      this.restriction.status = 'released';
      this.persist();
      return false;
    }
    return true;
  }

  canUse(action: RestrictionAction): boolean {
    return !this.isActive || !this.restriction?.restrictedActions.includes(action);
  }

  applyTemporaryRestriction(reason: string, endsOn: string, restrictedActions: RestrictionAction[]): AccountRestriction {
    const startsAt = new Date();
    const endsAt = new Date(`${endsOn}T23:59:59`);
    this.restriction = {
      id: `RST-${Date.now().toString(36).toUpperCase()}`,
      reason: reason.trim(),
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      restrictedActions: [...restrictedActions],
      status: 'active',
    };
    this.persist();
    return this.restriction;
  }

  linkReviewRequest(requestId: string): void {
    if (!this.restriction || !this.isActive) return;
    this.restriction = { ...this.restriction, status: 'review-requested', reviewRequestId: requestId };
    this.persist();
  }

  resolveReview(approved: boolean): void {
    if (!this.restriction) return;
    this.restriction = {
      ...this.restriction,
      status: approved ? 'released' : 'active',
      reviewRequestId: undefined,
    };
    this.persist();
  }

  private load(): AccountRestriction | null {
    if (typeof localStorage === 'undefined') return null;
    try {
      const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (!value || typeof value !== 'object' || !('endsAt' in value)) return null;
      const saved = value as AccountRestriction;
      return { ...saved, restrictedActions: Array.isArray(saved.restrictedActions) ? saved.restrictedActions : ['search', 'publish-case', 'publish-update', 'comment', 'message', 'like'] };
    } catch {
      return null;
    }
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.restriction)); } catch { /* In-memory state remains available for this session. */ }
  }
}
