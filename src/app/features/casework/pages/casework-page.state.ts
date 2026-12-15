import { Location } from '@angular/common';
import type { OnDestroy, OnInit } from '@angular/core';
import { ChangeDetectorRef, Directive, HostListener, NgZone, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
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
  copyOutline,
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
import { SocialBackendService, type CaseSocialSummary } from '../../../core/services/social-backend.service';
import { LiveDataSyncService } from '../../../core/services/live-data-sync.service';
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
  copyOutline,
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
  publicationStatus: string;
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
  private readonly zone = inject(NgZone);
  private readonly location = inject(Location);
  readonly supportRequests = inject(SupportRequestsService);
  readonly contentComplaints = inject(ContentComplaintsService);
  private readonly accountRestriction = inject(AccountRestrictionService);
  private readonly notifications = inject(NotificationsStore);
  private readonly publicCases = inject(PublicCasesService);
  private readonly supabase = inject(SupabaseService);
  private readonly social = inject(SocialBackendService);
  private readonly liveSync = inject(LiveDataSyncService);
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
  reportTrackingTokenCopied = false;
  reportTrackingTokenCopying = false;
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
  pendingReportTrackingToken = '';
  private pendingReportReference = '';
  private pendingReportCaseId = '';
  photoError = '';
  photoNotice = '';
  inviteEmail = '';
  clueTitle = '';
  clueDescription = '';
  clueType = 'Observación';
  clueDate = '';
  eventTitle = '';
  eventDescription = '';
  eventDateDisplay = '';
  entrySaving = false;
  eventCategory = 'Avistamiento';
  readonly eventTypes = [
    { label: 'Avistamiento', icon: 'eye-outline' },
    { label: 'Información', icon: 'chatbubble-ellipses-outline' },
    { label: 'Última ubicación', icon: 'location-outline' },
    { label: 'Contacto', icon: 'people-outline' },
    { label: 'Otro', icon: 'document-text-outline' },
  ];
  caseStatus = 'active';
  caseReferenceName = '';
  caseInternalNote = '';
  publicUpdates = true;
  caseSettingsSaved = false;
  caseSettingsLoading = false;
  caseSettingsSaving = false;
  caseSettingsLoaded = false;
  caseSettingsCanManage = false;
  caseSettingsError = '';
  caseSettingsNotes: Array<{ id: string; body: string; created_at: string }> = [];
  actionSaved = false;
  actionError = '';
  reportReviewSaving = false;
  reportReviewAction: 'relevant' | 'not_related' | 'needs_follow_up' | 'reviewed' | null = null;
  caseReports: CaseReportRow[] = [];
  caseMetricsAvailable = false;
  timelineEvents: Awaited<ReturnType<CaseworkBackendService['listTimeline']>> = [];
  analysisSuggestions: Awaited<ReturnType<CaseworkBackendService['listSuggestions']>> = [];
  caseworkLoading = false;
  analysisRunning = false;
  analysisMessage = '';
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
  readonly commentId = this.route.snapshot.paramMap.get('commentId') ?? 'COM-EJEMPLO-01';
  withdrawalReference = '';
  withdrawalLocation = '';
  withdrawalDetails = '';
  withdrawalEmail = '';
  conversionType = 'Información adicional';
  conversionNote = '';
  conversionSaved = false;
  caseListFilter: CaseListFilter = 'all';
  caseListLoading = false;
  caseListError = '';
  private managedCaseLoadAttempt = 0;
  private caseMetricsRequest = 0;
  private readonly caseSocialSummaryCache = new Map<string, CaseSocialSummary>();
  private stopCasePanelWatch?: () => void;
  private casePanelRefreshTimer?: ReturnType<typeof setInterval>;
  private timelineRefreshTimer?: ReturnType<typeof setInterval>;
  private timelineRefreshInProgress = false;
  private panelReportsLoading = false;
  casePanelTab: CasePanelTab = this.panelReturnTab();
  activeCaseMenuId: string | null = null;
  managedCases: ManagedCaseListItem[] = [];

  get entryCase(): PublicCaseDetail | undefined {
    return this.managedCases.find((item) => item.privateId === this.caseId)?.publicCase;
  }

  get caseProgressSteps(): number {
    return 1 + (this.caseReports.length ? 1 : 0) + (this.caseReviewStage === 'done' ? 1 : 0);
  }

  get caseProgressPercent(): number {
    return (this.caseProgressSteps / 3) * 100;
  }

  get caseReviewStage(): 'pending' | 'in-progress' | 'done' {
    const activeReports = this.caseReports.filter((report) => report.report_status !== 'withdrawn');
    if (!activeReports.length) return 'pending';
    if (activeReports.every((report) => ['relevant', 'not_related', 'reviewed'].includes(report.report_status))) return 'done';
    if (activeReports.some((report) => report.report_status !== 'pending')) return 'in-progress';
    return 'pending';
  }

  get firstContributionDate(): string | null {
    const first = this.caseReports.reduce<CaseReportRow | undefined>((oldest, report) =>
      !oldest || report.created_at < oldest.created_at ? report : oldest, undefined);
    return first ? this.formatSupportDate(first.created_at) : null;
  }

  get caseReviewDescription(): string {
    if (this.caseReviewStage === 'done') return 'El equipo completó la clasificación de los aportes recibidos.';
    if (this.caseReviewStage === 'in-progress') return 'El equipo ya comenzó a revisar los aportes recibidos.';
    return this.caseReports.length ? 'Los aportes están disponibles para revisión.' : 'Se activará cuando llegue el primer aporte.';
  }

  get caseReviewTimeLabel(): string {
    return this.caseReviewStage === 'done' ? 'Completado' : this.caseReviewStage === 'in-progress' ? 'En curso' : 'Pendiente';
  }

  reportStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: 'Pendiente de revisión',
      reviewing: 'En revisión',
      relevant: 'Requiere seguimiento',
      not_related: 'No relacionado',
      reviewed: 'Revisado',
      withdrawn: 'Retirado',
    };
    return labels[status] ?? 'Estado actualizado';
  }

  timelineEventTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      case: 'Evento del caso', report: 'Aporte recibido', review: 'Revisión del equipo',
      clue: 'Pista registrada', analysis: 'Análisis', moderation: 'Moderación',
    };
    return labels[type] ?? 'Evento del expediente';
  }

  timelineEventIcon(type: string): string {
    const icons: Record<string, string> = {
      case: 'calendar-clear-outline', report: 'document-text-outline', review: 'checkmark-circle-outline',
      clue: 'sparkles-outline', analysis: 'sparkles-outline', moderation: 'shield-checkmark-outline',
    };
    return icons[type] ?? 'calendar-clear-outline';
  }

  analysisSuggestionTypeLabel(type: string): string {
    return type === 'possible_duplicate' ? 'POSIBLE DUPLICADO' : 'POSIBLE SIMILITUD';
  }

  analysisReviewStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      pending: 'Pendiente de revisión', relevant: 'Relevante', not_related: 'No relacionado', reviewed: 'Revisado',
    };
    return labels[status] ?? 'Pendiente de revisión';
  }

  analysisReportTypeLabel(reportId: string): string {
    const report = this.caseReports.find((item) => item.id === reportId);
    if (!report) return 'Aporte recibido';
    return report.report_type === 'sighting' ? 'Posible avistamiento' : 'Información recibida';
  }

  analysisReportDateLabel(reportId: string): string {
    const report = this.caseReports.find((item) => item.id === reportId);
    return report ? this.formatSupportDate(report.created_at) : '';
  }

  get publicUpdateCase(): PublicCaseDetail | undefined {
    const managedCase = this.entryCase;
    if (managedCase) return managedCase.status === 'Borrador privado' ? undefined : managedCase;
    return this.caseId === 'WF-EJEMPLO-01' ? publicCaseDetails[0] : undefined;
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
    if (view === 'new-event') this.eventDateDisplay = this.formatCurrentEventDate();
    if (view === 'case-list' || /^[0-9a-f-]{36}$/i.test(this.caseId)) void this.loadManagedCases();
    if (/^[0-9a-f-]{36}$/i.test(this.caseId)) {
      if (view === 'case-detail' && this.casePanelTab === 'settings') void this.loadPanelSettings();
      if (view === 'case-detail') void this.refreshCaseSocialMetrics([this.caseId]);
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

  ionViewDidEnter(): void {
    const view = this.route.snapshot.data['view'];
    if (!/^[0-9a-f-]{36}$/i.test(this.caseId)) return;
    if (view === 'timeline') {
      this.stopCasePanelWatch?.();
      this.stopCasePanelWatch = this.liveSync.watch(['casework', 'resume'], (event) => {
        if (event.topic === 'resume' || event.caseId === this.caseId) void this.refreshCaseTimeline();
      });
      void this.refreshCaseTimeline();
      if (this.timelineRefreshTimer) clearInterval(this.timelineRefreshTimer);
      this.timelineRefreshTimer = setInterval(() => {
        if (document.visibilityState === 'visible') void this.refreshCaseTimeline();
      }, 30_000);
      return;
    }
    if (view !== 'case-detail') return;
    this.stopCasePanelWatch?.();
    this.stopCasePanelWatch = this.liveSync.watch(['social', 'comments', 'resume', 'casework'], (event) => {
      if (event.topic === 'casework' && event.caseId === this.caseId) {
        void this.refreshCaseTimeline();
        return;
      }
      if (event.topic === 'resume' || !event.caseId || event.caseId === this.caseId) {
        void this.refreshCaseSocialMetrics();
      }
    });
    if (this.casePanelTab === 'timeline') void this.refreshCaseTimeline();
    if (this.casePanelRefreshTimer) clearInterval(this.casePanelRefreshTimer);
    this.casePanelRefreshTimer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void this.refreshCaseSocialMetrics();
      void this.refreshCaseReports();
      if (this.casePanelTab === 'timeline') void this.refreshCaseTimeline();
    }, 30_000);
  }

  ionViewWillLeave(): void {
    this.stopCasePanelWatch?.();
    this.stopCasePanelWatch = undefined;
    if (this.casePanelRefreshTimer) clearInterval(this.casePanelRefreshTimer);
    this.casePanelRefreshTimer = undefined;
    if (this.timelineRefreshTimer) clearInterval(this.timelineRefreshTimer);
    this.timelineRefreshTimer = undefined;
  }

  openCasePanelTimeline(): void {
    this.casePanelTab = 'timeline';
    void this.refreshCaseTimeline();
  }

  openCasePanelSettings(): void {
    this.casePanelTab = 'settings';
    if (!this.caseSettingsLoaded) void this.loadPanelSettings();
  }

  async loadPanelSettings(): Promise<void> {
    if (this.caseSettingsLoading || this.caseSettingsLoaded) return;
    if (!/^[0-9a-f-]{36}$/i.test(this.caseId)) {
      this.caseSettingsError = 'Los expedientes de ejemplo no tienen ajustes guardados.';
      return;
    }
    this.caseSettingsLoading = true;
    this.caseSettingsError = '';
    this.changeDetector.markForCheck();
    try {
      const [settings, notes] = await Promise.all([
        this.caseworkBackend.getCaseInternalSettings(this.caseId),
        this.caseworkBackend.getCaseNotes(this.caseId),
      ]);
      this.caseReferenceName = settings.internal_reference ?? '';
      this.caseStatus = settings.internal_status;
      this.caseSettingsCanManage = settings.can_manage;
      this.caseSettingsNotes = notes.slice(0, 3);
      this.caseSettingsLoaded = true;
    } catch (error) {
      this.caseSettingsError = error instanceof Error ? error.message : 'No se pudieron cargar los ajustes del expediente.';
    } finally {
      this.caseSettingsLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  async savePanelSettings(): Promise<void> {
    if (this.caseSettingsSaving || !this.caseSettingsCanManage) return;
    const reference = this.caseReferenceName.trim();
    const note = this.caseInternalNote.trim();
    if (!reference || reference.length > 100) {
      this.caseSettingsError = 'Escribe una referencia interna de entre 1 y 100 caracteres.';
      return;
    }
    if (note.length > 5000) {
      this.caseSettingsError = 'La nota interna no puede superar los 5,000 caracteres.';
      return;
    }
    this.caseSettingsSaving = true;
    this.caseSettingsSaved = false;
    this.caseSettingsError = '';
    this.changeDetector.markForCheck();
    try {
      const settings = await this.caseworkBackend.saveCaseInternalSettings({
        caseId: this.caseId,
        reference,
        status: this.caseStatus as 'active' | 'paused' | 'closed' | 'located',
        note,
      });
      this.caseReferenceName = settings.internal_reference ?? '';
      this.caseStatus = settings.internal_status;
      const managedCase = this.managedCases.find((item) => item.privateId === this.caseId);
      if (managedCase) {
        managedCase.closed = settings.internal_status === 'closed';
        managedCase.publicCase.status = this.caseStatusLabel(settings.internal_status, managedCase.publicationStatus);
      }
      this.caseInternalNote = '';
      this.caseSettingsSaved = true;
      if (note) {
        try {
          this.caseSettingsNotes = (await this.caseworkBackend.getCaseNotes(this.caseId)).slice(0, 3);
        } catch {
          // The transaction already saved the note; a refresh failure must not prompt a duplicate submission.
        }
      }
    } catch (error) {
      this.caseSettingsError = error instanceof Error ? error.message : 'No se pudieron guardar los ajustes del expediente.';
    } finally {
      this.caseSettingsSaving = false;
      this.changeDetector.markForCheck();
    }
  }

  private async refreshCaseTimeline(): Promise<void> {
    if (this.timelineRefreshInProgress || !/^[0-9a-f-]{36}$/i.test(this.caseId)) return;
    this.timelineRefreshInProgress = true;
    try {
      const events = await this.caseworkBackend.listTimeline(this.caseId);
      this.zone.run(() => {
        this.timelineEvents = events;
        this.changeDetector.markForCheck();
      });
    } catch (error) {
      this.zone.run(() => {
        this.actionError = error instanceof Error ? error.message : 'No se pudo actualizar la cronología.';
        this.changeDetector.markForCheck();
      });
    } finally {
      this.timelineRefreshInProgress = false;
    }
  }

  async loadVisitorReportStatus(): Promise<void> {
    if (!this.reportTrackingToken || this.reportStatusLoading) return;
    this.zone.run(() => {
      this.actionError = '';
      this.reportStatusLoading = true;
      this.changeDetector.markForCheck();
    });
    try {
      const { data, error } = await this.supabase.client.functions.invoke('report-status', {
        body: { token: this.reportTrackingToken, type: 'report' },
      });
      if (error || !data?.status) throw new Error('No se pudo consultar el estado ahora. Guarda tu código privado e inténtalo más tarde.');
      this.zone.run(() => {
        this.visitorReportStatus = String(data.status);
        this.changeDetector.markForCheck();
      });
    } catch (error) {
      this.zone.run(() => {
        this.actionError = error instanceof Error ? error.message : 'No se pudo consultar el estado.';
        this.changeDetector.markForCheck();
      });
    } finally {
      this.zone.run(() => {
        this.reportStatusLoading = false;
        this.changeDetector.markForCheck();
      });
    }
  }

  get reportTrackingTokenPreview(): string {
    const token = this.reportTrackingToken;
    return token.length > 16 ? `${token.slice(0, 8)}…${token.slice(-5)}` : token;
  }

  async copyReportTrackingToken(): Promise<void> {
    if (!this.reportTrackingToken || this.reportTrackingTokenCopying) return;
    this.zone.run(() => {
      this.actionError = '';
      this.reportTrackingTokenCopied = false;
      this.reportTrackingTokenCopying = true;
      this.changeDetector.markForCheck();
    });
    try {
      if (Capacitor.isNativePlatform()) {
        await Clipboard.write({ string: this.reportTrackingToken });
      } else if (window.isSecureContext && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(this.reportTrackingToken);
      } else {
        const field = document.createElement('textarea');
        field.value = this.reportTrackingToken;
        field.setAttribute('readonly', '');
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.append(field);
        field.select();
        const copied = document.execCommand('copy');
        field.remove();
        if (!copied) throw new Error('clipboard_unavailable');
      }
      this.zone.run(() => {
        this.reportTrackingTokenCopied = true;
        this.changeDetector.markForCheck();
      });
    } catch {
      this.zone.run(() => {
        this.actionError = 'No se pudo copiar el código. Puedes seleccionarlo desde el control de copiar e intentarlo otra vez.';
        this.changeDetector.markForCheck();
      });
    } finally {
      this.zone.run(() => {
        this.reportTrackingTokenCopying = false;
        this.changeDetector.markForCheck();
      });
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
      if (view === 'analysis') {
        const [reports, suggestions] = await Promise.all([
          this.caseworkBackend.listReports(this.caseId),
          this.caseworkBackend.listSuggestions(this.caseId),
        ]);
        this.caseReports = reports;
        this.analysisSuggestions = suggestions;
      } else if (view === 'case-detail') {
        this.analysisSuggestions = await this.caseworkBackend.listSuggestions(this.caseId);
      }
    } catch (error) {
      this.actionError = error instanceof Error ? error.message : 'No se pudo cargar la información privada del expediente.';
    } finally {
      this.caseworkLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  async runCaseAnalysis(): Promise<void> {
    if (this.caseworkLoading || this.analysisRunning) return;
    this.zone.run(() => {
      this.analysisMessage = '';
      this.actionError = '';
      this.caseworkLoading = true;
      this.analysisRunning = true;
      this.changeDetector.markForCheck();
    });
    try {
      const result = await this.caseworkBackend.runAnalysis(this.caseId);
      const [reports, suggestions] = await Promise.all([
        this.caseworkBackend.listReports(this.caseId),
        this.caseworkBackend.listSuggestions(this.caseId),
      ]);
      this.zone.run(() => {
        this.caseReports = reports;
        this.analysisSuggestions = suggestions;
        this.analysisMessage = result.noNewReports
          ? 'No hay aportes nuevos desde el último análisis. Las sugerencias anteriores siguen disponibles para revisión.'
          : result.suggestionCount > 0
            ? `Se analizaron ${result.newReportCount} aporte(s) nuevo(s) y se generaron ${result.suggestionCount} posibles coincidencias para revisión humana.`
            : reports.length < 2
              ? `Se analizó ${result.newReportCount} aporte nuevo, pero todavía no hay otro aporte con el cual compararlo.`
              : `Se analizaron ${result.newReportCount} aporte(s) nuevo(s) sin encontrar coincidencias según los criterios actuales. Los aportes siguen disponibles en Resumen.`;
        this.changeDetector.markForCheck();
      });
    } catch (error) {
      this.zone.run(() => {
        this.actionError = error instanceof Error ? error.message : 'No se pudo ejecutar el análisis.';
        this.changeDetector.markForCheck();
      });
    } finally {
      this.zone.run(() => {
        this.caseworkLoading = false;
        this.analysisRunning = false;
        this.changeDetector.markForCheck();
      });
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
    if (this.reportReviewSaving) return;
    this.zone.run(() => {
      this.reportReviewSaving = true;
      this.reportReviewAction = classification;
      this.actionError = '';
      this.changeDetector.markForCheck();
    });
    try {
      await this.caseworkBackend.addReportReview(this.reportId, classification, note);
      const report = await this.caseworkBackend.getReport(this.reportId);
      if (!report) throw new Error('La revisión se guardó, pero no se pudo actualizar el estado mostrado.');
      this.zone.run(() => {
        this.report.status = report.report_status;
        this.changeDetector.markForCheck();
      });
    } catch (error) {
      this.zone.run(() => {
        this.actionError = error instanceof Error ? error.message : 'No se pudo guardar la revisión.';
        this.changeDetector.markForCheck();
      });
    } finally {
      this.zone.run(() => {
        this.reportReviewSaving = false;
        this.reportReviewAction = null;
        this.changeDetector.markForCheck();
      });
    }
  }

  private async loadPrivateReport(): Promise<void> {
    try {
      const row = await this.caseworkBackend.getReport(this.reportId);
      if (!row || row.case_id !== this.caseId) throw new Error('No tienes acceso a este reporte o no existe.');
      this.report.id = row.id;
      this.report.type = row.report_type === 'sighting' ? 'Posible avistamiento' : row.report_type === 'information' ? 'Información adicional' : row.report_type;
      this.report.status = row.report_status;
      this.report.details = row.description;
      this.report.date = new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.created_at));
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
          status: this.caseStatusLabel(record.internal_status, record.publication_status),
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
        return { privateId: record.case_id, publicCase, closed: record.internal_status === 'closed', publicationStatus: record.publication_status };
      });
      if (this.route.snapshot.data['view'] === 'case-list') {
        void this.refreshCaseSocialMetrics(this.managedCases.map((item) => item.privateId));
      } else {
        const cachedSummary = this.caseSocialSummaryCache.get(this.caseId);
        if (cachedSummary) {
          const currentCase = this.managedCases.find((item) => item.privateId === this.caseId);
          if (currentCase) {
            currentCase.publicCase.likes = Number(cachedSummary.like_count) || 0;
            currentCase.publicCase.comments = Number(cachedSummary.comment_count) || 0;
            this.caseMetricsAvailable = true;
          }
        }
      }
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

  private async refreshCaseSocialMetrics(caseIds: string[] = [this.caseId]): Promise<void> {
    if (!caseIds.length) return;
    const request = ++this.caseMetricsRequest;
    try {
      const summaries = await this.social.getCaseSummaries(caseIds);
      if (request !== this.caseMetricsRequest) return;
      summaries.forEach((summary, caseId) => this.caseSocialSummaryCache.set(caseId, summary));
      for (const managedCase of this.managedCases) {
        const summary = summaries.get(managedCase.privateId);
        if (!summary) continue;
        managedCase.publicCase.likes = Number(summary.like_count) || 0;
        managedCase.publicCase.comments = Number(summary.comment_count) || 0;
      }
      this.caseMetricsAvailable = caseIds.length === 1
        ? summaries.has(caseIds[0])
        : caseIds.some((caseId) => summaries.has(caseId));
    } catch {
      // No presentar ceros como datos si el servicio social no responde.
    } finally {
      if (request === this.caseMetricsRequest) this.changeDetector.markForCheck();
    }
  }

  private async refreshCaseReports(): Promise<void> {
    if (this.panelReportsLoading || this.route.snapshot.data['view'] !== 'case-detail') return;
    this.panelReportsLoading = true;
    try {
      this.caseReports = await this.caseworkBackend.listReports(this.caseId);
      this.changeDetector.markForCheck();
    } catch {
      // Mantener los aportes ya cargados si la conexión falla temporalmente.
    } finally {
      this.panelReportsLoading = false;
    }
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
    this.reportSubmitting = true;
    try {
      if (!this.pendingReportTrackingToken) {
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
        this.pendingReportTrackingToken = String(data.trackingToken);
        this.pendingReportReference = String(data.reference ?? '');
        this.pendingReportCaseId = this.reportCase.id;
      }

      if (this.reportPhotos.length) await this.uploadVisitorReportPhotos();
      await this.router.navigate(['/reports/sent'], {
        queryParams: { caseId: this.pendingReportCaseId || this.reportCase.id },
        state: { reportTrackingToken: this.pendingReportTrackingToken, reportReference: this.pendingReportReference },
      });
    } catch (error) {
      this.zone.run(() => {
        this.reportError = this.pendingReportTrackingToken
          ? `Tu aporte de texto ya se recibió, pero no pudimos guardar las fotos. ${error instanceof Error ? error.message : 'Comprueba tu conexión e inténtalo otra vez.'} Puedes reintentar sin volver a crear el aporte.`
          : error instanceof Error ? error.message : 'No se pudo enviar el aporte.';
        this.changeDetector.markForCheck();
      });
      this.afterReportSubmitFailure();
    } finally {
      this.zone.run(() => {
        this.reportSubmitting = false;
        this.changeDetector.markForCheck();
      });
    }
  }

  private async uploadVisitorReportPhotos(): Promise<void> {
    const form = new FormData();
    form.append('token', this.pendingReportTrackingToken);
    this.reportPhotos.forEach(({ file }) => form.append('files', file, file.name));
    const { data, error } = await this.supabase.client.functions.invoke('submit-report-attachments', { body: form });
    if (error || !data?.received) {
      let code = '';
      const context = (error as { context?: unknown } | null)?.context;
      if (context instanceof Response) {
        try {
          const body = await context.clone().json() as { error?: unknown };
          if (typeof body.error === 'string') code = body.error;
        } catch { /* Use the generic retry message for non-JSON gateway responses. */ }
      }
      const messages: Record<string, string> = {
        invalid_token: 'No se pudo validar el código privado del aporte.',
        report_lookup_failed: 'El servicio no pudo consultar el reporte para asociar las fotos. Aplica la migración de adjuntos y vuelve a intentar.',
        invalid_file_count: 'Adjunta entre 1 y 5 fotos por aporte.',
        invalid_file_size: 'Cada foto debe pesar como máximo 5 MB.',
        payload_too_large: 'El total de las fotos supera el tamaño permitido. Reduce su tamaño e inténtalo de nuevo.',
        attachment_limit_exceeded: 'El aporte ya alcanzó el límite de 5 fotos.',
        unsupported_image_format: 'Solo se aceptan fotos JPG o PNG.',
        invalid_image: 'Una de las imágenes no se pudo procesar. Prueba con otra foto.',
        processed_file_too_large: 'Una imagen procesada supera el límite de 5 MB. Prueba con otra foto.',
        upload_failed: 'No se pudieron guardar todas las fotos en el almacenamiento privado.',
        server_configuration_missing: 'El servicio de almacenamiento privado no está configurado.',
      };
      throw new Error(messages[code] ?? 'Comprueba tu conexión y vuelve a intentar los adjuntos.');
    }
  }

  protected afterReportSubmitFailure(): void {}

  private async reportSubmitErrorMessage(error: unknown): Promise<string> {
    const context = (error as { context?: unknown } | null)?.context;
    let code = '';
    if (context instanceof Response) {
      try {
        const body = await context.clone().json() as { error?: unknown; code?: unknown; error_code?: unknown };
        const candidate = [body.error, body.code, body.error_code].find((value) => typeof value === 'string');
        if (typeof candidate === 'string' && /^[a-z0-9_-]{2,80}$/i.test(candidate)) code = candidate;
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
        if (context instanceof Response && code) {
          return `Supabase rechazó el aporte (código: ${code}). Comparte ese código para identificar qué validación falló.`;
        }
        return context instanceof Response
          ? `No se pudo enviar el aporte (HTTP ${context.status}). Revisa Response en la petición submit-report para ver el código del error.`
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

    const maxSize = 5 * 1024 * 1024;
    const filesToAdd = files.slice(0, availableSlots);
    const additions: ReportPhotoAttachment[] = [];
    for (const file of filesToAdd) {
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        this.photoError = 'Solo se aceptan imágenes JPG o PNG.';
        continue;
      }
      if (file.size > maxSize) {
        this.photoError = `${file.name} supera el límite de 5 MB.`;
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
    this.ionViewWillLeave();
    if (this.reportCaseLoadTimeout) clearTimeout(this.reportCaseLoadTimeout);
    for (const photo of this.reportPhotos) URL.revokeObjectURL(photo.previewUrl);
  }

  async saveEntry(): Promise<void> {
    if (this.entrySaving) return;
    this.zone.run(() => {
      this.entrySaving = true;
      this.actionError = '';
      this.actionSaved = false;
      this.changeDetector.markForCheck();
    });
    try {
      if (this.route.snapshot.data['view'] === 'new-event') {
        this.eventDateDisplay = this.formatCurrentEventDate();
        await this.caseworkBackend.addTimelineEvent({ caseId: this.caseId, title: this.eventTitle, description: this.eventDescription, eventType: this.eventCategory === 'Avistamiento' ? 'report' : 'case' });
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
      this.zone.run(() => {
        this.actionError = error instanceof Error ? error.message : 'No se pudo guardar en el expediente.';
        this.changeDetector.markForCheck();
      });
    } finally {
      this.zone.run(() => {
        this.entrySaving = false;
        this.changeDetector.markForCheck();
      });
    }
  }

  private formatCurrentEventDate(): string {
    return new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date());
  }

  private caseStatusLabel(internalStatus: string, publicationStatus: string): string {
    if (internalStatus === 'closed') return 'Cerrado';
    if (internalStatus === 'paused') return 'Búsqueda pausada';
    if (internalStatus === 'located') return 'Persona localizada';
    return publicationStatus === 'published' ? 'Búsqueda activa' : 'Borrador privado';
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

  convertComment(): void {
    this.conversionSaved = true;
  }
}
