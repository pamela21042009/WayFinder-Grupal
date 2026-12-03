import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonInput } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowForward, eyeOffOutline, eyeOutline, location, lockClosedOutline, personOutline } from 'ionicons/icons';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

import { isValidEmail, isValidUsername } from '../utils/auth-validation';

addIcons({ arrowForward, eyeOffOutline, eyeOutline, location, lockClosedOutline, personOutline });

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  imports: [BrandMarkComponent, FormsModule, IonButton, IonContent, IonIcon, IonInput, RouterLink],
})
export class LoginPage {
  identifier = '';
  password = '';
  showPassword = false;
  submitted = false;
  readonly notice = signal('');
  readonly error = signal('');

  get isIdentifierValid(): boolean {
    const value = this.identifier.trim();
    return isValidEmail(value) || isValidUsername(value);
  }

  submit(): void {
    this.submitted = true;
    this.error.set('');
    this.notice.set('');
    if (!this.isIdentifierValid || !this.password) {
      return;
    }
    this.identifier = this.identifier.trim();
    if (!isValidEmail(this.identifier)) this.identifier = this.identifier.toLowerCase();
    this.notice.set('La interfaz está lista. La conexión de autenticación se integrará cuando se defina el nuevo backend. No se enviaron tus datos.');
  }
}
