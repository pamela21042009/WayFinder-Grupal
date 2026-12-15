import { Image } from 'npm:imagescript@3.20.3';
import { json, methodAllowed, randomToken, serviceClient, userClient } from '../_shared/http.ts';
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

serve(async (request) => {
  if (request.method === 'OPTIONS') return json(request, {}, 204);
  if (!methodAllowed(request)) return json(request, { error: 'method_not_allowed' }, 405);
  let stage = 'authentication';
  try {
    const actor = userClient(request);
    const { data: auth, error: authError } = await actor.auth.getUser();
    if (authError || !auth.user) return json(request, { error: 'authentication_required' }, 401);
    const form = await request.formData();
    const action = form.get('action');
    const reportId = String(form.get('reportId') ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(reportId)) return json(request, { error: 'invalid_report' }, 400);
    const { data: report, error: reportError } = await actor.from('case_reports').select('id,case_id').eq('id', reportId).maybeSingle();
    if (reportError || !report) return json(request, { error: 'case_access_required' }, 403);
    const admin = serviceClient();

    if (action === 'upload') {
      const file = form.get('file');
      if (!(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024) return json(request, { error: 'invalid_file_size' }, 400);
      const content = new Uint8Array(await file.arrayBuffer());
      const isPng = content.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((byte, index) => content[index] === byte);
      const isJpeg = content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff;
      const isWebp = content.length >= 12 && String.fromCharCode(...content.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...content.subarray(8, 12)) === 'WEBP';
      if (!isPng && !isJpeg && !isWebp) return json(request, { error: 'unsupported_image_format' }, 400);
      stage = 'image_processing';
      const image = await Image.decode(content, { maxPixels: 10000000, threads: 1 });
      if (image.width < 1 || image.height < 1 || image.width > 6000 || image.height > 6000) {
        return json(request, { error: 'invalid_image_dimensions' }, 400);
      }
      // Decoding applies the image orientation. Re-encoding pixels as PNG removes source metadata.
      const processed = new Uint8Array(await image.encodePNG());
      if (processed.byteLength > 5 * 1024 * 1024) return json(request, { error: 'processed_file_too_large' }, 413);
      const path = `${report.case_id}/${report.id}/${randomToken()}.png`;
      stage = 'storage_upload';
      const { error: uploadError } = await admin.storage.from('report-attachments').upload(path, processed, {
        contentType: 'image/png', cacheControl: '60', upsert: false,
      });
      if (uploadError) return json(request, { error: 'upload_failed' }, 400);
      stage = 'attachment_metadata';
      const { data: attachment, error: metadataError } = await admin.from('report_attachments').insert({
        report_id: report.id, object_path: path, mime_type: 'image/png', byte_size: processed.byteLength, processing_status: 'clean',
      }).select('id').single();
      if (metadataError || !attachment) {
        await admin.storage.from('report-attachments').remove([path]);
        return json(request, { error: 'upload_failed' }, 400);
      }
      stage = 'audit_log';
      const { error: auditError } = await admin.from('case_audit_log').insert({
        case_id: report.case_id, actor_user_id: auth.user.id, action: 'report_attachment_uploaded',
        entity_type: 'report_attachment', entity_id: attachment.id, safe_change_summary: 'Adjunto de imagen procesado y guardado en privado',
      });
      if (auditError) {
        await admin.from('report_attachments').delete().eq('id', attachment.id);
        await admin.storage.from('report-attachments').remove([path]);
        return json(request, { error: 'audit_unavailable' }, 503);
      }
      return json(request, { attachmentId: attachment.id, mimeType: 'image/png', processingStatus: 'clean' });
    }

    if (action === 'view' || action === 'download') {
      stage = 'attachment_read';
      const attachmentId = String(form.get('attachmentId') ?? '');
      const { data: attachment, error: attachmentError } = await actor.from('report_attachments')
        .select('id,object_path').eq('id', attachmentId).eq('report_id', report.id).eq('processing_status', 'clean').maybeSingle();
      if (attachmentError || !attachment) return json(request, { error: 'attachment_unavailable' }, 404);
      const { error: auditError } = await admin.from('case_audit_log').insert({
        case_id: report.case_id, actor_user_id: auth.user.id, action: 'report_attachment_link_created',
        entity_type: 'report_attachment', entity_id: attachment.id, safe_change_summary: 'Se creó un enlace temporal para un adjunto privado',
      });
      if (auditError) return json(request, { error: 'audit_unavailable' }, 503);
      stage = 'signed_url';
      const { data: signed, error } = await admin.storage.from('report-attachments').createSignedUrl(
        attachment.object_path,
        300,
        action === 'download' ? { download: true } : { download: false },
      );
      if (error || !signed) return json(request, { error: 'attachment_unavailable' }, 404);
      return json(request, { signedUrl: signed.signedUrl, expiresInSeconds: 300 });
    }
    return json(request, { error: 'invalid_action' }, 400);
  } catch (error) {
    console.error('report-files operation failed', { stage, errorType: error instanceof Error ? error.name : 'unknown' });
    return json(request, { error: 'file_processing_failed' }, 400);
  }
});
