import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, OnDestroy, inject } from '@angular/core';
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
  timeOutline,
  trashOutline,
  warningOutline,
} from 'ionicons/icons';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { CaseUpdateDraftsService } from '../../../core/services/case-update-drafts.service';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SocialBackendService } from '../../../core/services/social-backend.service';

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
  timeOutline,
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
  private readonly publicCases = inject(PublicCasesService);
  private readonly social = inject(SocialBackendService);
  private readonly changeDetector = inject(ChangeDetectorRef);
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
  published = false;
  draftSaved = false;
  caseLoading = true;

  constructor() {
    const caseId = this.route.snapshot.paramMap.get('id') ?? '';
    const navigationState = history.state as { updateCase?: PublicCaseDetail };
    const passedCase = navigationState.updateCase?.id === caseId ? navigationState.updateCase : undefined;
    this.caseDetail = passedCase
      ?? this.cases.find((item) => item.id === caseId)
      ?? (caseId === 'WF-EJEMPLO-01' ? this.cases[0] : undefined);
    if (this.caseDetail) {
      this.draftReady = this.restoreDraft(this.caseDetail.id);
      this.caseLoading = false;
    } else if (/^[0-9a-f-]{36}$/i.test(caseId)) {
      void this.loadPublishedCase(caseId);
    } else {
      this.caseLoading = false;
    }
  }

  private async loadPublishedCase(caseId: string): Promise<void> {
    this.caseLoading = true;
    try {
      this.caseDetail = await this.publicCases.getPublishedCase(caseId) ?? undefined;
      if (this.caseDetail) this.draftReady = this.restoreDraft(this.caseDetail.id);
    } catch {
      this.caseDetail = undefined;
    } finally {
      this.caseLoading = false;
      this.changeDetector.markForCheck();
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
      if (!isImage) {
        this.attachmentError = 'Por ahora solo puedes adjuntar fotos JPG, PNG o WebP.';
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        this.attachmentError = `${file.name} supera el máximo de 5 MB.`;
        continue;
      }
      const duplicate = this.attachments.some(({ file: selected }) =>
        selected.name === file.name && selected.size === file.size && selected.lastModified === file.lastModified,
      );
      if (!duplicate) additions.push({ file, previewUrl: URL.createObjectURL(file), kind: 'image' });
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
      this.changeDetector.markForCheck();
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
      this.changeDetector.markForCheck();
    } catch {
      // La pantalla sigue disponible aunque el almacenamiento local no responda.
    }
  }

  async publish(): Promise<void> {
    if (!this.caseDetail || this.description.trim().length < 10 || !this.sharingConfirmed || this.submitting) return;
    if (this.caseDetail.isSample) {
      this.showToast('Los casos de ejemplo no aceptan publicaciones. Abre un caso publicado de tu cuenta.');
      return;
    }
    if (this.attachments.length) {
      if (this.attachments.some(({ kind }) => kind !== 'image')) {
        this.attachmentError = 'Quita los videos del borrador. Las actualizaciones admiten fotos JPG, PNG o WebP.';
        this.changeDetector.markForCheck();
        return;
      }
    }

    this.submitting = true;
    this.attachmentError = '';
    this.changeDetector.markForCheck();
    let uploadedPaths: string[] = [];
    try {
      await this.draftReady;
      uploadedPaths = await this.publicCases.uploadCaseUpdatePhotos(
        this.caseDetail.id,
        this.attachments.map(({ file }) => file),
      );
      await this.social.publishCaseUpdate(this.caseDetail.id, this.description, this.notifyFollowers, uploadedPaths);
      this.published = true;
      try {
        await this.drafts.remove(this.caseDetail.id);
        this.draftSaved = false;
      } catch {
        // La publicación ya quedó confirmada en Supabase; un fallo local al limpiar no la revierte.
      }
      const caseId = this.caseDetail.id;
      await this.router.navigate(['/cases', caseId], { state: { caseUpdatePublished: true } });
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      if (uploadedPaths.length && status !== undefined && status >= 400 && status < 500) {
        await this.publicCases.removeCasePhotos(uploadedPaths);
      }
      if (this.published) {
        this.showToast('La actualización ya se publicó. Vuelve al caso para verla.');
        return;
      }
      const message = error instanceof Error ? error.message : '';
      if (/Solo el Responsable|owner|permission denied|not authorized/i.test(message)) {
        this.showToast('Solo el Responsable puede publicar esta actualización.');
      } else if (/Publica el caso|no longer|not available/i.test(message)) {
        this.showToast('Este caso ya no está disponible para publicar actualizaciones.');
      } else if (/5 MB|image|Foto|foto|pertenecen a este caso|menores o de edad desconocida|autorización pública/i.test(message)) {
        this.attachmentError = message;
        this.changeDetector.markForCheck();
      } else {
        this.showToast('No se pudo publicar la actualización. Revisa tu conexión e inténtalo de nuevo.');
      }
    } finally {
      this.submitting = false;
      this.changeDetector.markForCheck();
    }
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }
}
