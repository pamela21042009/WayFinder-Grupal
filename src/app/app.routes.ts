import type { Routes } from '@angular/router';

import { accountRestrictionGuard } from './core/guards/account-restriction.guard';
import { authGuard } from './core/guards/auth.guard';

const appRoutes: Routes = [
  { path: 'auth/login', loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage) },
  {
    path: 'auth/register',
    loadComponent: () => import('./features/auth/pages/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'auth/forgot-password',
    loadComponent: () => import('./features/auth/pages/forgot-password.page').then((m) => m.ForgotPasswordPage),
  },
  {
    path: 'auth/check-email',
    loadComponent: () => import('./features/auth/pages/check-email.page').then((m) => m.CheckEmailPage),
  },
  {
    path: 'auth/confirm',
    loadComponent: () => import('./features/auth/pages/confirm.page').then((m) => m.ConfirmPage),
  },
  {
    path: 'auth/update-password',
    loadComponent: () => import('./features/auth/pages/update-password.page').then((m) => m.UpdatePasswordPage),
  },
  {
    path: 'home',
    loadComponent: () => import('./features/feed/pages/home.page').then((m) => m.HomePage),
  },
  {
    path: 'explore',
    canActivate: [accountRestrictionGuard],
    data: { restrictionAction: 'search' },
    loadComponent: () => import('./features/explore/pages/explore.page').then((m) => m.ExplorePage),
  },
  {
    path: 'account',
    loadComponent: () => import('./features/profile/pages/account.page').then((m) => m.AccountPage),
  },
  {
    path: 'account/edit',
    loadComponent: () => import('./features/profile/pages/edit-profile.page').then((m) => m.EditProfilePage),
  },
  {
    path: 'account/connections',
    loadComponent: () => import('./features/profile/pages/connections.page').then((m) => m.ConnectionsPage),
  },
  {
    path: 'account/contributions',
    loadComponent: () => import('./features/profile/pages/my-contributions.page').then((m) => m.MyContributionsPage),
  },
  {
    path: 'account/invitations',
    loadComponent: () => import('./features/profile/pages/received-invitations.page').then((m) => m.ReceivedInvitationsPage),
  },
  {
    path: 'account/security/password',
    loadComponent: () => import('./features/profile/pages/change-password.page').then((m) => m.ChangePasswordPage),
  },
  {
    path: 'account/security/devices',
    loadComponent: () => import('./features/profile/pages/connected-devices.page').then((m) => m.ConnectedDevicesPage),
  },
  {
    path: 'settings',
    loadComponent: () => import('./features/profile/pages/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: 'help',
    loadComponent: () => import('./features/profile/pages/help.page').then((m) => m.HelpPage),
  },
  {
    path: 'account/restricted',
    loadComponent: () =>
      import('./features/profile/pages/restricted-account.page').then((m) => m.RestrictedAccountPage),
  },
  {
    path: 'content-unavailable',
    loadComponent: () =>
      import('./features/content-unavailable/pages/content-unavailable.page').then((m) => m.ContentUnavailablePage),
  },
  {
    path: 'profile/:username',
    loadComponent: () => import('./features/profile/pages/profile.page').then((m) => m.ProfilePage),
  },
  {
    path: 'cases/new',
    canActivate: [accountRestrictionGuard],
    data: { restrictionAction: 'publish-case' },
    loadComponent: () =>
      import('./features/case-registration/pages/case-registration.page').then((m) => m.CaseRegistrationPage),
  },
  {
    path: 'cases/created',
    loadComponent: () => import('./features/case-registration/pages/case-created.page').then((m) => m.CaseCreatedPage),
  },
  {
    path: 'cases/:id/edit',
    canActivate: [accountRestrictionGuard],
    data: { restrictionAction: 'publish-case' },
    loadComponent: () =>
      import('./features/case-registration/pages/case-registration.page').then((m) => m.CaseRegistrationPage),
  },
  {
    path: 'saved',
    loadComponent: () => import('./features/saved/pages/saved.page').then((m) => m.SavedPage),
  },
  {
    path: 'notifications',
    loadComponent: () => import('./features/notifications/pages/notifications.page').then((m) => m.NotificationsPage),
  },
  {
    path: 'notifications/preferences',
    loadComponent: () =>
      import('./features/notifications/pages/notification-preferences.page').then((m) => m.NotificationPreferencesPage),
  },
  {
    path: 'messages/:id',
    loadComponent: () => import('./features/messages/pages/chat.page').then((m) => m.ChatPage),
  },
  {
    path: 'messages',
    loadComponent: () => import('./features/messages/pages/messages.page').then((m) => m.MessagesPage),
  },
  {
    path: 'cases/:id/updates/new',
    canActivate: [accountRestrictionGuard],
    data: { restrictionAction: 'publish-update' },
    loadComponent: () => import('./features/case-update/pages/case-update.page').then((m) => m.CaseUpdatePage),
  },
  {
    path: 'cases/:id/comments',
    loadComponent: () => import('./features/comments/pages/comments.page').then((m) => m.CommentsPage),
  },
  {
    path: 'cases/:id',
    loadComponent: () => import('./features/case-detail/pages/case-detail.page').then((m) => m.CaseDetailPage),
  },
  {
    path: 'reports/new',
    data: { view: 'new-report' },
    loadComponent: () => import('./features/casework/pages/new-report.page').then((m) => m.NewReportPage),
  },
  {
    path: 'reports/sent',
    data: { view: 'report-sent' },
    loadComponent: () => import('./features/casework/pages/report-sent.page').then((m) => m.ReportSentPage),
  },
  {
    path: 'reports/complaint/new',
    data: { view: 'complaint-form' },
    loadComponent: () => import('./features/casework/pages/complaint-form.page').then((m) => m.ComplaintFormPage),
  },
  {
    path: 'protection/request',
    data: { view: 'protection-request' },
    loadComponent: () =>
      import('./features/casework/pages/protection-request.page').then((m) => m.ProtectionRequestPage),
  },
  {
    path: 'protection/withdraw',
    data: { view: 'withdraw-information' },
    loadComponent: () =>
      import('./features/casework/pages/withdraw-information.page').then((m) => m.WithdrawInformationPage),
  },
  {
    path: 'invitations/:invitationId',
    redirectTo: 'account/invitations',
  },
  {
    path: 'moderation',
    data: { view: 'moderation-queue' },
    loadComponent: () => import('./features/casework/pages/moderation-queue.page').then((m) => m.ModerationQueuePage),
  },
  {
    path: 'moderation/complaints/:complaintId',
    data: { view: 'moderation-detail' },
    loadComponent: () => import('./features/casework/pages/moderation-detail.page').then((m) => m.ModerationDetailPage),
  },
  {
    path: 'moderation/support/:requestId',
    data: { view: 'support-request-detail' },
    loadComponent: () =>
      import('./features/casework/pages/support-request-detail.page').then((m) => m.SupportRequestDetailPage),
  },
  {
    path: 'admin/roles',
    data: { view: 'global-roles' },
    loadComponent: () => import('./features/casework/pages/global-roles.page').then((m) => m.GlobalRolesPage),
  },
  {
    path: 'my-cases/:caseId/privacy',
    data: { view: 'data-boundaries' },
    loadComponent: () => import('./features/casework/pages/data-boundaries.page').then((m) => m.DataBoundariesPage),
  },
  {
    path: 'app-states',
    data: { view: 'app-states' },
    loadComponent: () => import('./features/casework/pages/app-states.page').then((m) => m.AppStatesPage),
  },
  {
    path: 'my-cases/new',
    redirectTo: '/cases/new',
    pathMatch: 'full',
  },
  {
    path: 'my-cases',
    data: { view: 'case-list' },
    loadComponent: () => import('./features/casework/pages/cases-list.page').then((m) => m.CasesListPage),
  },
  {
    path: 'my-cases/:caseId/reports/from-comment/:commentId',
    data: { view: 'comment-conversion' },
    loadComponent: () =>
      import('./features/casework/pages/comment-conversion.page').then((m) => m.CommentConversionPage),
  },
  {
    path: 'my-cases/:caseId/reports/:reportId/location',
    data: { view: 'report-location' },
    loadComponent: () => import('./features/casework/pages/report-location.page').then((m) => m.ReportLocationPage),
  },
  {
    path: 'my-cases/:caseId/reports/:reportId',
    data: { view: 'report-detail' },
    loadComponent: () => import('./features/casework/pages/report-detail.page').then((m) => m.ReportDetailPage),
  },
  {
    path: 'my-cases/:caseId/analysis',
    data: { view: 'analysis' },
    loadComponent: () => import('./features/casework/pages/case-analysis.page').then((m) => m.CaseAnalysisPage),
  },
  {
    path: 'my-cases/:caseId/timeline',
    data: { view: 'timeline' },
    loadComponent: () => import('./features/casework/pages/case-timeline.page').then((m) => m.CaseTimelinePage),
  },
  {
    path: 'my-cases/:caseId/collaborators',
    data: { view: 'collaborators' },
    loadComponent: () =>
      import('./features/casework/pages/case-collaborators.page').then((m) => m.CaseCollaboratorsPage),
  },
  {
    path: 'my-cases/:caseId/history',
    data: { view: 'history' },
    loadComponent: () => import('./features/casework/pages/case-history.page').then((m) => m.CaseHistoryPage),
  },
  {
    path: 'my-cases/:caseId/settings',
    data: { view: 'case-settings' },
    loadComponent: () => import('./features/casework/pages/case-settings.page').then((m) => m.CaseSettingsPage),
  },
  {
    path: 'my-cases/:caseId/clues/new',
    data: { view: 'new-clue' },
    loadComponent: () => import('./features/casework/pages/new-clue.page').then((m) => m.NewCluePage),
  },
  {
    path: 'my-cases/:caseId/events/new',
    data: { view: 'new-event' },
    loadComponent: () => import('./features/casework/pages/new-event.page').then((m) => m.NewEventPage),
  },
  {
    path: 'my-cases/:caseId',
    data: { view: 'case-detail' },
    loadComponent: () => import('./features/casework/pages/case-panel.page').then((m) => m.CasePanelPage),
  },
  {
    path: '',
    redirectTo: 'auth/login',
    pathMatch: 'full',
  },
  {
    path: '**',
    redirectTo: 'auth/login',
  },
];

const publicAuthPaths = new Set([
  'auth/login',
  'auth/register',
  'auth/forgot-password',
  'auth/check-email',
  'auth/confirm',
  'auth/update-password',
]);

export const routes: Routes = appRoutes.map((route) => {
  if (!route.path || route.path === '**' || publicAuthPaths.has(route.path) || route.redirectTo) return route;

  return {
    ...route,
    canActivate: [authGuard, ...(route.canActivate ?? [])],
  };
});
