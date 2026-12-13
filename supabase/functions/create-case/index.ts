import { json, methodAllowed, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

type CaseInput = {
  personName?: string; ageYears?: number | null; country?: string; city?: string;
  disappearanceDate?: string; generalArea?: string; description?: string; isMinor?: boolean; publish?: boolean;
};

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
    const input = JSON.parse(rawBody) as CaseInput;
    stage = 'validation';
    const isMinor = input.isMinor === true;
    const title = isMinor ? 'Persona menor de edad' : input.personName?.trim() ?? '';
    const generalArea = input.generalArea?.trim() ?? '';
    const description = isMinor ? '' : input.description?.trim() ?? '';
    const country = input.country?.trim() ?? '';
    const city = input.city?.trim() ?? '';
    const disappearanceDate = input.disappearanceDate ?? '';
    const ageYears = isMinor ? null : input.ageYears ?? null;
    const publish = input.publish === true;
    if ((!isMinor && (title.length < 2 || title.length > 100)) || generalArea.length < 2 || generalArea.length > 120 ||
      country.length < 2 || country.length > 80 || city.length < 2 || city.length > 100 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(disappearanceDate) || disappearanceDate > new Date().toISOString().slice(0, 10) ||
      (ageYears !== null && (!Number.isInteger(ageYears) || ageYears < 18 || ageYears > 120)) || description.length > 500) {
      console.warn('create-case rejected invalid input');
      return json(request, { error: 'invalid_case' }, 400);
    }

    stage = 'case_insert';
    const admin = serviceClient();
    const { data: created, error: caseError } = await admin.from('cases').insert({
      owner_user_id: auth.user.id, subject_type: isMinor ? 'minor' : 'adult', internal_status: 'active',
    }).select('id').single();
    if (caseError || !created) {
      console.error('create-case database operation failed', { stage, code: caseError?.code ?? 'no_row' });
      return json(request, { error: 'case_creation_failed' }, 400);
    }

    stage = 'membership_upsert';
    const { error: memberError } = await admin.from('case_members').upsert({
      case_id: created.id, user_id: auth.user.id, case_role: 'owner', membership_status: 'active',
    }, { onConflict: 'case_id,user_id', ignoreDuplicates: true });
    if (memberError) {
      console.error('create-case database operation failed', { stage, code: memberError.code });
      const { error: rollbackError } = await admin.from('cases').delete().eq('id', created.id);
      if (rollbackError) console.error('create-case rollback failed', { stage, code: rollbackError.code });
      return json(request, { error: 'case_creation_failed' }, 400);
    }

    stage = 'publication_insert';
    const { error: publicationError } = await admin.from('case_publications').insert({
      case_id: created.id,
      publication_status: publish ? 'published' : 'draft',
      published_at: publish ? new Date().toISOString() : null,
      public_name_or_alias: title,
      age_years: ageYears,
      country,
      city_or_general_area: city,
      last_seen_date_approx: disappearanceDate,
      last_seen_area_general: generalArea,
      public_description: description || null,
      clothing_description_public: null,
      public_image_paths: [],
      primary_image_path: null,
      is_minor_limited: isMinor,
    });
    if (publicationError) {
      console.error('create-case database operation failed', { stage, code: publicationError.code });
      const { error: rollbackError } = await admin.from('cases').delete().eq('id', created.id);
      if (rollbackError) console.error('create-case rollback failed', { stage, code: rollbackError.code });
      return json(request, { error: 'case_creation_failed' }, 400);
    }

    return json(request, { caseId: created.id, publicationStatus: publish ? 'published' : 'draft' }, 201);
  } catch (error) {
    console.error('create-case request failed', { stage, errorType: error instanceof Error ? error.name : 'unknown' });
    return json(request, { error: 'request_failed' }, 400);
  }
});
