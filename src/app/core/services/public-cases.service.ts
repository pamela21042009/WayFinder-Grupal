import { Injectable, inject } from '@angular/core';

import { SupabaseService } from './supabase.service';

export interface PublicCaseRecord {
  case_id: string;
  publication_status: string;
  public_name_or_alias: string;
  age_years: number | null;
  country: string | null;
  city_or_general_area: string | null;
  last_seen_date_approx: string | null;
  last_seen_area_general: string | null;
  public_description: string | null;
  clothing_description_public: string | null;
  public_image_paths: string[] | null;
  primary_image_path: string | null;
  is_minor_limited: boolean;
  published_at: string | null;
  publisher_display_name: string | null;
  publisher_username: string | null;
  publisher_avatar_public_path: string | null;
}

export interface ManagedCaseRecord extends PublicCaseRecord {
  internal_status: string;
}

@Injectable({ providedIn: 'root' })
export class PublicCasesService {
  private readonly supabase = inject(SupabaseService);

  async listPublished(): Promise<PublicCaseRecord[]> {
    const { data, error } = await this.supabase.client
      .from('case_public_feed')
      .select('case_id,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,published_at,publisher_display_name,publisher_username,publisher_avatar_public_path')
      .eq('publication_status', 'published')
      .order('published_at', { ascending: false });

    if (error) throw new Error('No se pudieron cargar los casos públicos. Revisa la conexión con Supabase.');
    return (data ?? []) as unknown as PublicCaseRecord[];
  }

  async getPublished(caseId: string): Promise<PublicCaseRecord | null> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    try {
      const { data, error } = await this.supabase.client
        .from('case_public_feed')
        .select('case_id,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,published_at,publisher_display_name,publisher_username,publisher_avatar_public_path')
        .eq('case_id', caseId)
        .eq('publication_status', 'published')
        .abortSignal(controller.signal)
        .maybeSingle();

      if (error) {
        if (controller.signal.aborted) {
          throw new Error('Supabase tardó demasiado en cargar esta publicación. Revisa tu conexión e inténtalo otra vez.');
        }
        throw new Error('No se pudo cargar este caso público.');
      }
      return data as unknown as PublicCaseRecord | null;
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error('Supabase tardó demasiado en cargar esta publicación. Revisa tu conexión e inténtalo otra vez.');
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  async listMyCases(): Promise<ManagedCaseRecord[]> {
    const client = this.supabase.client;
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) throw new Error('Inicia sesión para ver tus expedientes.');

    const { data: memberships, error: membershipError } = await client
      .from('case_members')
      .select('case_id')
      .eq('user_id', auth.user.id)
      .eq('membership_status', 'active');
    if (membershipError) throw new Error('No se pudieron cargar tus permisos de expediente.');
    const caseIds = [...new Set((memberships ?? []).map((row) => row.case_id as string))];
    if (!caseIds.length) return [];

    const [{ data: cases, error: casesError }, { data: publications, error: publicationError }] = await Promise.all([
      client.from('cases').select('id,internal_status').in('id', caseIds),
      client.from('case_publications')
        .select('case_id,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,published_at')
        .in('case_id', caseIds),
    ]);
    if (casesError || publicationError) throw new Error('No se pudieron cargar los datos de tus expedientes.');

    const caseStatus = new Map((cases ?? []).map((row) => [row.id as string, row.internal_status as string]));
    return (publications ?? []).flatMap((row) => {
      const internalStatus = caseStatus.get(row.case_id as string);
      if (!internalStatus) return [];
      return [{ ...row, internal_status: internalStatus, publisher_display_name: null, publisher_username: null, publisher_avatar_public_path: null } as unknown as ManagedCaseRecord];
    });
  }

