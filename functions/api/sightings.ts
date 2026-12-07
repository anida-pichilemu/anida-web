import {
  ensureD1Ready,
  generateAlphanumericPin,
  jsonResponse,
  listSightingsD1,
  setConfigJsonD1,
  type PagesContext,
  type SyncedSightingRecord,
} from '../_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'D1 (DB) no configurado.' }, 500);
  }
  const sightings = await listSightingsD1(env.DB);
  return jsonResponse({ ok: true, sightings });
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'D1 (DB) no configurado.' }, 500);
  }

  try {
    await ensureD1Ready(env.DB);
    const body = (await request.json()) as Partial<SyncedSightingRecord>;
    const lat = Number(body?.lat);
    const lng = Number(body?.lng);
    const locality = typeof body?.locality === 'string' ? body.locality.trim().slice(0, 80) : '';
    const commonName =
      typeof body?.commonName === 'string' ? body.commonName.trim().slice(0, 100) : '';
    if (!locality || !commonName || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return jsonResponse({ ok: false, message: 'Faltan datos de lugar o especie.' }, 400);
    }

    const nowIso = new Date().toISOString();
    const rawId = typeof body?.id === 'string' && body.id.trim() ? body.id.trim() : '';
    const id =
      rawId && /^[A-Z0-9-]{4,48}$/i.test(rawId)
        ? rawId
        : `AV-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(3)}`;

    const record: SyncedSightingRecord = {
      id,
      speciesId:
        typeof body?.speciesId === 'string' && body.speciesId.trim()
          ? body.speciesId.trim().slice(0, 40)
          : 'CAMPO',
      commonName,
      scientificName:
        typeof body?.scientificName === 'string' ? body.scientificName.trim().slice(0, 120) : '',
      plateNumber:
        typeof body?.plateNumber === 'string' && body.plateNumber.trim()
          ? body.plateNumber.trim().slice(0, 16)
          : '00',
      locality,
      lat,
      lng,
      observedAt:
        typeof body?.observedAt === 'string' && body.observedAt ? body.observedAt : nowIso,
      notes: typeof body?.notes === 'string' ? body.notes.trim().slice(0, 300) : '',
      source: body?.source === 'gps' ? 'gps' : 'manual',
      photoDataUrl:
        typeof body?.photoDataUrl === 'string' && body.photoDataUrl.startsWith('data:image/')
          ? body.photoDataUrl.slice(0, 1_500_000)
          : undefined,
      soundSessionId:
        typeof body?.soundSessionId === 'string' && body.soundSessionId.trim()
          ? body.soundSessionId.trim().slice(0, 64)
          : undefined,
      syncedAt: nowIso,
      explorerLabel: 'Explorador de Campo',
    };

    await env.DB.prepare(
      `INSERT OR REPLACE INTO sightings
       (id, species_id, common_name, scientific_name, plate_number, locality, lat, lng, observed_at, notes, source, photo_data_url, sound_session_id, synced_at, explorer_label)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        record.id,
        record.speciesId,
        record.commonName,
        record.scientificName,
        record.plateNumber,
        record.locality,
        record.lat,
        record.lng,
        record.observedAt,
        record.notes,
        record.source,
        record.photoDataUrl ?? null,
        record.soundSessionId ?? null,
        record.syncedAt,
        record.explorerLabel ?? 'Explorador de Campo'
      )
      .run();

    await setConfigJsonD1(env.DB, 'last_sync_timestamp', nowIso);

    return jsonResponse({ ok: true, sighting: record }, 201);
  } catch {
    return jsonResponse({ ok: false, message: 'No se pudo publicar el punto en el mapa.' }, 500);
  }
}
