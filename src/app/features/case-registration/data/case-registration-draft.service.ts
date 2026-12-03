import { Injectable } from '@angular/core';

export interface CaseRegistrationDraft {
  fullName: string;
  approximateAge: string;
  country: string;
  city: string;
  disappearanceDate: string;
  lastKnownArea: string;
  description: string;
  isMinorCase: boolean;
  photos: string[];
  primaryPhotoUrl: string | null;
}

@Injectable({ providedIn: 'root' })
export class CaseRegistrationDraftService {
  private draft: CaseRegistrationDraft | null = null;

  setDraft(draft: CaseRegistrationDraft): void {
    this.draft = draft;
  }

  takeDraft(): CaseRegistrationDraft | null {
    const draft = this.draft;
    this.draft = null;
    return draft;
  }
}
