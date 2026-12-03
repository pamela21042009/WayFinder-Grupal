import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon, IonToast } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { CaseRegistrationDraftService } from '../data/case-registration-draft.service';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { DateTimePickerComponent } from '../../../shared/components/date-time-picker/date-time-picker.component';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { publicProfiles } from '../../profile/data/public-profiles.mock';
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

  step = 1;
  editMode = false;
  caseNotAvailable = false;
  savedPreview = false;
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
  readonly maxPhotos = 5;
  readonly maxDate = this.getTodayDate();
  private preservePhotoPreviews = false;

  ngOnInit(): void {
    const caseId = this.route.snapshot.paramMap.get('id');
    if (!caseId) return;

    this.editMode = true;
    const ownedCaseIds = publicProfiles['maria-fernandez'].activity
      .filter((activity) => activity.kind === 'case')
      .map((activity) => activity.caseId);
    const caseToEdit = publicCaseDetails.find((item) => item.id === caseId);
    if (!caseToEdit || !ownedCaseIds.includes(caseId)) {
      this.caseNotAvailable = true;
      return;
    }

    this.editingCase = caseToEdit;
    const limitedPublicCase = caseToEdit.age < 18;
    this.fullName = limitedPublicCase ? '' : caseToEdit.personName;
    this.approximateAge = limitedPublicCase ? '' : String(caseToEdit.age);
    this.country = caseToEdit.country;
    this.city = caseToEdit.city;
    this.disappearanceDate = caseToEdit.disappearanceDate;
    this.lastKnownArea = limitedPublicCase ? 'zona general' : caseToEdit.area;
    this.description = caseToEdit.lastSeenDescription;
    this.clothingDescription = limitedPublicCase ? '' : caseToEdit.clothingDescription;
    this.photos = limitedPublicCase ? [] : caseToEdit.photos.map((previewUrl) => ({ file: null, previewUrl }));
    this.primaryPhotoUrl = this.photos[0]?.previewUrl ?? null;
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

  submit(): void {
    if (!this.acceptsPublicSharing) {
      this.showToast('Confirma que tienes autorización para compartir estos datos.');
      return;
    }

    if (this.editMode) {
      this.savePublicCasePreview();
      return;
    }

    this.preservePhotoPreviews = true;
    this.draftService.setDraft({
      fullName: this.fullName.trim(),
      approximateAge: this.approximateAge,
      country: this.country.trim(),
      city: this.city.trim(),
      disappearanceDate: this.disappearanceDate,
      lastKnownArea: this.lastKnownArea.trim(),
      description: this.description.trim(),
      isMinorCase: this.isMinorCase,
      photos: this.photos.map(({ previewUrl }) => previewUrl),
      primaryPhotoUrl: this.isMinorCase ? null : this.primaryPhotoUrl,
    });
    void this.router.navigateByUrl('/cases/created');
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
    if (!this.preservePhotoPreviews) {
      for (const photo of this.photos) {
        if (photo.previewUrl.startsWith('blob:')) URL.revokeObjectURL(photo.previewUrl);
      }
    }
  }

  private savePublicCasePreview(): void {
    if (!this.editingCase) return;

    const item = this.editingCase;
    if (!this.isLimitedPublicCase) {
      item.personName = this.fullName.trim();
      if (this.approximateAge) item.age = Number(this.approximateAge);
      item.clothingDescription = this.clothingDescription.trim();
      const photoUrls = this.photos.map(({ previewUrl }) => previewUrl);
      item.photos = this.primaryPhotoUrl
        ? [this.primaryPhotoUrl, ...photoUrls.filter((previewUrl) => previewUrl !== this.primaryPhotoUrl)]
        : photoUrls;
    }
    item.country = this.country.trim();
    item.city = this.city.trim();
    item.disappearanceDate = this.disappearanceDate;
    item.reported = this.formatPublicDate(this.disappearanceDate);
    item.area = this.lastKnownArea.trim();
    item.lastSeenDescription = this.description.trim();

    this.preservePhotoPreviews = true;
    this.savedPreview = true;
    this.showToast('Vista previa actualizada. Los cambios aún no se guardan en el servidor.');
  }

  private formatPublicDate(value: string): string {
    if (!value) return '';
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' })
      .format(new Date(`${value}T12:00:00`));
  }

  private getTodayDate(): string {
    const now = new Date();
    const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
    return localDate.toISOString().slice(0, 10);
  }
}
