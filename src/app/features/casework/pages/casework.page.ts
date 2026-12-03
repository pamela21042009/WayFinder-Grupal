import { AsyncPipe, DecimalPipe, Location } from '@angular/common';
import { Component, HostListener, inject, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { BottomNavigationComponent } from '../../../shared/components/bottom-navigation/bottom-navigation.component';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { BackButtonComponent } from '../../../shared/components/back-button/back-button.component';
import { BrandMarkComponent } from '../../../shared/components/brand-mark/brand-mark.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { DateTimePickerComponent } from '../../../shared/components/date-time-picker/date-time-picker.component';
import { SupportRequestsService, type SupportTopic } from '../../../core/services/support-requests.service';
import { AccountRestrictionService, type RestrictionAction } from '../../../core/services/account-restriction.service';
import { NotificationsStore } from '../../notifications/data/notifications.store';
import {
  arrowBackOutline,
  addOutline,
  briefcaseOutline,
  callOutline,
  calendarClearOutline,
  checkmarkCircle,
  checkmarkCircleOutline,
  chatbubbleEllipsesOutline,
  chevronForwardOutline,
  closeCircleOutline,
  createOutline,
  cloudUploadOutline,
  documentTextOutline,
  eyeOutline,
  eyeOffOutline,
  heartOutline,
  imageOutline,
  informationCircleOutline,
  lockClosedOutline,
  locationOutline,
  mailOutline,
  megaphoneOutline,
  peopleOutline,
  personCircleOutline,
  personOutline,
  phonePortraitOutline,
  sparklesOutline,
  sendOutline,
  shieldCheckmarkOutline,
  timeOutline,
  warningOutline,
} from 'ionicons/icons';

addIcons({
  arrowBackOutline,
  addOutline,
  briefcaseOutline,
  callOutline,
  calendarClearOutline,
  checkmarkCircle,
  checkmarkCircleOutline,
  chatbubbleEllipsesOutline,
  chevronForwardOutline,
  closeCircleOutline,
  createOutline,
  cloudUploadOutline,
  documentTextOutline,
  eyeOutline,
  eyeOffOutline,
  heartOutline,
  imageOutline,
  informationCircleOutline,
  lockClosedOutline,
  locationOutline,
  mailOutline,
  megaphoneOutline,
  peopleOutline,
  personCircleOutline,
  personOutline,
  phonePortraitOutline,
  sparklesOutline,
  sendOutline,
  shieldCheckmarkOutline,
  timeOutline,
  warningOutline,
});

type CaseListFilter = 'all' | 'active' | 'closed';
type CasePanelTab = 'summary' | 'analysis' | 'timeline' | 'team' | 'history' | 'settings';

interface ManagedCaseListItem {
  privateId: string;
  publicCase: PublicCaseDetail;
  closed: boolean;
}

interface ReportPhotoAttachment {
  file: File;
  previewUrl: string;
}

@Component({
  selector: 'app-casework',
  templateUrl: './casework.page.html',
  imports: [AsyncPipe, BackButtonComponent, BottomNavigationComponent, BrandMarkComponent, DateTimePickerComponent, DecimalPipe, FormsModule, IonContent, IonIcon, PageHeaderComponent, RouterLink],
})
export class CaseworkPage implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  readonly supportRequests = inject(SupportRequestsService);
  private readonly accountRestriction = inject(AccountRestrictionService);
  private readonly notifications = inject(NotificationsStore);
  readonly view$ = this.route.data;
  readonly caseId = this.route.snapshot.paramMap.get('caseId') ?? 'WF-EJEMPLO-01';
  readonly reportId = this.route.snapshot.paramMap.get('reportId') ?? 'REP-EJEMPLO-01';
  readonly publicCaseId = this.route.snapshot.queryParamMap.get('caseId');
  readonly reportCase: PublicCaseDetail | undefined = this.publicCaseId
    ? publicCaseDetails.find((item) => item.id === this.publicCaseId)
    : publicCaseDetails[0];
  readonly complaintCase: PublicCaseDetail | undefined = this.publicCaseId
    ? publicCaseDetails.find((item) => item.id === this.publicCaseId)
    : undefined;

  fullName = '';
  contactDetail = '';
  contactError = '';
  relationship = '';
  details = '';
  consent = false;
  readonly maxReportPhotos = 5;
  reportPhotos: ReportPhotoAttachment[] = [];
  photoError = '';
  photoNotice = '';
  inviteEmail = '';
  inviteSent = false;
  clueTitle = '';
  clueDescription = '';
  clueType = 'Observación';
  clueDate = '';
  eventTitle = '';
  eventDescription = '';
  eventDate = '';
  eventDateError = '';
  eventCategory = 'Avistamiento';
  readonly eventTypes = [
    { label: 'Avistamiento', icon: 'eye-outline' },
    { label: 'Información', icon: 'chatbubble-ellipses-outline' },
    { label: 'Última ubicación', icon: 'location-outline' },
    { label: 'Contacto', icon: 'people-outline' },
    { label: 'Otro', icon: 'document-text-outline' },
  ];
  caseStatus = 'En seguimiento';
  publicUpdates = true;
  caseSettingsSaved = false;
  actionSaved = false;
  complaintReason = '';
  complaintContentType = 'Publicación de un caso';
  complaintDetails = '';
  protectionType = '';
  protectionDetails = '';
  moderationDecision = '';
  moderationNote = '';
  moderationSaved = false;
  restrictionEndDate = this.defaultRestrictionEndDate();
  selectedRestrictionActions: RestrictionAction[] = [];
  restrictionFormError = '';
  readonly complaintId = this.route.snapshot.paramMap.get('complaintId') ?? 'DEN-EJEMPLO-01';
  readonly supportRequestId = this.route.snapshot.paramMap.get('requestId') ?? '';
  get selectedSupportRequest() { return this.supportRequests.getById(this.supportRequestId); }
  readonly invitationId = this.route.snapshot.paramMap.get('invitationId') ?? 'INV-EJEMPLO-01';
  readonly commentId = this.route.snapshot.paramMap.get('commentId') ?? 'COM-EJEMPLO-01';
  withdrawalReference = '';
  withdrawalDetails = '';
  withdrawalEmail = '';
  invitationResponse = '';
  conversionType = 'Información adicional';
  conversionNote = '';
  conversionSaved = false;
  caseListFilter: CaseListFilter = 'all';
  casePanelTab: CasePanelTab = this.panelReturnTab();
  activeCaseMenuId: string | null = null;
  readonly managedCases: ManagedCaseListItem[] = publicCaseDetails
    .filter((item) => item.publisherUsername === 'maria-fernandez')
    .map((publicCase, index) => ({ privateId: index === 0 ? 'WF-EJEMPLO-01' : `WF-${publicCase.id}`, publicCase, closed: publicCase.status.toLocaleLowerCase().includes('cerrado') }));

  get entryCase(): PublicCaseDetail | undefined {
    return this.managedCases.find((item) => item.privateId === this.caseId)?.publicCase ?? this.managedCases[0]?.publicCase;
  }

  get eventBackLink(): string[] {
    return this.route.snapshot.queryParamMap.get('returnTo') === 'panel'
      ? ['/my-cases', this.caseId]
      : ['/my-cases', this.caseId, 'timeline'];
  }

  get eventBackQueryParams(): Record<string, string> | null {
    return this.route.snapshot.queryParamMap.get('returnTo') === 'panel' ? { tab: 'timeline' } : null;
  }

  get clueBackLink(): string[] {
    return this.route.snapshot.queryParamMap.get('returnTo') === 'panel'
      ? ['/my-cases', this.caseId]
      : ['/my-cases', this.caseId, 'analysis'];
  }

  get clueBackQueryParams(): Record<string, string> | null {
    return this.route.snapshot.queryParamMap.get('returnTo') === 'panel' ? { tab: 'analysis' } : null;
  }

  private panelReturnTab(): CasePanelTab {
    const tab = this.route.snapshot.queryParamMap.get('tab');
    return tab === 'timeline' || tab === 'analysis' ? tab : 'summary';
  }

  get filteredManagedCases(): ManagedCaseListItem[] {
    if (this.caseListFilter === 'active') return this.managedCases.filter((item) => !item.closed);
    if (this.caseListFilter === 'closed') return this.managedCases.filter((item) => item.closed);
    return this.managedCases;
  }

  get allCasesCount(): number { return this.managedCases.length; }
  get activeCasesCount(): number { return this.managedCases.filter((item) => !item.closed).length; }
  get closedCasesCount(): number { return this.managedCases.filter((item) => item.closed).length; }

  toggleCaseMenu(caseId: string): void {
    this.activeCaseMenuId = this.activeCaseMenuId === caseId ? null : caseId;
  }

  @HostListener('document:click', ['$event'])
  closeCaseMenuWhenClickingOutside(event: MouseEvent): void {
    if (!this.activeCaseMenuId) return;
    const target = event.target;
    if (target instanceof Element && target.closest('.managed-case-menu, .managed-case-more')) return;
    this.activeCaseMenuId = null;
  }

  formatCaseDate(date: string): string {
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${date}T12:00:00`));
  }

  formatSupportDate(date: string): string {
    return new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
  }

  supportTopicLabel(topic: SupportTopic): string {
    return ({ account: 'Mi cuenta', technical: 'Problema técnico', privacy: 'Privacidad o seguridad', 'restriction-review': 'Revisión de restricción', other: 'Otro tema' })[topic];
  }

  goBack(fallbackUrl: string | (string | number)[] = '/my-cases'): void {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    if (Array.isArray(fallbackUrl)) {
      void this.router.navigate(fallbackUrl);
      return;
    }
    void this.router.navigateByUrl(fallbackUrl);
  }

  readonly report = {
    id: 'REP-EJEMPLO-01',
    date: '17 nov. 2026 · 10:42 a. m.',
    author: 'Persona colaboradora (ejemplo)',
    type: 'Posible avistamiento',
    status: 'Pendiente de revisión',
    details: 'Contenido de ejemplo para mostrar cómo se verá un aporte privado al equipo del caso.',
  };

  submitReport(): void {
    if (this.details.trim().length < 10 || !this.consent || this.contactError || this.photoError) return;
    void this.router.navigate(['/reports/sent'], {
      queryParams: { caseId: this.reportCase?.id ?? 'case-001' },
    });
  }

  validateContact(): void {
    const value = this.contactDetail.trim();
    if (!value) {
      this.contactError = '';
      return;
    }

    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
    const digits = value.replace(/\D/g, '');
    const isPhone = /^[+\d\s().-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
    this.contactError = isEmail || isPhone ? '' : 'Escribe un correo válido o un número de teléfono.';
  }

  selectReportPhotos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.photoError = '';
    this.photoNotice = '';
    if (!files.length) return;

    const availableSlots = this.maxReportPhotos - this.reportPhotos.length;
    if (availableSlots <= 0) {
      this.photoError = `Ya agregaste el máximo de ${this.maxReportPhotos} fotos.`;
      return;
    }

    const maxSize = 10 * 1024 * 1024;
    const filesToAdd = files.slice(0, availableSlots);
    const additions: ReportPhotoAttachment[] = [];
    for (const file of filesToAdd) {
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        this.photoError = 'Solo se aceptan imágenes JPG o PNG.';
        continue;
      }
      if (file.size > maxSize) {
        this.photoError = `${file.name} supera el límite de 10 MB.`;
        continue;
      }
      const duplicate = this.reportPhotos.some(({ file: selected }) =>
        selected.name === file.name && selected.size === file.size && selected.lastModified === file.lastModified,
      );
      if (!duplicate) additions.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    this.reportPhotos = [...this.reportPhotos, ...additions];

    if (files.length > availableSlots) {
      this.photoNotice = `Se añadieron las fotos disponibles hasta el máximo de ${this.maxReportPhotos}; las restantes se omitieron.`;
    }
  }

  removeReportPhoto(index: number): void {
    const removed = this.reportPhotos[index];
    this.reportPhotos = this.reportPhotos.filter((_, photoIndex) => photoIndex !== index);
    if (removed) URL.revokeObjectURL(removed.previewUrl);
    this.photoError = '';
    this.photoNotice = '';
  }

  formatFileSize(size: number): string {
    return size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  ngOnDestroy(): void {
    for (const photo of this.reportPhotos) URL.revokeObjectURL(photo.previewUrl);
  }

  saveEntry(): void {
    if (this.route.snapshot.data['view'] === 'new-event' && !this.eventDate) {
      this.eventDateError = 'Selecciona la fecha y hora del evento.';
      return;
    }
    this.actionSaved = true;
  }

  setEventDate(value: string): void {
    this.eventDate = value;
    this.eventDateError = '';
  }

  saveSettings(): void {
    this.caseSettingsSaved = true;
  }

  submitSafetyRequest(): void {
    this.actionSaved = true;
  }

  saveModeration(): void {
    if (this.moderationDecision === 'Aplicar restricción temporal') {
      if (!this.restrictionEndDate || new Date(`${this.restrictionEndDate}T23:59:59`).getTime() <= Date.now()) {
        this.restrictionFormError = 'Selecciona una fecha futura para finalizar la restricción.';
        return;
      }
      if (!this.selectedRestrictionActions.length) {
        this.restrictionFormError = 'Selecciona al menos una función que quedará limitada.';
        return;
      }
      const restriction = this.accountRestriction.applyTemporaryRestriction(
        this.moderationNote || 'Revisión de moderación pendiente',
        this.restrictionEndDate,
        this.selectedRestrictionActions,
      );
      this.notifications.addAccountRestrictionNotice(restriction.id);
    }
    this.restrictionFormError = '';
    this.moderationSaved = true;
  }

  toggleRestrictionAction(action: RestrictionAction, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedRestrictionActions = checked
      ? [...new Set([...this.selectedRestrictionActions, action])]
      : this.selectedRestrictionActions.filter((item) => item !== action);
    this.restrictionFormError = '';
  }

  private defaultRestrictionEndDate(): string {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    return local.toISOString().slice(0, 10);
  }

  resolveRestrictionReview(approved: boolean): void {
    const request = this.selectedSupportRequest;
    if (!request || request.topic !== 'restriction-review') return;
    this.supportRequests.updateStatus(request.id, 'Atendida');
    this.accountRestriction.resolveReview(approved);
    this.notifications.addRestrictionReviewNotice(approved);
  }

  respondToInvitation(response: 'accepted' | 'declined'): void {
    this.invitationResponse = response;
  }

  convertComment(): void {
    this.conversionSaved = true;
  }

}
