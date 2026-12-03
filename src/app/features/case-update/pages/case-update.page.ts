import { Location } from '@angular/common';
import { Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  calendarOutline,
  chatbubbleEllipsesOutline,
  checkmarkCircleOutline,
  chevronDownOutline,
  cloudUploadOutline,
  imageOutline,
  informationCircleOutline,
  locationOutline,
  notificationsOutline,
  sendOutline,
  shieldCheckmarkOutline,
  trashOutline,
  warningOutline,
} from 'ionicons/icons';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';

interface UpdateAttachment {
  file: File;
  previewUrl: string;
  kind: 'image' | 'video';
}

addIcons({
  calendarOutline,
  chatbubbleEllipsesOutline,
  checkmarkCircleOutline,
  chevronDownOutline,
  cloudUploadOutline,
  imageOutline,
  informationCircleOutline,
  locationOutline,
  notificationsOutline,
  sendOutline,
  shieldCheckmarkOutline,
  trashOutline,
  warningOutline,
});

@Component({
  selector: 'app-case-update',
  templateUrl: './case-update.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink],
})
export class CaseUpdatePage implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  readonly cases = publicCaseDetails;
  caseDetail: PublicCaseDetail | undefined;
  description = '';
  notifyFollowers = true;
  sharingConfirmed = false;
  attachments: UpdateAttachment[] = [];
  readonly maxAttachments = 5;
  attachmentError = '';
  showCasePicker = false;
  toastOpen = false;
  toastMessage = '';
  submitting = false;

  constructor() {
    this.selectCase(this.route.snapshot.paramMap.get('id') ?? '');
  }

  ngOnDestroy(): void {
    this.attachments.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
  }

  selectCase(caseId: string): void {
    this.caseDetail = this.cases.find((item) => item.id === caseId);
    this.showCasePicker = false;
    if (this.caseDetail && this.route.snapshot.paramMap.get('id') !== caseId) {
      void this.router.navigate(['/cases', caseId, 'updates', 'new'], { replaceUrl: true });
    }
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/explore');
  }

  selectAttachments(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.attachmentError = '';
    if (!files.length) return;

    const slots = this.maxAttachments - this.attachments.length;
    if (slots <= 0) {
      this.attachmentError = `Puedes adjuntar hasta ${this.maxAttachments} archivos.`;
      return;
    }

    const additions: UpdateAttachment[] = [];
    for (const file of files.slice(0, slots)) {
      const isImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
      const isVideo = file.type === 'video/mp4';
      if (!isImage && !isVideo) {
        this.attachmentError = 'Usa imágenes JPG, PNG o WEBP, o videos MP4.';
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        this.attachmentError = `${file.name} supera el máximo de 10 MB.`;
        continue;
      }
      const duplicate = this.attachments.some(({ file: selected }) =>
        selected.name === file.name && selected.size === file.size && selected.lastModified === file.lastModified,
      );
      if (!duplicate) additions.push({ file, previewUrl: URL.createObjectURL(file), kind: isImage ? 'image' : 'video' });
    }
    this.attachments = [...this.attachments, ...additions];
    if (files.length > slots) this.attachmentError = `Se añadieron archivos hasta completar el límite de ${this.maxAttachments}.`;
  }

  removeAttachment(index: number): void {
    const [removed] = this.attachments.splice(index, 1);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    this.attachments = [...this.attachments];
    this.attachmentError = '';
  }

  formatSize(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  saveDraft(): void {
    if (!this.description.trim()) {
      this.showToast('Escribe una actualización antes de guardar el borrador.');
      return;
    }
    this.showToast('El borrador sigue en pantalla, pero todavía no se ha guardado.');
  }

  publish(): void {
    if (!this.caseDetail || this.description.trim().length < 10 || !this.sharingConfirmed || this.submitting) return;
    this.submitting = true;
    this.showToast('La actualización está lista, pero todavía no se ha publicado.');
    window.setTimeout(() => (this.submitting = false), 1200);
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
