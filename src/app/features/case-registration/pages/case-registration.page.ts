import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { CaseRegistrationDraftService } from '../data/case-registration-draft.service';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { DateTimePickerComponent } from '../../../shared/components/date-time-picker/date-time-picker.component';
import type { PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import {
  arrowBackOutline,
  arrowForwardOutline,
  calendarClearOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  cloudUploadOutline,
  imageOutline,
  informationCircleOutline,
  locationOutline,
  personOutline,
  shieldCheckmarkOutline,
  warningOutline,
} from 'ionicons/icons';

interface CasePhoto {
  file: File | null;
  previewUrl: string;
}

addIcons({
  arrowBackOutline,
  arrowForwardOutline,
  calendarClearOutline,
  checkmarkCircleOutline,
  closeCircleOutline,
  cloudUploadOutline,
  imageOutline,
  informationCircleOutline,
  locationOutline,
  personOutline,
  shieldCheckmarkOutline,
  warningOutline,
});

@Component({
  selector: 'app-case-registration',
  templateUrl: './case-registration.page.html',
  imports: [BackButtonComponent, BrandMarkComponent, DateTimePickerComponent, FormsModule, IonContent, IonIcon, IonToast, RouterLink],
})
export class CaseRegistrationPage implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly draftService = inject(CaseRegistrationDraftService);
  private readonly publicCases = inject(PublicCasesService);

  step = 1;
  editMode = false;
  caseNotAvailable = false;
  caseNotAvailableMessage = 'Este caso no está disponible para editar.';
  readonly editLoading = signal(false);
  editingCase: PublicCaseDetail | null = null;
  fullName = '';
  approximateAge = '';
  country = '';
  city = '';
  disappearanceDate = '';
  lastKnownArea = '';
  description = '';
  clothingDescription = '';
  acceptsPublicSharing = false;
  photos: CasePhoto[] = [];
  primaryPhotoUrl: string | null = null;
  photoError = '';
  toastOpen = false;
  toastMessage = '';
  submittedStepOne = false;
  submitting = false;
  readonly maxPhotos = 5;
  readonly maxDate = this.getTodayDate();

  ngOnInit(): void {
    const caseId = this.route.snapshot.paramMap.get('id');
    if (!caseId) return;

    this.editMode = true;
    this.editLoading.set(true);
    void this.loadCaseForEdit(caseId);
  }

  private async loadCaseForEdit(caseId: string): Promise<void> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const record = await Promise.race([
        this.publicCases.getEditableCase(caseId),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('case_load_timeout')), 20_000);
        }),
      ]);
      if (!record) {
        this.caseNotAvailable = true;
        return;
      }
      const limitedPublicCase = record.is_minor_limited;
      const photos = limitedPublicCase ? [] : (record.public_image_paths ?? []).map((path) => this.publicCases.publicImageUrl(path) ?? path);
      const primaryPhoto = limitedPublicCase ? null : this.publicCases.publicImageUrl(record.primary_image_path);
      const orderedPhotos = primaryPhoto
        ? [primaryPhoto, ...photos.filter((photo) => photo !== primaryPhoto)]
        : photos;
      this.editingCase = {
        id: record.case_id,
        personName: record.public_name_or_alias ?? '',
        age: limitedPublicCase ? 0 : record.age_years ?? 18,
        isMinorLimited: limitedPublicCase,
        status: 'Búsqueda activa',
        country: record.country ?? '',
        city: record.city_or_general_area ?? '',
        area: record.last_seen_area_general ?? '',
        disappearanceDate: record.last_seen_date_approx ?? '',
        reported: record.last_seen_date_approx ?? '',
        lastSeenDescription: record.public_description ?? '',
        clothingDescription: record.clothing_description_public ?? '',
        publisher: '', publisherUsername: '', publisherInitials: '', published: '',
        photos: orderedPhotos,
        likes: 0, comments: 0,
      };
      this.fullName = limitedPublicCase ? '' : this.editingCase.personName;
      this.approximateAge = limitedPublicCase || record.age_years == null ? '' : String(record.age_years);
      this.country = this.editingCase.country;
      this.city = this.editingCase.city;
      this.disappearanceDate = this.editingCase.disappearanceDate;
      this.lastKnownArea = limitedPublicCase ? 'zona general' : this.editingCase.area;
      this.description = limitedPublicCase ? '' : this.editingCase.lastSeenDescription;
      this.clothingDescription = limitedPublicCase ? '' : this.editingCase.clothingDescription;
      this.photos = orderedPhotos.map((previewUrl) => ({ file: null, previewUrl }));
      this.primaryPhotoUrl = this.photos[0]?.previewUrl ?? null;
    } catch (error) {
      this.caseNotAvailable = true;
      this.caseNotAvailableMessage = error instanceof Error ? error.message : 'No se pudo cargar el caso desde Supabase.';
    } finally {
      if (timeout) clearTimeout(timeout);
      this.editLoading.set(false);
    }
  }

  get isMinorCase(): boolean {
    const age = Number(this.approximateAge);
    return this.approximateAge !== '' && Number.isFinite(age) && age < 18;
  }

  get isLimitedPublicCase(): boolean {
    return this.editMode && (this.editingCase?.age ?? 18) < 18;
  }

  get isPublicLimited(): boolean {
    return this.isMinorCase || this.isLimitedPublicCase;
  }

  continueToPhotos(form: NgForm): void {
    this.submittedStepOne = true;
    if (form.invalid || !this.disappearanceDate || this.disappearanceDate > this.maxDate) {
      this.showToast('Revisa los campos obligatorios antes de continuar.');
      return;
    }
    this.step = 2;
  }

  continueToReview(): void {
    this.step = 3;
  }

  goToStep(step: 1 | 2): void {
    if (step <= this.step) this.step = step;
  }

  selectPhotos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const selectedFiles = Array.from(input.files ?? []);
    input.value = '';
    this.photoError = '';
    if (!selectedFiles.length) return;

    const slots = this.maxPhotos - this.photos.length;
    if (slots <= 0) {
      this.photoError = `Puedes seleccionar hasta ${this.maxPhotos} fotos.`;
      return;
    }

    const accepted: CasePhoto[] = [];
    for (const file of selectedFiles.slice(0, slots)) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        this.photoError = 'Selecciona imágenes JPG, PNG o WebP.';
        continue;
      }
      if (file.size > 5 * 1024 * 1024) {
        this.photoError = `${file.name} supera el máximo de 5 MB.`;
        continue;
      }
      const duplicate = this.photos.some(({ file: current }) => current &&
        current.name === file.name && current.size === file.size && current.lastModified === file.lastModified,
      );
      if (!duplicate) accepted.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    this.photos = [...this.photos, ...accepted];
    if (!this.primaryPhotoUrl && accepted.length) this.primaryPhotoUrl = accepted[0].previewUrl;
    if (selectedFiles.length > slots) this.photoError = `Se añadieron hasta completar el límite de ${this.maxPhotos} fotos.`;
  }

  setPrimaryPhoto(previewUrl: string): void {
    if (!this.photos.some((photo) => photo.previewUrl === previewUrl)) return;
    this.primaryPhotoUrl = previewUrl;
  }

  removePhoto(index: number): void {
    const removed = this.photos[index];
    this.photos = this.photos.filter((_, photoIndex) => photoIndex !== index);
    if (removed?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(removed.previewUrl);
    if (removed?.previewUrl === this.primaryPhotoUrl) this.primaryPhotoUrl = this.photos[0]?.previewUrl ?? null;
    this.photoError = '';
  }

  async submit(): Promise<void> {
    if (!this.acceptsPublicSharing) {
      this.showToast('Confirma que tienes autorización para compartir estos datos.');
      return;
    }

    if (this.editMode) {
      void this.savePublicCase();
      return;
    }

    if (this.photos.length) {
      this.showToast('Quita las fotos para continuar. La carga segura de imágenes todavía no está conectada.');
      return;
    }

    this.submitting = true;
    try {
      const created = await this.publicCases.createCase({
        personName: this.fullName.trim(),
        ageYears: this.approximateAge ? Number(this.approximateAge) : null,
        country: this.country.trim(),
        city: this.city.trim(),
        disappearanceDate: this.disappearanceDate,
        generalArea: this.lastKnownArea.trim(),
        description: this.description.trim(),
        isMinor: this.isMinorCase,
      });
      this.draftService.setDraft({
        fullName: this.isMinorCase ? '' : this.fullName.trim(),
        approximateAge: this.isMinorCase ? '' : this.approximateAge,
        country: this.country.trim(), city: this.city.trim(), disappearanceDate: this.disappearanceDate,
        lastKnownArea: this.lastKnownArea.trim(), description: this.isMinorCase ? '' : this.description.trim(),
        isMinorCase: this.isMinorCase, photos: [], primaryPhotoUrl: null,
      });
      void this.router.navigateByUrl('/cases/created', { state: { caseId: created.caseId } });
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : 'No se pudo guardar el caso.');
    } finally {
      this.submitting = false;
    }
  }

  goBack(): void {
    if (this.step > 1) {
      this.step -= 1;
      return;
    }
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    void this.router.navigateByUrl('/home');
  }

  formatSize(size: number): string {
    return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

  ngOnDestroy(): void {
    for (const photo of this.photos) {
      if (photo.previewUrl.startsWith('blob:')) URL.revokeObjectURL(photo.previewUrl);
    }
  }

  private async savePublicCase(): Promise<void> {
    if (!this.editingCase) return;
    this.submitting = true;
    try {
      await this.publicCases.updateCase({
        caseId: this.editingCase.id,
        personName: this.fullName.trim(),
        ageYears: this.approximateAge ? Number(this.approximateAge) : null,
        country: this.country.trim(),
        city: this.city.trim(),
        disappearanceDate: this.disappearanceDate,
        generalArea: this.lastKnownArea.trim(),
        description: this.description.trim(),
        clothingDescription: this.clothingDescription.trim(),
      });
      this.showToast('Los cambios del caso se guardaron en Supabase.');
      void this.router.navigateByUrl(`/cases/${encodeURIComponent(this.editingCase.id)}`);
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : 'No se pudieron guardar los cambios.');
    } finally {
      this.submitting = false;
    }
  }

  private getTodayDate(): string {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 10);
  }
}
