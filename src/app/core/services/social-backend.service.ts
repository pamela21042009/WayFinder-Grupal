import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface CaseSocialSummary {
  comment_count: number;
  like_count: number;
  is_liked: boolean;
  is_saved: boolean;
  is_following: boolean;
  notifications_enabled: boolean;
}

export interface SocialCommentRow {
  id: string;
  case_id: string;
  author_user_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
  author?: { display_name: string; username: string; avatar_public_path: string | null };
  like_count?: number;
  viewer_liked?: boolean;
}

export interface PublicProfileSearchResult {
  user_id: string;
  display_name: string;
  username: string;
  bio_public: string;
  avatar_public_path: string | null;
}

export interface PublicUpdateSearchResult {
  id: string;
  case_id: string;
  body_public: string;
  published_at: string;
  author_user_id: string;
}

export interface LatestPublicCaseUpdate {
  body_public: string;
  published_at: string;
  attachment_paths: string[];
}

export interface PublicProfileUpdate {
  id: string;
  case_id: string;
  body_public: string;
  published_at: string;
}

export type StoredNotificationPreference = 'general' | 'likes' | 'comments' | 'followers' | 'mentions' | 'caseAlerts' | 'caseUpdates' | 'caseReviews' | 'directMessages' | 'groupMessages' | 'appUpdates' | 'recommendations';

@Injectable({ providedIn: 'root' })
export class SocialBackendService {
  private readonly supabase = inject(SupabaseService);

  async getCurrentUserId(): Promise<string> { return this.requireUserId(); }

  getAvatarUrl(path: string | null): string | undefined {
    return path ? this.supabase.client.storage.from('profile-avatars').getPublicUrl(path).data.publicUrl : undefined;
  }

  async searchPublicProfiles(query: string, limit = 20): Promise<PublicProfileSearchResult[]> {
    const term = query.trim().replace(/^@/, '').replace(/[(),%*"\\]/g, ' ').replace(/\s+/g, ' ').slice(0, 80);
    if (term.length < 2) return [];
    const pattern = `%${term}%`;
    const filters = ['display_name', 'username', 'bio_public'].map((column) => `${column}.ilike.${pattern}`).join(',');
    const { data, error } = await this.supabase.client.from('profiles')
      .select('user_id,display_name,username,bio_public,avatar_public_path')
      .or(filters)
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as PublicProfileSearchResult[];
  }

  async searchPublicUpdates(query: string, limit = 20): Promise<PublicUpdateSearchResult[]> {
    const term = query.trim().replace(/[%_*(),]/g, ' ').replace(/\s+/g, ' ').slice(0, 80);
    let request = this.supabase.client.from('case_public_updates')
      .select('id,case_id,body_public,published_at,author_user_id')
      .eq('publication_status', 'published')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (term.length >= 2) request = request.ilike('body_public', `%${term}%`);
    const { data, error } = await request;
    if (error) throw error;
    return (data ?? []) as PublicUpdateSearchResult[];
  }

  async getCaseSummary(caseId: string): Promise<CaseSocialSummary | null> {
    const { data, error } = await this.supabase.client.rpc('get_case_social_summary', { p_case_id: caseId }).maybeSingle();
    if (error) throw error;
    return (data as CaseSocialSummary | null) ?? null;
  }

  async publishCaseUpdate(caseId: string, body: string, notifyFollowers: boolean, attachmentPaths: string[] = []): Promise<string> {
    await this.requireUserId();
    const { data, error } = await this.supabase.client.rpc('publish_case_public_update', {
      p_case_id: caseId,
      p_body: body.trim(),
      p_notify_followers: notifyFollowers,
      p_attachment_paths: attachmentPaths,
    });
    if (error) throw error;
    if (typeof data !== 'string') throw new Error('No se recibió la confirmación de publicación.');
    return data;
  }

  async getLatestPublicCaseUpdate(caseId: string): Promise<LatestPublicCaseUpdate | null> {
    const { data, error } = await this.supabase.client.from('case_public_updates')
      .select('body_public,published_at,attachment_paths')
      .eq('case_id', caseId)
      .eq('publication_status', 'published')
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data as LatestPublicCaseUpdate | null;
  }

  async getPublishedUpdatesByAuthor(authorUserId: string, limit = 50): Promise<PublicProfileUpdate[]> {
    const { data, error } = await this.supabase.client.from('case_public_updates')
      .select('id,case_id,body_public,published_at')
      .eq('author_user_id', authorUserId)
      .eq('publication_status', 'published')
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as PublicProfileUpdate[];
  }

  async getCaseSummaries(caseIds: string[]): Promise<Map<string, CaseSocialSummary>> {
    if (!caseIds.length) return new Map();
    const { data, error } = await this.supabase.client.rpc('get_case_social_summaries', { p_case_ids: caseIds });
    if (error) throw error;
    return new Map(((data ?? []) as Array<CaseSocialSummary & { case_id: string }>).map((row) => [row.case_id, row]));
  }

  async getFollowedUsernames(usernames: string[]): Promise<Set<string>> {
    if (!usernames.length) return new Set();
    const { data, error } = await this.supabase.client.rpc('get_followed_usernames', { p_usernames: usernames.map((username) => this.normalizeUsername(username)) });
    if (error) throw error;
    return new Set(((data ?? []) as Array<{ username: string }>).map((row) => row.username));
  }

  async toggleCaseReaction(caseId: string): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const { data, error } = await client.from('reactions').select('id').eq('case_id', caseId).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return this.setCaseReaction(caseId, !data);
  }

  async setCaseReaction(caseId: string, liked: boolean): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    if (liked) {
      const { error } = await client.from('reactions').insert({ case_id: caseId, user_id: userId });
      // The unique index makes repeated requests for the same like harmless.
      if (error && error.code !== '23505') throw error;
      return true;
    }
    const { error } = await client.from('reactions').delete()
      .eq('case_id', caseId).eq('user_id', userId);
    if (error) throw error;
    return false;
  }

