import { Injectable, inject, signal } from '@angular/core';
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';

export type LiveDataTopic = 'feed' | 'comments' | 'social' | 'connections' | 'saved' | 'profile' | 'notifications' | 'casework' | 'resume';

export interface LiveDataEvent {
  topic: LiveDataTopic;
  table?: string;
  caseId?: string;
}

/**
 * One app-level Realtime connection. It emits invalidation hints only; screens
 * re-query their own services so RLS remains the source of truth for access.
 */
@Injectable({ providedIn: 'root' })
export class LiveDataSyncService {
  private readonly supabase = inject(SupabaseService);
  private channel?: RealtimeChannel;
  private authSubscription?: { unsubscribe: () => void };
  private started = false;
  private currentUserId: string | null | undefined;
  private readonly listeners = new Set<(event: LiveDataEvent) => void>();
  private readonly pendingEvents = new Map<string, ReturnType<typeof setTimeout>>();
  readonly realtimeConnected = signal(false);

  private readonly onWindowFocus = () => this.emit({ topic: 'resume' });
  private readonly onVisibilityChange = () => {
    if (document.visibilityState === 'visible') this.emit({ topic: 'resume' });
  };
  private readonly onOnline = () => this.emit({ topic: 'resume' });

  start(): void {
    if (this.started || !this.supabase.isConfigured) return;
    this.started = true;
    window.addEventListener('focus', this.onWindowFocus);
    window.addEventListener('online', this.onOnline);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    const auth = this.supabase.client.auth;
    this.authSubscription = auth.onAuthStateChange((_event, session) => {
      queueMicrotask(() => void this.connect(session?.user.id ?? null));
    }).data.subscription;
    void auth.getSession().then(({ data, error }) => {
      if (!error) void this.connect(data.session?.user.id ?? null);
    }).catch(() => this.realtimeConnected.set(false));
  }

  watch(topics: LiveDataTopic[], listener: (event: LiveDataEvent) => void): () => void {
    const wrapped = (event: LiveDataEvent) => {
      if (topics.includes(event.topic)) listener(event);
    };
    this.listeners.add(wrapped);
    return () => this.listeners.delete(wrapped);
  }

  private async connect(userId: string | null): Promise<void> {
    if (this.currentUserId === userId && this.channel) return;
    this.currentUserId = userId;
    this.realtimeConnected.set(false);
    if (this.channel) {
      const oldChannel = this.channel;
      this.channel = undefined;
      await this.supabase.client.removeChannel(oldChannel);
    }

    let channel = this.supabase.client.channel('wayfinder-app-live-sync');
    const listen = (table: string, topic: LiveDataTopic, filter?: string) => {
      channel = channel.on('postgres_changes', {
        event: '*', schema: 'public', table, ...(filter ? { filter } : {}),
      }, (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
        const row = (payload.new && Object.keys(payload.new).length ? payload.new : payload.old) as Record<string, unknown>;
        this.emit({
          topic,
          table,
          caseId: typeof row['case_id'] === 'string' ? row['case_id'] : undefined,
        });
      });
    };

    listen('case_publications', 'feed');
    listen('case_public_updates', 'feed');
    listen('comments', 'comments');
    listen('reactions', 'social');
    listen('user_follows', 'connections');
    listen('case_follows', 'social', userId ? `follower_user_id=eq.${userId}` : undefined);
    listen('saved_cases', 'saved', userId ? `user_id=eq.${userId}` : undefined);
    listen('profiles', 'profile');
    if (userId) listen('notifications', 'notifications', `recipient_user_id=eq.${userId}`);
    if (userId) listen('case_timeline_events', 'casework');

    this.channel = channel.subscribe((status) => {
      this.realtimeConnected.set(status === 'SUBSCRIBED');
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        console.warn(`La sincronización en tiempo real no está disponible (${status}); se usará el refresco de respaldo.`);
      }
    });
  }

  private emit(event: LiveDataEvent): void {
    const key = `${event.topic}:${event.caseId ?? ''}`;
    const previous = this.pendingEvents.get(key);
    if (previous) clearTimeout(previous);
    this.pendingEvents.set(key, setTimeout(() => {
      this.pendingEvents.delete(key);
      for (const listener of this.listeners) {
        try { listener(event); }
        catch (error) { console.error('No se pudo actualizar una vista en tiempo real.', error); }
      }
    }, event.topic === 'resume' ? 0 : 180));
  }
}
