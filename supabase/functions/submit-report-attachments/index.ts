import { Image } from 'npm:imagescript@3.20.3';
import { json, methodAllowed, normalizeReportTrackingCode, randomToken, serviceClient, sha256 } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILES * MAX_FILE_BYTES + 64 * 1024;

function isSupportedImage(bytes: Uint8Array): boolean {
  const png = bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
    .every((byte, index) => bytes[index] === byte);
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return png || jpeg;
}

async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);

  let stage = 'request';
  const uploadedPaths: string[] = [];
  try {
    const declaredLength = Number(request.headers.get('content-length') ?? 0);
    if (declaredLength > MAX_REQUEST_BYTES) return json(request, { error: 'payload_too_large' }, 413);

    stage = 'form';
    const form = await request.formData();
    const rawToken = String(form.get('token') ?? '').trim();
    if (!rawToken || rawToken.length > 120) return json(request, { error: 'invalid_token' }, 400);
    const files = form.getAll('files').filter((value): value is File => value instanceof File && value.size > 0);
    if (!files.length || files.length > MAX_FILES) return json(request, { error: 'invalid_file_count' }, 400);
    if (files.some((file) => file.size > MAX_FILE_BYTES)) return json(request, { error: 'invalid_file_size' }, 413);
    if (files.reduce((sum, file) => sum + file.size, 0) > MAX_REQUEST_BYTES) return json(request, { error: 'payload_too_large' }, 413);

    stage = 'report_lookup';
    const admin = serviceClient();
    const tokenHash = await sha256(normalizeReportTrackingCode(rawToken));
    const { data: targets, error: targetError } = await admin.rpc('resolve_visitor_report_attachment', {
      p_token_hash: tokenHash,
    });
    if (targetError) {
      console.error('[submit-report-attachments] Secure report lookup failed:', targetError.code ?? 'database_error');
      return json(request, { error: 'report_lookup_failed' }, 503);
    }
    const report = (targets as Array<{ report_id: string; case_id: string }> | null)?.[0];
    if (!report) return json(request, { error: 'invalid_token' }, 404);

    stage = 'existing_attachments';
    const { data: existingRows, error: existingError } = await admin.from('report_attachments')
      .select('id,object_path').eq('report_id', report.report_id);
    if (existingError) return json(request, { error: 'upload_failed' }, 503);
    const existingPaths = new Set((existingRows ?? []).map((row) => row.object_path as string));

    stage = 'image_processing';
    const prepared = new Map<string, Uint8Array>();
    for (const file of files) {
      const sourceBytes = new Uint8Array(await file.arrayBuffer());
      if (!isSupportedImage(sourceBytes)) return json(request, { error: 'unsupported_image_format' }, 400);
      const image = await Image.decode(sourceBytes, { maxPixels: 10_000_000, threads: 1 });
      if (image.width < 1 || image.height < 1 || image.width > 6000 || image.height > 6000) {
        return json(request, { error: 'invalid_image' }, 400);
      }
      // Re-encoding strips source metadata such as EXIF/GPS before private storage.
      const cleanPng = new Uint8Array(await image.encodePNG());
      if (!cleanPng.length || cleanPng.byteLength > MAX_FILE_BYTES) return json(request, { error: 'processed_file_too_large' }, 413);
      const digest = await sha256Bytes(cleanPng);
      prepared.set(`${report.case_id}/${report.report_id}/${digest}.png`, cleanPng);
    }

    const newItems = [...prepared].filter(([path]) => !existingPaths.has(path));
    if ((existingRows?.length ?? 0) + newItems.length > MAX_FILES) {
      return json(request, { error: 'attachment_limit_exceeded' }, 400);
    }

    stage = 'storage_upload';
    for (const [path, bytes] of newItems) {
      const { error } = await admin.storage.from('report-attachments').upload(path, bytes, {
        contentType: 'image/png', cacheControl: '60', upsert: false,
      });
      if (error) {
        await admin.storage.from('report-attachments').remove(uploadedPaths);
        return json(request, { error: 'upload_failed' }, 503);
      }
      uploadedPaths.push(path);
    }

    if (newItems.length) {
      stage = 'attachment_metadata';
      const { data: attachments, error: metadataError } = await admin.from('report_attachments').insert(newItems.map(([path, bytes]) => ({
        report_id: report.report_id,
        object_path: path,
        mime_type: 'image/png',
        byte_size: bytes.byteLength,
        processing_status: 'clean',
      }))).select('id');
      if (metadataError || !attachments) {
        await admin.storage.from('report-attachments').remove(uploadedPaths);
        return json(request, { error: 'upload_failed' }, 503);
      }

      stage = 'audit_log';
      const { error: auditError } = await admin.from('case_audit_log').insert({
        case_id: report.case_id,
        action: 'report_attachment_uploaded',
        entity_type: 'case_report',
        entity_id: report.report_id,
        safe_change_summary: `${attachments.length} imagen(es) procesada(s) y guardada(s) en privado`,
      });
      if (auditError) {
        await admin.from('report_attachments').delete().in('id', attachments.map((attachment) => attachment.id));
        await admin.storage.from('report-attachments').remove(uploadedPaths);
        return json(request, { error: 'upload_failed' }, 503);
      }
    }

    return json(request, { received: true, attachmentCount: (existingRows?.length ?? 0) + newItems.length });
  } catch (error) {
    console.error('[submit-report-attachments] Upload failed:', { stage, errorType: error instanceof Error ? error.name : 'unknown' });
    const message = error instanceof Error ? error.message : '';
    const code = stage === 'image_processing' ? 'invalid_image'
      : message.includes('server_configuration_missing') ? 'server_configuration_missing'
      : 'upload_failed';
    if (uploadedPaths.length) {
      try { await serviceClient().storage.from('report-attachments').remove(uploadedPaths); } catch { /* Keep the original failure response. */ }
    }
    return json(request, { error: code }, 400);
  }
});
