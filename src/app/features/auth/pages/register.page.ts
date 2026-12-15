import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonInput } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personOutline } from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AuthService } from '../../../core/services/auth.service';

import { isValidDisplayName, isValidEmail, isValidPassword, isValidUsername } from '../utils/auth-validation';

addIcons({ eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline, personOutline });

@Component({
  selector: 'app-register',
  templateUrl: './register.page.html',
  imports: [BrandMarkComponent, FormsModule, IonButton, IonContent, IonIcon, IonInput, RouterLink],
})
export class RegisterPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  displayName = '';
  username = '';
  email = '';
  password = '';
  passwordConfirmation = '';
  showPassword = false;
  showPasswordConfirmation = false;
  isAdult = false;
  acceptsResponsibleUse = false;
  submitted = false;
  readonly notice = signal('');
  readonly error = signal('');
  readonly isSubmitting = signal(false);

  get isNameValid(): boolean { return isValidDisplayName(this.displayName); }
  get isUsernameValid(): boolean { return isValidUsername(this.username); }
  get isEmailValid(): boolean { return isValidEmail(this.email); }
  get isPasswordValid(): boolean { return isValidPassword(this.password); }
  get passwordsMatch(): boolean { return this.passwordConfirmation.length > 0 && this.password === this.passwordConfirmation; }
  get passwordChecks(): Array<{ label: string; valid: boolean }> {
    return [
      { label: 'Al menos 8 caracteres', valid: this.password.length >= 8 },
      { label: 'Una letra mayúscula', valid: /[A-Z]/.test(this.password) },
      { label: 'Una letra minúscula', valid: /[a-z]/.test(this.password) },
      { label: 'Un número', valid: /\d/.test(this.password) },
      { label: 'Sin espacios', valid: !/\s/.test(this.password) },
      { label: 'Máximo 128 caracteres', valid: this.password.length <= 128 },
    ];
  }

  get canCreateAccount(): boolean {
    return this.isNameValid && this.isUsernameValid && this.isEmailValid
      && this.isPasswordValid && this.passwordsMatch && this.isAdult && this.acceptsResponsibleUse;
  }

  async submit(): Promise<void> {
    this.submitted = true;
    this.error.set('');
    this.notice.set('');
    if (this.isSubmitting() || !this.canCreateAccount) return;
    this.displayName = this.displayName.trim();
    this.username = this.username.trim().toLowerCase();
    this.email = this.email.trim().toLowerCase();

    this.isSubmitting.set(true);
    try {
      const result = await this.auth.signUp({
        displayName: this.displayName,
        username: this.username,
        email: this.email,
        password: this.password,
        isAdult: this.isAdult,
        acceptsResponsibleUse: this.acceptsResponsibleUse,
      });

      if (result.session) {
        await this.router.navigateByUrl('/home', { replaceUrl: true });
        return;
      }

      await this.router.navigate(['/auth/check-email'], {
        queryParams: { email: this.email.trim().toLowerCase() },
      });
    } catch (error) {
      this.error.set(this.auth.toUserMessage(error, 'signup'));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
