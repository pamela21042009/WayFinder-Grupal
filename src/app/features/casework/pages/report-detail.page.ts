import { Component, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './report-detail.page.html',
  styleUrl: './report-detail.page.scss',
  imports: [FormsModule, IonContent, IonIcon, RouterLink, CaseworkPageHeaderComponent],
})
export class ReportDetailPage extends CaseworkPageState {
  internalNoteModalOpen = false;
  internalNoteDraft = '';
  internalNoteError = '';
  reportAttachments: Awaited<ReturnType<CaseworkPageState['caseworkBackend']['listAttachments']>> = [];
  attachmentError = '';
  attachmentUploading = false;

  override ngOnInit(): void {
    super.ngOnInit();
    if (/^[0-9a-f-]{36}$/i.test(this.reportId)) void this.loadAttachments();
  }

  private async loadAttachments(): Promise<void> {
    try { this.reportAttachments = await this.caseworkBackend.listAttachments(this.reportId); }
    catch (error) { this.attachmentError = error instanceof Error ? error.message : 'No se pudieron cargar los adjuntos privados.'; }
  }

  async uploadAttachment(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.attachmentError = '';
    this.attachmentUploading = true;
    try {
      await this.caseworkBackend.uploadReportAttachment(this.reportId, file);
      await this.loadAttachments();
    } catch (error) {
      this.attachmentError = error instanceof Error ? error.message : 'No se pudo guardar el adjunto.';
    } finally { this.attachmentUploading = false; }
  }

  async downloadAttachment(id: string): Promise<void> {
    this.attachmentError = '';
    try { window.location.assign(await this.caseworkBackend.downloadReportAttachment(this.reportId, id)); }
    catch (error) { this.attachmentError = error instanceof Error ? error.message : 'No se pudo descargar el adjunto.'; }
  }

  openInternalNoteModal(): void {
    this.internalNoteDraft = '';
    this.internalNoteError = '';
    this.internalNoteModalOpen = true;
  }

  closeInternalNoteModal(): void {
    this.internalNoteModalOpen = false;
    this.internalNoteError = '';
  }

  @HostListener('document:keydown.escape')
  closeInternalNoteModalOnEscape(): void {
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

    try {
      await this.caseworkBackend.addReportReview(this.reportId, 'needs_follow_up', text);
      this.reportNotes = [{ id: crypto.randomUUID(), text, createdAt: new Date().toISOString() }, ...this.reportNotes];
      this.closeInternalNoteModal();
    } catch (error) {
      this.internalNoteError = error instanceof Error ? error.message : 'No se pudo guardar la nota privada.';
    }
  }

  formatInternalNoteDate(date: string): string {
    return new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
  }

}
