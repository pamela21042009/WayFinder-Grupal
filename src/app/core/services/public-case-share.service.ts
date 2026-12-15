import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { environment } from '../../../environments/environment';

export type ShareOutcome = 'shared' | 'copied' | 'manual' | 'cancelled' | 'unavailable';

export interface ShareCaseResult {
  outcome: ShareOutcome;
  url: string;
}

@Injectable({ providedIn: 'root' })
export class PublicCaseShareService {
  async shareProfile(username: string, displayName: string): Promise<ShareCaseResult> {
    const baseUrl = Capacitor.isNativePlatform() ? environment.publicAppUrl.trim() : window.location.origin;
    const url = baseUrl ? new URL(`/profile/${encodeURIComponent(username)}`, baseUrl).toString() : '';
    const shareData = {
      title: `Perfil de ${displayName} · WayFinder`,
      text: `Consulta el perfil público de ${displayName} en WayFinder.`,
      ...(url ? { url } : {}),
    };

    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share(shareData);
        return { outcome: 'shared', url };
      } catch (error) {
        if (this.wasCancelled(error)) return { outcome: 'cancelled', url };
      }
    } else if (window.isSecureContext && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return { outcome: 'shared', url };
      } catch (error) {
        if (this.wasCancelled(error)) return { outcome: 'cancelled', url };
      }
    }

    if (url && window.isSecureContext && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        return { outcome: 'copied', url };
      } catch {
        // Continue to the manual-copy dialog when clipboard permission is denied.
      }
    }

    return { outcome: url ? 'manual' : 'unavailable', url };
  }

  async shareCase(caseId: string, personName: string, city: string): Promise<ShareCaseResult> {
    const baseUrl = Capacitor.isNativePlatform() ? environment.publicAppUrl.trim() : window.location.origin;
    const url = baseUrl ? new URL(`/cases/${encodeURIComponent(caseId)}`, baseUrl).toString() : '';
    const shareData = {
      title: 'WayFinder',
      text: `WayFinder · ${personName} · ${city}.`,
      ...(url ? { url } : {}),
    };

    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share(shareData);
        return { outcome: 'shared', url };
      } catch (error) {
        if (this.wasCancelled(error)) return { outcome: 'cancelled', url };
      }
    } else if (window.isSecureContext && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return { outcome: 'shared', url };
      } catch (error) {
        if (this.wasCancelled(error)) return { outcome: 'cancelled', url };
      }
    }

    if (url && window.isSecureContext && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        return { outcome: 'copied', url };
      } catch {
        // Continue to the manual-copy dialog when clipboard permission is denied.
      }
    }

    return { outcome: url ? 'manual' : 'unavailable', url };
  }

  private wasCancelled(error: unknown): boolean {
    return error instanceof DOMException && error.name === 'AbortError';
  }
}
