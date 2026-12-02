import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowBackOutline,
  arrowForwardOutline,
  briefcaseOutline,
  calendarClearOutline,
  chatbubbleEllipsesOutline,
  checkmarkCircle,
  chevronForwardOutline,
  documentTextOutline,
  eyeOutline,
  informationCircleOutline,
  lockClosedOutline,
  locationOutline,
  mailOutline,
  peopleOutline,
  personCircleOutline,
  searchOutline,
  sparklesOutline,
  sendOutline,
  shieldCheckmarkOutline,
  timeOutline,
} from 'ionicons/icons';

addIcons({
  arrowBackOutline,
  arrowForwardOutline,
  briefcaseOutline,
  calendarClearOutline,
  chatbubbleEllipsesOutline,
  checkmarkCircle,
  chevronForwardOutline,
  documentTextOutline,
  eyeOutline,
  informationCircleOutline,
  lockClosedOutline,
  locationOutline,
  mailOutline,
  peopleOutline,
  personCircleOutline,
  searchOutline,
  sparklesOutline,
  sendOutline,
  shieldCheckmarkOutline,
  timeOutline,
});

interface LocalCase {
  id: string;
  title: string;
  location: string;
  description: string;
}

interface DemoReport {
  id: string;
  date: string;
  author: string;
  type: string;
  status: 'Pendiente de revisión' | 'Revisado';
  details: string;
  notes: string[];
}

type CaseListItem = LocalCase & { status: string; isLocal: boolean };

interface DemoSuggestion {
  id: string;
  kind: string;
  label: string;
  score?: string;
  title: string;
  description: string;
  reasonTitle: string;
  reason: string;
  reportId: string;
  status: 'Pendiente de revisión' | 'Revisada por el equipo';
}

interface DemoTimelineEvent {
  id: string;
  date: string;
  time: string;
  type: 'Reporte' | 'Análisis' | 'Expediente';
  title: string;
  description: string;
  actor: string;
}

interface DemoCollaborator {
  name: string;
  email: string;
  initials: string;
  role: 'Responsable' | 'Editor';
}

interface DemoHistoryEntry {
  date: string;
  type: 'Análisis' | 'Reporte' | 'Expediente';
  actor: string;
  detail: string;
}

interface DemoModerationItem {
  id: string;
  title: string;
  category: string;
  received: string;
  status: 'Pendiente' | 'En revisión' | 'Resuelta';
  priority: 'Alta' | 'Normal';
}

