import { ChangeDetectorRef, Component, HostListener, NgZone, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonModal } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { ellipsisVertical } from 'ionicons/icons';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';
import type { ReportInternalNoteRow } from '../../../core/services/casework-backend.service';

addIcons({ ellipsisVertical });

type ReportAttachmentView = Awaited<ReturnType<CaseworkPageState['caseworkBackend']['listAttachments']>>[number] & {
  previewUrl: string | null;
};

@Component({
  selector: 'app-casework',
  templateUrl: './report-detail.page.html',
  styleUrl: './report-detail.page.scss',
  imports: [FormsModule, IonContent, IonIcon, IonModal, RouterLink, CaseworkPageHeaderComponent],
})
export class ReportDetailPage extends CaseworkPageState {
  private readonly reportDetailZone = inject(NgZone);
  private readonly reportDetailChangeDetector = inject(ChangeDetectorRef);
  internalNoteModalOpen = false;
  internalNoteDraft = '';
  internalNoteError = '';
  internalNotes: ReportInternalNoteRow[] = [];
  internalNotesLoading = false;
  internalNotesError = '';
  internalNoteFeedback = '';
  internalNoteSaving = false;
  editingInternalNoteId: string | null = null;
  deletingInternalNote: ReportInternalNoteRow | null = null;
  deleteInternalNoteError = '';
  activeInternalNoteMenuId: string | null = null;
  private currentUserId = '';
  private isReportCaseOwner = false;

  private updateReportDetailView(update: () => void): void {
    this.reportDetailZone.run(() => {
      update();
      this.reportDetailChangeDetector.markForCheck();
    });
  }
  reportContact: Awaited<ReturnType<CaseworkPageState['caseworkBackend']['getReportContact']>> = null;
  reportContactError = '';
  reportAttachments: ReportAttachmentView[] = [];
  attachmentError = '';
  attachmentLoading = false;
  imagePreviewUrl = '';
  imagePreviewAlt = '';

  override ngOnInit(): void {
    super.ngOnInit();
    if (/^[0-9a-f-]{36}$/i.test(this.reportId)) {
      void this.loadAttachments();
      void this.loadReportContact();
      void this.loadInternalNotes();
    }
  }

  private async loadInternalNotes(): Promise<void> {
    this.updateReportDetailView(() => {
      this.internalNotesLoading = true;
      this.internalNotesError = '';
    });
    try {
      const [notes, permissions] = await Promise.all([
        this.caseworkBackend.listReportInternalNotes(this.reportId),
        this.caseworkBackend.getReportNotePermissions(this.reportId),
      ]);
      this.updateReportDetailView(() => {
        this.internalNotes = notes;
        this.currentUserId = permissions.userId;
        this.isReportCaseOwner = permissions.isOwner;
      });
    } catch (error) {
      this.updateReportDetailView(() => {
        this.internalNotesError = error instanceof Error ? error.message : 'No se pudieron cargar las notas internas.';
      });
    } finally {
      this.updateReportDetailView(() => { this.internalNotesLoading = false; });
    }
  }

  canManageInternalNote(note: ReportInternalNoteRow): boolean {
    return note.author_user_id === this.currentUserId || this.isReportCaseOwner;
  }

  isInternalNoteEdited(note: ReportInternalNoteRow): boolean {
    return new Date(note.updated_at).getTime() - new Date(note.created_at).getTime() > 1000;
  }

  private async loadReportContact(): Promise<void> {
    try {
      this.reportContact = await this.caseworkBackend.getReportContact(this.reportId);
    } catch {
      this.reportContactError = 'No se pudieron cargar los datos privados de contacto.';
    }
  }

  contactRelationshipLabel(value: string): string {
    const labels: Record<string, string> = {
      personal_witness: 'Lo vio personalmente',
      heard_from_someone: 'Se lo contó alguien',
      other_information: 'Otra información',
    };
    return labels[value] ?? 'No especificada';
  }

  private async loadAttachments(): Promise<void> {
    this.attachmentError = '';
    this.attachmentLoading = true;
    try {
      const attachments = await this.caseworkBackend.listAttachments(this.reportId);
      this.reportAttachments = await Promise.all(attachments.map(async (attachment) => {
        try {
          const previewUrl = await this.caseworkBackend.getReportAttachmentPreviewUrl(this.reportId, attachment.id);
          return { ...attachment, previewUrl };
        } catch {
          this.attachmentError = 'No se pudieron mostrar algunas imágenes privadas.';
          return { ...attachment, previewUrl: null };
        }
      }));
    } catch (error) {
      this.attachmentError = error instanceof Error ? error.message : 'No se pudieron cargar las imágenes privadas.';
      this.reportAttachments = [];
    } finally {
      this.attachmentLoading = false;
    }
  }

