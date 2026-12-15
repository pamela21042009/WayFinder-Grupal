import { Injectable } from '@angular/core';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private clientInstance: SupabaseClient | null = null;

  get isConfigured(): boolean {
    return Boolean(environment.supabaseUrl && environment.supabasePublishableKey);
  }

  get client(): SupabaseClient {
    if (!this.clientInstance) {
      const url = environment.supabaseUrl.trim();
      const publishableKey = environment.supabasePublishableKey.trim();

      if (!url || !publishableKey) {
        throw new Error(
          'Supabase no está configurado. Añade el Project URL y la Publishable key del proyecto WayFinder-Dev al archivo de environment correspondiente.',
        );
      }

      this.clientInstance = createClient(url, publishableKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true,
        },
      });
    }

    return this.clientInstance;
  }
}
