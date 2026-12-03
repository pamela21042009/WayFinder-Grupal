import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { IonContent, IonIcon, IonModal, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { closeOutline, copyOutline, linkOutline, shareSocialOutline } from 'ionicons/icons';

addIcons({ closeOutline, copyOutline, linkOutline, shareSocialOutline });

@Component({
  selector: 'app-share-link-dialog',
  templateUrl: './share-link-dialog.component.html',
  styleUrl: './share-link-dialog.component.scss',
  imports: [IonContent, IonIcon, IonModal, IonToast],
})
export class ShareLinkDialogComponent {
  @Input() isOpen = false;
  @Input() url = '';
  @Input() shareType: 'case' | 'profile' = 'case';
  @Output() dismissed = new EventEmitter<void>();

  toastOpen = false;
  toastMessage = '';

  async copyLink(): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        await Clipboard.write({ string: this.url });
      } else if (window.isSecureContext && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(this.url);
      } else if (!this.copyWithLegacyBrowserApi()) {
        this.showToast('Este navegador no permitió copiar el enlace.');
        return;
      }

      this.showToast('Enlace copiado al portapapeles.');
    } catch {
      this.showToast('No se pudo copiar el enlace. Revisa los permisos del dispositivo e inténtalo de nuevo.');
    }
  }

  onDismiss(): void {
    this.dismissed.emit();
  }

  private copyWithLegacyBrowserApi(): boolean {
    const field = document.createElement('textarea');
    field.value = this.url;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.append(field);
    try {
      field.focus();
      field.select();
      return document.execCommand('copy');
    } finally {
      field.remove();
    }
  }

  private showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
