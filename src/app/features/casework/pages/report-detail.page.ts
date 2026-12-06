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
  private readonly notesStorageKey = `wayfinder.reportNotes:${this.caseId}:${this.reportId}`;

  internalNoteModalOpen = false;
  internalNoteDraft = '';
  internalNoteError = '';
  internalNotes = this.loadInternalNotes();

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

  saveInternalNote(): void {
    const text = this.internalNoteDraft.trim();
    if (text.length < 5 || text.length > 500) {
      this.internalNoteError = text.length < 5
        ? 'Escribe una nota de al menos 5 caracteres.'
        : 'La nota no puede superar los 500 caracteres.';
      return;
    }

    const note: InternalReportNote = { id: `${Date.now()}`, text, createdAt: new Date().toISOString() };
    const nextNotes = [note, ...this.internalNotes];
    if (!this.persistInternalNotes(nextNotes)) return;
    this.internalNotes = nextNotes;
    this.closeInternalNoteModal();
  }

  formatInternalNoteDate(date: string): string {
    return new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
  }

  private loadInternalNotes(): InternalReportNote[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(this.notesStorageKey) ?? '[]');
      if (!Array.isArray(stored)) return [];
      return stored.filter((item): item is InternalReportNote =>
        Boolean(item && typeof item.id === 'string' && typeof item.text === 'string' && typeof item.createdAt === 'string'),
      );
    } catch {
      return [];
    }
  }

  private persistInternalNotes(notes: InternalReportNote[]): boolean {
    if (typeof localStorage === 'undefined') {
      this.internalNoteError = 'El almacenamiento no está disponible en este navegador.';
      return false;
    }
    try {
      localStorage.setItem(this.notesStorageKey, JSON.stringify(notes));
      return true;
    } catch {
      this.internalNoteError = 'No se pudo guardar la nota en este navegador.';
      return false;
    }
  }
}

interface InternalReportNote {
  id: string;
  text: string;
  createdAt: string;
}
