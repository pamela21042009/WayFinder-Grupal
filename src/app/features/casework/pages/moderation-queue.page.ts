import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

@Component({
  selector: 'app-casework',
  templateUrl: './moderation-queue.page.html',
  imports: [IonContent, IonIcon, RouterLink, CaseworkPageHeaderComponent],
})
export class ModerationQueuePage extends CaseworkPageState {
  assignedItems: Awaited<ReturnType<CaseworkPageState['caseworkBackend']['listAssignedModerationItems']>> = [];
  administratorQueue: Awaited<ReturnType<CaseworkPageState['caseworkBackend']['loadModerationAdminQueue']>> = [];
  moderatorAccounts: Awaited<ReturnType<CaseworkPageState['caseworkBackend']['listGlobalRoleAccounts']>> = [];
  selectedModerators: Record<string, string> = {};
  isAdministrator = false;

  override ngOnInit(): void {
    super.ngOnInit();
    void this.loadAssignedItems();
    void this.loadAdministratorQueue();
  }

  async loadAssignedItems(): Promise<void> {
    this.actionError = '';
    try { this.assignedItems = await this.caseworkBackend.listAssignedModerationItems(); }
    catch (error) { this.actionError = error instanceof Error ? error.message : 'No se pudo cargar la cola asignada.'; }
  }

  async loadAdministratorQueue(): Promise<void> {
    try {
      const [queue, accounts] = await Promise.all([
        this.caseworkBackend.loadModerationAdminQueue(), this.caseworkBackend.listGlobalRoleAccounts(),
      ]);
      this.administratorQueue = queue;
      this.moderatorAccounts = accounts.filter((account) => account.role === 'moderator');
      this.isAdministrator = true;
    } catch {
      this.isAdministrator = false;
    }
  }

  async assignItem(item: (typeof this.administratorQueue)[number]): Promise<void> {
    const moderatorId = this.selectedModerators[item.id];
    if (!moderatorId) { this.actionError = 'Selecciona un moderador.'; return; }
    this.actionError = '';
    try {
      await this.caseworkBackend.assignModerationItem({ targetId: item.id, targetType: item.targetType, moderatorId });
      await Promise.all([this.loadAdministratorQueue(), this.loadAssignedItems()]);
    } catch (error) { this.actionError = error instanceof Error ? error.message : 'No se pudo asignar la solicitud.'; }
  }

  get pendingModerationCount(): number { return this.assignedItems.filter((item) => ['pending', 'assigned'].includes(String(item.status))).length; }
  get reviewingModerationCount(): number { return this.assignedItems.filter((item) => item.status === 'reviewing').length; }
  get resolvedModerationCount(): number { return this.assignedItems.filter((item) => ['resolved', 'rejected', 'dismissed'].includes(String(item.status))).length; }
}
