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
  minorPublicInfoAuthorized: boolean;
  photos: string[];
  primaryPhotoUrl: string | null;
  caseId?: string;
  isPublished?: boolean;
}

@Injectable({ providedIn: 'root' })
export class CaseRegistrationDraftService {
  private draft: CaseRegistrationDraft | null = null;

  setDraft(draft: CaseRegistrationDraft): void {
    this.draft = draft;
  }

  setCaseId(caseId: string): void {
    if (this.draft) this.draft.caseId = caseId;
  }

  setPublished(isPublished: boolean): void {
    if (this.draft) this.draft.isPublished = isPublished;
  }

  takeDraft(): CaseRegistrationDraft | null {
    const draft = this.draft;
    this.draft = null;
    return draft;
  }
}
