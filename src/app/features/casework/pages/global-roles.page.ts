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

  globalRoleAccounts: GlobalRoleAccount[] = [];
  roleError = '';
  roleLoading = false;

  override ngOnInit(): void { super.ngOnInit(); void this.loadGlobalRoles(); }

  async loadGlobalRoles(): Promise<void> {
    this.roleLoading = true;
    this.roleError = '';
    try {
      const rows = await this.caseworkBackend.listGlobalRoleAccounts();
      this.globalRoleAccounts = rows.map((row) => {
        const role: GlobalRole = row.role === 'administrator' ? 'Administrador' : row.role === 'moderator' ? 'Moderador' : 'Usuario';
        const name = row.email || 'Cuenta registrada';
        return { id: row.id, initials: name.slice(0, 2).toUpperCase(), name, email: row.email, role };
      });
    } catch (error) { this.roleError = error instanceof Error ? error.message : 'No se pudieron cargar los roles.'; }
    finally { this.roleLoading = false; }
  }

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

  async saveGlobalRole(): Promise<void> {
    if (!this.roleEditorAccount) return;
    const role = this.draftGlobalRole === 'Administrador' ? 'administrator' : this.draftGlobalRole === 'Moderador' ? 'moderator' : 'revoke';
    try {
      await this.caseworkBackend.setGlobalRole(this.roleEditorAccount.id, role);
      this.globalRoleChangeSaved = true;
      this.roleEditorAccount = null;
      await this.loadGlobalRoles();
    } catch (error) { this.roleError = error instanceof Error ? error.message : 'No se pudo cambiar el rol.'; }
  }
}