  async toggleSavedCase(caseId: string): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const { data, error } = await client.from('saved_cases').select('case_id').eq('case_id', caseId).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    if (data) {
      const result = await client.from('saved_cases').delete().eq('case_id', caseId).eq('user_id', userId);
      if (result.error) throw result.error;
      return false;
    }
    const result = await client.from('saved_cases').insert({ case_id: caseId, user_id: userId });
    if (result.error && result.error.code !== '23505') throw result.error;
    return true;
  }

  async setSavedCase(caseId: string, saved: boolean): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    if (saved) {
      const { error } = await client.from('saved_cases').insert({ case_id: caseId, user_id: userId });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await client.from('saved_cases').delete().eq('case_id', caseId).eq('user_id', userId);
      if (error) throw error;
    }
    return saved;
  }

  async listSavedCaseIds(): Promise<string[]> {
    const userId = await this.requireUserId();
    const { data, error } = await this.supabase.client.from('saved_cases').select('case_id').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => row.case_id);
  }

  async toggleCaseFollow(caseId: string): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const { data, error } = await client.from('case_follows').select('case_id').eq('case_id', caseId).eq('follower_user_id', userId).maybeSingle();
    if (error) throw error;
    if (data) {
      const result = await client.from('case_follows').delete().eq('case_id', caseId).eq('follower_user_id', userId);
      if (result.error) throw result.error;
      return false;
    }
    const result = await client.from('case_follows').insert({ case_id: caseId, follower_user_id: userId });
    if (result.error && result.error.code !== '23505') throw result.error;
    return true;
  }

  async setCaseFollow(caseId: string, following: boolean): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    if (following) {
      const { error } = await client.from('case_follows').insert({ case_id: caseId, follower_user_id: userId });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await client.from('case_follows').delete().eq('case_id', caseId).eq('follower_user_id', userId);
      if (error) throw error;
    }
    return following;
  }

  async setCaseNotifications(caseId: string, enabled: boolean): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const { data, error } = await client.from('case_follows').select('case_id').eq('case_id', caseId).eq('follower_user_id', userId).maybeSingle();
    if (error) throw error;
    if (!data && enabled) {
      const result = await client.from('case_follows').insert({ case_id: caseId, follower_user_id: userId, notifications_enabled: true });
      if (result.error) throw result.error;
      return true;
    }
    if (!data) return false;
    const result = await client.from('case_follows').update({ notifications_enabled: enabled }).eq('case_id', caseId).eq('follower_user_id', userId);
    if (result.error) throw result.error;
    return enabled;
  }

  async getUserFollowsProfileIds(direction: 'followers' | 'following'): Promise<string[]> {
    const userId = await this.requireUserId();
    const column = direction === 'followers' ? 'followed_user_id' : 'follower_user_id';
    const selected = direction === 'followers' ? 'follower_user_id' : 'followed_user_id';
    const { data, error } = await this.supabase.client.from('user_follows').select(selected).eq(column, userId);
    if (error) throw error;
    return (data ?? []).map((row) => (row as Record<string, string>)[selected]);
  }

  async getProfilesByIds(ids: string[]) {
    if (!ids.length) return [];
    const { data, error } = await this.supabase.client.from('profiles')
      .select('user_id,username,display_name,avatar_public_path').in('user_id', ids);
    if (error) throw error;
    return data ?? [];
  }

  async listFollowedProfiles() {
    return this.getProfilesByIds(await this.getUserFollowsProfileIds('following'));
  }

  async getFollowedCaseIds(): Promise<string[]> {
    const userId = await this.requireUserId();
    const { data, error } = await this.supabase.client.from('case_follows')
      .select('case_id').eq('follower_user_id', userId);
    if (error) throw error;
    return (data ?? []).map((row) => row.case_id);
  }

  async isFollowingUsername(username: string): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const { data: profile, error: profileError } = await client.from('profiles').select('user_id').eq('username', this.normalizeUsername(username)).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) return false;
    const { data, error } = await client.from('user_follows').select('follower_user_id').eq('follower_user_id', userId).eq('followed_user_id', profile.user_id).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  }

  async toggleFollowUsername(username: string): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const normalized = this.normalizeUsername(username);
    const { data: profile, error: profileError } = await client.from('profiles').select('user_id').eq('username', normalized).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error('El perfil no está disponible.');
    const { data, error } = await client.from('user_follows').select('follower_user_id').eq('follower_user_id', userId).eq('followed_user_id', profile.user_id).maybeSingle();
    if (error) throw error;
    if (data) {
      const result = await client.from('user_follows').delete().eq('follower_user_id', userId).eq('followed_user_id', profile.user_id);
      if (result.error) throw result.error;
      return false;
    }
    const result = await client.from('user_follows').insert({ follower_user_id: userId, followed_user_id: profile.user_id });
    if (result.error && result.error.code !== '23505') throw result.error;
    return true;
  }

  async setFollowUsername(username: string, following: boolean): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const normalized = this.normalizeUsername(username);
    const { data: profile, error: profileError } = await client.from('profiles').select('user_id').eq('username', normalized).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error('El perfil no está disponible.');

    if (following) {
      const { error } = await client.from('user_follows').insert({ follower_user_id: userId, followed_user_id: profile.user_id });
      // Repeated taps or a stale UI state are harmless when the relationship already exists.
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await client.from('user_follows').delete()
        .eq('follower_user_id', userId).eq('followed_user_id', profile.user_id);
      if (error) throw error;
    }
    return following;
  }

  async removeFollower(username: string): Promise<void> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const normalized = this.normalizeUsername(username);
    const { data: profile, error: profileError } = await client.from('profiles').select('user_id').eq('username', normalized).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) return;
    const { error } = await client.from('user_follows').delete().eq('follower_user_id', profile.user_id).eq('followed_user_id', userId);
    if (error) throw error;
  }

  async getProfileSummary(username: string): Promise<{ follower_count: number; following_count: number; viewer_follows: boolean; viewer_followed_by: boolean } | null> {
    const { data, error } = await this.supabase.client.rpc('get_public_profile_social_summary', { p_username: this.normalizeUsername(username) }).maybeSingle();
    if (error) throw error;
    return data as { follower_count: number; following_count: number; viewer_follows: boolean; viewer_followed_by: boolean } | null;
  }

  async listComments(caseId: string): Promise<SocialCommentRow[]> {
    const client = this.supabase.client;
    const { data, error } = await client.from('comments')
      .select('id,case_id,author_user_id,parent_id,body,created_at')
      .eq('case_id', caseId).eq('status', 'active').order('created_at', { ascending: true });
    if (error) throw error;
    const comments = data ?? [];
    if (!comments.length) return [];
    const authorIds = [...new Set(comments.map((comment) => comment.author_user_id))];
    const [{ data: profiles, error: profilesError }, { data: likes, error: likesError }] = await Promise.all([
      client.from('profiles').select('user_id,display_name,username,avatar_public_path').in('user_id', authorIds),
      client.rpc('get_comment_reaction_summary', { p_case_id: caseId }),
    ]);
    if (profilesError) throw profilesError;
    if (likesError) throw likesError;
    const profilesById = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
    const likesById = new Map(((likes ?? []) as Array<{ comment_id: string; like_count: number; viewer_liked: boolean }>).map((like) => [like.comment_id, like]));
    return comments.map((comment) => ({
      ...comment,
      author: profilesById.get(comment.author_user_id),
      like_count: likesById.get(comment.id)?.like_count ?? 0,
      viewer_liked: likesById.get(comment.id)?.viewer_liked ?? false,
    }));
  }

  async addComment(caseId: string, body: string, parentId?: string): Promise<string> {
    const userId = await this.requireUserId();
    const { data, error } = await this.supabase.client.from('comments')
      .insert({ case_id: caseId, author_user_id: userId, body: body.trim(), parent_id: parentId ?? null })
      .select('id').single();
    if (error) throw error;
    return data.id;
  }

  async toggleCommentReaction(commentId: string): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const { data, error } = await client.from('reactions').select('id').eq('comment_id', commentId).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return this.setCommentReaction(commentId, !data);
  }

  async setCommentReaction(commentId: string, liked: boolean): Promise<boolean> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    if (liked) {
      const { error } = await client.from('reactions').insert({ comment_id: commentId, user_id: userId });
      // A second request for the existing reaction is already in the desired state.
      if (error && error.code !== '23505') throw error;
      return true;
    }
    const { error } = await client.from('reactions').delete()
      .eq('comment_id', commentId).eq('user_id', userId);
    if (error) throw error;
    return false;
  }

  async blockProfile(username: string, block: boolean): Promise<void> {
    const { error } = await this.supabase.client.rpc('set_profile_block', { p_username: this.normalizeUsername(username), p_block: block });
    if (error) throw error;
  }

  async getBlockedProfiles(): Promise<Array<{ username: string; display_name: string; avatar_public_path: string | null }>> {
    const userId = await this.requireUserId();
    const { data: blocked, error } = await this.supabase.client.from('blocked_profiles').select('blocked_user_id').eq('blocker_user_id', userId);
    if (error) throw error;
    const ids = (blocked ?? []).map((row) => row.blocked_user_id);
    if (!ids.length) return [];
    const { data, error: profilesError } = await this.supabase.client.from('profiles').select('username,display_name,avatar_public_path').in('user_id', ids);
    if (profilesError) throw profilesError;
    return data ?? [];
  }

  async listNotifications(limit = 50) {
    const userId = await this.requireUserId();
    const { data, error } = await this.supabase.client.from('notifications')
      .select('id,actor_user_id,event_type,case_id,comment_id,conversation_id,safe_reference_id,read_at,created_at')
      .eq('recipient_user_id', userId).order('created_at', { ascending: false }).limit(limit);
    if (error) throw error;
    return data ?? [];
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    const { error } = await this.supabase.client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', notificationId);
    if (error) throw error;
  }

  async getNotificationPreferences(): Promise<Partial<Record<StoredNotificationPreference, boolean>>> {
    const userId = await this.requireUserId();
    const { data, error } = await this.supabase.client.from('notification_preferences').select('category,enabled').eq('user_id', userId);
    if (error) throw error;
    return Object.fromEntries((data ?? []).map((row) => [row.category, row.enabled])) as Partial<Record<StoredNotificationPreference, boolean>>;
  }

  async saveNotificationPreferences(preferences: Record<StoredNotificationPreference, boolean>): Promise<void> {
    const userId = await this.requireUserId();
    const rows = Object.entries(preferences).map(([category, enabled]) => ({ user_id: userId, category, enabled }));
    const { error } = await this.supabase.client.from('notification_preferences').upsert(rows, { onConflict: 'user_id,category' });
    if (error) throw error;
  }

  private async requireUserId(): Promise<string> {
    // The session is already stored locally; getUser() adds a network request before every action.
    // Database RLS remains authoritative for all social writes.
    const { data, error } = await this.supabase.client.auth.getSession();
    if (error) throw error;
    if (!data.session?.user) throw new Error('Inicia sesión para continuar.');
    return data.session.user.id;
  }

  private normalizeUsername(value: string): string {
    return value.trim().replace(/^@/, '').toLowerCase();
  }
}
