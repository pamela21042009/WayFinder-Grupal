import { Location } from '@angular/common';
import type { OnDestroy, OnInit } from '@angular/core';
import { ChangeDetectorRef, Directive, HostListener, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { addIcons } from 'ionicons';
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

import { AccountRestrictionService, type RestrictionAction } from '../../../core/services/account-restriction.service';
import { ContentComplaintsService } from '../../../core/services/content-complaints.service';
import { SupportRequestsService, type SupportTopic } from '../../../core/services/support-requests.service';
import { publicCaseDetails, type PublicCaseDetail } from '../../case-detail/data/case-detail.mock';
import { NotificationsStore } from '../../notifications/data/notifications.store';
import { publicProfiles } from '../../profile/data/public-profiles.mock';
import { PublicCasesService } from '../../../core/services/public-cases.service';
import { SupabaseService } from '../../../core/services/supabase.service';
import { CaseworkBackendService, type CaseReportRow } from '../../../core/services/casework-backend.service';
import { environment } from '../../../../environments/environment';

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

@Directive()
export abstract class CaseworkPageState implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly location = inject(Location);
  readonly supportRequests = inject(SupportRequestsService);
  readonly contentComplaints = inject(ContentComplaintsService);
  private readonly accountRestriction = inject(AccountRestrictionService);
  private readonly notifications = inject(NotificationsStore);
  private readonly publicCases = inject(PublicCasesService);
  private readonly supabase = inject(SupabaseService);
  readonly caseworkBackend = inject(CaseworkBackendService);
  readonly caseId = this.route.snapshot.paramMap.get('caseId') ?? 'WF-EJEMPLO-01';
  readonly reportId = this.route.snapshot.paramMap.get('reportId') ?? 'REP-EJEMPLO-01';
  readonly publicCaseId = this.route.snapshot.queryParamMap.get('caseId');
  reportCase: PublicCaseDetail | undefined = this.publicCaseId
    ? publicCaseDetails.find((item) => item.id === this.publicCaseId)
    : undefined;
  reportCaseLoading = false;
  private reportCaseLoadTimeout?: ReturnType<typeof setTimeout>;
  reportError = '';
  reportSubmitting = false;
  reportTrackingToken = '';
  reportReference = '';
  visitorReportStatus = '';
  reportStatusLoading = false;
  readonly turnstileSiteKey = environment.turnstileSiteKey;
  turnstileToken = '';
  readonly complaintCase: PublicCaseDetail | undefined = this.publicCaseId
    ? publicCaseDetails.find((item) => item.id === this.publicCaseId)
    : undefined;
  readonly isProfileComplaint = this.route.snapshot.queryParamMap.get('targetType') === 'profile';
  readonly complaintProfile = this.isProfileComplaint
    ? publicProfiles[this.route.snapshot.queryParamMap.get('targetId') ?? '']
    : undefined;
  readonly protectionTargetType = this.route.snapshot.queryParamMap.get('targetType');
  readonly protectionTargetId = this.route.snapshot.queryParamMap.get('targetId') ?? '';
  readonly protectionTargetInfo = this.protectionTargetType === 'profile'
    ? (() => {
        const profile = publicProfiles[this.protectionTargetId];
        return profile ? { name: profile.displayName, reference: `@${profile.username}` } : undefined;
      })()
    : this.protectionTargetType === 'case'
      ? (() => {
          const caseDetail = publicCaseDetails.find((item) => item.id === this.protectionTargetId);
          return caseDetail ? { name: caseDetail.personName, reference: `${caseDetail.city} · ${caseDetail.id}` } : undefined;
        })()
      : undefined;
  protectionReference = this.protectionTargetInfo ? this.protectionTargetId : '';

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
  caseStatus = 'active';
  caseInternalNote = '';
  publicUpdates = true;
  caseSettingsSaved = false;
  actionSaved = false;
  actionError = '';
  caseReports: CaseReportRow[] = [];
  timelineEvents: Awaited<ReturnType<CaseworkBackendService['listTimeline']>> = [];
  analysisSuggestions: Awaited<ReturnType<CaseworkBackendService['listSuggestions']>> = [];
  caseworkLoading = false;
  analysisMessage = '';
  reportNotes: { id: string; text: string; createdAt: string }[] = [];
  complaintReason = '';
  complaintContentType = this.isProfileComplaint ? 'Perfil público' : 'Publicación de un caso';
  complaintDetails = '';
  complaintEmail = '';
  complaintFormError = '';
  complaintSentId = '';
  protectionType = '';
  protectionDetails = '';
  moderationDecision = '';
  moderationNote = '';
  moderationSaved = false;
  moderationAssignmentId = this.route.snapshot.queryParamMap.get('assignmentId') ?? '';
  moderationTarget: Awaited<ReturnType<CaseworkBackendService['listAssignedModerationItems']>>[number] | null = null;
  restrictionEndDate = this.defaultRestrictionEndDate();
  selectedRestrictionActions: RestrictionAction[] = [];
  restrictionFormError = '';
  readonly complaintId = this.route.snapshot.paramMap.get('complaintId') ?? 'DEN-EJEMPLO-01';
  get selectedComplaint(): ReturnType<ContentComplaintsService['getById']> {
    return this.contentComplaints.getById(this.complaintId);
  }
  readonly supportRequestId = this.route.snapshot.paramMap.get('requestId') ?? '';
  get selectedSupportRequest(): ReturnType<SupportRequestsService['getById']> {
    return this.supportRequests.getById(this.supportRequestId);
  }
  readonly invitationId = this.route.snapshot.paramMap.get('invitationId') ?? 'INV-EJEMPLO-01';
  readonly commentId = this.route.snapshot.paramMap.get('commentId') ?? 'COM-EJEMPLO-01';
  withdrawalReference = '';
  withdrawalLocation = '';
  withdrawalDetails = '';
  withdrawalEmail = '';
  invitationResponse = '';
  conversionType = 'Información adicional';
  conversionNote = '';
  conversionSaved = false;
  caseListFilter: CaseListFilter = 'all';
  caseListLoading = false;
  caseListError = '';
  private managedCaseLoadAttempt = 0;
  casePanelTab: CasePanelTab = this.panelReturnTab();
  activeCaseMenuId: string | null = null;
  managedCases: ManagedCaseListItem[] = [];

  get entryCase(): PublicCaseDetail | undefined {
    return this.managedCases.find((item) => item.privateId === this.caseId)?.publicCase;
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
    return tab === 'timeline' || tab === 'analysis' || tab === 'team' || tab === 'settings' ? tab : 'summary';
  }

  ngOnInit(): void {
    const view = this.route.snapshot.data['view'];
    if (view === 'case-list' || /^[0-9a-f-]{36}$/i.test(this.caseId)) void this.loadManagedCases();
    if (/^[0-9a-f-]{36}$/i.test(this.caseId)) {
      if (view === 'case-detail' || view === 'timeline' || view === 'analysis') void this.loadCaseworkView(view);
      if (view === 'report-detail' && /^[0-9a-f-]{36}$/i.test(this.reportId)) void this.loadPrivateReport();
    }
    if (view === 'report-sent') {
      const state = history.state as { reportTrackingToken?: string; reportReference?: string };
      this.reportTrackingToken = state.reportTrackingToken ?? '';
      this.reportReference = state.reportReference ?? '';
      if (this.reportTrackingToken) void this.loadVisitorReportStatus();
      return;
    }
    if (view !== 'new-report') return;
    const navigationState = history.state as { reportCase?: PublicCaseDetail };
    const navigationCase = navigationState.reportCase;
    if (navigationCase && navigationCase.id === this.publicCaseId) {
      this.reportCase = navigationCase;
      return;
    }
    if (!this.publicCaseId || this.reportCase?.isSample) return;
    this.reportCaseLoading = true;
    void this.loadPublishedReportCase(this.publicCaseId);
  }

  async loadVisitorReportStatus(): Promise<void> {
    if (!this.reportTrackingToken) return;
    this.reportStatusLoading = true;
    try {
      const { data, error } = await this.supabase.client.functions.invoke('report-status', {
        body: { token: this.reportTrackingToken, type: 'report' },
      });
      if (error || !data?.status) throw new Error('No se pudo consultar el estado ahora. Guarda tu código privado e inténtalo más tarde.');
      this.visitorReportStatus = String(data.status);
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo consultar el estado.';
    } finally {
      this.reportStatusLoading = false;
    }
  }

  private async loadCaseworkView(view: string): Promise<void> {
    this.caseworkLoading = true;
    this.actionError = '';
    try {
      if (view === 'case-detail' || view === 'timeline') {
        const [reports, events] = await Promise.all([
          this.caseworkBackend.listReports(this.caseId), this.caseworkBackend.listTimeline(this.caseId),
        ]);
        this.caseReports = reports;
        this.timelineEvents = events;
      }
      if (view === 'analysis' || view === 'case-detail') this.analysisSuggestions = await this.caseworkBackend.listSuggestions(this.caseId);
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo cargar la información privada del expediente.';
    } finally {
      this.caseworkLoading = false;
    }
  }

  async runCaseAnalysis(): Promise<void> {
    this.analysisMessage = '';
    this.actionError = '';
    this.caseworkLoading = true;
    try {
      const result = await this.caseworkBackend.runAnalysis(this.caseId);
      this.analysisMessage = `${result.suggestionCount} sugerencias guardadas para revisión humana.`;
      this.analysisSuggestions = await this.caseworkBackend.listSuggestions(this.caseId);
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo ejecutar el análisis.';
    } finally {
      this.caseworkLoading = false;
    }
  }

  async reviewAnalysisSuggestion(id: string, status: 'relevant' | 'not_related'): Promise<void> {
    this.actionError = '';
    try {
      await this.caseworkBackend.reviewSuggestion(id, status);
      this.analysisSuggestions = await this.caseworkBackend.listSuggestions(this.caseId);
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo guardar la revisión.';
    }
  }

  async classifyReport(classification: 'relevant' | 'not_related' | 'needs_follow_up' | 'reviewed', note?: string): Promise<void> {
    this.actionError = '';
    try {
      await this.caseworkBackend.addReportReview(this.reportId, classification, note);
      const report = await this.caseworkBackend.getReport(this.reportId);
      if (report) this.report.status = report.report_status;
      const reviews = await this.caseworkBackend.listReportReviews(this.reportId);
      this.reportNotes = reviews.filter((review) => Boolean(review.internal_note)).map((review) => ({ id: review.id, text: review.internal_note!, createdAt: review.created_at }));
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo guardar la revisión.';
    }
  }

  private async loadPrivateReport(): Promise<void> {
    try {
      const [row, reviews] = await Promise.all([
        this.caseworkBackend.getReport(this.reportId), this.caseworkBackend.listReportReviews(this.reportId),
      ]);
      if (!row || row.case_id !== this.caseId) throw new Error('No tienes acceso a este reporte o no existe.');
      this.report.id = row.id;
      this.report.type = row.report_type === 'sighting' ? 'Posible avistamiento' : row.report_type === 'information' ? 'Información adicional' : row.report_type;
      this.report.status = row.report_status;
      this.report.details = row.description;
      this.report.date = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.created_at));
      this.reportNotes = reviews.filter((review) => Boolean(review.internal_note)).map((review) => ({
        id: review.id, text: review.internal_note!, createdAt: review.created_at,
      }));
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo cargar el reporte.';
    }
  }

  private async loadManagedCases(): Promise<void> {
    const attempt = ++this.managedCaseLoadAttempt;
    this.caseListLoading = true;
    this.caseListError = '';
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const rows = await Promise.race([
        this.publicCases.listMyCases(),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('La carga está tardando demasiado. Comprueba tu conexión e inténtalo de nuevo.')), 20_000);
        }),
      ]);
      if (attempt !== this.managedCaseLoadAttempt) return;
      this.managedCases = rows.map((record) => {
        const personName = record.is_minor_limited ? 'Persona menor de edad' : (record.public_name_or_alias ?? 'Nombre no disponible');
        const city = record.city_or_general_area ?? 'Ubicación general no indicada';
        const date = record.last_seen_date_approx ?? '';
        const publisher = 'Expediente privado';
        const publicCase: PublicCaseDetail = {
          id: record.case_id,
          personName,
          age: record.is_minor_limited ? 0 : (record.age_years ?? 0),
          isMinorLimited: record.is_minor_limited,
          status: record.publication_status === 'published' ? 'Publicación activa' : 'Borrador privado',
          country: record.country ?? '',
          city,
          area: record.last_seen_area_general ?? 'zona general',
          disappearanceDate: date,
          reported: date ? new Date(`${date}T12:00:00`).toLocaleDateString('es-DO') : 'Fecha aproximada no indicada',
          lastSeenDescription: record.public_description ?? '',
          clothingDescription: record.is_minor_limited ? '' : (record.clothing_description_public ?? ''),
          publisher,
          publisherUsername: '',
          publisherInitials: 'WF',
          published: record.published_at ? new Date(record.published_at).toLocaleDateString('es-DO') : '',
          photos: record.public_image_urls ?? [],
          likes: 0,
          comments: 0,
        };
        return { privateId: record.case_id, publicCase, closed: record.internal_status === 'closed' };
      });
    } catch (error) {
      if (attempt === this.managedCaseLoadAttempt) {
        this.caseListError = error instanceof Error ? error.message : 'No se pudieron cargar tus expedientes.';
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (attempt === this.managedCaseLoadAttempt) {
        this.caseListLoading = false;
        this.changeDetector.markForCheck();
      }
    }
  }

  reloadManagedCases(): void {
    void this.loadManagedCases();
  }

  private async loadPublishedReportCase(caseId: string): Promise<void> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const record = await Promise.race([
        this.publicCases.getPublishedCase(caseId) as Promise<PublicCaseDetail | null>,
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('La publicación está tardando demasiado. Vuelve al caso e inténtalo otra vez.')), 12000);
          this.reportCaseLoadTimeout = timeoutId;
        }),
      ]);
      if (!record) {
        this.reportError = 'Esta publicación ya no está disponible para recibir información.';
        return;
      }
      if (record.id !== caseId || record.isSample) {
        this.reportError = 'Esta publicación no está disponible para recibir información.';
        return;
      }
      this.reportCase = record;
    } catch (error) {
      this.reportError = error instanceof Error ? error.message : 'No se pudo cargar la publicación.';
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      this.reportCaseLoadTimeout = undefined;
      this.reportCaseLoading = false;
    }
  }

  get filteredManagedCases(): ManagedCaseListItem[] {
    if (this.caseListFilter === 'active') return this.managedCases.filter((item) => !item.closed);
    if (this.caseListFilter === 'closed') return this.managedCases.filter((item) => item.closed);
    return this.managedCases;
  }

  get allCasesCount(): number {
    return this.managedCases.length;
  }
  get activeCasesCount(): number {
    return this.managedCases.filter((item) => !item.closed).length;
  }
  get closedCasesCount(): number {
    return this.managedCases.filter((item) => item.closed).length;
  }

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
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' }).format(
      new Date(`${date}T12:00:00`),
    );
  }

  formatSupportDate(date: string): string {
    return new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));
  }

  supportTopicLabel(topic: SupportTopic): string {
    return {
      account: 'Mi cuenta',
      technical: 'Problema técnico',
      privacy: 'Privacidad o seguridad',
      'restriction-review': 'Revisión de restricción',
      other: 'Otro tema',
    }[topic];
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

  async submitReport(): Promise<void> {
    this.reportError = '';
    if (this.details.trim().length < 10 || !this.consent || this.contactError || this.photoError) return;
    if (!this.reportCase || this.reportCase.isSample || !/^[0-9a-f-]{36}$/i.test(this.reportCase.id)) {
      this.reportError = 'Abre este formulario desde un caso público disponible.';
      return;
    }
    if (!this.fullName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.contactDetail.trim()) || !this.relationship) {
      this.reportError = 'Para enviar el aporte, indica tu nombre, correo y cómo obtuviste la información.';
      return;
    }
    if (this.reportPhotos.length) {
      this.reportError = 'Quita los archivos adjuntos para enviar el texto. La carga segura de fotos de visitantes aún no está habilitada.';
      return;
    }
    this.reportSubmitting = true;
    try {
      const relationship = this.relationship === 'observed' ? 'Lo vi personalmente'
        : this.relationship === 'reported' ? 'Me lo contó alguien' : 'Otra información';
      const { data, error } = await this.supabase.client.functions.invoke('submit-report', {
        body: {
          caseId: this.reportCase.id,
          type: 'information',
          description: this.details.trim(),
          fullName: this.fullName.trim(),
          relationship,
          email: this.contactDetail.trim(),
        },
      });
      if (error) throw new Error(await this.reportSubmitErrorMessage(error));
      if (!data?.trackingToken) throw new Error('El servidor no confirmó la recepción del aporte. Inténtalo de nuevo.');
      await this.router.navigate(['/reports/sent'], {
        queryParams: { caseId: this.reportCase.id },
        state: { reportTrackingToken: String(data.trackingToken), reportReference: String(data.reference ?? '') },
      });
    } catch (error) {
      this.reportError = error instanceof Error ? error.message : 'No se pudo enviar el aporte.';
      this.afterReportSubmitFailure();
    } finally {
      this.reportSubmitting = false;
    }
  }

  protected afterReportSubmitFailure(): void {}

  private async reportSubmitErrorMessage(error: unknown): Promise<string> {
    const context = (error as { context?: unknown } | null)?.context;
    let code = '';
    if (context instanceof Response) {
      try {
        const body = await context.clone().json() as { error?: unknown };
        if (typeof body.error === 'string') code = body.error;
      } catch {
        // Keep a clear fallback if the gateway returned a non-JSON error page.
      }
    }
    switch (code) {
      case 'origin_not_allowed': return 'La dirección actual de la app no está autorizada para enviar reportes. Agrega este origen a APP_ORIGINS en Supabase.';
      case 'server_configuration_missing':
      case 'server_configuration_invalid': return 'El servicio de reportes necesita configuración en Supabase antes de aceptar aportes.';
      case 'request_not_allowed': return 'El servidor no pudo validar el origen de la solicitud. Revisa la configuración de red de la función.';
      case 'case_not_available': return 'Este caso ya no está publicado o no acepta aportes.';
      case 'rate_limited': return 'Se alcanzó el límite de aportes por ahora. Inténtalo más tarde.';
      case 'report_rejected': return 'El servidor rechazó el aporte. Revisa los datos e inténtalo de nuevo.';
      case 'contact_required': return 'Completa tu nombre, correo y cómo obtuviste la información.';
      case 'invalid_report':
      case 'invalid_report_type': return 'Revisa la información del aporte y vuelve a intentarlo.';
      case 'request_failed': return 'El servidor tuvo un problema al guardar el aporte. Inténtalo de nuevo en un momento.';
      default:
        return context instanceof Response
          ? 'No se pudo enviar el aporte. Inténtalo de nuevo; si continúa, revisa los registros de submit-report en Supabase.'
          : 'No se pudo conectar con el servicio de reportes. Comprueba que submit-report esté desplegada y que CORS permita este origen.';
    }
  }

  validateContact(): void {
    const value = this.contactDetail.trim();
    if (!value) {
      this.contactError = '';
      return;
    }

    this.contactError = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? '' : 'Escribe un correo electrónico válido.';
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
      const duplicate = this.reportPhotos.some(
        ({ file: selected }) =>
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
    return size < 1024 * 1024
      ? `${Math.max(1, Math.round(size / 1024))} KB`
      : `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  ngOnDestroy(): void {
    if (this.reportCaseLoadTimeout) clearTimeout(this.reportCaseLoadTimeout);
    for (const photo of this.reportPhotos) URL.revokeObjectURL(photo.previewUrl);
  }

  async saveEntry(): Promise<void> {
    this.actionError = '';
    this.actionSaved = false;
    if (this.route.snapshot.data['view'] === 'new-event' && !this.eventDate) {
      this.eventDateError = 'Selecciona la fecha y hora del evento.';
      return;
    }
    try {
      if (this.route.snapshot.data['view'] === 'new-event') {
        await this.caseworkBackend.addTimelineEvent({ caseId: this.caseId, title: this.eventTitle, description: this.eventDescription, eventAt: this.eventDate, eventType: this.eventCategory === 'Avistamiento' ? 'report' : 'case' });
      } else if (this.route.snapshot.data['view'] === 'new-clue') {
        await this.caseworkBackend.addClue({ caseId: this.caseId, title: this.clueTitle, description: this.clueDescription });
      } else {
        throw new Error('No se reconoció el tipo de registro.');
      }
      this.actionSaved = true;
      await this.router.navigate(this.route.snapshot.data['view'] === 'new-event' ? this.eventBackLink : this.clueBackLink, {
        queryParams: this.route.snapshot.data['view'] === 'new-event' ? this.eventBackQueryParams : this.clueBackQueryParams,
      });
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo guardar en el expediente.';
    }
  }

  setEventDate(value: string): void {
    this.eventDate = value;
    this.eventDateError = '';
  }

  async saveSettings(): Promise<void> {
    this.actionError = '';
    this.caseSettingsSaved = false;
    if (!/^[0-9a-f-]{36}$/i.test(this.caseId)) { this.actionError = 'No se puede guardar un expediente de muestra.'; return; }
    try {
      await this.caseworkBackend.updateInternalCaseStatus(this.caseId, this.caseStatus === 'closed' ? 'closed' : 'active');
      if (this.caseInternalNote.trim()) await this.caseworkBackend.addCaseNote(this.caseId, this.caseInternalNote.trim());
      this.caseInternalNote = '';
      this.caseSettingsSaved = true;
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudieron guardar los ajustes.';
    }
  }

  async submitSafetyRequest(): Promise<void> {
    if (!this.complaintProfile && !this.complaintCase) {
      this.complaintFormError = 'No se encontró el perfil o la publicación que intentas denunciar.';
      return;
    }
    if (!this.complaintReason || this.complaintDetails.trim().length < 15) {
      this.complaintFormError = 'Selecciona un motivo y explica la situación con al menos 15 caracteres.';
      return;
    }
    if (this.complaintEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(this.complaintEmail.trim())) {
      this.complaintFormError = 'Escribe un correo válido o deja el campo vacío.';
      return;
    }
    try {
      const { data: authData, error: authError } = await this.supabase.client.auth.getUser();
      if (authError || !authData.user) throw new Error('Inicia sesión para enviar una denuncia.');
      const reason = /privada|personal|autorizado/i.test(this.complaintReason) ? 'privacy'
        : /acoso|amenaza/i.test(this.complaintReason) ? 'harassment'
          : /falso|dañino/i.test(this.complaintReason) ? 'incorrect_information' : 'other';
      const targetType = this.complaintProfile ? 'profile'
        : this.complaintContentType === 'Comentario' ? 'comment' : 'case';
      const targetId = this.complaintProfile?.username ?? this.complaintCase?.id;
      if (!targetId) throw new Error('No se encontró el contenido que quieres denunciar.');
      const details = `Motivo indicado: ${this.complaintReason}\n\n${this.complaintDetails.trim()}${this.complaintEmail.trim() ? `\n\nCorreo de contacto: ${this.complaintEmail.trim()}` : ''}`;
      const { data, error } = await this.supabase.client.from('moderation_reports').insert({
        reporter_user_id: authData.user.id, target_type: targetType, target_id: targetId, reason, details: details.slice(0, 3000),
      }).select('id').single();
      if (error) throw new Error('No se pudo guardar la denuncia. Comprueba tu sesión e inténtalo de nuevo.');
      this.complaintFormError = '';
      this.complaintSentId = data.id;
    } catch (error) {
      this.complaintFormError = error instanceof Error ? error.message : 'No se pudo enviar la denuncia.';
    }
  }

  async saveModeration(): Promise<void> {
    if (this.route.snapshot.data['view'] === 'moderation-detail' && this.moderationAssignmentId) {
      this.restrictionFormError = '';
      if (!this.moderationDecision || this.moderationNote.trim().length < 5) {
        this.restrictionFormError = 'Selecciona un resultado y escribe una nota interna de al menos 5 caracteres.';
        return;
      }
      const outcome = this.moderationDecision === 'Solicitar más contexto' ? 'request_more_information'
        : this.moderationDecision === 'Descartar denuncia' ? 'dismissed'
          : this.moderationDecision === 'No se identifica infracción en esta revisión' ? 'no_action' : 'resolved';
      try {
        await this.caseworkBackend.recordModerationDecision({ assignmentId: this.moderationAssignmentId, outcome, note: this.moderationNote.trim() });
        this.moderationSaved = true;
      } catch (error) {
        this.restrictionFormError = error instanceof Error ? error.message : 'No se pudo guardar la decisión.';
      }
      return;
    }
    const complaint = this.selectedComplaint;
    if (this.moderationDecision === 'Aplicar restricción temporal') {
      if (!this.restrictionEndDate || new Date(`${this.restrictionEndDate}T23:59:59`).getTime() <= Date.now()) {
        this.restrictionFormError = 'Selecciona una fecha futura para finalizar la restricción.';
        return;
      }
      if (!this.selectedRestrictionActions.length) {
        this.restrictionFormError = 'Selecciona al menos una función que quedará limitada.';
        return;
      }
      if (!complaint) {
        const restriction = this.accountRestriction.applyTemporaryRestriction(
          this.moderationNote || 'Revisión de moderación pendiente',
          this.restrictionEndDate,
          this.selectedRestrictionActions,
        );
        this.notifications.addAccountRestrictionNotice(restriction.id);
      }
    }
    if (complaint)
      this.contentComplaints.recordDecision(this.complaintId, this.moderationDecision, this.moderationNote);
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

  defaultRestrictionEndDate(): string {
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

  async respondToInvitation(response: 'accepted' | 'declined'): Promise<void> {
    this.invitationResponse = '';
    this.actionError = '';
    try {
      const caseId = await this.caseworkBackend.respondToInvitation(this.invitationId, response === 'accepted');
      this.invitationResponse = response;
      if (response === 'accepted') await this.router.navigate(['/my-cases', caseId]);
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo responder a la invitación.';
    }
  }

  convertComment(): void {
    this.conversionSaved = true;
  }
}
