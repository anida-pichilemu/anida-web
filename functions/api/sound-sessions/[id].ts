import type { OnlineSoundSessionRecord } from '../../../src/types/species';
import { ensureD1Ready, jsonResponse, type PagesContext } from '../../_shared';

export async function onRequestGet(context: PagesContext<{ id: string }>): Promise<Response> {
  const { env, params } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'D1 (DB) no configurado.' }, 500);
  }
  await ensureD1Ready(env.DB);
  const id = String(params.id || '').trim();
  if (!/^SND-[A-Z0-9-]+$/i.test(id)) {
    return jsonResponse({ ok: false, message: 'Sesión grabada no encontrada.' }, 404);
  }

  const row = await env.DB.prepare(`SELECT * FROM sound_sessions WHERE id = ?`)
    .bind(id)
    .first<Record<string, unknown>>();
  if (!row) {
    return jsonResponse({ ok: false, message: 'Sesión grabada no encontrada.' }, 404);
  }

  let species: OnlineSoundSessionRecord['species'] = [];
  try {
    species = JSON.parse(String(row.species_json ?? '[]')) as OnlineSoundSessionRecord['species'];
  } catch {
    species = [];
  }

  const session: OnlineSoundSessionRecord = {
    id: String(row.id),
    title: String(row.title),
    locality: String(row.locality),
    lat: row.lat !== null && row.lat !== undefined ? Number(row.lat) : null,
    lng: row.lng !== null && row.lng !== undefined ? Number(row.lng) : null,
    week: Number(row.week ?? 1),
    durationSec: Number(row.duration_sec ?? 3),
    recordedAt: String(row.recorded_at),
    authorLabel: String(row.author_label ?? 'Naturalista de campo'),
    audioUrl: String(row.audio_url),
    species,
  };

  return jsonResponse({ ok: true, session });
}

export async function onRequestDelete(context: PagesContext<{ id: string }>): Promise<Response> {
  const { env, params } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'D1 (DB) no configurado.' }, 500);
  }
  await ensureD1Ready(env.DB);
  const id = String(params.id || '').trim();
  if (!/^SND-[A-Z0-9-]+$/i.test(id)) {
    return jsonResponse({ ok: false, message: 'Sesión no encontrada.' }, 404);
  }

  const existing = await env.DB.prepare(`SELECT id FROM sound_sessions WHERE id = ?`)
    .bind(id)
    .first<{ id: string }>();
  if (!existing) {
    return jsonResponse({ ok: false, message: 'Sesión no encontrada.' }, 404);
  }

  await env.DB.prepare(`DELETE FROM sound_sessions WHERE id = ?`).bind(id).run();
  if (env.MEDIA_BUCKET) {
    try {
      await Promise.all([
        env.MEDIA_BUCKET.delete(`sound-sessions/${id}.mp3`),
        env.MEDIA_BUCKET.delete(`sound-sessions/${id}.wav`),
      ]);
    } catch {
      // ignore missing R2 audio
    }
  }

  return jsonResponse({ ok: true, id });
}
