import { Injectable } from '@angular/core';

export type ComplaintTargetType = 'profile' | 'case' | 'comment' | 'other';
export type ComplaintStatus = 'Pendiente' | 'En revisión' | 'Atendida';

export interface ContentComplaint {
  id: string;
  targetType: ComplaintTargetType;
  targetId: string;
  targetName: string;
  targetUsername: string;
  reason: string;
  details: string;
  contactEmail: string;
  createdAt: string;
  status: ComplaintStatus;
  decision?: string;
  moderatorNote?: string;
}

@Injectable({ providedIn: 'root' })
export class ContentComplaintsService {
  complaints: ContentComplaint[] = [];

  getById(id: string): ContentComplaint | undefined {
    return this.complaints.find((complaint) => complaint.id === id);
  }

  submit(input: Pick<ContentComplaint, 'targetType' | 'targetId' | 'targetName' | 'targetUsername' | 'reason' | 'details' | 'contactEmail'>): ContentComplaint | undefined {
    const targetId = input.targetId.trim();
    const targetName = input.targetName.trim();
    const reason = input.reason.trim();
    const details = input.details.trim();
    const contactEmail = input.contactEmail.trim();

    if (!targetId || !targetName || reason.length < 3 || details.length < 15 || details.length > 1000) return undefined;
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return undefined;

    const complaint: ContentComplaint = {
      id: `DEN-${Date.now().toString(36).toUpperCase()}`,
      targetType: input.targetType,
      targetId,
      targetName,
      targetUsername: input.targetUsername.trim(),
      reason,
      details,
      contactEmail,
      createdAt: new Date().toISOString(),
      status: 'Pendiente',
    };

    this.complaints = [complaint, ...this.complaints];
    return complaint;
  }

  recordDecision(id: string, decision: string, moderatorNote: string): ContentComplaint | undefined {
    const complaint = this.getById(id);
    if (!complaint || !decision.trim() || !moderatorNote.trim()) return undefined;

    const updated: ContentComplaint = {
      ...complaint,
      status: decision === 'Solicitar más contexto' ? 'En revisión' : 'Atendida',
      decision: decision.trim(),
      moderatorNote: moderatorNote.trim(),
    };
    this.complaints = this.complaints.map((item) => item.id === id ? updated : item);
    return updated;
  }
}
