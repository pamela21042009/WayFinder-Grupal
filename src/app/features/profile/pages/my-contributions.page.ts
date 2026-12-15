import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, checkmarkCircleOutline, chevronForwardOutline, copyOutline, documentTextOutline, linkOutline, refreshOutline, timeOutline } from 'ionicons/icons';

import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { MyContributionsService, type MyContribution } from '../../../core/services/my-contributions.service';

addIcons({ alertCircleOutline, checkmarkCircleOutline, chevronForwardOutline, copyOutline, documentTextOutline, linkOutline, refreshOutline, timeOutline });

@Component({
  selector: 'app-my-contributions',
  templateUrl: './my-contributions.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, DatePipe, IonContent, IonIcon, RouterLink],
})
export class MyContributionsPage implements OnInit {
  private readonly service = inject(MyContributionsService);
  private readonly changeDetector = inject(ChangeDetectorRef);

  contributions: MyContribution[] = [];
  loading = true;
  claiming = false;
  privateCode = '';
  errorMessage = '';
  noticeMessage = '';
  copiedContributionId = '';

  get privateCodeCompactLength(): number {
    return this.privateCode.trim().replace(/[\s-]/g, '').length;
  }

  ngOnInit(): void {
    void this.loadContributions();
  }

  async loadContributions(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      this.contributions = await this.service.list();
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudieron cargar tus aportes.';
    } finally {
      this.loading = false;
      this.changeDetector.markForCheck();
    }
  }

  async claimContribution(): Promise<void> {
    const token = this.privateCode.trim();
    if (this.claiming || token.replace(/[\s-]/g, '').length < 12 || token.length > 120) return;
    this.claiming = true;
    this.errorMessage = '';
    this.noticeMessage = '';
    try {
      await this.service.claim(token);
      this.privateCode = '';
      this.noticeMessage = 'Código privado guardado en tu cuenta.';
      await this.loadContributions();
    } catch (error) {
      this.errorMessage = error instanceof Error ? error.message : 'No se pudo vincular el aporte.';
    } finally {
      this.claiming = false;
      this.changeDetector.markForCheck();
    }
  }

  async copyTrackingCode(item: MyContribution): Promise<void> {
    if (!item.tracking_code) return;
    try {
      if (Capacitor.isNativePlatform()) {
        await Clipboard.write({ string: item.tracking_code });
      } else if (window.isSecureContext && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(item.tracking_code);
      } else {
        const field = document.createElement('textarea');
        field.value = item.tracking_code;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.append(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('clipboard_unavailable');
      }
      this.copiedContributionId = item.report_id;
      this.changeDetector.markForCheck();
    } catch {
      this.errorMessage = 'No se pudo copiar el código. Selecciónalo y cópialo manualmente.';
      this.changeDetector.markForCheck();
    }
  }

  statusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: 'Pendiente de revisión',
      reviewing: 'En revisión',
      relevant: 'Requiere seguimiento',
      not_related: 'No relacionado',
      reviewed: 'Revisado',
      withdrawn: 'Retirado',
    };
    return labels[status] ?? 'Estado actualizado';
  }

  typeLabel(type: string): string {
    const labels: Record<string, string> = {
      sighting: 'Posible avistamiento',
      information: 'Información',
      document: 'Documento',
      other: 'Otro aporte',
    };
    return labels[type] ?? 'Aporte';
  }
}
