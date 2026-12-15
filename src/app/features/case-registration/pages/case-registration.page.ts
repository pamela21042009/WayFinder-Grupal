import { ChangeDetectorRef, Component, OnDestroy, OnInit, inject } from '@angular/core';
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
  storagePath: string | null;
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
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly location = inject(Location);
  private readonly draftService = inject(CaseRegistrationDraftService);
  private readonly publicCases = inject(PublicCasesService);

  step = 1;
  editMode = false;
  caseLoading = false;
  caseNotAvailable = false;
  caseLoadMessage = '';
  savedPreview = false;
  editingCase: PublicCaseDetail | null = null;
  private editingMinorCase = false;
  fullName = '';
  approximateAge: string | number = '';
  country = '';
  city = '';
  disappearanceDate = '';
  lastKnownArea = '';
  description = '';
  clothingDescription = '';
  acceptsPublicSharing = false;
  minorPublicInfoAuthorized = false;
  photos: CasePhoto[] = [];
  primaryPhotoUrl: string | null = null;
  photoError = '';
  toastOpen = false;
  toastMessage = '';
  submittedStepOne = false;
  readonly maxPhotos = 5;
  readonly maxDate = this.getTodayDate();
  private preservePhotoPreviews = false;
  private databaseCaseId: string | null = null;
  private createdCaseId: string | null = null;
  private createdImagesSaved = false;
  private publicationComplete = false;
  private originalImagePaths: string[] = [];
  private caseLoadAttempt = 0;
  private editCaseId: string | null = null;
  saving = false;

  get hasDatabaseCase(): boolean {
    return Boolean(this.databaseCaseId);
  }

  ngOnInit(): void {
    const caseId = this.route.snapshot.paramMap.get('id');
    if (!caseId) return;

    this.editMode = true;
    this.editCaseId = caseId;
    void this.loadCaseForEditing(caseId);
  }

  private async loadCaseForEditing(caseId: string): Promise<void> {
    const attempt = ++this.caseLoadAttempt;
    this.caseLoading = true;
    this.caseNotAvailable = false;
    this.caseLoadMessage = '';
    try {
      const mockCase = publicCaseDetails.find((item) => item.id === caseId);
      if (mockCase) {
        const ownedCaseIds = publicProfiles['maria-fernandez'].activity
          .filter((activity) => activity.kind === 'case')
          .map((activity) => activity.caseId);
        if (!ownedCaseIds.includes(caseId)) {
          this.caseNotAvailable = true;
          this.caseLoadMessage = 'Solo puedes editar casos publicados desde tu perfil.';
          return;
        }
        this.loadMockCaseForEditing(mockCase);
        return;
      }

      try {
        const databaseCase = await this.withTimeout(
          this.publicCases.getMyCaseForEdit(caseId),
          15_000,
        );
        if (attempt !== this.caseLoadAttempt) return;
        if (databaseCase) {
          this.databaseCaseId = databaseCase.id;
          this.editingMinorCase = databaseCase.isMinorCase;
          this.minorPublicInfoAuthorized = databaseCase.minorPublicInfoAuthorized;
          this.editingCase = {
            id: databaseCase.id,
            personName: databaseCase.fullName || 'Persona menor de edad',
            age: Number(databaseCase.approximateAge) || 0,
            status: 'Búsqueda activa', country: databaseCase.country, city: databaseCase.city,
            area: databaseCase.lastKnownArea, disappearanceDate: databaseCase.disappearanceDate,
            reported: databaseCase.disappearanceDate, lastSeenDescription: databaseCase.description,
            clothingDescription: databaseCase.clothingDescription ?? '', publisher: '', publisherUsername: '',
            publisherInitials: '', published: '', photos: databaseCase.photos.map((photo) => photo.url),
            likes: 0, comments: 0,
          };
          this.fullName = databaseCase.fullName;
          this.approximateAge = databaseCase.approximateAge;
          this.country = databaseCase.country;
          this.city = databaseCase.city;
          this.disappearanceDate = databaseCase.disappearanceDate;
          this.lastKnownArea = databaseCase.lastKnownArea;
          this.description = databaseCase.description;
          this.clothingDescription = databaseCase.clothingDescription ?? '';
          this.photos = databaseCase.minorPublicInfoAuthorized || !databaseCase.isMinorCase
            ? databaseCase.photos.map(({ path, url }) => ({ file: null, previewUrl: url, storagePath: path }))
            : [];
          this.originalImagePaths = databaseCase.imagePaths;
          this.primaryPhotoUrl = this.photos[0]?.previewUrl || null;
          return;
        }
        this.caseNotAvailable = true;
        this.caseLoadMessage = 'No se encontró el caso o no tienes permiso para editarlo.';
      } catch (error) {
        if (attempt !== this.caseLoadAttempt) return;
        this.caseNotAvailable = true;
        this.caseLoadMessage = this.errorMessage(error, 'No se pudo cargar el caso para editar.');
        this.showToast(this.caseLoadMessage);
      }
    } finally {
      if (attempt === this.caseLoadAttempt) {
        this.caseLoading = false;
        // The app runs zoneless; notify Angular after this async request settles.
        this.changeDetector.markForCheck();
      }
    }
  }

  retryCaseLoad(): void {
    if (!this.editCaseId || this.caseLoading) return;
    void this.loadCaseForEditing(this.editCaseId);
  }

  private loadMockCaseForEditing(caseToEdit: PublicCaseDetail): void {
    this.editingCase = caseToEdit;
    this.editingMinorCase = caseToEdit.age < 18;
    const limitedPublicCase = caseToEdit.age < 18;
    this.fullName = limitedPublicCase ? '' : caseToEdit.personName;
    this.approximateAge = limitedPublicCase ? '' : String(caseToEdit.age);
    this.country = caseToEdit.country;
    this.city = caseToEdit.city;
    this.disappearanceDate = caseToEdit.disappearanceDate;
    this.lastKnownArea = limitedPublicCase ? 'zona general' : caseToEdit.area;
    this.description = caseToEdit.lastSeenDescription;
    this.clothingDescription = limitedPublicCase ? '' : caseToEdit.clothingDescription;
    this.photos = limitedPublicCase ? [] : caseToEdit.photos.map((previewUrl) => ({ file: null, previewUrl, storagePath: null }));
    this.primaryPhotoUrl = this.photos[0]?.previewUrl ?? null;
  }

  private withTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('La conexión tardó demasiado. Revisa tu conexión e inténtalo de nuevo.')),
        timeoutMs,
      );
      operation.then(
        (value) => { clearTimeout(timer); resolve(value); },
        (error: unknown) => { clearTimeout(timer); reject(error); },
      );
    });
  }

  get isMinorCase(): boolean {
    const ageText = String(this.approximateAge ?? '').trim();
    const age = Number(ageText);
    return ageText !== '' && Number.isFinite(age) && age < 18;
  }

  get isLimitedPublicCase(): boolean {
    return this.editMode && this.editingMinorCase;
  }

  get isPublicLimited(): boolean {
    return this.isMinorCase || this.isLimitedPublicCase || !String(this.approximateAge ?? '').trim();
  }

  get canPublishMinorDetails(): boolean {
    return (this.isMinorCase || this.editingMinorCase) && this.minorPublicInfoAuthorized;
  }

  get canAddPhotos(): boolean {
    return !this.isPublicLimited || this.canPublishMinorDetails;
  }

  get canShowGeneralDescription(): boolean {
    return !this.isPublicLimited || this.canPublishMinorDetails;
  }

  get publicReviewName(): string {
    if (this.isMinorCase || this.editingMinorCase) return 'Persona menor de edad';
    if (!String(this.approximateAge ?? '').trim()) return 'Persona de edad no indicada';
    return this.fullName;
  }

  handleAgeChange(): void {
    if ((!this.isPublicLimited || this.canPublishMinorDetails) || !this.photos.length) return;
    for (const photo of this.photos) {
      if (photo.previewUrl.startsWith('blob:')) URL.revokeObjectURL(photo.previewUrl);
    }
    this.photos = [];
    this.primaryPhotoUrl = null;
    this.photoError = '';
  }

  handleMinorAuthorizationChange(authorized: boolean): void {
    this.minorPublicInfoAuthorized = authorized;
    if (!authorized) this.handleAgeChange();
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
    if (!this.canAddPhotos) {
      this.photoError = 'Para añadir fotos de una persona menor de edad, confirma que cuentas con autorización para compartirlas.';
      return;
    }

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
      if (!duplicate) accepted.push({ file, previewUrl: URL.createObjectURL(file), storagePath: null });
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
    if (this.publicationComplete) {
      await this.openCreatedConfirmation();
      return;
    }
    if (!this.acceptsPublicSharing) {
      this.showToast('Confirma que tienes autorización para compartir estos datos.');
      return;
    }
    if (this.isMinorCase && this.photos.length && !this.minorPublicInfoAuthorized) {
      this.showToast('Confirma la autorización para compartir fotos de una persona menor de edad.');
      return;
    }

    if (this.editMode) {
      if (this.databaseCaseId) await this.saveDatabaseCase();
      else this.savePublicCasePreview();
      return;
    }

    if (this.saving) return;
    this.saving = true;
    this.preservePhotoPreviews = true;
    this.draftService.setDraft(this.createConfirmationDraft());
    try {
      if (!this.createdCaseId) {
        this.createdCaseId = await this.publicCases.createDraft(this.publicCaseInput());
        this.draftService.setCaseId(this.createdCaseId);
      }
      if (this.isMinorCase && this.minorPublicInfoAuthorized) {
        await this.publicCases.setMinorPublicInfoAuthorization(this.createdCaseId, true);
        await this.publicCases.updateCase(this.publicCaseInput(), this.createdCaseId, [], null);
      }
      if (!this.createdImagesSaved) {
        const files = this.photos.flatMap((photo) => photo.file ? [photo.file] : []);
        const paths = await this.publicCases.uploadCasePhotos(this.createdCaseId, files);
        let nextPath = 0;
        this.photos = this.photos.map((photo) => photo.file
          ? { ...photo, storagePath: paths[nextPath++] }
          : photo);
        const imagePaths = this.photos.flatMap((photo) => photo.storagePath ? [photo.storagePath] : []);
        const primaryPath = this.photos.find((photo) => photo.previewUrl === this.primaryPhotoUrl)?.storagePath ?? null;
        await this.publicCases.setCaseImages(this.createdCaseId, imagePaths, primaryPath);
        this.createdImagesSaved = true;
      }
      await this.publicCases.publishCase(this.createdCaseId);
      this.draftService.setPublished(true);
      this.publicationComplete = true;
      // Navigation is a separate UI step; a slow route guard must not leave the
      // completed publication showing the save spinner indefinitely.
      this.saving = false;
      void this.openCreatedConfirmation();
    } catch (error) {
      this.showToast(this.errorMessage(error, 'No se pudo publicar el caso. Puedes volver a intentarlo.'));
    } finally {
      this.saving = false;
    }
  }

  private async openCreatedConfirmation(): Promise<void> {
    try {
      const navigated = await this.router.navigateByUrl('/cases/created');
      if (!navigated) this.showToast('El caso ya se publicó. Pulsa “Ver confirmación” para abrir el resumen.');
    } catch {
      this.showToast('El caso ya se publicó. Pulsa “Ver confirmación” para abrir el resumen.');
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
    item.clothingDescription = this.isLimitedPublicCase ? '' : this.description.trim();

    this.preservePhotoPreviews = true;
    this.savedPreview = true;
    this.showToast('Vista previa actualizada. Los cambios aún no se guardan en el servidor.');
  }

  private async saveDatabaseCase(): Promise<void> {
    if (!this.databaseCaseId || this.saving) return;
    this.saving = true;
    const oldPaths = this.originalImagePaths;
    const newFiles = this.photos.flatMap((photo) => photo.file ? [photo.file] : []);
    let uploadedPaths: string[] = [];
    let publicationSaved = false;
    try {
      if (this.isMinorCase || this.editingMinorCase) {
        await this.publicCases.setMinorPublicInfoAuthorization(this.databaseCaseId, this.minorPublicInfoAuthorized);
      }
      uploadedPaths = await this.publicCases.uploadCasePhotos(this.databaseCaseId, newFiles);
      let nextPath = 0;
      const photoPaths = this.photos.map((photo) => photo.storagePath ?? (photo.file ? uploadedPaths[nextPath++] : null));
      const imagePaths = photoPaths.filter((path): path is string => Boolean(path));
      const primaryIndex = this.photos.findIndex((photo) => photo.previewUrl === this.primaryPhotoUrl);
      const primaryPath = primaryIndex >= 0 ? photoPaths[primaryIndex] ?? null : null;
      await this.publicCases.updateCase(this.publicCaseInput(), this.databaseCaseId, imagePaths, primaryPath);
      publicationSaved = true;
      // Cleanup is best effort. It must not hold the save flow open after the
      // database has already accepted the new publication data.
      void this.publicCases.removeCasePhotos(oldPaths.filter((path) => !imagePaths.includes(path))).catch(() => undefined);
      for (const photo of this.photos) if (photo.previewUrl.startsWith('blob:')) URL.revokeObjectURL(photo.previewUrl);
      this.preservePhotoPreviews = true;
      this.savedPreview = false;
      const navigated = await this.router.navigate(['/my-cases', this.databaseCaseId], {
        queryParams: { tab: 'summary' },
      });
      if (!navigated) {
        this.savedPreview = true;
        this.showToast('Cambios guardados. Vuelve al expediente para ver la información actualizada.');
      }
    } catch (error) {
      if (!publicationSaved && uploadedPaths.length) void this.publicCases.removeCasePhotos(uploadedPaths).catch(() => undefined);
      if (publicationSaved) {
        this.savedPreview = true;
        this.showToast('Los cambios se guardaron, pero no se pudo abrir el expediente. Usa “Volver al expediente”.');
      } else {
        this.showToast(this.errorMessage(error, 'No se pudieron guardar los cambios del caso.'));
      }
    } finally {
      this.saving = false;
      // This app uses zoneless change detection; update the button and loading
      // state as soon as the asynchronous save settles.
      this.changeDetector.markForCheck();
    }
  }

  returnToCasePanel(): void {
    if (!this.databaseCaseId) return;
    void this.router.navigate(['/my-cases', this.databaseCaseId], { queryParams: { tab: 'summary' } });
  }

  private publicCaseInput() {
    return {
      fullName: this.fullName,
      approximateAge: String(this.approximateAge ?? '').trim(),
      country: this.country,
      city: this.city,
      disappearanceDate: this.disappearanceDate,
      lastKnownArea: this.lastKnownArea,
      description: this.description,
      clothingDescription: this.clothingDescription,
    };
  }

  private createConfirmationDraft() {
    return {
      fullName: this.fullName.trim(),
      approximateAge: String(this.approximateAge ?? '').trim(),
      country: this.country.trim(),
      city: this.city.trim(),
      disappearanceDate: this.disappearanceDate,
      lastKnownArea: this.lastKnownArea.trim(),
      description: this.description.trim(),
      isMinorCase: this.isMinorCase,
      minorPublicInfoAuthorized: this.minorPublicInfoAuthorized,
      photos: this.photos.map(({ previewUrl }) => previewUrl),
      primaryPhotoUrl: this.canAddPhotos ? this.primaryPhotoUrl : null,
    };
  }

  private errorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback;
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
