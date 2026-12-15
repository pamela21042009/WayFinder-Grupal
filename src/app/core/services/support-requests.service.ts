import { Injectable } from '@angular/core';

export type SupportTopic = 'account' | 'technical' | 'privacy' | 'restriction-review' | 'other';
export type SupportRequestStatus = 'Pendiente' | 'En revisión' | 'Atendida';

export interface SupportRequest {
  id: string;
  topic: SupportTopic;
  subject: string;
  message: string;
  contactEmail: string;
  createdAt: string;
  status: SupportRequestStatus;
}

const STORAGE_KEY = 'wayfinder.supportRequests';

@Injectable({ providedIn: 'root' })
export class SupportRequestsService {
  requests: SupportRequest[] = this.load();

  get pendingCount(): number {
    return this.requests.filter((request) => request.status === 'Pendiente').length;
  }

  getById(id: string): SupportRequest | undefined {
    return this.requests.find((request) => request.id === id);
  }

  updateStatus(id: string, status: SupportRequestStatus): void {
    this.requests = this.requests.map((request) => request.id === id ? { ...request, status } : request);
    this.persist();
  }

  submit(input: Pick<SupportRequest, 'topic' | 'subject' | 'message' | 'contactEmail'>): SupportRequest | undefined {
    const subject = input.subject.trim();
    const message = input.message.trim();
    if (subject.length < 5 || message.length < 15) return undefined;

    const request: SupportRequest = {
      id: `SUP-${Date.now().toString(36).toUpperCase()}`,
      topic: input.topic,
      subject,
      message,
      contactEmail: input.contactEmail.trim(),
      createdAt: new Date().toISOString(),
      status: 'Pendiente',
    };
    this.requests = [request, ...this.requests];
    this.persist();
    return request;
  }

  private load(): SupportRequest[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
      if (!Array.isArray(saved)) return [];
      return saved.filter((item): item is SupportRequest =>
        Boolean(item && typeof item.id === 'string' && typeof item.subject === 'string' && typeof item.message === 'string'),
      );
    } catch {
      return [];
    }
  }

  private persist(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.requests));
    } catch {
      // The current browser may disable local storage; the in-memory list still works for this app session.
    }
  }
}
