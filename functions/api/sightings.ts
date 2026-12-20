import {
  clampNum,
  ensureD1Ready,
  generateAlphanumericPin,
  jsonResponse,
  listSightingsD1,
  sanitizeSoundSessionSpecies,
  saveSoundSessionD1,
  setConfigJsonD1,
  validateExternalHttpsAudioUrl,
  type OnlineSoundSessionRecord,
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
    const body = (await request.json()) as Record<string, unknown>;

    const isSoundSessionPayload =
      body?.kind === 'sound_session' ||
      body?.type === 'sound_session' ||
      (typeof body?.audioUrl === 'string' && !body?.speciesId);

    if (isSoundSessionPayload) {
      const audioCheck = validateExternalHttpsAudioUrl(body?.audioUrl);
      if (audioCheck.ok === false) {
        return jsonResponse({ ok: false, message: audioCheck.message }, 400);
      }

      const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 120) : '';
      const locality = typeof body?.locality === 'string' ? body.locality.trim().slice(0, 80) : '';
      const lat = Number(body?.lat);
      const lng = Number(body?.lng);
      if (
        !title ||
        !locality ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return jsonResponse(
          { ok: false, message: 'Indica título, localidad y coordenadas válidas para publicar la sesión.' },
          400
        );
      }

      const rawAlbumCode =
        typeof body?.albumCode === 'string'
          ? body.albumCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24)
          : '';
      const nowIso = new Date().toISOString();
      const recordedAt =
        typeof body?.recordedAt === 'string' && !Number.isNaN(Date.parse(body.recordedAt))
          ? body.recordedAt
          : nowIso;
      const rawId = typeof body?.id === 'string' && body.id.trim() ? body.id.trim() : '';
      const id =
        rawId && /^[A-Z0-9-]{4,48}$/i.test(rawId)
          ? rawId
          : `SND-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(3)}`;

      const session: OnlineSoundSessionRecord = {
        id,
        title,
        locality,
        lat: Math.round(lat * 1_000_000) / 1_000_000,
        lng: Math.round(lng * 1_000_000) / 1_000_000,
        week: clampNum(body?.week, 1, 52, 1),
        durationSec: clampNum(body?.durationSec, 1, 7200, 12),
        recordedAt,
        authorLabel: rawAlbumCode ? `Explorador (${rawAlbumCode})` : 'Explorador Comunitario',
        audioUrl: audioCheck.url,
        species: sanitizeSoundSessionSpecies(body?.species),
        albumCode: rawAlbumCode || undefined,
        isOfficial: false,
      };

      await saveSoundSessionD1(env.DB, session);
      await setConfigJsonD1(env.DB, 'last_sync_timestamp', nowIso);
      return jsonResponse({ ok: true, session }, 201);
    }

    const sightingBody = body as Partial<SyncedSightingRecord>;
    const lat = Number(sightingBody?.lat);
    const lng = Number(sightingBody?.lng);
    const locality =
      typeof sightingBody?.locality === 'string' ? sightingBody.locality.trim().slice(0, 80) : '';
    const commonName =
      typeof sightingBody?.commonName === 'string'
        ? sightingBody.commonName.trim().slice(0, 100)
        : '';
    if (!locality || !commonName || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return jsonResponse({ ok: false, message: 'Faltan datos de lugar o especie.' }, 400);
    }

    const nowIso = new Date().toISOString();
    const rawId = typeof sightingBody?.id === 'string' && sightingBody.id.trim() ? sightingBody.id.trim() : '';
    const id =
      rawId && /^[A-Z0-9-]{4,48}$/i.test(rawId)
        ? rawId
        : `AV-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(3)}`;

    const record: SyncedSightingRecord = {
      id,
      speciesId:
        typeof sightingBody?.speciesId === 'string' && sightingBody.speciesId.trim()
          ? sightingBody.speciesId.trim().slice(0, 40)
          : 'CAMPO',
      commonName,
      scientificName:
        typeof sightingBody?.scientificName === 'string'
          ? sightingBody.scientificName.trim().slice(0, 120)
          : '',
      plateNumber:
        typeof sightingBody?.plateNumber === 'string' && sightingBody.plateNumber.trim()
          ? sightingBody.plateNumber.trim().slice(0, 16)
          : '00',
      locality,
      lat,
      lng,
      observedAt:
        typeof sightingBody?.observedAt === 'string' && sightingBody.observedAt
          ? sightingBody.observedAt
          : nowIso,
      notes: typeof sightingBody?.notes === 'string' ? sightingBody.notes.trim().slice(0, 300) : '',
      source: sightingBody?.source === 'gps' ? 'gps' : 'manual',
      photoDataUrl:
        typeof sightingBody?.photoDataUrl === 'string' &&
        sightingBody.photoDataUrl.startsWith('data:image/')
          ? sightingBody.photoDataUrl.slice(0, 1_500_000)
          : undefined,
      soundSessionId:
        typeof sightingBody?.soundSessionId === 'string' && sightingBody.soundSessionId.trim()
          ? sightingBody.soundSessionId.trim().slice(0, 64)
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
