import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonDatetime, IonIcon, IonModal } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { calendarClearOutline } from 'ionicons/icons';

export type DatePickerPresentation = 'date' | 'date-time';

addIcons({ calendarClearOutline });

@Component({
  selector: 'app-date-time-picker',
  standalone: true,
  imports: [IonDatetime, IonIcon, IonModal],
  template: `
    <button class="date-picker-trigger" type="button" aria-haspopup="dialog" [attr.aria-label]="ariaLabel" [attr.aria-invalid]="invalid ? 'true' : null" (click)="openPicker()">
      <span>{{ formattedValue }}</span>
      <ion-icon name="calendar-clear-outline" aria-hidden="true"></ion-icon>
    </button>
    <ion-modal class="shared-date-picker-modal" [isOpen]="isOpen" [backdropDismiss]="true" (didDismiss)="isOpen = false" [attr.aria-labelledby]="titleId">
      <ng-template>
        <section class="date-picker-dialog">
          <header>
            <div><span class="eyebrow">{{ presentation === 'date-time' ? 'FECHA Y HORA' : 'FECHA' }}</span><h2 [id]="titleId">{{ title }}</h2></div>
            <button type="button" aria-label="Cerrar selector" (click)="isOpen = false">×</button>
          </header>
          <ion-datetime [presentation]="presentation" locale="es-DO" [value]="draftValue" [min]="min || null" [max]="max || null" [showDefaultTitle]="false" (ionChange)="updateDraft($event)"></ion-datetime>
          <footer>
            <button type="button" class="date-cancel-button" (click)="isOpen = false">Cancelar</button>
            <button type="button" class="date-confirm-button" (click)="confirmSelection()">{{ confirmText }}</button>
          </footer>
        </section>
      </ng-template>
    </ion-modal>
  `,
})
export class DateTimePickerComponent {
  @Input() value = '';
  @Output() valueChange = new EventEmitter<string>();
  @Input() presentation: DatePickerPresentation = 'date';
  @Input() min = '';
  @Input() max = '';
  @Input() placeholder = '';
  @Input() title = 'Selecciona una fecha';
  @Input() confirmText = 'Usar esta fecha';
  @Input() ariaLabel = 'Seleccionar fecha';
  @Input() invalid = false;

  isOpen = false;
  draftValue = '';
  readonly titleId = `date-picker-title-${Math.random().toString(36).slice(2, 10)}`;

  get formattedValue(): string {
    if (!this.value) return this.placeholder || (this.presentation === 'date-time' ? 'Selecciona fecha y hora' : 'Selecciona una fecha');
    const date = new Date(this.presentation === 'date' ? `${this.value.slice(0, 10)}T12:00:00` : this.value);
    if (Number.isNaN(date.getTime())) return this.placeholder || 'Selecciona una fecha';
    const options: Intl.DateTimeFormatOptions = this.presentation === 'date'
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : { dateStyle: 'medium', timeStyle: 'short' };
    return new Intl.DateTimeFormat('es-DO', options).format(date);
  }

  openPicker(): void {
    this.draftValue = this.value || this.defaultValue();
    this.isOpen = true;
  }

  updateDraft(event: CustomEvent<{ value?: string | string[] | null }>): void {
    const selected = event.detail.value;
    this.draftValue = Array.isArray(selected) ? selected[0] ?? '' : selected ?? '';
  }

  confirmSelection(): void {
    if (!this.draftValue) return;
    this.valueChange.emit(this.presentation === 'date' ? this.draftValue.slice(0, 10) : this.draftValue);
    this.isOpen = false;
  }

  private defaultValue(): string {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString();
    return this.presentation === 'date' ? local.slice(0, 10) : local.slice(0, 16);
  }
}
