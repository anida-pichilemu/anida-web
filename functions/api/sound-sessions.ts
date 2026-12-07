import type { OnlineSoundSessionRecord } from '../../src/types/species';
import {
  ensureD1Ready,
  generateAlphanumericPin,
  jsonResponse,
  listSoundSessionsD1,
  type PagesContext,
} from '../_shared';

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:audio\/[a-zA-Z0-9+.-]+;base64,/, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function detectAudioFormat(
  bytes: Uint8Array,
  declaredMime?: string
): { ext: 'mp3' | 'wav'; contentType: 'audio/mpeg' | 'audio/wav' } {
  const isRiffWav =
    bytes.byteLength >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46;
  if (isRiffWav) {
    return { ext: 'wav', contentType: 'audio/wav' };
  }
  const isId3Mp3 =
    bytes.byteLength >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const isMpegFrame =
    bytes.byteLength >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  if (isId3Mp3 || isMpegFrame || String(declaredMime || '').toLowerCase().includes('mpeg')) {
    return { ext: 'mp3', contentType: 'audio/mpeg' };
  }
  return { ext: 'wav', contentType: 'audio/wav' };
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'D1 (DB) no configurado.' }, 500);
  }
  const sessions = await listSoundSessionsD1(env.DB);
  return jsonResponse({ ok: true, sessions });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'D1 (DB) no configurado.' }, 500);
  }
  if (!env.MEDIA_BUCKET) {
    return jsonResponse(
      { ok: false, message: 'Bucket R2 (MEDIA_BUCKET) no configurado para guardar grabaciones.' },
      503
    );
  }

  try {
    await ensureD1Ready(env.DB);
    const body = (await request.json()) as Partial<{
      title: string;
      locality: string;
      lat: number | null;
      lng: number | null;
      week: number;
      durationSec: number;
      authorLabel: string;
      audioBase64: string;
      audioMimeType: string;
      species: OnlineSoundSessionRecord['species'];
    }>;

    const rawBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    if (!rawBase64) {
      return jsonResponse({ ok: false, message: 'Falta el audio de la sesión.' }, 400);
    }

    const audioBytes = base64ToUint8Array(rawBase64);
    if (audioBytes.byteLength < 64) {
      return jsonResponse({ ok: false, message: 'Archivo de audio vacío o inválido.' }, 400);
    }

    const { ext, contentType } = detectAudioFormat(audioBytes, body.audioMimeType);
    const id = `SND-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(4)}`;
    await env.MEDIA_BUCKET.put(`sound-sessions/${id}.${ext}`, audioBytes, {
      httpMetadata: {
        contentType,
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });

    const locality =
      typeof body.locality === 'string' && body.locality.trim()
        ? body.locality.trim().slice(0, 80)
        : 'Corredor O’Higgins';
    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : `Salida en ${locality}`;
    const authorLabel =
      typeof body.authorLabel === 'string' && body.authorLabel.trim()
        ? body.authorLabel.trim().slice(0, 60)
        : 'Naturalista de campo';

    const sanitizedSpecies: OnlineSoundSessionRecord['species'] = Array.isArray(body.species)
      ? body.species.slice(0, 40).map((sp) => ({
          key: String(sp.key || '').slice(0, 120),
          commonName: String(sp.commonName || 'Ave detectada').slice(0, 100),
          scientificName: String(sp.scientificName || '').slice(0, 120),
          anidaSpeciesId: sp.anidaSpeciesId ? String(sp.anidaSpeciesId).slice(0, 40) : null,
          plateNumber: sp.plateNumber ? String(sp.plateNumber).slice(0, 16) : null,
          bestConfidence: Math.max(1, Math.min(99, Math.round(Number(sp.bestConfidence) || 50))),
          occurrencePct:
            typeof sp.occurrencePct === 'number'
              ? Math.max(0, Math.min(100, Math.round(sp.occurrencePct)))
              : null,
          colorHex: /^#[0-9A-Fa-f]{6}$/.test(String(sp.colorHex || ''))
            ? String(sp.colorHex)
            : '#c8a642',
          moments: Array.isArray(sp.moments)
            ? sp.moments.slice(0, 120).map((m, idx) => ({
                id: String(m.id || `m-${idx}`),
                timestampSec: Math.max(0, Number(m.timestampSec) || 0),
                timeLabel: String(m.timeLabel || '00:00').slice(0, 12),
                confidence: Math.max(1, Math.min(99, Math.round(Number(m.confidence) || 50))),
              }))
            : [],
        }))
      : [];

    const record: OnlineSoundSessionRecord = {
      id,
      title,
      locality,
      lat: typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : null,
      lng: typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : null,
      week: Math.max(1, Math.min(48, Math.round(Number(body.week) || 1))),
      durationSec: Math.max(0.5, Number(body.durationSec) || 3),
      recordedAt: new Date().toISOString(),
      authorLabel,
      audioUrl: `/api/sound-sessions/${id}/audio`,
      species: sanitizedSpecies,
    };

    await env.DB.prepare(
      `INSERT OR REPLACE INTO sound_sessions
       (id, title, locality, lat, lng, week, duration_sec, recorded_at, author_label, audio_url, species_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        record.id,
        record.title,
        record.locality,
        record.lat,
        record.lng,
        record.week,
        record.durationSec,
        record.recordedAt,
        record.authorLabel,
        record.audioUrl,
        JSON.stringify(record.species)
      )
      .run();

    return jsonResponse({ ok: true, session: record }, 201);
  } catch (err) {
    return jsonResponse(
      {
        ok: false,
        message: err instanceof Error ? err.message : 'No se pudo guardar la sesión online.',
      },
      500
    );
  }
}
