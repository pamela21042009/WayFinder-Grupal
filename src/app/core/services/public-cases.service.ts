import { Injectable, inject } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';

export interface PublicCaseInput {
  fullName: string;
  approximateAge: string;
  country: string;
  city: string;
  disappearanceDate: string;
  lastKnownArea: string;
  description: string;
  clothingDescription?: string;
}

export interface EditablePublicCase extends PublicCaseInput {
  id: string;
  isMinorCase: boolean;
  minorPublicInfoAuthorized: boolean;
  imagePaths: string[];
  photos: Array<{ path: string; url: string }>;
}

interface PublicCaseRow {
  case_id: string;
  internal_status: string;
  publication_status: string;
  public_name_or_alias: string | null;
  age_years: number | null;
  country: string;
  city_or_general_area: string;
  last_seen_date_approx: string | null;
  last_seen_area_general: string | null;
  public_description: string;
  clothing_description_public: string | null;
  public_image_paths: string[] | null;
  primary_image_path: string | null;
  is_minor_limited: boolean;
  published_at: string | null;
  publisher_display_name: string;
  publisher_username: string;
  publisher_avatar_public_path: string | null;
}

/** Raw publication fields still used by the private casework screens. */
export interface PublicCaseRecord {
  case_id: string;
  publication_status: string;
  public_name_or_alias: string | null;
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
  minor_public_info_authorized?: boolean;
  /** Temporary, access-controlled URLs for the case's public publication photos. */
  public_image_urls?: string[];
}

const PUBLIC_CASE_FEED_COLUMNS = 'case_id,internal_status,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,published_at,publisher_display_name,publisher_username,publisher_avatar_public_path';

@Injectable({ providedIn: 'root' })
export class PublicCasesService {
  private readonly supabase = inject(SupabaseService);
  private readonly signedPhotoCache = new Map<string, { url: string; expiresAt: number }>();
  private readonly signedPhotoLifetimeMs = 55 * 60 * 1000;

  /** Compatibility methods for the private casework area, which needs draft cases too. */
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

    const selectPublications = (includeMinorAuthorization: boolean) => client.from('case_publications')
      .select((includeMinorAuthorization
        ? 'case_id,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,minor_public_info_authorized,published_at'
        : 'case_id,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,published_at') as any)
      .in('case_id', caseIds);
    const [{ data: cases, error: casesError }, initialPublicationResult] = await Promise.all([
      client.from('cases').select('id,internal_status').in('id', caseIds),
      selectPublications(true),
    ]);
    let publicationResult = initialPublicationResult;
    const missingAuthorizationColumn = publicationResult.error && (
      publicationResult.error.code === '42703'
      || publicationResult.error.code === 'PGRST204'
      || /minor_public_info_authorized|schema cache/i.test(publicationResult.error.message)
    );
    if (missingAuthorizationColumn) publicationResult = await selectPublications(false);
    const publications = (publicationResult.data ?? []) as unknown as ManagedCaseRecord[];
    const publicationError = publicationResult.error;
    if (casesError || publicationError) throw new Error('No se pudieron cargar los datos de tus expedientes.');

