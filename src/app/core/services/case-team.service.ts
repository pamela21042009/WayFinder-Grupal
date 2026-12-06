import { Injectable } from '@angular/core';

export interface CaseTeamMember {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: 'Responsable' | 'Editor';
}

export interface CaseTeamInvitation {
  id: string;
  email: string;
  status: 'Pendiente';
  createdAt: string;
}

export interface CaseTeamActivity {
  id: string;
  createdAt: string;
  action: string;
  detail: string;
}

@Injectable({ providedIn: 'root' })
export class CaseTeamService {
  private storageKey(caseId: string, kind: string): string {
    return `wayfinder.caseTeam.${caseId}.${kind}`;
  }

  members(caseId: string): CaseTeamMember[] {
    return this.read(this.storageKey(caseId, 'members'), [
      { id: 'owner-sample', name: 'Responsable (ejemplo)', email: 'responsable@ejemplo.test', initials: 'PR', role: 'Responsable' },
      { id: 'editor-sample', name: 'Editor de muestra', email: 'editor@ejemplo.test', initials: 'ED', role: 'Editor' },
    ]);
  }

  invitations(caseId: string): CaseTeamInvitation[] {
    return this.read(this.storageKey(caseId, 'invitations'), []);
  }

  activities(caseId: string): CaseTeamActivity[] {
    return this.read(this.storageKey(caseId, 'activity'), []);
  }

  invite(caseId: string, email: string): CaseTeamInvitation {
    const invitation: CaseTeamInvitation = {
      id: `INV-${Date.now().toString(36).toUpperCase()}`,
      email: email.trim(),
      status: 'Pendiente',
      createdAt: new Date().toISOString(),
    };
    this.write(this.storageKey(caseId, 'invitations'), [invitation, ...this.invitations(caseId)]);
    this.addActivity(caseId, `Invitación preparada para ${invitation.email}.`);
    return invitation;
  }

  removeMember(caseId: string, member: CaseTeamMember): void {
    if (member.role === 'Responsable') return;
    this.write(this.storageKey(caseId, 'members'), this.members(caseId).filter((item) => item.id !== member.id));
    this.addActivity(caseId, `Se quitó el acceso de ${member.name}.`);
  }

  cancelInvitation(caseId: string, invitation: CaseTeamInvitation): void {
    this.write(this.storageKey(caseId, 'invitations'), this.invitations(caseId).filter((item) => item.id !== invitation.id));
    this.addActivity(caseId, `Se canceló la invitación enviada a ${invitation.email}.`);
  }

  private addActivity(caseId: string, detail: string): void {
    const activity: CaseTeamActivity = {
      id: `${Date.now()}-${Math.random()}`,
      createdAt: new Date().toISOString(),
      action: 'Equipo',
      detail,
    };
    this.write(this.storageKey(caseId, 'activity'), [activity, ...this.activities(caseId)]);
  }

  private read<T>(key: string, fallback: T): T {
    if (typeof localStorage === 'undefined') return fallback;
    try {
      const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return value === null ? fallback : value as T;
    } catch {
      return fallback;
    }
  }

  private write(key: string, value: unknown): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Keep the UI usable for this session if browser storage is unavailable.
    }
  }
}
