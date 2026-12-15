import { Injectable } from '@angular/core';

export interface CaseUpdateDraftAttachment {
  name: string;
  type: string;
  lastModified: number;
  blob: Blob;
}

export interface CaseUpdateDraft {
  caseId: string;
  description: string;
  notifyFollowers: boolean;
  sharingConfirmed: boolean;
  updatedAt: number;
  attachments: CaseUpdateDraftAttachment[];
}

const DATABASE_NAME = 'wayfinder-case-update-drafts';
const STORE_NAME = 'drafts';
const DATABASE_VERSION = 1;
const STORAGE_TIMEOUT_MS = 1200;

@Injectable({ providedIn: 'root' })
export class CaseUpdateDraftsService {
  async load(caseId: string): Promise<CaseUpdateDraft | undefined> {
    const database = await this.openDatabase();
    try {
      const transaction = database.transaction(STORE_NAME, 'readonly');
      const request = transaction.objectStore(STORE_NAME).get(caseId) as IDBRequest<CaseUpdateDraft | undefined>;
      return await this.readRequest(request);
    } finally {
      database.close();
    }
  }

  async save(draft: CaseUpdateDraft): Promise<void> {
    const database = await this.openDatabase();
    try {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(draft);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar el borrador.'));
        transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar el borrador.'));
      });
    } finally {
      database.close();
    }
  }

  async remove(caseId: string): Promise<void> {
    const database = await this.openDatabase();
    try {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).delete(caseId);
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo eliminar el borrador.'));
        transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo eliminar el borrador.'));
      });
    } finally {
      database.close();
    }
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('El almacenamiento local no está disponible en este navegador.'));
    }

    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        settled = true;
        reject(new Error('El almacenamiento local tardó demasiado.'));
      }, STORAGE_TIMEOUT_MS);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'caseId' });
        }
      };
      request.onsuccess = () => {
        window.clearTimeout(timeoutId);
        if (settled) {
          request.result.close();
          return;
        }
        settled = true;
        resolve(request.result);
      };
      request.onerror = () => {
        window.clearTimeout(timeoutId);
        if (!settled) reject(request.error ?? new Error('No se pudo abrir el almacenamiento local.'));
        settled = true;
      };
      request.onblocked = () => {
        window.clearTimeout(timeoutId);
        if (!settled) reject(new Error('Cierra otras pestañas de Wayfinder e inténtalo de nuevo.'));
        settled = true;
      };
    });
  }

  private readRequest<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('No se pudo recuperar el borrador.'));
    });
  }
}