@Component({
  selector: 'app-casework',
  templateUrl: './casework.page.html',
  imports: [AsyncPipe, FormsModule, IonContent, IonIcon, RouterLink],
})
export class CaseworkPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly view$ = this.route.data;
  readonly caseId = this.route.snapshot.paramMap.get('caseId') ?? '';
  get reportId(): string {
    return this.route.snapshot.paramMap.get('reportId') ?? '';
  }

  fullName = '';
  email = '';
  phone = '';
  relationship = '';
  details = '';
  consent = false;
  inviteEmail = '';
  inviteSent = false;
  clueTitle = '';
  clueDescription = '';
  eventTitle = '';
  eventDescription = '';
  eventDate = '';
  caseStatus = '';
  publicUpdates = false;
  caseSettingsSaved = false;
  actionSaved = false;
  complaintReason = '';
  complaintDetails = '';
  protectionType = '';
  protectionDetails = '';
  moderationDecision = '';
  moderationNote = '';
  moderationSaved = false;
  moderationFilter: 'all' | 'pending' | 'reviewing' | 'resolved' = 'all';
  moderationSearch = '';
  caseName = '';
  internalNote = '';
  contentType = 'Publicación de un caso';
  complaintReference = '';
  complaintEmail = '';
  contentReference = '';
  protectionEmail = '';
  withdrawalLocation = 'En una publicación';
  safetyFeedback = '';
  settingsFeedback = '';
  get complaintId(): string {
    return this.route.snapshot.paramMap.get('complaintId') ?? '';
  }
  readonly invitationId = this.route.snapshot.paramMap.get('invitationId') ?? '';
  readonly commentId = this.route.snapshot.paramMap.get('commentId') ?? '';
  withdrawalReference = '';
  withdrawalDetails = '';
  withdrawalEmail = '';
  invitationResponse = '';
  conversionNote = '';
  conversionSaved = false;
  newCaseTitle = '';
  newCaseLocation = '';
  newCaseDescription = '';
  localCases: LocalCase[] = this.loadLocalCases();
  caseSearchTerm = '';
  caseStatusFilter: 'all' | 'active' | 'draft' = 'all';
  reportSearchTerm = '';
  reportStatusFilter: 'all' | 'pending' | 'reviewed' = 'all';
  private classificationForReportId = this.reportId;
  private classificationValue: DemoReport['status'] = 'Pendiente de revisión';
  reportNote = '';
  reportFeedback = '';
  analysisFilter: 'all' | 'pending' | 'reviewed' = 'all';
  timelineFilter: 'all' | 'Reporte' | 'Análisis' | 'Expediente' = 'all';
  timelineSearch = '';
  collaboratorFilter: 'all' | 'Responsable' | 'Editor' = 'all';
  historyFilter: 'all' | 'Análisis' | 'Reporte' | 'Expediente' = 'all';
  historySearch = '';
  preparedInvites: string[] = [];

  readonly suggestions: DemoSuggestion[] = [];

  readonly timelineEvents: DemoTimelineEvent[] = [];

  readonly collaborators: DemoCollaborator[] = [];

  readonly historyEntries: DemoHistoryEntry[] = [];

  readonly moderationItems: DemoModerationItem[] = [];

  readonly reports: DemoReport[] = [];

  get selectedReport(): DemoReport {
    return this.reports.find((item) => item.id === this.reportId) ?? {
      id: '', date: '', author: '', type: '', status: 'Pendiente de revisión', details: '', notes: [],
    };
  }

  get reportClassification(): DemoReport['status'] {
    if (this.classificationForReportId !== this.reportId) {
      this.classificationForReportId = this.reportId;
      this.classificationValue = this.selectedReport?.status ?? 'Pendiente de revisión';
    }
    return this.classificationValue;
  }

  set reportClassification(value: DemoReport['status']) {
    this.classificationForReportId = this.reportId;
    this.classificationValue = value;
  }

  get filteredReports(): DemoReport[] {
    const query = this.reportSearchTerm.trim().toLocaleLowerCase();
    return this.reports.filter((item) => {
      const matchesStatus = this.reportStatusFilter === 'all'
        || (this.reportStatusFilter === 'pending' && item.status === 'Pendiente de revisión')
        || (this.reportStatusFilter === 'reviewed' && item.status === 'Revisado');
      const matchesQuery = !query || `${item.id} ${item.type} ${item.author}`.toLocaleLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }

  get filteredCases(): CaseListItem[] {
    const cases: CaseListItem[] = this.localCases.map((item) => ({ ...item, status: 'En preparación', isLocal: true }));
    const query = this.caseSearchTerm.trim().toLocaleLowerCase();
    return cases.filter((item) => {
      const matchesStatus = this.caseStatusFilter === 'all'
        || (this.caseStatusFilter === 'active' && item.status === 'En seguimiento')
        || (this.caseStatusFilter === 'draft' && item.status === 'En preparación');
      const matchesQuery = !query || `${item.id} ${item.title} ${item.location} ${item.description}`.toLocaleLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }

  get pendingReportCount(): number {
    return this.reports.filter((item) => item.status === 'Pendiente de revisión').length;
  }

  get totalCaseCount(): number {
    return this.localCases.length;
  }

  get adjacentReport(): DemoReport {
    const currentIndex = this.reports.findIndex((item) => item.id === this.selectedReport?.id);
    return this.reports[(currentIndex + 1) % Math.max(this.reports.length, 1)];
  }

  get adjacentReportLabel(): string {
    return this.selectedReport?.id === this.reports[0]?.id ? 'Siguiente aporte' : 'Aporte anterior';
  }

  get pendingSuggestionCount(): number {
    return this.suggestions.filter((item) => item.status === 'Pendiente de revisión').length;
  }

  get filteredSuggestions(): DemoSuggestion[] {
    return this.suggestions.filter((item) => this.analysisFilter === 'all'
      || (this.analysisFilter === 'pending' && item.status === 'Pendiente de revisión')
      || (this.analysisFilter === 'reviewed' && item.status === 'Revisada por el equipo'));
  }

  get filteredTimelineEvents(): DemoTimelineEvent[] {
    const query = this.timelineSearch.trim().toLocaleLowerCase();
    return this.timelineEvents.filter((item) => {
      const matchesType = this.timelineFilter === 'all' || item.type === this.timelineFilter;
      const matchesQuery = !query || `${item.title} ${item.description} ${item.actor} ${item.type}`.toLocaleLowerCase().includes(query);
      return matchesType && matchesQuery;
    });
  }

  get filteredCollaborators(): DemoCollaborator[] {
    return this.collaborators.filter((item) => this.collaboratorFilter === 'all' || item.role === this.collaboratorFilter);
  }

  get filteredHistoryEntries(): DemoHistoryEntry[] {
    const query = this.historySearch.trim().toLocaleLowerCase();
    return this.historyEntries.filter((item) => {
      const matchesType = this.historyFilter === 'all' || item.type === this.historyFilter;
      const matchesQuery = !query || `${item.date} ${item.type} ${item.actor} ${item.detail}`.toLocaleLowerCase().includes(query);
      return matchesType && matchesQuery;
    });
  }

  get filteredModerationItems(): DemoModerationItem[] {
    const query = this.moderationSearch.trim().toLocaleLowerCase();
    return this.moderationItems.filter((item) => {
      const matchesStatus = this.moderationFilter === 'all'
        ? item.status !== 'Resuelta'
        : (this.moderationFilter === 'pending' && item.status === 'Pendiente')
          || (this.moderationFilter === 'reviewing' && item.status === 'En revisión')
          || (this.moderationFilter === 'resolved' && item.status === 'Resuelta');
      const matchesQuery = !query || `${item.id} ${item.title} ${item.category} ${item.priority}`.toLocaleLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }

  get selectedModerationItem(): DemoModerationItem {
    return this.moderationItems.find((item) => item.id === this.complaintId) ?? {
      id: '', title: '', category: '', received: '', status: 'Pendiente', priority: 'Normal',
    };
  }

  get pendingModerationCount(): number {
    return this.moderationItems.filter((item) => item.status === 'Pendiente').length;
  }

  get reviewingModerationCount(): number {
    return this.moderationItems.filter((item) => item.status === 'En revisión').length;
  }

  get resolvedModerationCount(): number {
    return this.moderationItems.filter((item) => item.status === 'Resuelta').length;
  }

  setCaseFilter(filter: 'all' | 'active' | 'draft'): void {
    this.caseStatusFilter = filter;
  }

  setReportFilter(filter: 'all' | 'pending' | 'reviewed'): void {
    this.reportStatusFilter = filter;
  }

  reviewSuggestion(id: string): void {
    const suggestion = this.suggestions.find((item) => item.id === id);
    if (suggestion) suggestion.status = 'Revisada por el equipo';
  }

  prepareInvite(): void {
    const email = this.inviteEmail.trim().toLocaleLowerCase();
    if (!email || this.preparedInvites.includes(email)) return;
    this.preparedInvites = [email, ...this.preparedInvites];
    this.inviteSent = true;
  }

  saveReportReview(): void {
    if (!this.selectedReport.id) return;
    this.selectedReport.status = this.reportClassification;
    this.reportFeedback = 'La revisión quedará disponible al conectar el servicio de datos.';
  }

  addReportNote(): void {
    const note = this.reportNote.trim();
    if (!note || !this.selectedReport.id) return;
    this.selectedReport.notes.unshift(note);
    this.reportNote = '';
    this.reportFeedback = 'Las notas quedarán disponibles al conectar el servicio de datos.';
  }

  submitReport(): void {
    // El servicio de datos pendiente se encargará del envío y almacenamiento reales.
    void this.router.navigateByUrl('/reports/sent');
  }

  saveEntry(): void {
    this.actionSaved = true;
  }

  saveSettings(): void {
    this.caseSettingsSaved = true;
    this.settingsFeedback = 'Los cambios quedarán disponibles al conectar el servicio de datos.';
  }

  submitSafetyRequest(): void {
    this.actionSaved = true;
    const view = this.route.snapshot.data['view'];
    this.safetyFeedback = view === 'complaint-form'
      ? 'Vista previa lista. La denuncia no se envió ni se creó un caso real.'
      : view === 'withdraw-information'
        ? 'Solicitud de retirada preparada solo para esta demostración; no se envió.'
        : 'Solicitud de protección preparada solo para esta demostración; no se envió.';
  }

  saveModeration(): void {
    this.moderationSaved = true;
  }

  respondToInvitation(response: 'accepted' | 'declined'): void {
    this.invitationResponse = response;
  }

  convertComment(): void {
    if (!this.commentId) return;
    this.conversionSaved = true;
  }

  createLocalCase(): void {
    const title = this.newCaseTitle.trim();
    const location = this.newCaseLocation.trim();
    if (!title || !location || typeof localStorage === 'undefined') return;

    const localCase: LocalCase = {
      id: `WF-LOCAL-${Date.now().toString().slice(-6)}`,
      title,
      location,
      description: this.newCaseDescription.trim(),
    };
    this.localCases = [localCase, ...this.localCases];
    localStorage.setItem('wayfinder.localCases', JSON.stringify(this.localCases));
    void this.router.navigateByUrl('/my-cases');
  }

  private loadLocalCases(): LocalCase[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const saved = localStorage.getItem('wayfinder.localCases');
      return saved ? (JSON.parse(saved) as LocalCase[]) : [];
    } catch {
      return [];
    }
  }
}
