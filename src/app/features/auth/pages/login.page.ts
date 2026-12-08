import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonInput } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowForward, eyeOffOutline, eyeOutline, location, lockClosedOutline, mailOutline } from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AuthService } from '../../../core/services/auth.service';

import { isValidEmail } from '../utils/auth-validation';

addIcons({ arrowForward, eyeOffOutline, eyeOutline, location, lockClosedOutline, mailOutline });

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  imports: [BrandMarkComponent, FormsModule, IonButton, IonContent, IonIcon, IonInput, RouterLink],
})
export class LoginPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  email = '';
  password = '';
  showPassword = false;
  submitted = false;
  readonly notice = signal('');
  readonly error = signal('');
  readonly isSubmitting = signal(false);

  constructor() {
    const emailFromCallback = this.route.snapshot.queryParamMap.get('email');
    if (emailFromCallback) this.email = emailFromCallback;
    if (this.route.snapshot.queryParamMap.get('confirmed') === '1') {
      this.notice.set('Correo confirmado. Inicia sesión con tu correo y contraseña.');
    }
    if (this.route.snapshot.queryParamMap.get('passwordUpdated') === '1') {
      this.notice.set('Tu contraseña se actualizó. Ya puedes iniciar sesión.');
    }
  }

  async ngOnInit(): Promise<void> {
    const currentUrl = new URL(window.location.href);
    const hashParams = new URLSearchParams(currentUrl.hash.replace(/^#/, ''));
    const callbackType = currentUrl.searchParams.get('type') ?? hashParams.get('type');
    const hasAuthCallback = Boolean(
      currentUrl.searchParams.has('code')
      || currentUrl.searchParams.has('token_hash')
      || hashParams.has('access_token')
      || currentUrl.searchParams.has('error_description')
      || hashParams.has('error_description'),
    );
    if (!hasAuthCallback) return;

    this.isSubmitting.set(true);
    try {
      if (callbackType === 'recovery') {
        await this.auth.confirmPasswordRecoveryFromCallback(currentUrl.toString());
        await this.router.navigateByUrl('/auth/forgot-password?recovery=1', { replaceUrl: true });
        return;
      }

      this.email = (await this.auth.confirmEmailFromCallback(currentUrl.toString())) ?? this.email;
      await this.auth.clearLocalSession();
      this.notice.set('Correo confirmado. Inicia sesión con tu correo y contraseña.');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : 'No se pudo confirmar el correo. Solicita un enlace nuevo.');
    } finally {
      window.history.replaceState({}, document.title, window.location.pathname);
      this.isSubmitting.set(false);
    }
  }

  get isEmailValid(): boolean {
    return isValidEmail(this.email.trim());
  }

  async submit(): Promise<void> {
    this.submitted = true;
    this.error.set('');
    this.notice.set('');
    if (this.isSubmitting() || !this.isEmailValid || !this.password) return;

    this.email = this.email.trim().toLowerCase();

    this.isSubmitting.set(true);
    try {
      await this.auth.signIn(this.email, this.password);
      await this.router.navigateByUrl('/home', { replaceUrl: true });
    } catch (error) {
      this.error.set(this.auth.toUserMessage(error, 'signin'));
    } finally {
      this.isSubmitting.set(false);
    }
  }
}
