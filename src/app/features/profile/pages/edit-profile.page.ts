import { Component, OnDestroy } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cameraOutline, checkmarkCircleOutline, informationCircleOutline, personOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { publicProfiles } from '../data/public-profiles.mock';

addIcons({ cameraOutline, checkmarkCircleOutline, informationCircleOutline, personOutline, shieldCheckmarkOutline });

@Component({
  selector: 'app-edit-profile',
  templateUrl: './edit-profile.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink],
})
export class EditProfilePage implements OnDestroy {
  readonly profile = publicProfiles['maria-fernandez'];
  displayName = this.profile.displayName;
  username = this.profile.username;
  bio = this.profile.bio;
  avatarPreview: string | null = this.profile.avatarUrl ?? null;
  avatarError = '';
  usernameTaken = false;
  submitted = false;
  saved = false;
  toastOpen = false;
  toastMessage = '';
  private pendingAvatarUrl: string | null = null;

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
    this.pendingAvatarUrl = URL.createObjectURL(file);
    this.avatarPreview = this.pendingAvatarUrl;
    this.saved = false;
  }

  saveProfile(form: NgForm): void {
    this.submitted = true;
    this.usernameTaken = false;
    if (form.invalid) return;

    const normalizedUsername = this.username.trim().replace(/^@/, '').toLowerCase();
    const collision = Object.entries(publicProfiles).some(([key, existingProfile]) =>
      key === normalizedUsername && existingProfile !== this.profile,
    );
    if (collision) {
      this.usernameTaken = true;
      return;
    }

    const previousUsername = this.profile.username;
    this.profile.displayName = this.displayName.trim();
    this.profile.username = normalizedUsername;
    this.profile.initials = this.initialsPreview;
    this.profile.bio = this.bio.trim();
    if (this.pendingAvatarUrl) this.profile.avatarUrl = this.pendingAvatarUrl;

    // Keep the original mock route as an alias while exposing the edited username too.
    publicProfiles[previousUsername] = this.profile;
    publicProfiles[normalizedUsername] = this.profile;
    this.saved = true;
    this.showToast('Vista previa del perfil actualizada en esta sesión.');
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  ngOnDestroy(): void {
    if (this.pendingAvatarUrl && !this.saved) URL.revokeObjectURL(this.pendingAvatarUrl);
  }
}
