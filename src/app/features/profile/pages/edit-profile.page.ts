import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cameraOutline, checkmarkCircleOutline, informationCircleOutline, personOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AuthService } from '../../../core/services/auth.service';

addIcons({ cameraOutline, checkmarkCircleOutline, informationCircleOutline, personOutline, shieldCheckmarkOutline });

@Component({
  selector: 'app-edit-profile',
  templateUrl: './edit-profile.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink],
})
export class EditProfilePage implements OnDestroy {
  private readonly auth = inject(AuthService);

  displayName = '';
  username = '';
  bio = '';
  avatarPreview: string | null = null;
  avatarError = '';
  usernameTaken = false;
  submitted = false;
  saved = false;
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  toastOpen = false;
  toastMessage = '';
  private pendingAvatarUrl: string | null = null;
  private pendingAvatarFile: File | null = null;
  profileFormDirty = false;

  async ionViewWillEnter(): Promise<void> {
    if (this.profileFormDirty) return;
    if (!this.auth.currentProfile()) this.isLoading.set(true);
    try {
      const profile = await this.auth.getMyProfile();
      this.displayName = profile.display_name;
      this.username = profile.username;
      this.bio = profile.bio_public;
      this.avatarPreview = profile.avatar_public_path
        ? this.auth.getPublicAvatarUrl(profile.avatar_public_path)
        : null;
    } catch {
      this.showToast('No se pudo cargar tu perfil. Intenta recargar la pantalla.');
    } finally {
      this.isLoading.set(false);
    }
  }

  get initialsPreview(): string {
    return this.displayName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'MF';
  }

  selectAvatar(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    this.avatarError = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.avatarError = 'Selecciona una imagen JPG, PNG o WEBP.';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.avatarError = 'La imagen debe pesar 5 MB o menos.';
      return;
    }
    if (this.pendingAvatarUrl) URL.revokeObjectURL(this.pendingAvatarUrl);
    this.pendingAvatarFile = file;
    this.pendingAvatarUrl = URL.createObjectURL(file);
    this.avatarPreview = this.pendingAvatarUrl;
    this.profileFormDirty = true;
    this.saved = false;
  }

  async saveProfile(form: NgForm): Promise<void> {
    this.submitted = true;
    this.usernameTaken = false;
    if (this.isSaving() || this.isLoading() || form.invalid) return;

    const normalizedUsername = this.username.trim().replace(/^@/, '').toLowerCase();
    this.isSaving.set(true);
    try {
      const profile = await this.auth.updateMyProfile({
        display_name: this.displayName,
        username: normalizedUsername,
        bio_public: this.bio,
      }, this.pendingAvatarFile ?? undefined);
      this.displayName = profile.display_name;
      this.username = profile.username;
      this.bio = profile.bio_public;
      if (this.pendingAvatarUrl) URL.revokeObjectURL(this.pendingAvatarUrl);
      this.pendingAvatarUrl = null;
      this.pendingAvatarFile = null;
      this.profileFormDirty = false;
      this.avatarPreview = profile.avatar_public_path
        ? this.auth.getPublicAvatarUrl(profile.avatar_public_path)
        : null;
      this.saved = true;
      this.showToast('Perfil guardado.');
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      console.error('No se pudo guardar el perfil o subir su foto.', error);
      if (message.includes('profiles_username_unique') || message.includes('duplicate key')) {
        this.usernameTaken = true;
      } else if (message.includes('bucket not found') || message.includes('profile-avatars')) {
        this.showToast('El almacenamiento de fotos aún no está preparado. Ejecuta la migración de Storage en el SQL Editor de WayFinder-Dev.');
      } else if (message.includes('row-level security') || message.includes('unauthorized') || message.includes('permission denied')) {
        this.showToast('Supabase rechazó la carga por permisos de Storage. Revisa que ejecutaste la migración de políticas 20261208000200.');
      } else if (message.includes('mime') || message.includes('not supported')) {
        this.showToast('Storage no acepta el formato de imagen. Ejecuta la migración 20261208000300 para habilitar PNG, JPG y WebP.');
      } else if (message.includes('payload too large') || message.includes('file size') || message.includes('too large')) {
        this.showToast('La imagen supera el límite permitido. Elige una de 5 MB o menos.');
      } else {
        this.showToast('No se pudieron guardar los cambios. Revisa tu conexión e inténtalo de nuevo.');
      }
    } finally {
      this.isSaving.set(false);
    }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  ngOnDestroy(): void {
    if (this.pendingAvatarUrl) URL.revokeObjectURL(this.pendingAvatarUrl);
  }
}
