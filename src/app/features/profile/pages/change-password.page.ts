import { Component } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkCircleOutline, ellipseOutline, eyeOffOutline, eyeOutline, informationCircleOutline, lockClosedOutline, shieldCheckmarkOutline, syncOutline } from 'ionicons/icons';
import { isValidPassword } from '../../auth/utils/auth-validation';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

addIcons({ checkmarkCircleOutline, ellipseOutline, eyeOffOutline, eyeOutline, informationCircleOutline, lockClosedOutline, shieldCheckmarkOutline, syncOutline });

@Component({
  selector: 'app-change-password',
  templateUrl: './change-password.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink],
})
export class ChangePasswordPage {
  currentPassword = '';
  newPassword = '';
  confirmPassword = '';
  showCurrentPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;
  submitted = false;
  toastOpen = false;
  toastMessage = '';

  get hasMinimumLength(): boolean { return this.newPassword.length >= 8; }
  get hasUppercase(): boolean { return /[A-Z]/.test(this.newPassword); }
  get hasLowercase(): boolean { return /[a-z]/.test(this.newPassword); }
  get hasNumber(): boolean { return /\d/.test(this.newPassword); }
  get hasNoSpaces(): boolean { return !/\s/.test(this.newPassword); }
  get isNewPasswordValid(): boolean { return isValidPassword(this.newPassword); }
  get passwordsMatch(): boolean { return this.confirmPassword.length > 0 && this.newPassword === this.confirmPassword; }
  get newPasswordIsDifferent(): boolean { return this.currentPassword !== this.newPassword; }

  submit(form: NgForm): void {
    this.submitted = true;
    if (form.invalid || !this.isNewPasswordValid || !this.passwordsMatch || !this.newPasswordIsDifferent) return;

    this.toastMessage = 'La contraseña no se cambió: el servicio de autenticación aún no está conectado.';
    this.toastOpen = true;
  }
}
