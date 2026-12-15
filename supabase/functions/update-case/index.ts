import { json, methodAllowed, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type UpdateCaseBody = {
  action?: 'get' | 'update';
  caseId?: string;
  personName?: string;
  ageYears?: number | null;
  country?: string;
  city?: string;
  disappearanceDate?: string;
  generalArea?: string;
  description?: string;
  clothingDescription?: string;
};

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value && value <= new Date().toISOString().slice(0, 10);
}

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  let stage = 'authentication';
  try {
    const actor = userClient(request);
    const { data: auth, error: authError } = await actor.auth.getUser();
    if (authError || !auth.user?.email || !auth.user.email_confirmed_at) return json(request, { error: 'verified_email_required' }, 401);

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 8_000) return json(request, { error: 'payload_too_large' }, 413);
    const input = JSON.parse(rawBody) as UpdateCaseBody;
    if (!input.caseId || !/^[0-9a-f-]{36}$/i.test(input.caseId) || !['get', 'update'].includes(input.action ?? '')) {
      return json(request, { error: 'invalid_request' }, 400);
    }

    const admin = serviceClient();
    stage = 'case_access_check';
    const { data: caseRow, error: caseError } = await admin.from('cases')
      .select('id,owner_user_id,internal_status').eq('id', input.caseId).maybeSingle();
    if (caseError) {
      console.error('update-case database operation failed', { stage, code: caseError.code });
      return json(request, { error: 'case_lookup_failed' }, 500);
    }
    if (!caseRow) return json(request, { error: 'case_not_found' }, 404);
    if (caseRow.owner_user_id !== auth.user.id) return json(request, { error: 'case_owner_required' }, 403);
    if (caseRow.internal_status === 'closed') return json(request, { error: 'case_closed' }, 409);

    stage = 'publication_read';
    const { data: publication, error: publicationError } = await admin.from('case_publications')
      .select('case_id,publication_status,public_name_or_alias,age_years,country,city_or_general_area,last_seen_date_approx,last_seen_area_general,public_description,clothing_description_public,public_image_paths,primary_image_path,is_minor_limited,published_at')
      .eq('case_id', input.caseId).maybeSingle();
    if (publicationError) {
      console.error('update-case database operation failed', { stage, code: publicationError.code });
      return json(request, { error: 'publication_lookup_failed' }, 500);
    }
    if (!publication) return json(request, { error: 'publication_not_found' }, 404);
    if (publication.publication_status !== 'published') return json(request, { error: 'publication_not_published' }, 409);

    if (input.action === 'get') {
      return json(request, {
        case: {
          ...publication,
          public_name_or_alias: publication.is_minor_limited ? 'Persona menor de edad' : publication.public_name_or_alias,
          age_years: publication.is_minor_limited ? null : publication.age_years,
          public_description: publication.is_minor_limited ? null : publication.public_description,
          clothing_description_public: publication.is_minor_limited ? null : publication.clothing_description_public,
          public_image_paths: publication.is_minor_limited ? [] : publication.public_image_paths,
          primary_image_path: publication.is_minor_limited ? null : publication.primary_image_path,
        },
      });
    }

    stage = 'validation';
    const personName = input.personName?.trim() ?? '';
    const country = input.country?.trim() ?? '';
    const city = input.city?.trim() ?? '';
    const generalArea = input.generalArea?.trim() ?? '';
    const disappearanceDate = input.disappearanceDate ?? '';
    const description = input.description?.trim() ?? '';
    const clothingDescription = input.clothingDescription?.trim() ?? '';
    const ageYears = input.ageYears ?? null;
    if (country.length < 2 || country.length > 80 || city.length < 2 || city.length > 100 ||
      generalArea.length < 2 || generalArea.length > 120 || !validDate(disappearanceDate) ||
      description.length > 500 || clothingDescription.length > 300 ||
      (!publication.is_minor_limited && (personName.length < 2 || personName.length > 100 ||
        (ageYears !== null && (!Number.isInteger(ageYears) || ageYears < 18 || ageYears > 120))))) {
      return json(request, { error: 'invalid_case' }, 400);
    }

    const changes: Record<string, unknown> = {
      country,
      city_or_general_area: city,
      last_seen_date_approx: disappearanceDate,
      last_seen_area_general: generalArea,
    };
    if (!publication.is_minor_limited) {
      changes.public_name_or_alias = personName;
      changes.age_years = ageYears;
      changes.public_description = description || null;
      changes.clothing_description_public = clothingDescription || null;
    }

    stage = 'publication_update';
    const { error: updateError } = await admin.from('case_publications').update(changes)
      .eq('case_id', input.caseId).eq('publication_status', 'published');
    if (updateError) {
      console.error('update-case database operation failed', { stage, code: updateError.code });
      return json(request, { error: 'case_update_failed' }, 400);
    }
    return json(request, { updated: true });
  } catch (error) {
    console.error('update-case request failed', { stage, errorType: error instanceof Error ? error.name : 'unknown' });
    return json(request, { error: 'request_failed' }, 400);
  }
});
