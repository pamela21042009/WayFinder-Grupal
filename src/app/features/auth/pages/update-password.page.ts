import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonInput } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline, lockClosedOutline } from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AuthService } from '../../../core/services/auth.service';

import { isValidPassword } from '../utils/auth-validation';

addIcons({ eyeOffOutline, eyeOutline, lockClosedOutline });

@Component({
  selector: 'app-update-password',
  templateUrl: './update-password.page.html',
  imports: [BrandMarkComponent, FormsModule, IonButton, IonContent, IonIcon, IonInput, RouterLink],
})
export class UpdatePasswordPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  password = '';
  confirmation = '';
  showPassword = false;
  showConfirmation = false;
  submitted = false;
  readonly notice = signal('');
  readonly error = signal('');
  readonly isSubmitting = signal(false);

  get isPasswordValid(): boolean { return isValidPassword(this.password); }
  get passwordsMatch(): boolean { return this.confirmation.length > 0 && this.password === this.confirmation; }

  async submit(): Promise<void> {
    this.submitted = true;
    this.error.set('');
    this.notice.set('');
    if (this.isSubmitting() || !this.isPasswordValid || !this.passwordsMatch) return;

    this.isSubmitting.set(true);
    try {
      await this.auth.updatePassword(this.password);
      await this.auth.signOut();
      await this.router.navigate(['/auth/login'], {
        queryParams: { passwordUpdated: '1' },
        replaceUrl: true,
      });
    } catch (error) {
      this.error.set(this.auth.toUserMessage(error, 'update'));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