    const caseStatus = new Map((cases ?? []).map((row) => [row.id as string, row.internal_status as string]));
    const rows = (publications ?? []).flatMap((row) => {
      const internalStatus = caseStatus.get(row.case_id as string);
      if (!internalStatus) return [];
      return [{ ...row, internal_status: internalStatus, publisher_display_name: null, publisher_username: null, publisher_avatar_public_path: null } as ManagedCaseRecord];
    });
    // case-public-images is a private bucket. Sign only the publication paths
    // returned to an active case member; getPublicUrl() cannot display these files.
    const paths = [...new Set(rows.flatMap((row) => {
      if (row.is_minor_limited && row.minor_public_info_authorized !== true) return [];
      const images = row.public_image_paths ?? [];
      return row.primary_image_path
        ? [row.primary_image_path, ...images.filter((path) => path !== row.primary_image_path)]
        : images;
    }))];
    let signedUrls = new Map<string, string>();
    try {
      signedUrls = await this.getSignedPhotoUrls(paths);
    } catch (error) {
      // Keep the expediente cards usable even if Storage is temporarily unavailable.
      console.warn('No se pudieron cargar las fotos de Mis expedientes.', error);
    }
    return rows.map((row) => {
      if (row.is_minor_limited && row.minor_public_info_authorized !== true) return { ...row, public_image_urls: [] };
      const images = row.public_image_paths ?? [];
      const ordered = row.primary_image_path
        ? [row.primary_image_path, ...images.filter((path) => path !== row.primary_image_path)]
        : images;
      return { ...row, public_image_urls: ordered.flatMap((path) => {
        const url = signedUrls.get(path);
        return url ? [url] : [];
      }) };
    });
  }

  async getPublished(caseId: string): Promise<PublicCaseRecord | null> {
    const { data, error } = await this.supabase.client
      .from('case_public_feed')
      .select('case_id,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,published_at,publisher_display_name,publisher_username,publisher_avatar_public_path')
      .eq('case_id', caseId)
      .eq('publication_status', 'published')
      .maybeSingle();
    if (error) throw new Error('No se pudo cargar este caso público.');
    return data as unknown as PublicCaseRecord | null;
  }

  publicImageUrl(path: string | null | undefined): string | null {
    if (!path) return null;
    if (/^https:\/\//i.test(path)) return path;
    return this.supabase.client.storage.from('case-public-images').getPublicUrl(path).data.publicUrl;
  }

  async listPublished(limit = 12, offset = 0): Promise<PublicCaseRow[]> {
    const query = this.supabase.client
      .from('case_public_feed')
      .select(PUBLIC_CASE_FEED_COLUMNS)
      .order('published_at', { ascending: false })
      .range(Math.max(0, offset), Math.max(0, offset) + Math.max(1, limit) - 1);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as PublicCaseRow[];
  }

  async searchPublished(query: string, limit = 30): Promise<PublicCaseRow[]> {
    const term = query.trim().replace(/[(),%*"\\]/g, ' ').replace(/\s+/g, ' ').slice(0, 80);
    if (term.length < 2) return this.listPublished(limit);
    const pattern = `%${term}%`;
    const columns = [
      'public_name_or_alias', 'city_or_general_area', 'country', 'public_description',
      'publisher_display_name', 'publisher_username',
    ];
    const filters = columns.map((column) => `${column}.ilike.${pattern}`).join(',');
    const { data, error } = await this.supabase.client.from('case_public_feed')
      .select(PUBLIC_CASE_FEED_COLUMNS)
      .or(filters)
      .order('published_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as PublicCaseRow[];
  }

  async listPublishedFollowing(
    usernames: string[],
    followedCaseIds: string[],
    limit = 12,
    offset = 0,
  ): Promise<{ rows: PublicCaseRow[]; hasMore: boolean }> {
    const normalizedUsernames = [...new Set(usernames.map((value) => value.trim().replace(/^@/, '').toLowerCase()).filter(Boolean))];
    const caseIds = [...new Set(followedCaseIds.filter(Boolean))];
    if (!normalizedUsernames.length && !caseIds.length) return { rows: [], hasMore: false };

    // Fetch enough from both relationship types to merge them in global publish-date order.
    // The first `offset + limit + 1` results from either source are sufficient to determine
    // the corresponding page of their union without downloading the entire public feed.
    const candidateCount = Math.max(1, offset + limit + 1);
    const candidateRange = { from: 0, to: candidateCount - 1 };
    const requests = await Promise.all([
      normalizedUsernames.length
        ? this.supabase.client.from('case_public_feed').select(PUBLIC_CASE_FEED_COLUMNS)
          .in('publisher_username', normalizedUsernames).order('published_at', { ascending: false })
          .range(candidateRange.from, candidateRange.to)
        : Promise.resolve({ data: [], error: null }),
      caseIds.length
        ? this.supabase.client.from('case_public_feed').select(PUBLIC_CASE_FEED_COLUMNS)
          .in('case_id', caseIds).order('published_at', { ascending: false })
          .range(candidateRange.from, candidateRange.to)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const error = requests.find((result) => result.error)?.error;
    if (error) throw error;

    const uniqueRows = new Map<string, PublicCaseRow>();
    for (const result of requests) {
      for (const row of (result.data ?? []) as PublicCaseRow[]) uniqueRows.set(row.case_id, row);
    }
    const ordered = [...uniqueRows.values()].sort((left, right) =>
      new Date(right.published_at ?? 0).getTime() - new Date(left.published_at ?? 0).getTime(),
    );
    return {
      rows: ordered.slice(offset, offset + limit),
      hasMore: ordered.length > offset + limit,
    };
  }

  async getPublishedCase(caseId: string) {
    const { data, error } = await this.supabase.client
      .from('case_public_feed')
      .select(PUBLIC_CASE_FEED_COLUMNS)
      .eq('case_id', caseId)
      .maybeSingle();
    if (error) throw error;
    return data ? this.toPublicCase(data as PublicCaseRow) : null;
  }

  async listPublishedByUsername(username: string) {
    const { data, error } = await this.supabase.client
      .from('case_public_feed')
      .select(PUBLIC_CASE_FEED_COLUMNS)
      .eq('publisher_username', username.trim().replace(/^@/, '').toLowerCase())
      .order('published_at', { ascending: false });
    if (error) throw error;
    return this.toPublicCases((data ?? []) as PublicCaseRow[], 'cover');
  }

  async listPublishedByIds(caseIds: string[]) {
    if (!caseIds.length) return [];
    const { data, error } = await this.supabase.client.from('case_public_feed')
      .select(PUBLIC_CASE_FEED_COLUMNS)
      .in('case_id', caseIds).order('published_at', { ascending: false });
    if (error) throw error;
    return this.toPublicCases((data ?? []) as PublicCaseRow[], 'cover');
  }

  async getPublishedCaseNames(caseIds: string[]): Promise<Map<string, string>> {
    if (!caseIds.length) return new Map();
    const { data, error } = await this.supabase.client.from('case_public_feed')
      .select('case_id,public_name_or_alias')
      .in('case_id', caseIds);
    if (error) throw error;
    return new Map((data ?? []).map((row) => [row.case_id, row.public_name_or_alias ?? 'Persona menor de edad']));
  }

  async toPublicCase(row: PublicCaseRow) {
    return (await this.toPublicCases([row], 'all'))[0];
  }

  async toPublicCases(rows: PublicCaseRow[], photoMode: 'cover' | 'all' = 'all') {
    if (!rows.length) return [];
    const pathsByCase = rows.map((row) => {
      const paths = [...(row.public_image_paths ?? [])];
      if (row.primary_image_path) paths.sort((left, right) => Number(right === row.primary_image_path) - Number(left === row.primary_image_path));
      return photoMode === 'cover' ? paths.slice(0, 1) : paths;
    });
    const allPaths = [...new Set(pathsByCase.flat())];
    let signedUrls = new Map<string, string>();
    try {
      signedUrls = await this.getSignedPhotoUrls(allPaths);
    } catch (error) {
      console.warn('No se pudieron obtener los enlaces temporales de las fotos públicas.', error);
    }

    return rows.map((row, index) => {
      const initials = row.publisher_display_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase();
      return {
        id: row.case_id,
        personName: row.public_name_or_alias ?? 'Persona menor de edad',
        age: row.age_years ?? 0,
        status: this.publicStatus(row.internal_status),
        isMinorLimited: row.is_minor_limited,
        country: row.country,
        city: row.city_or_general_area,
        area: row.last_seen_area_general ?? 'Ubicación general',
        disappearanceDate: row.last_seen_date_approx ?? '',
        reported: row.last_seen_date_approx ? this.formatDate(row.last_seen_date_approx) : 'Fecha no publicada',
        lastSeenDescription: row.public_description,
        // For adult cases the clothing section reuses the public description. Keep the
        // database's separately restricted value for limited cases, especially minors.
        clothingDescription: row.is_minor_limited
          ? row.clothing_description_public ?? ''
          : row.public_description ?? '',
        publisher: row.publisher_display_name,
        publisherUsername: row.publisher_username,
        publisherInitials: initials,
        isSample: false,
        publisherAvatar: row.publisher_avatar_public_path
          ? this.supabase.client.storage.from('profile-avatars').getPublicUrl(row.publisher_avatar_public_path).data.publicUrl
          : '',
        published: row.published_at ? this.relativeTime(row.published_at) : '',
        publishedAt: row.published_at ?? '',
        photos: pathsByCase[index].flatMap((path) => {
          const url = signedUrls.get(path);
          return url ? [url] : [];
        }),
        likes: 0,
        comments: 0,
      };
    });
  }

  async getMyCaseForEdit(caseId: string): Promise<EditablePublicCase | null> {
    const session = await this.requireSession();
    const { data: ownedCase, error: caseError } = await this.supabase.client
      .from('cases')
      .select('id,owner_user_id,subject_type')
      .eq('id', caseId)
      .eq('owner_user_id', session.user.id)
      .maybeSingle();
    if (caseError) throw caseError;
    if (!ownedCase) return null;

    const selectPublication = (includeMinorAuthorization: boolean) => this.supabase.client
      .from('case_publications')
      .select(includeMinorAuthorization
        ? 'public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,minor_public_info_authorized'
        : 'public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited')
      .eq('case_id', caseId)
      .single();
    let publicationResult = await selectPublication(true);
    const missingAuthorizationColumn = publicationResult.error && (
      publicationResult.error.code === '42703'
      || publicationResult.error.code === 'PGRST204'
      || /minor_public_info_authorized|schema cache/i.test(publicationResult.error.message)
    );
    if (missingAuthorizationColumn) publicationResult = await selectPublication(false);
    const error = publicationResult.error;
    if (error) throw error;
    const data = publicationResult.data as unknown as Record<string, unknown>;

    const paths = [...((data['public_image_paths'] as string[] | null) ?? [])];
    const primaryImagePath = data['primary_image_path'] as string | null;
    if (primaryImagePath) paths.sort((left, right) => Number(right === primaryImagePath) - Number(left === primaryImagePath));
    let signedUrls = new Map<string, string>();
    try {
      signedUrls = await this.getSignedPhotoUrls(paths);
    } catch (photoError) {
      // A missing/expired image URL must not prevent the owner from editing the case fields.
      console.warn('No se pudo generar la vista previa de las fotos al editar el caso.', photoError);
    }
    const photos = paths.map((path) => ({ path, url: signedUrls.get(path) ?? '' }));
    return {
      id: caseId,
      fullName: (data['public_name_or_alias'] as string | null) ?? '',
      approximateAge: data['age_years'] == null ? '' : String(data['age_years']),
      country: data['country'] as string,
      city: data['city_or_general_area'] as string,
      disappearanceDate: (data['last_seen_date_approx'] as string | null) ?? '',
      lastKnownArea: (data['last_seen_area_general'] as string | null) ?? '',
      description: data['public_description'] as string,
      clothingDescription: ownedCase.subject_type === 'minor'
        ? (data['clothing_description_public'] as string | null) ?? ''
        : (data['public_description'] as string | null) ?? '',
      isMinorCase: ownedCase.subject_type === 'minor',
      minorPublicInfoAuthorized: 'minor_public_info_authorized' in data
        ? Boolean(data['minor_public_info_authorized'])
        : false,
      imagePaths: paths,
      photos,
    };
  }

  async createDraft(input: PublicCaseInput): Promise<string> {
    const age = input.approximateAge.trim() ? Number(input.approximateAge) : null;
    const { data, error } = await this.supabase.client.rpc('create_case_draft', {
      p_age_years: age,
      p_public_name_or_alias: input.fullName.trim() || null,
      p_country: input.country.trim(),
      p_city_or_general_area: input.city.trim(),
      p_last_seen_date_approx: input.disappearanceDate,
      p_last_seen_area_general: input.lastKnownArea.trim() || null,
      p_public_description: input.description.trim(),
      p_clothing_description_public: input.clothingDescription?.trim() || null,
    });
    if (error) throw error;
    if (typeof data !== 'string') throw new Error('Supabase no devolvió el identificador del caso.');
    return data;
  }

  async uploadCasePhotos(caseId: string, files: File[]): Promise<string[]> {
    if (!files.length) return [];
    const session = await this.requireSession();
    const storage = this.supabase.client.storage.from('case-public-images');
    const uploaded: string[] = [];
    try {
      for (const file of files) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
          throw new Error('Cada foto debe ser JPG, PNG o WebP y pesar 5 MB o menos.');
        }
        const safeImage = await this.prepareImage(file);
        const path = `${session.user.id}/${caseId}/${this.newObjectId()}.webp`;
        const { error } = await storage.upload(path, safeImage, {
          contentType: 'image/webp', cacheControl: '3600', upsert: false,
        });
        if (error) throw error;
        uploaded.push(path);
      }
      return uploaded;
    } catch (error) {
      if (uploaded.length) await storage.remove(uploaded).catch(() => undefined);
      throw error;
    }
  }

  async uploadCaseUpdatePhotos(caseId: string, files: File[]): Promise<string[]> {
    if (!files.length) return [];
    const session = await this.requireSession();
    const storage = this.supabase.client.storage.from('case-public-images');
    const uploaded: string[] = [];
    try {
      for (const file of files) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
          throw new Error('Cada foto debe ser JPG, PNG o WebP y pesar 5 MB o menos.');
        }
        // Re-encode before upload to remove embedded EXIF/GPS metadata.
        const safeImage = await this.prepareImage(file);
        const path = `${session.user.id}/${caseId}/${this.newObjectId()}.webp`;
        const { error } = await storage.upload(path, safeImage, {
          contentType: 'image/webp', cacheControl: '3600', upsert: false,
        });
        if (error) throw error;
        uploaded.push(path);
      }
      return uploaded;
    } catch (error) {
      if (uploaded.length) await storage.remove(uploaded).catch(() => undefined);
      throw error;
    }
  }

  async setCaseImages(caseId: string, imagePaths: string[], primaryPath: string | null): Promise<void> {
    const { error } = await this.supabase.client.rpc('set_case_publication_images', {
      p_case_id: caseId, p_image_paths: imagePaths, p_primary_image_path: primaryPath,
    });
    if (error) {
      if (imagePaths.length) await this.supabase.client.storage.from('case-public-images').remove(imagePaths).catch(() => undefined);
      throw error;
    }
  }

  async setMinorPublicInfoAuthorization(caseId: string, authorized: boolean): Promise<void> {
    const { error } = await this.supabase.client.rpc('set_minor_public_info_authorization', {
      p_case_id: caseId,
      p_authorized: authorized,
    });
    if (error) throw error;
  }

  async publishCase(caseId: string): Promise<void> {
    const { error } = await this.supabase.client.rpc('publish_case', { p_case_id: caseId });
    if (error) throw error;
  }

  async updateCase(input: PublicCaseInput, caseId: string, imagePaths: string[], primaryPath: string | null): Promise<void> {
    const age = input.approximateAge.trim() ? Number(input.approximateAge) : null;
    const { error } = await this.supabase.client.rpc('update_case_publication', {
      p_case_id: caseId,
      p_age_years: age,
      p_public_name_or_alias: input.fullName.trim() || null,
      p_country: input.country.trim(),
      p_city_or_general_area: input.city.trim(),
      p_last_seen_date_approx: input.disappearanceDate || null,
      p_last_seen_area_general: input.lastKnownArea.trim() || null,
      p_public_description: input.description.trim(),
      p_clothing_description_public: input.clothingDescription?.trim() || null,
      p_image_paths: imagePaths,
      p_primary_image_path: primaryPath,
    });
    if (error) throw error;
  }

  async removeCasePhotos(paths: string[]): Promise<void> {
    if (!paths.length) return;
    const { error } = await this.supabase.client.storage.from('case-public-images').remove(paths);
    if (error) console.warn('No se pudieron eliminar algunas fotos reemplazadas.', error);
  }

  async getSignedPublicImageUrls(paths: string[]): Promise<Map<string, string>> {
    return this.getSignedPhotoUrls(paths);
  }

  private async getSignedPhotoUrls(paths: string[]): Promise<Map<string, string>> {
    const now = Date.now();
    const urls = new Map<string, string>();
    const missing = [...new Set(paths)].filter((path) => {
      const cached = this.signedPhotoCache.get(path);
      if (cached && cached.expiresAt > now) {
        urls.set(path, cached.url);
        return false;
      }
      if (cached) this.signedPhotoCache.delete(path);
      return true;
    });
    if (!missing.length) return urls;

    const { data, error } = await this.supabase.client.storage
      .from('case-public-images').createSignedUrls(missing, 60 * 60);
    if (error) throw error;
    for (const result of data ?? []) {
      if (!result.path || !result.signedUrl || result.error) continue;
      urls.set(result.path, result.signedUrl);
      this.signedPhotoCache.set(result.path, {
        url: result.signedUrl,
        expiresAt: now + this.signedPhotoLifetimeMs,
      });
    }
    return urls;
  }

  private async requireSession(): Promise<Session> {
    const { data, error } = await this.supabase.client.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error('Inicia sesión para administrar un caso.');
    return data.session;
  }

  private async prepareImage(file: File): Promise<Blob> {
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo preparar una de las fotos.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
      if (!blob) throw new Error('No se pudo preparar una de las fotos.');
      return blob;
    } finally {
      bitmap?.close();
    }
  }

  private publicStatus(status: string): string {
    if (status === 'located') return 'Persona localizada';
    if (status === 'paused') return 'Búsqueda pausada';
    return 'Búsqueda activa';
  }

  private formatDate(value: string): string {
    const date = new Date(`${value.slice(0, 10)}T12:00:00`);
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
  }

  private relativeTime(value: string): string {
    const elapsedSeconds = (Date.now() - new Date(value).getTime()) / 1000;
    const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
      ['year', 31_536_000], ['month', 2_592_000], ['day', 86_400],
      ['hour', 3_600], ['minute', 60],
    ];
    const formatter = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
    for (const [unit, seconds] of units) {
      if (Math.abs(elapsedSeconds) >= seconds) return formatter.format(-Math.round(elapsedSeconds / seconds), unit);
    }
    return 'Ahora';
  }

  private newObjectId(): string {
    return globalThis.crypto?.randomUUID?.()
      ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}
