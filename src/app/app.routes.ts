import type { Routes } from '@angular/router';
import { accountRestrictionGuard } from './core/guards/account-restriction.guard';

export const routes: Routes = [
  { path: 'auth/login', loadComponent: () => import('./features/auth/pages/login.page').then((m) => m.LoginPage) },
  { path: 'auth/register', loadComponent: () => import('./features/auth/pages/register.page').then((m) => m.RegisterPage) },
  { path: 'auth/forgot-password', loadComponent: () => import('./features/auth/pages/forgot-password.page').then((m) => m.ForgotPasswordPage) },
  { path: 'auth/check-email', loadComponent: () => import('./features/auth/pages/check-email.page').then((m) => m.CheckEmailPage) },
  { path: 'auth/confirm', loadComponent: () => import('./features/auth/pages/confirm.page').then((m) => m.ConfirmPage) },
  { path: 'auth/update-password', loadComponent: () => import('./features/auth/pages/update-password.page').then((m) => m.UpdatePasswordPage) },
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
    loadComponent: () => import('./features/profile/pages/restricted-account.page').then((m) => m.RestrictedAccountPage),
  },
  {
    path: 'content-unavailable',
    loadComponent: () => import('./features/content-unavailable/pages/content-unavailable.page').then((m) => m.ContentUnavailablePage),
  },
  {
    path: 'profile/:username',
    loadComponent: () => import('./features/profile/pages/profile.page').then((m) => m.ProfilePage),
  },
  {
    path: 'cases/new',
    canActivate: [accountRestrictionGuard],
    data: { restrictionAction: 'publish-case' },
    loadComponent: () => import('./features/case-registration/pages/case-registration.page').then((m) => m.CaseRegistrationPage),
  },
  {
    path: 'cases/created',
    loadComponent: () => import('./features/case-registration/pages/case-created.page').then((m) => m.CaseCreatedPage),
  },
  {
    path: 'cases/:id/edit',
    canActivate: [accountRestrictionGuard],
    data: { restrictionAction: 'publish-case' },
    loadComponent: () => import('./features/case-registration/pages/case-registration.page').then((m) => m.CaseRegistrationPage),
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
    loadComponent: () => import('./features/notifications/pages/notification-preferences.page').then((m) => m.NotificationPreferencesPage),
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
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'reports/sent',
    data: { view: 'report-sent' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'reports/complaint/new',
    data: { view: 'complaint-form' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'protection/request',
    data: { view: 'protection-request' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'protection/withdraw',
    data: { view: 'withdraw-information' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'invitations/:invitationId',
    data: { view: 'invitation-received' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'moderation',
    data: { view: 'moderation-queue' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'moderation/complaints/:complaintId',
    data: { view: 'moderation-detail' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'moderation/support/:requestId',
    data: { view: 'support-request-detail' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'admin/roles',
    data: { view: 'global-roles' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/privacy',
    data: { view: 'data-boundaries' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'app-states',
    data: { view: 'app-states' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/new',
    redirectTo: '/cases/new',
    pathMatch: 'full',
  },
  {
    path: 'my-cases',
    data: { view: 'case-list' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/reports/from-comment/:commentId',
    data: { view: 'comment-conversion' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/reports/:reportId/location',
    data: { view: 'report-location' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/reports/:reportId',
    data: { view: 'report-detail' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/analysis',
    data: { view: 'analysis' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/timeline',
    data: { view: 'timeline' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/collaborators',
    data: { view: 'collaborators' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/history',
    data: { view: 'history' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/settings',
    data: { view: 'case-settings' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/clues/new',
    data: { view: 'new-clue' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId/events/new',
    data: { view: 'new-event' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
  },
  {
    path: 'my-cases/:caseId',
    data: { view: 'case-detail' },
    loadComponent: () => import('./features/casework/pages/casework.page').then((m) => m.CaseworkPage),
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
