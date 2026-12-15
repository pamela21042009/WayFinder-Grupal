import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline } from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { AuthService } from '../../../core/services/auth.service';

addIcons({ checkmarkCircleOutline });

@Component({
  selector: 'app-confirm',
  templateUrl: './confirm.page.html',
  imports: [BrandMarkComponent, IonButton, IonContent, IonIcon],
})
export class ConfirmPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly status = signal<'checking' | 'confirmed' | 'error'>('checking');
  readonly errorMessage = signal('El enlace pudo vencer o ya se utilizó. Solicita otro correo de confirmación.');
  private confirmedEmail: string | null = null;

  async ngOnInit(): Promise<void> {
    const callbackUrl = window.location.href;
    const callback = new URL(callbackUrl);
    const callbackHash = new URLSearchParams(callback.hash.replace(/^#/, ''));
    const callbackType = callback.searchParams.get('type') ?? callbackHash.get('type');

    try {
      if (callbackType === 'recovery') {
        await this.auth.confirmPasswordRecoveryFromCallback(callbackUrl);
        window.history.replaceState({}, document.title, window.location.pathname);
        await this.router.navigateByUrl('/auth/forgot-password?recovery=1', { replaceUrl: true });
        return;
      }

      this.confirmedEmail = await this.auth.confirmEmailFromCallback(callbackUrl);
      await this.auth.clearLocalSession();
      window.history.replaceState({}, document.title, window.location.pathname);
      this.status.set('confirmed');
    } catch (error) {
      this.errorMessage.set(error instanceof Error ? error.message : 'El enlace pudo vencer o ya se utilizó. Solicita otro correo de confirmación.');
      window.history.replaceState({}, document.title, window.location.pathname);
      this.status.set('error');
    }
  }

  goToLogin(): void {
    void this.router.navigate(['/auth/login'], {
      queryParams: {
        ...(this.confirmedEmail ? { email: this.confirmedEmail } : {}),
        confirmed: this.status() === 'confirmed' ? '1' : null,
      },
      replaceUrl: true,
    });
  }
}
