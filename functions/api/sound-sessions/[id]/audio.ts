import { jsonResponse, type PagesContext } from '../../../_shared';

export async function onRequestGet(context: PagesContext<{ id: string }>): Promise<Response> {
  const { env, params } = context;
  const id = String(params.id || '').trim();
  if (!/^SND-[A-Z0-9-]+$/i.test(id)) {
    return jsonResponse({ ok: false, message: 'Audio no encontrado.' }, 404);
  }
  if (!env.MEDIA_BUCKET) {
    return jsonResponse({ ok: false, message: 'MEDIA_BUCKET no configurado.' }, 503);
  }

  let object = await env.MEDIA_BUCKET.get(`sound-sessions/${id}.mp3`);
  let fallbackContentType = 'audio/mpeg';
  if (!object || !object.body) {
    object = await env.MEDIA_BUCKET.get(`sound-sessions/${id}.wav`);
    fallbackContentType = 'audio/wav';
  }
  if (!object || !object.body) {
    return jsonResponse({ ok: false, message: 'Archivo de audio no disponible en R2.' }, 404);
  }

  return new Response(object.body, {
    status: 200,
    headers: {
      'Content-Type': object.httpMetadata?.contentType || fallbackContentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
