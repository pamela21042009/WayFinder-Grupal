import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonInput } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline } from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AuthService } from '../../../core/services/auth.service';

import { isValidEmail, isValidPassword } from '../utils/auth-validation';

addIcons({ eyeOffOutline, eyeOutline, lockClosedOutline, mailOutline });

@Component({
  selector: 'app-forgot-password',
  templateUrl: './forgot-password.page.html',
  imports: [BrandMarkComponent, FormsModule, IonButton, IonContent, IonIcon, IonInput, RouterLink],
})
export class ForgotPasswordPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  email = '';
  password = '';
  confirmation = '';
  showPassword = false;
  showConfirmation = false;
  submitted = false;
  passwordSubmitted = false;
  readonly notice = signal('');
  readonly error = signal('');
  readonly isSubmitting = signal(false);
  readonly recoveryMode = signal(false);

  get isEmailValid(): boolean { return isValidEmail(this.email); }
  get isPasswordValid(): boolean { return isValidPassword(this.password); }
  get passwordsMatch(): boolean { return this.confirmation.length > 0 && this.password === this.confirmation; }

  async ngOnInit(): Promise<void> {
    const callbackUrl = new URL(window.location.href);
    const hash = new URLSearchParams(callbackUrl.hash.replace(/^#/, ''));
    const hasAuthCallback = Boolean(
      callbackUrl.searchParams.has('code')
      || callbackUrl.searchParams.has('token_hash')
      || hash.has('access_token')
      || callbackUrl.searchParams.has('error_description')
      || hash.has('error_description'),
    );
    const recoveryHandoff = callbackUrl.searchParams.get('recovery') === '1';
    if (!hasAuthCallback && !recoveryHandoff) return;

    this.isSubmitting.set(true);
    this.error.set('');
    try {
      if (recoveryHandoff) {
        const session = await this.auth.getSession();
        if (!session) throw new Error('El enlace de recuperación ya no está activo. Solicita uno nuevo e inténtalo otra vez.');
      } else {
        await this.auth.confirmPasswordRecoveryFromCallback(callbackUrl.toString());
      }
      this.recoveryMode.set(true);
      window.history.replaceState({}, document.title, window.location.pathname);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'El enlace de recuperación no es válido. Solicita uno nuevo.');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async submit(): Promise<void> {
    this.submitted = true;
    this.error.set('');
    this.notice.set('');
    if (this.isSubmitting() || !this.isEmailValid) return;

    this.isSubmitting.set(true);
    try {
      await this.auth.sendPasswordRecovery(this.email);
      this.notice.set('Si existe una cuenta asociada a ese correo, recibirás un enlace para restablecer la contraseña.');
    } catch (error) {
      this.error.set(this.auth.toUserMessage(error, 'recovery'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async saveNewPassword(form: NgForm): Promise<void> {
    this.passwordSubmitted = true;
    this.error.set('');
    this.notice.set('');
    if (this.isSubmitting() || form.invalid || !this.isPasswordValid || !this.passwordsMatch) return;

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
