import { Component } from '@angular/core';
import { IonContent, IonIcon } from '@ionic/angular';

import { CaseworkPageHeaderComponent } from '../components/casework-page-header/casework-page-header.component';

import { CaseworkPageState } from './casework-page.state';

type GlobalRole = 'Administrador' | 'Moderador' | 'Usuario';

interface GlobalRoleAccount {
  id: string;
  initials: string;
  name: string;
  email: string;
  role: GlobalRole;
}

@Component({
  selector: 'app-casework',
  templateUrl: './global-roles.page.html',
  imports: [IonContent, IonIcon, CaseworkPageHeaderComponent],
})
export class GlobalRolesPage extends CaseworkPageState {
  roleFilter = 'Todos los roles';
  roleEditorAccount: GlobalRoleAccount | null = null;
  draftGlobalRole: GlobalRole = 'Usuario';
  globalRoleChangeSaved = false;

  globalRoleAccounts: GlobalRoleAccount[] = [
    { id: 'admin-demo', initials: 'AD', name: 'Admin de muestra', email: 'admin@ejemplo.test', role: 'Administrador' },
    { id: 'moderator-demo', initials: 'MO', name: 'Moderador de muestra', email: 'moderador@ejemplo.test', role: 'Moderador' },
    { id: 'user-demo', initials: 'US', name: 'Usuario de muestra', email: 'usuario@ejemplo.test', role: 'Usuario' },
  ];

  get filteredGlobalRoleAccounts(): GlobalRoleAccount[] {
    return this.roleFilter === 'Todos los roles'
      ? this.globalRoleAccounts
      : this.globalRoleAccounts.filter((account) => account.role === this.roleFilter);
  }

  openGlobalRoleEditor(account: GlobalRoleAccount): void {
    this.roleEditorAccount = account;
    this.draftGlobalRole = account.role;
    this.globalRoleChangeSaved = false;
  }

  closeGlobalRoleEditor(): void {
    this.roleEditorAccount = null;
    this.globalRoleChangeSaved = false;
  }

  saveGlobalRole(): void {
    if (!this.roleEditorAccount) return;
    this.globalRoleAccounts = this.globalRoleAccounts.map((account) =>
      account.id === this.roleEditorAccount?.id ? { ...account, role: this.draftGlobalRole } : account,
    );
    this.globalRoleChangeSaved = true;
    this.roleEditorAccount = null;
  }
}
