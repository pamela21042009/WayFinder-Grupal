import { Injectable, inject } from '@angular/core';

import { SupabaseService } from './supabase.service';

export interface PrivateConversation {
  id: string;
  requester_user_id: string;
  recipient_user_id: string;
  status: 'pending' | 'active' | 'declined' | 'closed';
  updated_at: string;
  peer: { user_id: string; username: string; display_name: string; avatar_public_path: string | null };
  latest_message?: { id: string; body: string | null; attachment_path: string | null; sender_user_id: string; created_at: string; attachment_url?: string };
  unread_count: number;
}

export interface PrivateMessage {
  id: string;
  conversation_id: string;
  sender_user_id: string;
  body: string | null;
  attachment_path: string | null;
  created_at: string;
  attachment_url?: string;
}

@Injectable({ providedIn: 'root' })
export class PrivateMessagesService {
  private readonly supabase = inject(SupabaseService);

  async getCurrentUserId(): Promise<string> { return this.requireUserId(); }

  getAvatarUrl(path: string | null): string | undefined {
    return path ? this.supabase.client.storage.from('profile-avatars').getPublicUrl(path).data.publicUrl : undefined;
  }

  async listConversations(): Promise<PrivateConversation[]> {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const { data: conversations, error } = await client.from('conversations')
      .select('id,requester_user_id,recipient_user_id,status,updated_at')
      .eq('status', 'active').order('updated_at', { ascending: false });
    if (error) throw error;
    const rows = conversations ?? [];
    if (!rows.length) return [];
    const peerIds = [...new Set(rows.map((row) => row.requester_user_id === userId ? row.recipient_user_id : row.requester_user_id))];
    const ids = rows.map((row) => row.id);
    const [{ data: profiles, error: profileError }, { data: members, error: memberError }, { data: messages, error: messageError }] = await Promise.all([
      client.from('profiles').select('user_id,username,display_name,avatar_public_path').in('user_id', peerIds),
      client.from('conversation_members').select('conversation_id,last_read_at').eq('user_id', userId).in('conversation_id', ids),
      client.from('messages').select('id,conversation_id,sender_user_id,body,attachment_path,created_at').in('conversation_id', ids).order('created_at', { ascending: false }),
    ]);
    if (profileError) throw profileError;
    if (memberError) throw memberError;
    if (messageError) throw messageError;
    const profileById = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
    const lastReadById = new Map((members ?? []).map((member) => [member.conversation_id, member.last_read_at]));
    const firstMessageById = new Map<string, (typeof messages extends Array<infer T> ? T : never)>();
    const unreadById = new Map<string, number>();
    for (const message of messages ?? []) {
      if (!firstMessageById.has(message.conversation_id)) firstMessageById.set(message.conversation_id, message);
      const readAt = lastReadById.get(message.conversation_id);
      if (message.sender_user_id !== userId && (!readAt || message.created_at > readAt)) {
        unreadById.set(message.conversation_id, (unreadById.get(message.conversation_id) ?? 0) + 1);
      }
    }
    const conversationList: PrivateConversation[] = [];
    for (const row of rows) {
      const peerId = row.requester_user_id === userId ? row.recipient_user_id : row.requester_user_id;
      const peer = profileById.get(peerId);
      if (!peer) continue;
      const latest = firstMessageById.get(row.id);
      const latestMessage = latest ? { ...latest } as PrivateConversation['latest_message'] : undefined;
      if (latestMessage?.attachment_path) latestMessage.attachment_url = await this.getAttachmentUrl(latestMessage.attachment_path);
      conversationList.push({
        ...row,
        peer,
        latest_message: latestMessage,
        unread_count: unreadById.get(row.id) ?? 0,
      });
    }
    return conversationList;
  }