  async createCase(input: {
    personName: string;
    ageYears: number | null;
    country: string;
    city: string;
    disappearanceDate: string;
    generalArea: string;
    description: string;
    isMinor: boolean;
  }): Promise<{ caseId: string; publicationStatus: string }> {
    const { data, error } = await this.supabase.client.functions.invoke('create-case', {
      body: {
        personName: input.isMinor ? 'Persona menor de edad' : input.personName,
        ageYears: input.isMinor ? null : input.ageYears,
        country: input.country,
        city: input.city,
        disappearanceDate: input.disappearanceDate,
        generalArea: input.generalArea,
        description: input.isMinor ? '' : input.description,
        isMinor: input.isMinor,
        publish: true,
      },
    });
    if (error || !data?.caseId) {
      const message = typeof data?.error === 'string' ? data.error : '';
      if (message === 'verified_email_required') throw new Error('Confirma tu correo electrónico antes de crear un caso.');
      throw new Error('No se pudo guardar el caso en Supabase. Revisa que la función create-case esté desplegada y vuelve a intentar.');
    }
    return { caseId: data.caseId as string, publicationStatus: data.publicationStatus as string };
  }

  async getEditableCase(caseId: string): Promise<PublicCaseRecord | null> {
    const { data, error } = await this.supabase.client.functions.invoke('update-case', { body: { action: 'get', caseId } });
    if (error) {
      let reason = '';
      const context = (error as { context?: unknown }).context;
      if (context instanceof Response) {
        try {
          const response = await context.clone().json() as { error?: unknown };
          if (typeof response.error === 'string') reason = response.error;
        } catch {
          // Use a safe generic message if the edge function did not return JSON.
        }
      }
      const messages: Record<string, string> = {
        verified_email_required: 'Confirma tu correo y vuelve a iniciar sesión.',
        case_owner_required: 'La cuenta abierta en WayFinder no es la responsable de este caso.',
        case_not_found: 'No encontramos ese expediente en Supabase.',
        case_closed: 'Este expediente está cerrado y no se puede editar.',
        case_lookup_failed: 'Supabase tuvo un error al buscar el expediente. Revisa los registros de update-case.',
        publication_not_found: 'El expediente no tiene una publicación pública guardada.',
        publication_not_published: 'La publicación todavía no está marcada como publicada.',
        publication_lookup_failed: 'Supabase tuvo un error al buscar la publicación. Revisa los registros de update-case.',
      };
      throw new Error(messages[reason] ?? 'No se pudo cargar el caso desde Supabase. Revisa tu conexión e inténtalo otra vez.');
    }
    if (!data?.case) return null;
    return data.case as PublicCaseRecord;
  }

  async updateCase(input: {
    caseId: string;
    personName: string;
    ageYears: number | null;
    country: string;
    city: string;
    disappearanceDate: string;
    generalArea: string;
    description: string;
    clothingDescription: string;
  }): Promise<void> {
    const { error, data } = await this.supabase.client.functions.invoke('update-case', {
      body: {
        action: 'update',
        caseId: input.caseId,
        personName: input.personName,
        ageYears: input.ageYears,
        country: input.country,
        city: input.city,
        disappearanceDate: input.disappearanceDate,
        generalArea: input.generalArea,
        description: input.description,
        clothingDescription: input.clothingDescription,
      },
    });
    if (error || !data?.updated) {
      const reason = typeof data?.error === 'string' ? data.error : '';
      if (reason === 'verified_email_required') throw new Error('Confirma tu correo electrónico antes de editar el caso.');
      if (reason === 'case_unavailable') throw new Error('Solo la persona Responsable puede editar una publicación disponible.');
      throw new Error('No se pudieron guardar los cambios. Comprueba que update-case esté desplegada e inténtalo otra vez.');
    }
  }

  publicImageUrl(path: string | null | undefined): string | null {
    if (!path) return null;
    if (/^https:\/\//i.test(path)) return path;
    return this.supabase.client.storage.from('case-public-images').getPublicUrl(path).data.publicUrl;
  }
}
