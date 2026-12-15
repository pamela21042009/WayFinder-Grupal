import { Injectable, inject, signal } from '@angular/core';
import type { Session, User } from '@supabase/supabase-js';

import { SupabaseService } from './supabase.service';

export interface SignUpInput {
  displayName: string;
  username: string;
  email: string;
  password: string;
  isAdult: boolean;
  acceptsResponsibleUse: boolean;
}

export interface WayfinderProfile {
  user_id: string;
  display_name: string;
  username: string;
  bio_public: string;
  avatar_public_path: string | null;
  created_at: string;
  updated_at: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly profileState = signal<WayfinderProfile | null>(null);
  private readonly publicProfileState = signal<Record<string, WayfinderProfile>>({});
  readonly currentProfile = this.profileState.asReadonly();
  readonly publicProfiles = this.publicProfileState.asReadonly();

  get client() {
    return this.supabase.client;
  }

  async signUp(input: SignUpInput): Promise<{ user: User | null; session: Session | null }> {
    const redirectTo = `${window.location.origin}/auth/confirm`;
    const { data, error } = await this.client.auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: {
        emailRedirectTo: redirectTo,
        data: {
          display_name: input.displayName.trim(),
          username: input.username.trim().replace(/^@/, '').toLowerCase(),
          is_adult: input.isAdult,
          accepts_responsible_use: input.acceptsResponsibleUse,
        },
      },
    });

    if (error) throw error;
    return { user: data.user, session: data.session };
  }

  async signIn(email: string, password: string): Promise<Session> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) throw error;
    if (!data.session) throw new Error('No se pudo iniciar la sesión. Inténtalo de nuevo.');
    return data.session;
  }

  async confirmEmailFromCallback(callbackUrl: string): Promise<string | null> {
    const url = new URL(callbackUrl);
    const query = url.searchParams;
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    const callbackError = query.get('error_description') ?? hash.get('error_description') ?? query.get('error') ?? hash.get('error');
    if (callbackError) throw new Error(callbackError.replace(/\+/g, ' '));

    const emailHint = query.get('email') ?? hash.get('email');
    let confirmedUser: User | null = null;

    const code = query.get('code');
    if (code) {
      // detectSessionInUrl may already have exchanged the PKCE code during SDK startup.
      const { data: sessionData } = await this.client.auth.getSession();
      const sessionUser = sessionData.session?.user;
      const sessionMatchesEmail = !emailHint || sessionUser?.email?.toLowerCase() === emailHint.toLowerCase();
      if (sessionUser && sessionMatchesEmail && (sessionUser.email_confirmed_at ?? sessionUser.confirmed_at)) {
        confirmedUser = sessionUser;
      } else {
        const { data, error } = await this.client.auth.exchangeCodeForSession(code);
        if (error) throw error;
        confirmedUser = data.user;
      }
    } else {
      const tokenHash = query.get('token_hash') ?? hash.get('token_hash');
      const type = query.get('type') ?? hash.get('type');

      if (tokenHash && (type === 'signup' || type === 'email')) {
        const { data, error } = await this.client.auth.verifyOtp({
          token_hash: tokenHash,
          type,
        });
        if (error) throw error;
        confirmedUser = data.user;
      } else {
        const accessToken = hash.get('access_token');
        const refreshToken = hash.get('refresh_token');
        if (accessToken && refreshToken && (type === 'signup' || type === 'email')) {
          // The SDK can consume the hash during initialization and clean it from the URL.
          const { data: sessionData } = await this.client.auth.getSession();
          const sessionUser = sessionData.session?.user;
          const sessionMatchesEmail = !emailHint || sessionUser?.email?.toLowerCase() === emailHint.toLowerCase();
          if (sessionUser && sessionMatchesEmail && (sessionUser.email_confirmed_at ?? sessionUser.confirmed_at)) {
            confirmedUser = sessionUser;
          } else {
            const { data, error } = await this.client.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            });
            if (error) throw error;
            confirmedUser = data.user;
          }
        }
      }
    }

    if (!confirmedUser) {
      throw new Error('El enlace no contiene una confirmación válida. Solicita un correo nuevo e inténtalo otra vez.');
    }

    const confirmedAt = confirmedUser.email_confirmed_at ?? confirmedUser.confirmed_at;
    if (!confirmedAt) throw new Error('Supabase no confirmó el correo. Solicita un enlace nuevo e inténtalo otra vez.');

    return confirmedUser.email ?? emailHint;
  }

  async confirmPasswordRecoveryFromCallback(callbackUrl: string): Promise<void> {
    const url = new URL(callbackUrl);
    const query = url.searchParams;
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    const callbackError = query.get('error_description') ?? hash.get('error_description') ?? query.get('error') ?? hash.get('error');
    if (callbackError) throw new Error(callbackError.replace(/\+/g, ' '));

    const type = query.get('type') ?? hash.get('type');
    const tokenHash = query.get('token_hash') ?? hash.get('token_hash');
    if (tokenHash) {
      if (type !== 'recovery') throw new Error('El enlace no corresponde a una recuperación de contraseña.');
      const { error } = await this.client.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' });
      if (error) throw error;
      return;
    }

    const accessToken = hash.get('access_token');
    const refreshToken = hash.get('refresh_token');
    if (accessToken && refreshToken) {
      if (type && type !== 'recovery') throw new Error('El enlace no corresponde a una recuperación de contraseña.');
      const { error } = await this.client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (error) throw error;
      return;
    }

    const code = query.get('code');
    if (code) {
      const { error } = await this.client.auth.exchangeCodeForSession(code);
      if (error) {
        // Supabase may already exchange the PKCE code during client startup.
        const { data } = await this.client.auth.getSession();
        if (!data.session) throw error;
      }
      return;
    }

    throw new Error('El enlace de recuperación venció o ya se utilizó. Solicita uno nuevo e inténtalo otra vez.');
  }

  async clearLocalSession(): Promise<void> {
    const { error } = await this.client.auth.signOut({ scope: 'local' });
    if (error) throw error;
    this.profileState.set(null);
  }

  async getSession(): Promise<Session | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  async getMyProfile(): Promise<WayfinderProfile> {
    const session = await this.getSession();
    if (!session) throw new Error('Inicia sesión para consultar tu perfil.');

    const { data, error } = await this.client
      .from('profiles')
      .select('user_id, display_name, username, bio_public, avatar_public_path, created_at, updated_at')
      .eq('user_id', session.user.id)
      .single();

    if (error) throw error;
    const profile = data as WayfinderProfile;
    this.profileState.set(profile);
    this.cachePublicProfile(profile);
    return profile;
  }

  async getPublicProfileByUsername(username: string): Promise<WayfinderProfile | null> {
    const normalizedUsername = username.trim().replace(/^@/, '').toLowerCase();
    const { data, error } = await this.client
      .from('profiles')
      .select('user_id, display_name, username, bio_public, avatar_public_path, created_at, updated_at')
      .eq('username', normalizedUsername)
      .maybeSingle();

    if (error) throw error;
    const profile = data as WayfinderProfile | null;
    if (profile) this.cachePublicProfile(profile);
    return profile;
  }

  getPublicAvatarUrl(path: string): string {
    return this.client.storage.from('profile-avatars').getPublicUrl(path).data.publicUrl;
  }

  async updateMyProfile(
    input: Pick<WayfinderProfile, 'display_name' | 'username' | 'bio_public'>,
    avatarFile?: File,
  ): Promise<WayfinderProfile> {
    const session = await this.getSession();
    if (!session) throw new Error('Inicia sesión para actualizar tu perfil.');

    let uploadedPath: string | null = null;
    let previousAvatarPath: string | null = null;
    try {
      if (avatarFile) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(avatarFile.type)) {
          throw new Error('Selecciona una imagen JPG, PNG o WEBP.');
        }
        if (avatarFile.size > 5 * 1024 * 1024) {
          throw new Error('La imagen debe pesar 5 MB o menos.');
        }

        const optimizedAvatar = await this.prepareAvatar(avatarFile);
        uploadedPath = `${session.user.id}/${this.createAvatarObjectId()}.webp`;
        const { error: uploadError } = await this.client.storage
          .from('profile-avatars')
          .upload(uploadedPath, optimizedAvatar, {
            contentType: 'image/webp',
            cacheControl: '3600',
            upsert: false,
          });
        if (uploadError) throw uploadError;
      }

      const { data: currentProfile, error: readError } = await this.client
        .from('profiles')
        .select('avatar_public_path, username')
        .eq('user_id', session.user.id)
        .single();
      if (readError) throw readError;
      previousAvatarPath = currentProfile.avatar_public_path as string | null;
      const previousUsername = currentProfile.username as string;

      const { data, error } = await this.client
        .from('profiles')
        .update({
        display_name: input.display_name.trim(),
        username: input.username.trim().replace(/^@/, '').toLowerCase(),
        bio_public: input.bio_public.trim(),
        ...(uploadedPath ? { avatar_public_path: uploadedPath } : {}),
      })
      .eq('user_id', session.user.id)
      .select('user_id, display_name, username, bio_public, avatar_public_path, created_at, updated_at')
      .single();

      if (error) throw error;

      if (uploadedPath && previousAvatarPath && previousAvatarPath !== uploadedPath
        && previousAvatarPath.startsWith(`${session.user.id}/`)) {
        const { error: removeError } = await this.client.storage
          .from('profile-avatars')
          .remove([previousAvatarPath]);
        if (removeError) console.warn('No se pudo retirar la foto anterior del perfil.', removeError);
      }
      const profile = data as WayfinderProfile;
      this.profileState.set(profile);
      this.cachePublicProfile(profile, previousUsername);
      return profile;
    } catch (error) {
      if (uploadedPath) {
        await this.client.storage.from('profile-avatars').remove([uploadedPath]).catch(() => undefined);
      }
      throw error;
    }
  }

  private async prepareAvatar(file: File): Promise<Blob> {
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo procesar la foto. Inténtalo con otra imagen.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.84));
      if (!blob) throw new Error('No se pudo preparar la foto. Inténtalo con otra imagen.');
      return blob;
    } finally {
      bitmap?.close();
    }
  }

  private createAvatarObjectId(): string {
    // crypto.randomUUID is unavailable in some browsers when the app is opened
    // over plain HTTP from a LAN address (for example, on a phone).
    const secureId = globalThis.crypto?.randomUUID?.();
    if (secureId) return secureId;

    // The ID only prevents filename collisions; Storage RLS remains the access
    // control boundary, so this fallback does not grant access to the object.
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }

  async signOut(): Promise<void> {
    const { error } = await this.client.auth.signOut();
    if (error) throw error;
    this.profileState.set(null);
    this.publicProfileState.set({});
  }

  private cachePublicProfile(profile: WayfinderProfile, previousUsername?: string): void {
    this.publicProfileState.update((profiles) => {
      const next = { ...profiles };
      if (previousUsername && previousUsername !== profile.username) delete next[previousUsername];
      next[profile.username] = profile;
      return next;
    });
  }

  async sendPasswordRecovery(email: string): Promise<void> {
    const redirectTo = `${window.location.origin}/auth/forgot-password`;
    const { error } = await this.client.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo });
    if (error) throw error;
  }

  async updatePassword(password: string): Promise<void> {
    const session = await this.getSession();
    if (!session) throw new Error('Abre el enlace de recuperación que enviamos a tu correo e inténtalo de nuevo.');

    const { error } = await this.client.auth.updateUser({ password });
    if (error) throw error;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const session = await this.getSession();
    const email = session?.user.email;
    if (!session || !email) throw new Error('Inicia sesión de nuevo para cambiar tu contraseña.');

    const { data, error: verificationError } = await this.client.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (verificationError) {
      const message = verificationError.message.toLowerCase();
      if (message.includes('invalid login credentials') || message.includes('invalid email or password')) {
        throw new Error('La contraseña actual no es correcta.');
      }
      throw verificationError;
    }
    if (data.user?.id !== session.user.id) throw new Error('No se pudo verificar la cuenta activa. Inicia sesión de nuevo.');

    const { error: updateError } = await this.client.auth.updateUser({ password: newPassword });
    if (updateError) throw updateError;
  }

  toUserMessage(error: unknown, action: 'signup' | 'signin' | 'recovery' | 'update' = 'signin'): string {
    const message = error instanceof Error ? error.message.toLowerCase() : '';

    if (message.includes('profiles_username_unique') || message.includes('duplicate key')) {
      return 'Ese usuario ya está en uso. Elige otro.';
    }
    if (message.includes('over_email_send_rate_limit') || message.includes('email rate limit exceeded')) {
      return 'Se alcanzó el límite de correos de recuperación. Espera un poco antes de solicitar otro enlace.';
    }
    if (message.includes('security purposes') || message.includes('60 seconds') || message.includes('after 60')) {
      return 'Espera al menos un minuto antes de solicitar otro enlace de recuperación.';
    }
    if (message.includes('email rate limit') || message.includes('rate limit')) {
      return 'Se alcanzó el límite temporal de intentos o correos. Espera un momento y vuelve a intentarlo.';
    }
    if (message.includes('email address not authorized')) {
      return 'Supabase no autorizó enviar el correo a esta dirección. Revisa la configuración SMTP del proyecto.';
    }
    if (message.includes('redirect') && (message.includes('not allowed') || message.includes('allow list'))) {
      return 'La dirección de recuperación no está permitida en Supabase. Revisa Auth → URL Configuration.';
    }
    if (message.includes('email not confirmed') || message.includes('email_not_confirmed')) {
      return 'Confirma tu correo desde el enlace que te enviamos antes de iniciar sesión.';
    }
    if (message.includes('invalid login credentials') || message.includes('invalid email or password')) {
      return 'El correo o la contraseña no coinciden.';
    }
    if (message.includes('password should be at least') || message.includes('weak_password')) {
      return 'La contraseña no cumple los requisitos de seguridad.';
    }

    const messages = {
      signup: 'No pudimos crear la cuenta. Revisa los datos e inténtalo de nuevo; el usuario debe estar disponible.',
      signin: 'No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo.',
      recovery: 'No pudimos enviar el correo de recuperación. Inténtalo de nuevo más tarde.',
      update: 'No pudimos actualizar la contraseña. Verifica el enlace e inténtalo de nuevo.',
    } satisfies Record<typeof action, string>;

    return messages[action];
  }
}