  async listRequests(direction: 'received' | 'sent') {
    const client = this.supabase.client;
    const userId = await this.requireUserId();
    const column = direction === 'received' ? 'recipient_user_id' : 'requester_user_id';
    const { data: conversations, error } = await client.from('conversations')
      .select('id,requester_user_id,recipient_user_id,status,created_at')
      .eq(column, userId).eq('status', 'pending').order('created_at', { ascending: false });
    if (error) throw error;
    const rows = conversations ?? [];
    if (!rows.length) return [];
    const peerIds = rows.map((row) => direction === 'received' ? row.requester_user_id : row.recipient_user_id);
    const { data: profiles, error: profileError } = await client.from('profiles')
      .select('user_id,username,display_name,avatar_public_path').in('user_id', peerIds);
    if (profileError) throw profileError;
    const profileById = new Map((profiles ?? []).map((profile) => [profile.user_id, profile]));
    return rows.flatMap((row) => {
      const peerId = direction === 'received' ? row.requester_user_id : row.recipient_user_id;
      const peer = profileById.get(peerId);
      return peer ? [{ ...row, peer }] : [];
    });
  }

  async createRequest(username: string): Promise<{ conversationId: string; active: boolean }> {
    const client = this.supabase.client;
    const normalized = username.trim().replace(/^@/, '').toLowerCase();
    const { data: profile, error: profileError } = await client.from('profiles').select('user_id').eq('username', normalized).single();
    if (profileError) throw profileError;
    const { data, error } = await client.rpc('create_message_request', { p_recipient_user_id: profile.user_id });
    if (error) throw error;
    const { data: conversation, error: conversationError } = await client.from('conversations')
      .select('id,status').eq('id', data).single();
    if (conversationError) throw conversationError;
    return { conversationId: conversation.id, active: conversation.status === 'active' };
  }

  async acceptRequest(conversationId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('respond_to_message_request', { p_conversation_id: conversationId, p_accept: true });
    if (error) throw error;
  }

  async declineRequest(conversationId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('respond_to_message_request', { p_conversation_id: conversationId, p_accept: false });
    if (error) throw error;
  }

  async cancelRequest(conversationId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('cancel_message_request', { p_conversation_id: conversationId });
    if (error) throw error;
  }

  async listMessages(conversationId: string): Promise<PrivateMessage[]> {
    const { data, error } = await this.supabase.client.from('messages')
      .select('id,conversation_id,sender_user_id,body,attachment_path,created_at')
      .eq('conversation_id', conversationId).order('created_at', { ascending: true });
    if (error) throw error;
    const messages: PrivateMessage[] = (data ?? []).map((row) => ({ ...row }));
    await Promise.all(messages.map(async (message) => {
      if (message.attachment_path) message.attachment_url = await this.getAttachmentUrl(message.attachment_path);
    }));
    return messages;
  }

  async sendMessage(conversationId: string, text: string, image?: File): Promise<void> {
    const userId = await this.requireUserId();
    let attachmentPath: string | null = null;
    if (image) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type) || image.size > 10 * 1024 * 1024) {
        throw new Error('La imagen debe ser JPG, PNG o WebP y pesar 10 MB o menos.');
      }
      const ext = image.type === 'image/png' ? 'png' : image.type === 'image/webp' ? 'webp' : 'jpg';
      attachmentPath = `${conversationId}/${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await this.supabase.client.storage.from('message-media').upload(attachmentPath, image, {
        contentType: image.type, cacheControl: '3600', upsert: false,
      });
      if (uploadError) throw uploadError;
    }
    const { error } = await this.supabase.client.rpc('send_private_message', {
      p_conversation_id: conversationId,
      p_body: text.trim() || null,
      p_attachment_path: attachmentPath,
    });
    if (error) {
      if (attachmentPath) await this.supabase.client.storage.from('message-media').remove([attachmentPath]).catch(() => undefined);
      throw error;
    }
  }

  async markRead(conversationId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('mark_conversation_read', { p_conversation_id: conversationId });
    if (error) throw error;
  }

  subscribeToMessages(conversationId: string, onMessage: () => void): () => void {
    const channel = this.supabase.client.channel(`conversation-messages:${conversationId}`)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      }, () => onMessage())
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn(`Realtime de mensajes no disponible (${status}); continuará el refresco periódico.`);
        }
      });

    return () => { void this.supabase.client.removeChannel(channel); };
  }

  private async getAttachmentUrl(path: string): Promise<string> {
    const { data, error } = await this.supabase.client.storage.from('message-media').createSignedUrl(path, 60 * 60);
    if (error) throw error;
    return data.signedUrl;
  }

  private async requireUserId(): Promise<string> {
    const { data, error } = await this.supabase.client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('Inicia sesión para continuar.');
    return data.user.id;
  }
}