  openAttachmentPreview(url: string, index: number): void {
    this.imagePreviewUrl = url;
    this.imagePreviewAlt = `Imagen privada ${index + 1} del aporte`;
  }

  closeAttachmentPreview(): void {
    this.imagePreviewUrl = '';
    this.imagePreviewAlt = '';
  }

  openInternalNoteModal(): void {
    this.editingInternalNoteId = null;
    this.internalNoteDraft = '';
    this.internalNoteError = '';
    this.internalNoteFeedback = '';
    this.internalNoteModalOpen = true;
  }

  editInternalNote(note: ReportInternalNoteRow): void {
    this.activeInternalNoteMenuId = null;
    this.editingInternalNoteId = note.id;
    this.internalNoteDraft = note.body;
    this.internalNoteError = '';
    this.internalNoteFeedback = '';
    this.internalNoteModalOpen = true;
  }

  toggleInternalNoteMenu(noteId: string, event: MouseEvent): void {
    event.stopPropagation();
    this.activeInternalNoteMenuId = this.activeInternalNoteMenuId === noteId ? null : noteId;
  }

  @HostListener('document:click', ['$event'])
  closeInternalNoteMenu(event: Event): void {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest('.internal-note-note-actions')) {
      this.activeInternalNoteMenuId = null;
    }
  }

  requestDeleteInternalNote(note: ReportInternalNoteRow): void {
    this.activeInternalNoteMenuId = null;
    this.deleteInternalNoteError = '';
    this.deletingInternalNote = note;
  }

  cancelDeleteInternalNote(): void {
    if (this.internalNoteSaving) return;
    this.deletingInternalNote = null;
    this.deleteInternalNoteError = '';
  }

  async deleteInternalNote(): Promise<void> {
    const note = this.deletingInternalNote;
    if (!note || this.internalNoteSaving) return;
    this.updateReportDetailView(() => {
      this.internalNoteSaving = true;
      this.deleteInternalNoteError = '';
    });
    try {
      await this.caseworkBackend.deleteReportInternalNote(note.id);
      this.updateReportDetailView(() => {
        this.internalNotes = this.internalNotes.filter((item) => item.id !== note.id);
        this.deletingInternalNote = null;
        this.internalNoteFeedback = 'La nota se eliminó.';
      });
    } catch (error) {
      this.updateReportDetailView(() => {
        this.deleteInternalNoteError = error instanceof Error ? error.message : 'No se pudo eliminar la nota.';
      });
    } finally {
      this.updateReportDetailView(() => { this.internalNoteSaving = false; });
    }
  }

  closeInternalNoteModal(): void {
    if (this.internalNoteSaving) return;
    this.internalNoteModalOpen = false;
    this.internalNoteError = '';
    this.editingInternalNoteId = null;
  }

  @HostListener('document:keydown.escape')
  closeInternalNoteModalOnEscape(): void {
    if (this.activeInternalNoteMenuId) {
      this.activeInternalNoteMenuId = null;
      return;
    }
    if (this.deletingInternalNote) {
      this.cancelDeleteInternalNote();
      return;
    }
    if (this.internalNoteModalOpen) this.closeInternalNoteModal();
  }

  async saveInternalNote(): Promise<void> {
    const text = this.internalNoteDraft.trim();
    if (text.length < 5 || text.length > 500) {
      this.internalNoteError = text.length < 5
        ? 'Escribe una nota de al menos 5 caracteres.'
        : 'La nota no puede superar los 500 caracteres.';
      return;
    }

    if (this.internalNoteSaving) return;
    this.updateReportDetailView(() => {
      this.internalNoteSaving = true;
      this.internalNoteError = '';
    });
    try {
      if (this.editingInternalNoteId) {
        const saved = await this.caseworkBackend.updateReportInternalNote(this.editingInternalNoteId, text);
        this.updateReportDetailView(() => {
          this.internalNotes = this.internalNotes.map((note) => note.id === saved.id ? saved : note);
          this.internalNoteFeedback = 'Los cambios de la nota se guardaron.';
        });
      } else {
        const saved = await this.caseworkBackend.createReportInternalNote(this.caseId, this.reportId, text);
        this.updateReportDetailView(() => {
          this.internalNotes = [saved, ...this.internalNotes];
          this.internalNoteFeedback = 'La nota se guardó correctamente.';
        });
      }
      this.updateReportDetailView(() => {
        this.internalNoteModalOpen = false;
        this.editingInternalNoteId = null;
      });
    } catch (error) {
      this.updateReportDetailView(() => {
        this.internalNoteError = error instanceof Error ? error.message : 'No se pudo guardar la nota privada.';
      });
    } finally {
      this.updateReportDetailView(() => { this.internalNoteSaving = false; });
    }
  }

  formatInternalNoteDate(date: string): string {
    return new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
  }

}
