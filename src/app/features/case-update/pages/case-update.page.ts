import { Location } from '@angular/common';
import { Component, OnDestroy, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  calendarOutline,
  chatbubbleEllipsesOutline,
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
import { CaseUpdateDraftsService } from '../../../core/services/case-update-drafts.service';

interface UpdateAttachment {
  file: File;
  previewUrl: string;
  kind: 'image' | 'video';
}

addIcons({
  calendarOutline,
  chatbubbleEllipsesOutline,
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
  private readonly drafts = inject(CaseUpdateDraftsService);
  private draftReady: Promise<void> = Promise.resolve();
  private formEdited = false;
  readonly cases = publicCaseDetails;
  caseDetail: PublicCaseDetail | undefined;
  description = '';
  notifyFollowers = true;
  sharingConfirmed = false;
  attachments: UpdateAttachment[] = [];
  readonly maxAttachments = 5;
  attachmentError = '';
  toastOpen = false;
  toastMessage = '';
  submitting = false;
  draftSaved = false;

  constructor() {
    this.caseDetail = this.cases.find((item) => item.id === (this.route.snapshot.paramMap.get('id') ?? ''));
    if (this.caseDetail) {
      this.draftReady = this.restoreDraft(this.caseDetail.id);
    }
  }

  ngOnDestroy(): void {
    this.attachments.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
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
    if (additions.length) this.markDraftEdited();
    if (files.length > slots) this.attachmentError = `Se añadieron archivos hasta completar el límite de ${this.maxAttachments}.`;
  }

  removeAttachment(index: number): void {
    const [removed] = this.attachments.splice(index, 1);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    this.attachments = [...this.attachments];
    this.attachmentError = '';
    this.markDraftEdited();
  }

  formatSize(bytes: number): string {
    return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  async saveDraft(): Promise<void> {
    if (!this.caseDetail || (!this.description.trim() && !this.attachments.length)) {
      return;
    }
    try {
      await this.draftReady;
      await this.drafts.save({
        caseId: this.caseDetail.id,
        description: this.description,
        notifyFollowers: this.notifyFollowers,
        sharingConfirmed: this.sharingConfirmed,
        updatedAt: Date.now(),
        attachments: this.attachments.map(({ file }) => ({
          name: file.name,
          type: file.type,
          lastModified: file.lastModified,
          blob: file,
        })),
      });
      this.draftSaved = true;
      this.showToast('Borrador guardado en este navegador para este caso.');
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Inténtalo de nuevo.';
      this.showToast(`No se pudo guardar el borrador. ${reason}`);
    }
  }

  markDraftEdited(): void {
    this.formEdited = true;
    this.draftSaved = false;
  }

  private async restoreDraft(caseId: string): Promise<void> {
    try {
      const draft = await this.drafts.load(caseId);
      if (!draft || this.formEdited) return;
      this.description = draft.description;
      this.notifyFollowers = draft.notifyFollowers;
      this.sharingConfirmed = draft.sharingConfirmed;
      this.attachments = draft.attachments.map(({ name, type, lastModified, blob }) => {
        const file = new File([blob], name, { type, lastModified });
        return { file, previewUrl: URL.createObjectURL(file), kind: type.startsWith('video/') ? 'video' : 'image' };
      });
      this.draftSaved = true;
      if (draft.description || draft.attachments.length) this.showToast('Se recuperó el borrador guardado para este caso.');
    } catch {
      // La pantalla sigue disponible aunque el almacenamiento local no responda.
    }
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
