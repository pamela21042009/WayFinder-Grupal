import { Injectable, inject } from '@angular/core';

import { SupabaseService } from './supabase.service';

export interface MyContribution {
  report_id: string;
  case_id: string;
  case_name: string;
  report_type: string;
  report_status: string;
  created_at: string;
  tracking_code: string | null;
}

@Injectable({ providedIn: 'root' })
export class MyContributionsService {
  private readonly supabase = inject(SupabaseService);

  async list(): Promise<MyContribution[]> {
    const { data, error } = await this.supabase.client.functions.invoke('my-contributions', {
      body: { action: 'list' },
    });
    if (error) throw new Error('No se pudieron cargar tus aportes. Inténtalo de nuevo.');
    return Array.isArray(data?.contributions) ? data.contributions as MyContribution[] : [];
  }

  async claim(token: string): Promise<void> {
    const { error } = await this.supabase.client.functions.invoke('my-contributions', {
      body: { action: 'claim', token },
    });
    if (error) throw new Error('No se pudo vincular el aporte. Verifica el código privado e inténtalo otra vez.');
  }
}
