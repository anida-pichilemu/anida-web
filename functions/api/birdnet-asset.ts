import { jsonResponse, type PagesContext } from '../_shared';

const BIRDNET_ASSET_SOURCES: Record<
  string,
  { url: string; r2Key: string; contentType: string }
> = {
  labels: {
    url: 'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/labels.txt',
    r2Key: 'birdnet/labels.txt',
    contentType: 'text/plain; charset=utf-8',
  },
  meta: {
    url: 'https://huggingface.co/justinchuby/BirdNET-onnx/resolve/main/birdnet_data_model.onnx',
    r2Key: 'birdnet/birdnet_data_model.onnx',
    contentType: 'application/octet-stream',
  },
  audio: {
    url: 'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/BirdNET_v2.4_int8_arm_foldconv.onnx',
    r2Key: 'birdnet/BirdNET_v2.4_int8_arm_foldconv.onnx',
    contentType: 'application/octet-stream',
  },
};

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const fileKey = (url.searchParams.get('file') ?? '').trim().toLowerCase();
  const entry = BIRDNET_ASSET_SOURCES[fileKey];
  if (!entry) {
    return jsonResponse({ ok: false, message: 'Archivo BirdNET inválido.' }, 400);
  }

  if (env.MEDIA_BUCKET) {
    try {
      const r2Obj = await env.MEDIA_BUCKET.get(entry.r2Key);
      if (r2Obj && r2Obj.body) {
        return new Response(r2Obj.body, {
          status: 200,
          headers: {
            'Content-Type': r2Obj.httpMetadata?.contentType || entry.contentType,
            'Cache-Control': 'public, max-age=2592000',
          },
        });
      }
    } catch {
      // Fallback to upstream HuggingFace stream
    }
  }

  try {
    const upstream = await fetch(entry.url, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'AnidaBioacoustics/2.0',
      },
    });
    if (!upstream.ok || !upstream.body) {
      return jsonResponse(
        { ok: false, message: `Upstream BirdNET respondió HTTP ${upstream.status}` },
        502
      );
    }

    const headers = new Headers();
    headers.set('Content-Type', entry.contentType);
    headers.set('Cache-Control', 'public, max-age=2592000');
    const contentLen = upstream.headers.get('content-length');
    if (contentLen) {
      headers.set('Content-Length', contentLen);
    }

    return new Response(upstream.body, { status: 200, headers });
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        message:
          err instanceof Error ? err.message : 'No se pudo obtener el modelo BirdNET.',
      },
      502
    );
  }
}
