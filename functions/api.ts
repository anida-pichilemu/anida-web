import { INITIAL_SPECIES } from '../src/data/initialSpecies';
import type {
  AdminPieceRecord,
  CollectorRecord,
  ExpeditionRulesConfig,
  LotCategory,
  LotDefinition,
  NfcWorkshopSecurityConfig,
  OnlineSoundSessionRecord,
  SoundSessionSpeciesEntry,
  SpeciesCardData,
  SvgLayoutConfig,
  WorkshopContactConfig,
} from '../src/types/species';
import { analyzeSvgLayout } from '../src/utils/svgLayoutAnalyzer';
import {
  BASE_CATALOG_SPECIES,
  buildFullMetricsD1,
  buildSightingsSummaryD1,
  clampNum,
  CORRIDOR_LOCALITIES,
  DEFAULT_CONTACT,
  DEFAULT_EXPEDITION_RULES,
  DEFAULT_NFC_SECURITY,
  ensureCollectorExpeditionMapD1,
  ensureD1Ready,
  evaluateExpeditionMedal,
  formatExpeditionTimeLabel,
  generateAlbumCode,
  generateAlphanumericPin,
  generateExpeditionMap,
  getConfigJsonD1,
  getEffectiveCatalogD1,
  getR2PublicBaseUrl,
  isValidAdminRequest,
  jsonResponse,
  listFieldCodesD1,
  listLotsD1,
  listSoundSessionsD1,
  LOT_CATEGORY_LABELS,
  mapDbRowToCollector,
  mapDbRowToPiece,
  normalizePlateNumber,
  sanitizeExpeditionRules,
  sanitizeSoundSessionSpecies,
  sanitizeSvgLayout,
  saveSoundSessionD1,
  setConfigJsonD1,
  validateAdminSoundAudioUrl,
  type PagesContext,
  type SpeciesOverride,
} from './_shared';

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/^data:[^;]+;base64,/, '');
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function getSafeFileBasename(raw: string): string {
  const parts = raw.split(/[/\\]/);
  return (parts[parts.length - 1] ?? '').trim();
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse(
      { ok: false, message: 'Base de datos D1 (binding DB) no configurada en Cloudflare Pages.' },
      500
    );
  }

  const url = new URL(request.url);
  const action = url.searchParams.get('action') ?? '';

  if (action === 'catalog') {
    const species = await getEffectiveCatalogD1(env.DB);
    return jsonResponse({ ok: true, species });
  }

  if (action === 'album') {
    const catalog = await getEffectiveCatalogD1(env.DB);
    const includeAll =
      url.searchParams.get('all') === '1' || url.searchParams.get('all') === 'true';
    const itemsList = includeAll
      ? catalog
      : catalog.filter((sp) => !INITIAL_SPECIES.some((init) => init.id === sp.id));
    const offsetRaw = Number.parseInt(url.searchParams.get('offset') ?? '0', 10);
    const limitRaw = Number.parseInt(url.searchParams.get('limit') ?? '7', 10);
    const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : 0;
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 && limitRaw <= 50 ? limitRaw : 7;
    const items = itemsList.slice(offset, offset + limit);
    return jsonResponse({
      items,
      offset,
      limit,
      totalArchive: itemsList.length,
      hasMore: offset + items.length < itemsList.length,
    });
  }

  if (action === 'contact-config') {
    const contact = await getConfigJsonD1<WorkshopContactConfig>(
      env.DB,
      'workshop_contact',
      DEFAULT_CONTACT
    );
    return jsonResponse({ ok: true, contact });
  }

  if (action === 'expedition-rules') {
    const rawRules = await getConfigJsonD1<ExpeditionRulesConfig>(
      env.DB,
      'expedition_rules',
      DEFAULT_EXPEDITION_RULES
    );
    return jsonResponse({ ok: true, expeditionRules: sanitizeExpeditionRules(rawRules) });
  }

  if (action === 'inspect-token') {
    await ensureD1Ready(env.DB);
    const rawToken = (url.searchParams.get('token') ?? '').trim().toUpperCase();
    if (!rawToken) {
      return jsonResponse({ ok: false, message: 'Token vacío.' }, 400);
    }
    const row = await env.DB.prepare(`SELECT * FROM field_codes WHERE code = ?`)
      .bind(rawToken)
      .first<Record<string, unknown>>();
    if (!row) {
      return jsonResponse({ ok: false, message: `Pieza "${rawToken}" no encontrada.` }, 404);
    }
    const entry = mapDbRowToPiece(row);
    const catalog = await getEffectiveCatalogD1(env.DB);
    const matched = catalog.filter((sp) => entry.plates.includes(sp.plateNumber));
    const isSinglePiece = entry.plates.length === 1;
    const isClaimed = entry.status === 'Validado' && Boolean(entry.albumCode) && isSinglePiece;
    return jsonResponse({
      ok: true,
      code: entry.code,
      status: entry.status,
      lotCategory: entry.lotCategory,
      lotName: entry.lotName,
      isClaimed,
      ownerAlbumCode: entry.albumCode || undefined,
      validatedAt: entry.validatedAt,
      species: matched[0] ?? null,
      totalPlatesInPiece: matched.length,
    });
  }

  if (action === 'media') {
    const rawFile = url.searchParams.get('file') ?? '';
    const safeName = getSafeFileBasename(decodeURIComponent(rawFile));
    if (!safeName) {
      return jsonResponse({ error: 'Archivo no especificado.' }, 400);
    }
    if (env.MEDIA_BUCKET) {
      const obj = await env.MEDIA_BUCKET.get(safeName);
      if (obj) {
        const mimeType =
          obj.httpMetadata?.contentType ||
          (safeName.toLowerCase().endsWith('.svg')
            ? 'image/svg+xml'
            : safeName.toLowerCase().endsWith('.mp3')
              ? 'audio/mpeg'
              : 'application/octet-stream');
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': mimeType,
            'Cache-Control': 'no-cache',
          },
        });
      }
    }
    const r2Url = `${getR2PublicBaseUrl(env)}/${encodeURIComponent(safeName)}`;
    return Response.redirect(r2Url, 302);
  }

  if (action === 'admin-catalog') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const species = await getEffectiveCatalogD1(env.DB);
    return jsonResponse({ ok: true, species });
  }

  if (action === 'admin-summary') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const [catalog, codes, lots, contact, nfcSecurity, rawExpeditionRules, soundSessions] =
      await Promise.all([
        getEffectiveCatalogD1(env.DB),
        listFieldCodesD1(env.DB),
        listLotsD1(env.DB),
        getConfigJsonD1<WorkshopContactConfig>(env.DB, 'workshop_contact', DEFAULT_CONTACT),
        getConfigJsonD1<NfcWorkshopSecurityConfig>(env.DB, 'nfc_security', DEFAULT_NFC_SECURITY),
        getConfigJsonD1<ExpeditionRulesConfig>(env.DB, 'expedition_rules', DEFAULT_EXPEDITION_RULES),
        listSoundSessionsD1(env.DB),
      ]);
    return jsonResponse({
      totalInitialPlates: 6,
      totalArchivePlates: Math.max(0, catalog.length - 6),
      codes,
      lots,
      contact,
      nfcSecurity,
      expeditionRules: sanitizeExpeditionRules(rawExpeditionRules),
      soundSessions,
      corridorLocalities: CORRIDOR_LOCALITIES,
    });
  }

  if (action === 'admin-metrics') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    return jsonResponse({ ok: true, ...(await buildFullMetricsD1(env.DB)) });
  }

  if (action === 'admin-sightings') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    return jsonResponse({ ok: true, ...(await buildSightingsSummaryD1(env.DB)) });
  }

  if (action === 'admin-analyze-svg') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const rawUrl = (url.searchParams.get('url') ?? '').trim();
    if (!rawUrl) {
      return jsonResponse({ ok: false, message: 'Falta la URL de la lámina SVG.' }, 400);
    }

    if (rawUrl.startsWith('data:image/svg+xml')) {
      try {
        const commaIdx = rawUrl.indexOf(',');
        const meta = rawUrl.slice(0, commaIdx);
        const payload = rawUrl.slice(commaIdx + 1);
        const svgText = meta.includes(';base64')
          ? new TextDecoder().decode(base64ToUint8Array(payload))
          : decodeURIComponent(payload);
        const analysis = analyzeSvgLayout(svgText);
        return jsonResponse({ ok: true, ...analysis, svgText });
      } catch {
        return jsonResponse({ ok: false, message: 'Data URL SVG inválido.' }, 400);
      }
    }

    if (rawUrl.startsWith('/api?action=media&file=') && env.MEDIA_BUCKET) {
      const fileKey = getSafeFileBasename(decodeURIComponent(rawUrl.split('file=')[1] ?? ''));
      const obj = await env.MEDIA_BUCKET.get(fileKey);
      if (!obj) {
        return jsonResponse({ ok: false, message: 'Archivo SVG no encontrado en R2.' }, 404);
      }
      const svgText = await obj.text();
      const analysis = analyzeSvgLayout(svgText);
      return jsonResponse({ ok: true, ...analysis, svgText });
    }

    try {
      const targetUrl = rawUrl.startsWith('/') ? new URL(rawUrl, url.origin).toString() : rawUrl;
      const upstream = await fetch(targetUrl);
      if (!upstream.ok) {
        return jsonResponse({ ok: false, message: 'No se pudo descargar el SVG para análisis.' }, 502);
      }
      const svgText = await upstream.text();
      if (!svgText.includes('<svg')) {
        return jsonResponse(
          { ok: false, message: 'El enlace proporcionado no contiene un documento SVG válido.' },
          400
        );
      }
      const analysis = analyzeSvgLayout(svgText);
      return jsonResponse({ ok: true, ...analysis, svgText });
    } catch {
      return jsonResponse({ ok: false, message: 'Error de red al descargar el SVG para análisis.' }, 502);
    }
  }

  if (action === 'download-plate') {
    const id = (url.searchParams.get('id') ?? '').trim().toUpperCase();
    const catalog = await getEffectiveCatalogD1(env.DB);
    const sp = catalog.find((item) => item.id === id);
    if (!sp || !sp.svgUrl) {
      return jsonResponse({ error: 'Lámina vectorial no encontrada.' }, 404);
    }

    const slug = sp.commonName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');

    if (sp.svgUrl.startsWith('/api?action=media&file=') && env.MEDIA_BUCKET) {
      const fileKey = getSafeFileBasename(decodeURIComponent(sp.svgUrl.split('file=')[1] ?? ''));
      const obj = await env.MEDIA_BUCKET.get(fileKey);
      if (!obj) return jsonResponse({ error: 'SVG no encontrado en R2.' }, 404);
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="ANIDA-${sp.plateNumber}-${slug}.svg"`,
        },
      });
    }

    try {
      const parsed = new URL(sp.svgUrl);
      const allowedHost = new URL(getR2PublicBaseUrl(env)).hostname;
      if (parsed.hostname !== allowedHost && parsed.hostname !== 'pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev') {
        return jsonResponse({ error: 'Origen no permitido.' }, 403);
      }
      const upstream = await fetch(sp.svgUrl);
      if (!upstream.ok) {
        return jsonResponse({ error: 'No se pudo obtener la lámina vectorial.' }, 502);
      }
      const svgText = await upstream.text();
      return new Response(svgText, {
        status: 200,
        headers: {
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="ANIDA-${sp.plateNumber}-${slug}.svg"`,
        },
      });
    } catch {
      return jsonResponse({ error: 'Error descargando lámina vectorial.' }, 502);
    }
  }

  if (action === 'download-manual') {
    const docType = url.searchParams.get('doc') === 'backend' ? 'backend' : 'frontend';
    const docPath =
      docType === 'backend' ? '/docs/manual-backend-anida.html' : '/docs/manual-frontend-anida.html';
    return Response.redirect(new URL(docPath, url.origin).toString(), 302);
  }

  return jsonResponse({ error: 'Acción no reconocida en /api.' }, 400);
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse(
      { ok: false, message: 'Base de datos D1 (binding DB) no configurada en Cloudflare Pages.' },
      500
    );
  }

  await ensureD1Ready(env.DB);
  const url = new URL(request.url);
  const action = url.searchParams.get('action') ?? '';

  // Binary upload endpoints first (do not parse JSON)
  if (action === 'admin-upload-media') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const contentTypeHeader = request.headers.get('content-type') ?? '';
    let cleanName = '';
    let mimeType = 'application/octet-stream';
    let bytes: Uint8Array;

    if (contentTypeHeader.includes('application/json')) {
      const body = (await request.json().catch(() => ({}))) as {
        filename?: string;
        mimeType?: string;
        dataBase64?: string;
      };
      const rawFilename = (body.filename || 'archivo').trim();
      const rawBase64 = (body.dataBase64 || '').trim();
      if (!rawBase64) {
        return jsonResponse({ ok: false, message: 'Archivo vacío.' }, 400);
      }
      mimeType =
        body.mimeType?.trim() ||
        (rawFilename.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'audio/mpeg');
      cleanName = `${Date.now()}-${rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      bytes = base64ToUint8Array(rawBase64);
    } else {
      const rawFilename = (url.searchParams.get('filename') ?? 'archivo').trim();
      mimeType =
        (url.searchParams.get('mimeType') ?? '').trim() ||
        (rawFilename.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'audio/mpeg');
      const buf = await request.arrayBuffer();
      if (buf.byteLength === 0) {
        return jsonResponse({ ok: false, message: 'Archivo vacío.' }, 400);
      }
      cleanName = `${Date.now()}-${rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      bytes = new Uint8Array(buf);
    }

    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        {
          ok: false,
          message:
            'Bucket R2 (binding MEDIA_BUCKET) no configurado en Cloudflare Pages. Sube el archivo directo a R2 o enlaza MEDIA_BUCKET.',
        },
        500
      );
    }

    await env.MEDIA_BUCKET.put(cleanName, bytes, {
      httpMetadata: {
        contentType: mimeType,
        cacheControl: 'public, max-age=3600',
      },
    });

    const publicUrl = `${getR2PublicBaseUrl(env)}/${encodeURIComponent(cleanName)}`;
    return jsonResponse({ ok: true, url: publicUrl, filename: cleanName });
  }

  if (action === 'admin-upload-media-chunk') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    if (!env.MEDIA_BUCKET) {
      return jsonResponse(
        { ok: false, message: 'Bucket R2 (MEDIA_BUCKET) no configurado en Cloudflare Pages.' },
        500
      );
    }
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0) {
      return jsonResponse({ ok: false, message: 'Fragmento binario vacío o inválido.' }, 400);
    }
    const safeUploadId = (url.searchParams.get('uploadId') ?? '')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    const chunkIndex = Number.parseInt(url.searchParams.get('chunkIndex') ?? '-1', 10);
    const totalChunks = Number.parseInt(url.searchParams.get('totalChunks') ?? '0', 10);
    const rawFilename = (url.searchParams.get('filename') ?? 'archivo').trim();
    const mimeType =
      (url.searchParams.get('mimeType') ?? '').trim() ||
      (rawFilename.toLowerCase().endsWith('.svg') ? 'image/svg+xml' : 'audio/mpeg');

    if (
      !safeUploadId ||
      !Number.isInteger(chunkIndex) ||
      !Number.isInteger(totalChunks) ||
      totalChunks < 1 ||
      totalChunks > 512 ||
      chunkIndex < 0 ||
      chunkIndex >= totalChunks
    ) {
      return jsonResponse({ ok: false, message: 'Metadatos de fragmento inválidos.' }, 400);
    }

    const partKey = `_chunks/${safeUploadId}/part-${chunkIndex}`;
    await env.MEDIA_BUCKET.put(partKey, buf);

    if (chunkIndex < totalChunks - 1) {
      return jsonResponse({ ok: true, partial: true, chunkIndex, totalChunks });
    }

    const parts: ArrayBuffer[] = [];
    let totalLen = 0;
    const keysToDelete: string[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const k = `_chunks/${safeUploadId}/part-${i}`;
      keysToDelete.push(k);
      const obj = await env.MEDIA_BUCKET.get(k);
      if (!obj) {
        return jsonResponse(
          { ok: false, message: `Falta el fragmento ${i + 1} de ${totalChunks}. Intenta subir nuevamente.` },
          400
        );
      }
      const ab = await obj.arrayBuffer();
      totalLen += ab.byteLength;
      parts.push(ab);
    }

    const merged = new Uint8Array(totalLen);
    let offset = 0;
    for (const ab of parts) {
      merged.set(new Uint8Array(ab), offset);
      offset += ab.byteLength;
    }

    const cleanName = `${Date.now()}-${rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    await env.MEDIA_BUCKET.put(cleanName, merged, {
      httpMetadata: {
        contentType: mimeType,
        cacheControl: 'public, max-age=3600',
      },
    });
    await env.MEDIA_BUCKET.delete(keysToDelete);

    const publicUrl = `${getR2PublicBaseUrl(env)}/${encodeURIComponent(cleanName)}`;
    return jsonResponse({ ok: true, url: publicUrl, filename: cleanName });
  }

  // Parse JSON body for remaining POST actions
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

  if (action === 'track-scan') {
    const rawToken = typeof body.token === 'string' ? body.token.trim().toUpperCase() : '';
    const rawSpeciesId =
      typeof body.speciesId === 'string' ? body.speciesId.trim().toUpperCase() : '';
    if (rawToken) {
      await env.DB.prepare(`UPDATE field_codes SET scans = scans + 1 WHERE code = ?`)
        .bind(rawToken)
        .run();
    } else if (rawSpeciesId) {
      await env.DB.prepare(
        `INSERT INTO species_extra_scans (species_id, scans) VALUES (?, 1)
         ON CONFLICT(species_id) DO UPDATE SET scans = scans + 1`
      )
        .bind(rawSpeciesId)
        .run();
    }
    return jsonResponse({ ok: true });
  }

  if (action === 'recover-album') {
    const albumCode = typeof body.albumCode === 'string' ? body.albumCode.trim().toUpperCase() : '';
    if (!albumCode) {
      return jsonResponse(
        { ok: false, message: 'Ingresa tu código de álbum ANIDA-XXXX.' },
        400
      );
    }
    const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
      .bind(albumCode)
      .first<Record<string, unknown>>();
    if (!colRow) {
      return jsonResponse(
        { ok: false, message: `No encontramos un álbum registrado con el código "${albumCode}".` },
        404
      );
    }
    const collector = mapDbRowToCollector(colRow);
    const [pieceRows, catalog, rawRules] = await Promise.all([
      env.DB.prepare(`SELECT * FROM field_codes WHERE album_code = ?`)
        .bind(albumCode)
        .all<Record<string, unknown>>(),
      getEffectiveCatalogD1(env.DB),
      getConfigJsonD1<ExpeditionRulesConfig>(env.DB, 'expedition_rules', DEFAULT_EXPEDITION_RULES),
    ]);
    const rules = sanitizeExpeditionRules(rawRules);
    await ensureCollectorExpeditionMapD1(env.DB, collector, catalog, rules);

    const pieces = (pieceRows.results ?? []).map(mapDbRowToPiece);
    const plateSet = new Set<string>();
    pieces.forEach((p) => p.plates.forEach((pl) => plateSet.add(normalizePlateNumber(pl))));
    (collector.bioPlates ?? []).forEach((pl) => plateSet.add(normalizePlateNumber(pl)));

    const unlockedSpecies = catalog.filter((sp) =>
      plateSet.has(normalizePlateNumber(sp.plateNumber))
    );

    let timeLabel: string | undefined;
    if (typeof collector.elapsedDays === 'number' && Number.isFinite(collector.elapsedDays)) {
      timeLabel = formatExpeditionTimeLabel(collector.elapsedDays * 86400000).timeLabel;
    } else if (collector.completedAt) {
      const diffMs = Math.max(0, Date.parse(collector.completedAt) - Date.parse(collector.createdAt));
      timeLabel = formatExpeditionTimeLabel(diffMs).timeLabel;
    }

    return jsonResponse({
      ok: true,
      albumCode,
      collector,
      unlockedPlateNumbers: Array.from(plateSet),
      bioPlateNumbers: collector.bioPlates ?? [],
      unlockedSpecies,
      medalAwarded: collector.medalAwarded || undefined,
      elapsedDays: collector.elapsedDays,
      timeLabel,
      reptilesUnlocked: Boolean(collector.reptilesUnlocked),
      message: `Álbum ${albumCode} recuperado: ${unlockedSpecies.length} láminas restauradas.`,
    });
  }

  if (action === 'unlock') {
    const rawToken =
      typeof body.token === 'string'
        ? body.token.trim().toUpperCase()
        : typeof body.code === 'string'
          ? body.code.trim().toUpperCase()
          : '';
    const rawPin = typeof body.pin === 'string' ? body.pin.trim().toUpperCase() : '';
    const collectorInput = body.collector as
      | { name?: string; email?: string; whatsapp?: string; albumCode?: string }
      | undefined;

    if (!rawToken || !rawPin) {
      return jsonResponse(
        { ok: false, message: 'Debes ingresar tanto el Token de tu pieza como el PIN alfanumérico.' },
        400
      );
    }
    if (!/^[A-Z0-9]{4,8}$/.test(rawPin)) {
      return jsonResponse(
        { ok: false, message: 'El PIN alfanumérico debe tener entre 4 y 8 letras o números.' },
        400
      );
    }

    const row = await env.DB.prepare(`SELECT * FROM field_codes WHERE code = ?`)
      .bind(rawToken)
      .first<Record<string, unknown>>();
    if (!row) {
      return jsonResponse(
        { ok: false, message: `El token "${rawToken}" no corresponde a una pieza o libreta registrada.` },
        404
      );
    }
    const entry = mapDbRowToPiece(row);
    if (entry.pin !== rawPin) {
      return jsonResponse(
        {
          ok: false,
          message: `PIN alfanumérico incorrecto para el token "${rawToken}". Verifica el código impreso en tu pieza.`,
        },
        403
      );
    }

    const incomingAlbumCode = collectorInput?.albumCode?.trim().toUpperCase();
    if (
      entry.plates.length === 1 &&
      entry.status === 'Validado' &&
      entry.albumCode &&
      incomingAlbumCode !== entry.albumCode
    ) {
      return jsonResponse(
        {
          ok: false,
          message: `Esta pieza ya tiene un coleccionista (${entry.albumCode}). Si te pertenece, usa "Recuperar álbum" con tu código.`,
        },
        409
      );
    }

    const catalog = await getEffectiveCatalogD1(env.DB);
    const unlockedSpecies = catalog.filter((sp) => entry.plates.includes(sp.plateNumber));
    const nowIso = new Date().toISOString();

    entry.uses += 1;
    entry.scans += 1;
    entry.status = 'Validado';
    entry.validatedAt = entry.validatedAt || nowIso;

    let assignedAlbumCode = entry.albumCode;

    if (
      collectorInput &&
      (collectorInput.name?.trim() ||
        collectorInput.email?.trim() ||
        collectorInput.whatsapp?.trim() ||
        collectorInput.albumCode?.trim())
    ) {
      const cleanAlbum = collectorInput.albumCode?.trim().toUpperCase();
      assignedAlbumCode =
        cleanAlbum && /^ANIDA-[A-Z0-9]{4,}$/.test(cleanAlbum)
          ? cleanAlbum
          : entry.albumCode || generateAlbumCode();

      const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
        .bind(assignedAlbumCode)
        .first<Record<string, unknown>>();

      if (colRow) {
        let speciesNames: string[] = [];
        try {
          speciesNames = JSON.parse(String(colRow.species_names_json ?? '[]')) as string[];
        } catch {
          speciesNames = [];
        }
        unlockedSpecies.forEach((sp) => {
          if (!speciesNames.includes(sp.commonName)) speciesNames.push(sp.commonName);
        });
        const firstOrigin = String(colRow.first_origin_category ?? 'comercial');
        let subCount = Number(colRow.subsequent_commercial_count ?? 0);
        if (firstOrigin !== 'comercial' && entry.lotCategory === 'comercial') {
          subCount += 1;
          entry.commercialReturnCount += 1;
        }
        await env.DB.prepare(
          `UPDATE collectors SET pieces_validated = pieces_validated + 1, species_names_json = ?, subsequent_commercial_count = ? WHERE album_code = ?`
        )
          .bind(JSON.stringify(speciesNames), subCount, assignedAlbumCode)
          .run();
      } else {
        const rawRules = await getConfigJsonD1<ExpeditionRulesConfig>(
          env.DB,
          'expedition_rules',
          DEFAULT_EXPEDITION_RULES
        );
        const expMap = generateExpeditionMap(catalog, sanitizeExpeditionRules(rawRules));
        await env.DB.prepare(
          `INSERT INTO collectors (album_code, name, email, whatsapp, pieces_validated, species_names_json, first_origin_category, subsequent_commercial_count, created_at, expedition_map_json)
           VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?, ?)`
        )
          .bind(
            assignedAlbumCode,
            collectorInput.name?.trim() || 'Coleccionista ANIDA',
            collectorInput.email?.trim() || '',
            collectorInput.whatsapp?.trim() || '',
            JSON.stringify(unlockedSpecies.map((sp) => sp.commonName)),
            entry.lotCategory,
            nowIso,
            JSON.stringify(expMap)
          )
          .run();
      }

      entry.albumCode = assignedAlbumCode;
      entry.collectorName = collectorInput.name?.trim() || entry.collectorName;
      entry.collectorEmail = collectorInput.email?.trim() || entry.collectorEmail;
      entry.collectorWhatsapp = collectorInput.whatsapp?.trim() || entry.collectorWhatsapp;
    } else {
      // Auto-assign album code if none exists so pieces are NEVER orphaned
      if (!assignedAlbumCode) {
        assignedAlbumCode = entry.albumCode || generateAlbumCode();
        entry.albumCode = assignedAlbumCode;
        const defaultName =
          entry.lotCategory === 'familiar'
            ? 'Lote Familiar'
            : entry.lotCategory === 'promocional'
              ? 'Lote Promocional'
              : 'Validado desde Taller';
        const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
          .bind(assignedAlbumCode)
          .first<Record<string, unknown>>();

        if (colRow) {
          await env.DB.prepare(
            `UPDATE collectors SET pieces_validated = pieces_validated + 1 WHERE album_code = ?`
          )
            .bind(assignedAlbumCode)
            .run();
        } else {
          const rawRules = await getConfigJsonD1<ExpeditionRulesConfig>(
            env.DB,
            'expedition_rules',
            DEFAULT_EXPEDITION_RULES
          );
          const expMap = generateExpeditionMap(catalog, sanitizeExpeditionRules(rawRules));
          await env.DB.prepare(
            `INSERT INTO collectors (album_code, name, email, whatsapp, pieces_validated, species_names_json, first_origin_category, subsequent_commercial_count, created_at, expedition_map_json)
             VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?, ?)`
          )
            .bind(
              assignedAlbumCode,
              entry.collectorName || defaultName,
              entry.collectorEmail || '',
              entry.collectorWhatsapp || '',
              JSON.stringify(unlockedSpecies.map((sp) => sp.commonName)),
              entry.lotCategory,
              nowIso,
              JSON.stringify(expMap)
            )
            .run();
        }
      }
    }

    await env.DB.prepare(
      `UPDATE field_codes SET uses = ?, scans = ?, status = ?, validated_at = ?, commercial_return_count = ?, album_code = ?, collector_name = ?, collector_email = ?, collector_whatsapp = ? WHERE code = ?`
    )
      .bind(
        entry.uses,
        entry.scans,
        entry.status,
        entry.validatedAt,
        entry.commercialReturnCount,
        entry.albumCode ?? null,
        entry.collectorName ?? null,
        entry.collectorEmail ?? null,
        entry.collectorWhatsapp ?? null,
        entry.code
      )
      .run();

    return jsonResponse({
      ok: true,
      code: entry.code,
      albumCode: assignedAlbumCode,
      message: `${entry.label}: ${unlockedSpecies.length} ${
        unlockedSpecies.length === 1 ? 'lámina desbloqueada' : 'láminas desbloqueadas'
      }${assignedAlbumCode ? ` · Álbum ${assignedAlbumCode}` : ''}.`,
      unlockedPlateNumbers: entry.plates,
      unlockedSpecies,
    });
  }

  if (action === 'admin-auth') {
    const masterKey = typeof body.masterKey === 'string' ? body.masterKey.trim() : '';
    const expected = env.ANIDA_ADMIN_KEY?.trim() || 'ANIDA-CURADOR-2026';
    if (!masterKey || masterKey !== expected) {
      return jsonResponse(
        { ok: false, message: 'Clave maestra incorrecta. Verifica el acceso de curaduría ANIDA.' },
        403
      );
    }
    return jsonResponse({ ok: true, message: 'Acceso maestro verificado.' });
  }

  if (action === 'admin-save-layout') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const id = typeof body.id === 'string' ? body.id.trim().toUpperCase() : '';
    const rawLayout = body.svgLayout as Partial<SvgLayoutConfig> | undefined;
    if (!id || !rawLayout) {
      return jsonResponse({ ok: false, message: 'Faltan parámetros de lámina.' }, 400);
    }
    const svgLayout = sanitizeSvgLayout(rawLayout);
    const existingRow = await env.DB.prepare(
      `SELECT data_json FROM species_overrides WHERE species_id = ?`
    )
      .bind(id)
      .first<{ data_json: string }>();
    const prev = existingRow?.data_json ? (JSON.parse(existingRow.data_json) as SpeciesOverride) : {};
    const override: SpeciesOverride = {
      ...prev,
      svgLayout,
      commonName:
        typeof body.commonName === 'string' && body.commonName.trim()
          ? body.commonName.trim()
          : prev.commonName,
      scientificName:
        typeof body.scientificName === 'string' && body.scientificName.trim()
          ? body.scientificName.trim()
          : prev.scientificName,
      frontDescription:
        typeof body.frontDescription === 'string'
          ? body.frontDescription.trim()
          : prev.frontDescription,
    };
    await env.DB.prepare(
      `INSERT OR REPLACE INTO species_overrides (species_id, data_json, updated_at) VALUES (?, ?, datetime('now'))`
    )
      .bind(id, JSON.stringify(override))
      .run();
    return jsonResponse({ ok: true, id, override });
  }

  if (action === 'admin-save-species') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const id = typeof body.id === 'string' ? body.id.trim().toUpperCase() : '';
    const commonName = typeof body.commonName === 'string' ? body.commonName.trim() : '';
    const scientificName =
      typeof body.scientificName === 'string' ? body.scientificName.trim() : '';
    const seriesRaw = typeof body.series === 'string' ? body.series.trim() : 'Aves';
    const series: SpeciesCardData['series'] =
      seriesRaw === 'Mamíferos' || seriesRaw === 'Reptiles' || seriesRaw === 'Anfibios'
        ? seriesRaw
        : 'Aves';
    const svgUrl = typeof body.svgUrl === 'string' ? body.svgUrl.trim() : '';
    const audioUrl = typeof body.audioUrl === 'string' ? body.audioUrl.trim() : '';
    const frontDescription =
      typeof body.frontDescription === 'string' ? body.frontDescription.trim() : '';
    const rawLayout = body.svgLayout as Partial<SvgLayoutConfig> | undefined;

    if (!id || !commonName || !scientificName) {
      return jsonResponse(
        { ok: false, message: 'Define ID único, nombre común y nombre científico.' },
        400
      );
    }

    const svgLayout = sanitizeSvgLayout(rawLayout);
    const habitat =
      typeof body.habitat === 'string' && body.habitat.trim() ? body.habitat.trim() : undefined;
    const diet = typeof body.diet === 'string' && body.diet.trim() ? body.diet.trim() : undefined;
    const behavior =
      typeof body.behavior === 'string' && body.behavior.trim() ? body.behavior.trim() : undefined;
    const keyTrait =
      typeof body.keyTrait === 'string' && body.keyTrait.trim() ? body.keyTrait.trim() : undefined;
    const rawIucn = typeof body.iucnCode === 'string' ? body.iucnCode.trim() : '';
    const iucnMap: Record<string, SpeciesCardData['iucn']> = {
      LC: { code: 'LC', label: 'Preocupación Menor' },
      NT: { code: 'NT', label: 'Casi Amenazada' },
      VU: { code: 'VU', label: 'Vulnerable' },
    };
    const iucn = iucnMap[rawIucn];
    const rawLocalities = Array.isArray(body.localities)
      ? (body.localities as unknown[]).map((l) => String(l).trim()).filter(Boolean)
      : undefined;

    await env.DB.prepare(`DELETE FROM deleted_species WHERE species_id = ?`).bind(id).run();

    const baseMatch = BASE_CATALOG_SPECIES.find((s) => s.id === id);
    const customRow = await env.DB.prepare(`SELECT data_json FROM custom_species WHERE species_id = ?`)
      .bind(id)
      .first<{ data_json: string }>();

    if (baseMatch || customRow) {
      const refSp = customRow
        ? (JSON.parse(customRow.data_json) as SpeciesCardData)
        : baseMatch!;
      const ovRow = await env.DB.prepare(
        `SELECT data_json FROM species_overrides WHERE species_id = ?`
      )
        .bind(id)
        .first<{ data_json: string }>();
      const prevOv = ovRow?.data_json ? (JSON.parse(ovRow.data_json) as SpeciesOverride) : {};
      const nextOv: SpeciesOverride = {
        ...prevOv,
        commonName,
        scientificName,
        series,
        svgUrl: svgUrl || prevOv.svgUrl || refSp.svgUrl,
        audioUrl: audioUrl || prevOv.audioUrl || refSp.acoustic.audioUrl,
        frontDescription,
        svgLayout,
        habitat: habitat ?? prevOv.habitat ?? refSp.habitat,
        diet: diet ?? prevOv.diet ?? refSp.diet,
        behavior: behavior ?? prevOv.behavior ?? refSp.behavior,
        keyTrait: keyTrait ?? prevOv.keyTrait ?? refSp.keyTrait,
        iucn: iucn ?? prevOv.iucn ?? refSp.iucn,
        localities:
          rawLocalities && rawLocalities.length > 0
            ? rawLocalities
            : prevOv.localities ?? refSp.localities,
      };
      await env.DB.prepare(
        `INSERT OR REPLACE INTO species_overrides (species_id, data_json, updated_at) VALUES (?, ?, datetime('now'))`
      )
        .bind(id, JSON.stringify(nextOv))
        .run();
    } else {
      const currentCatalog = await getEffectiveCatalogD1(env.DB);
      const numMatch = id.match(/(\d+)/);
      const plateNumber = numMatch
        ? numMatch[1].padStart(2, '0')
        : String(currentCatalog.length + 1).padStart(2, '0');
      const created: SpeciesCardData = {
        id,
        plateNumber,
        commonName,
        scientificName,
        localities:
          rawLocalities && rawLocalities.length > 0
            ? rawLocalities
            : ['Ciruelos', 'Cáhuil', 'Pichilemu'],
        biome: 'Secano costero de O’Higgins',
        series,
        chromatic: {
          primary: '#1b362d',
          border: '#c8a642',
          softBg: '#f7f4eb',
          label: 'Edición de Taller',
        },
        svgUrl: svgUrl || undefined,
        svgLayout,
        frontDescription,
        engravingVariant: series === 'Mamíferos' ? 'mammal' : series === 'Reptiles' ? 'reptile' : series === 'Anfibios' ? 'amphibian' : 'songbird',
        taxonomy: {
          order: series === 'Aves' ? 'Passeriformes' : 'Fauna Nativa',
          family: 'Registro ANIDA',
          genus: scientificName.split(' ')[0] ?? scientificName,
          species: scientificName,
        },
        iucn: iucn ?? { code: 'LC', label: 'Preocupación Menor' },
        habitat: habitat ?? 'Corredor del secano costero de Pichilemu.',
        diet: diet ?? 'Dieta silvestre registrada en terreno.',
        behavior: behavior ?? 'Comportamiento territorial en su hábitat costero.',
        keyTrait: keyTrait ?? 'Registro Curatorial',
        acoustic: {
          description: 'Grabación territorial ANIDA.',
          durationSec: 4.5,
          callType: 'Vocalización',
          freqRangeHz: '1.5 – 4.8 kHz',
          audioUrl: audioUrl || undefined,
          synthPreset: 'chincol',
        },
        fieldNote: frontDescription || 'Especie incorporada desde Gestión Visual de ANIDA.',
      };
      await env.DB.prepare(
        `INSERT OR REPLACE INTO custom_species (species_id, data_json, updated_at) VALUES (?, ?, datetime('now'))`
      )
        .bind(id, JSON.stringify(created))
        .run();
    }

    const updatedCatalog = await getEffectiveCatalogD1(env.DB);
    return jsonResponse({ ok: true, species: updatedCatalog, savedId: id });
  }

  if (action === 'admin-delete-species') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const id = typeof body.id === 'string' ? body.id.trim().toUpperCase() : '';
    const catalog = await getEffectiveCatalogD1(env.DB);
    if (!id || !catalog.some((s) => s.id === id)) {
      return jsonResponse({ ok: false, message: 'Especie no encontrada.' }, 404);
    }
    await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO deleted_species (species_id) VALUES (?)`).bind(id),
      env.DB.prepare(`DELETE FROM custom_species WHERE species_id = ?`).bind(id),
      env.DB.prepare(`DELETE FROM species_overrides WHERE species_id = ?`).bind(id),
    ]);
    return jsonResponse({ ok: true, species: await getEffectiveCatalogD1(env.DB) });
  }

  if (action === 'admin-create-batch' || action === 'admin-create-code') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const lots = await listLotsD1(env.DB);
    const catalog = await getEffectiveCatalogD1(env.DB);

    if (action === 'admin-create-code') {
      const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
      const rawPin = typeof body.pin === 'string' ? body.pin.trim().toUpperCase() : '';
      const label = typeof body.label === 'string' ? body.label.trim() : '';
      const lotPrefix =
        typeof body.lotPrefix === 'string' && body.lotPrefix.trim()
          ? body.lotPrefix.trim().toUpperCase()
          : rawCode.split('-')[0] || 'ANIDA';
      const plates = Array.isArray(body.plates)
        ? (body.plates as unknown[]).map((p) => String(p).padStart(2, '0'))
        : [];
      if (!rawCode || !rawPin || !label || plates.length === 0) {
        return jsonResponse({ ok: false, message: 'Faltan datos para crear la pieza.' }, 400);
      }
      const existing = await env.DB.prepare(`SELECT code FROM field_codes WHERE code = ?`)
        .bind(rawCode)
        .first();
      if (existing) {
        return jsonResponse({ ok: false, message: `El token "${rawCode}" ya existe.` }, 409);
      }
      const lot = lots.find((l) => l.prefix === lotPrefix) ?? {
        id: `LOT-${lotPrefix}`,
        prefix: lotPrefix,
        name: `Lote ${lotPrefix}`,
        category: 'comercial' as LotCategory,
      };
      const created: AdminPieceRecord = {
        code: rawCode,
        pin: rawPin,
        label,
        plates,
        status: 'Disponible',
        lotPrefix: lot.prefix,
        lotCategory: lot.category,
        lotName: lot.name,
        uses: 0,
        scans: 0,
        commercialReturnCount: 0,
        createdAt: new Date().toISOString(),
      };
      await env.DB.prepare(
        `INSERT INTO field_codes (code, pin, label, plates_json, status, lot_prefix, lot_category, lot_name, uses, scans, commercial_return_count, created_at)
         VALUES (?, ?, ?, ?, 'Disponible', ?, ?, ?, 0, 0, 0, ?)`
      )
        .bind(
          created.code,
          created.pin,
          created.label,
          JSON.stringify(created.plates),
          created.lotPrefix,
          created.lotCategory,
          created.lotName,
          created.createdAt
        )
        .run();
      return jsonResponse({ ok: true, entry: created, entries: [created] }, 201);
    }

    const rawSpeciesIds = Array.isArray(body.speciesIds)
      ? (body.speciesIds as unknown[]).map((id) => String(id).trim().toUpperCase()).filter(Boolean)
      : [];
    const fallbackSingleId =
      typeof body.speciesId === 'string' ? body.speciesId.trim().toUpperCase() : '';
    const targetIds =
      rawSpeciesIds.length > 0 ? rawSpeciesIds : fallbackSingleId ? [fallbackSingleId] : [];
    const selectedSpecies = catalog.filter((s) => targetIds.includes(s.id));
    if (selectedSpecies.length === 0) {
      return jsonResponse({ ok: false, message: 'Selecciona al menos una especie válida.' }, 400);
    }
    const plates = Array.from(new Set(selectedSpecies.map((s) => s.plateNumber)));
    const prefix =
      typeof body.prefix === 'string' && body.prefix.trim()
        ? body.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
        : 'ANIDA';
    const quantity = Math.min(
      50,
      Math.max(1, Number.parseInt(String(body.count ?? body.quantity ?? '1'), 10) || 1)
    );
    const lotId = typeof body.lotId === 'string' ? body.lotId.trim() : '';
    const rawCustomLabel =
      typeof body.customLabel === 'string'
        ? body.customLabel.trim()
        : typeof body.label === 'string'
          ? body.label.trim()
          : '';
    const customLabel = rawCustomLabel;
    const matchedLot =
      (lotId ? lots.find((l) => l.id === lotId) : undefined) ??
      lots.find((l) => l.prefix === prefix) ?? {
        id: `LOT-${prefix}`,
        prefix,
        name: `Lote ${prefix}`,
        category: 'comercial' as LotCategory,
      };
    const explicitCategory = body.lotCategory as LotCategory | undefined;
    const lot: LotDefinition = {
      ...matchedLot,
      category:
        explicitCategory && LOT_CATEGORY_LABELS[explicitCategory]
          ? explicitCategory
          : matchedLot.category,
    };
    const customCode =
      quantity === 1 && typeof body.customCode === 'string'
        ? body.customCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
        : '';
    const customPin =
      quantity === 1 && typeof body.customPin === 'string'
        ? body.customPin.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
        : '';

    const existingCodesRows = await env.DB.prepare(`SELECT code FROM field_codes`).all<{
      code: string;
    }>();
    const existingCodesSet = new Set((existingCodesRows.results ?? []).map((r) => r.code));

    if (customCode && (customCode.length < 4 || existingCodesSet.has(customCode))) {
      return jsonResponse(
        {
          ok: false,
          message: existingCodesSet.has(customCode)
            ? `El token ${customCode} ya existe.`
            : 'El token personalizado debe tener al menos 4 caracteres.',
        },
        400
      );
    }
    if (customPin && !/^[A-Z0-9]{4,8}$/.test(customPin)) {
      return jsonResponse(
        { ok: false, message: 'El PIN personalizado debe tener entre 4 y 8 letras o números.' },
        400
      );
    }

    const entries: AdminPieceRecord[] = [];
    const stmts = [];
    const createdAt = new Date().toISOString();
    const plateTag =
      selectedSpecies.length === catalog.length
        ? 'FULL'
        : selectedSpecies.length === 1
          ? selectedSpecies[0].plateNumber
          : `PACK${selectedSpecies.length}`;
    const defaultLabel =
      selectedSpecies.length === catalog.length
        ? `Colección Completa (${catalog.length} láminas) · ${lot.name}`
        : selectedSpecies.length === 1
          ? `Pieza ${selectedSpecies[0].plateNumber} · ${selectedSpecies[0].commonName}`
          : `Pack ${selectedSpecies.length} Láminas (${selectedSpecies.map((s) => s.commonName).slice(0, 3).join(', ')})`;

    for (let i = 0; i < quantity; i++) {
      let code =
        i === 0 && customCode ? customCode : `${prefix}-${plateTag}${generateAlphanumericPin(3)}`;
      while (existingCodesSet.has(code)) {
        code = `${prefix}-${plateTag}${generateAlphanumericPin(3)}`;
      }
      existingCodesSet.add(code);
      const pin = i === 0 && customPin ? customPin : generateAlphanumericPin(4);
      const entry: AdminPieceRecord = {
        code,
        pin,
        label: customLabel || defaultLabel,
        plates,
        status: 'Disponible',
        lotPrefix: lot.prefix,
        lotCategory: lot.category,
        lotName: lot.name,
        uses: 0,
        scans: 0,
        commercialReturnCount: 0,
        createdAt,
      };
      entries.push(entry);
      stmts.push(
        env.DB.prepare(
          `INSERT INTO field_codes (code, pin, label, plates_json, status, lot_prefix, lot_category, lot_name, uses, scans, commercial_return_count, created_at)
           VALUES (?, ?, ?, ?, 'Disponible', ?, ?, ?, 0, 0, 0, ?)`
        ).bind(
          entry.code,
          entry.pin,
          entry.label,
          JSON.stringify(entry.plates),
          entry.lotPrefix,
          entry.lotCategory,
          entry.lotName,
          entry.createdAt
        )
      );
    }
    if (stmts.length > 0) await env.DB.batch(stmts);
    return jsonResponse({ ok: true, count: entries.length, entries, entry: entries[0] }, 201);
  }

  if (action === 'admin-piece-action') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const operation = typeof body.operation === 'string' ? body.operation.trim() : '';
    const row = await env.DB.prepare(`SELECT * FROM field_codes WHERE code = ?`)
      .bind(rawCode)
      .first<Record<string, unknown>>();
    if (!rawCode || !row) {
      return jsonResponse({ ok: false, message: 'Pieza no encontrada.' }, 404);
    }
    const entry = mapDbRowToPiece(row);

    if (operation === 'delete') {
      await env.DB.prepare(`DELETE FROM field_codes WHERE code = ?`).bind(rawCode).run();
      return jsonResponse({ ok: true, deletedCode: rawCode });
    }
    if (operation === 'release') {
      entry.status = 'Disponible';
      entry.validatedAt = undefined;
      entry.albumCode = undefined;
      entry.collectorName = undefined;
      entry.collectorEmail = undefined;
      entry.collectorWhatsapp = undefined;
    } else if (operation === 'pending') {
      entry.status = 'Pendiente';
      entry.collectorName =
        typeof body.collectorName === 'string' ? body.collectorName.trim() : entry.collectorName;
      entry.collectorEmail =
        typeof body.collectorEmail === 'string' ? body.collectorEmail.trim() : entry.collectorEmail;
      entry.collectorWhatsapp =
        typeof body.collectorWhatsapp === 'string'
          ? body.collectorWhatsapp.trim()
          : entry.collectorWhatsapp;
    } else if (operation === 'validate') {
      const albumCode =
        typeof body.albumCode === 'string' && body.albumCode.trim()
          ? body.albumCode.trim().toUpperCase()
          : entry.albumCode || generateAlbumCode();
      entry.status = 'Validado';
      entry.uses += 1;
      entry.validatedAt = new Date().toISOString();
      entry.albumCode = albumCode;
      const existingCollector = await env.DB.prepare(
        `SELECT album_code FROM collectors WHERE album_code = ?`
      )
        .bind(albumCode)
        .first();
      if (!existingCollector) {
        const [catalog, rawRules] = await Promise.all([
          getEffectiveCatalogD1(env.DB),
          getConfigJsonD1<ExpeditionRulesConfig>(
            env.DB,
            'expedition_rules',
            DEFAULT_EXPEDITION_RULES
          ),
        ]);
        const spNames = catalog
          .filter((s) => entry.plates.includes(s.plateNumber))
          .map((s) => s.commonName);
        const expMap = generateExpeditionMap(catalog, sanitizeExpeditionRules(rawRules));
        await env.DB.prepare(
          `INSERT INTO collectors (album_code, name, email, whatsapp, pieces_validated, species_names_json, first_origin_category, subsequent_commercial_count, created_at, expedition_map_json)
           VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?, ?)`
        )
          .bind(
            albumCode,
            entry.collectorName || 'Validado desde Taller',
            entry.collectorEmail || '',
            entry.collectorWhatsapp || '',
            JSON.stringify(spNames),
            entry.lotCategory,
            entry.validatedAt,
            JSON.stringify(expMap)
          )
          .run();
      }
    } else if (operation === 'update-collector') {
      if (typeof body.collectorName === 'string') entry.collectorName = body.collectorName.trim();
      if (typeof body.collectorEmail === 'string') entry.collectorEmail = body.collectorEmail.trim();
      if (typeof body.collectorWhatsapp === 'string')
        entry.collectorWhatsapp = body.collectorWhatsapp.trim();
      if (typeof body.label === 'string' && body.label.trim()) entry.label = body.label.trim();
    } else {
      return jsonResponse({ ok: false, message: 'Operación de pieza no válida.' }, 400);
    }

    await env.DB.prepare(
      `UPDATE field_codes SET label = ?, status = ?, uses = ?, validated_at = ?, album_code = ?, collector_name = ?, collector_email = ?, collector_whatsapp = ? WHERE code = ?`
    )
      .bind(
        entry.label,
        entry.status,
        entry.uses,
        entry.validatedAt ?? null,
        entry.albumCode ?? null,
        entry.collectorName ?? null,
        entry.collectorEmail ?? null,
        entry.collectorWhatsapp ?? null,
        entry.code
      )
      .run();
    return jsonResponse({ ok: true, entry });
  }

  if (action === 'admin-update-collector') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const albumCode =
      typeof body.albumCode === 'string' ? body.albumCode.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';

    if (!albumCode) {
      return jsonResponse({ ok: false, message: 'Código de álbum ANIDA requerido.' }, 400);
    }

    const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
      .bind(albumCode)
      .first<Record<string, unknown>>();

    if (colRow) {
      await env.DB.prepare(
        `UPDATE collectors SET name = CASE WHEN ? != '' THEN ? ELSE name END, email = ?, whatsapp = ? WHERE album_code = ?`
      )
        .bind(name, name, email, whatsapp, albumCode)
        .run();
    } else {
      const [catalog, rawRules] = await Promise.all([
        getEffectiveCatalogD1(env.DB),
        getConfigJsonD1<ExpeditionRulesConfig>(
          env.DB,
          'expedition_rules',
          DEFAULT_EXPEDITION_RULES
        ),
      ]);
      const expMap = generateExpeditionMap(catalog, sanitizeExpeditionRules(rawRules));
      await env.DB.prepare(
        `INSERT INTO collectors (album_code, name, email, whatsapp, pieces_validated, species_names_json, first_origin_category, subsequent_commercial_count, created_at, expedition_map_json)
         VALUES (?, ?, ?, ?, 1, '[]', 'familiar', 0, ?, ?)`
      )
        .bind(
          albumCode,
          name || 'Coleccionista ANIDA',
          email,
          whatsapp,
          new Date().toISOString(),
          JSON.stringify(expMap)
        )
        .run();
    }

    // Also update field_codes linked to this album
    await env.DB.prepare(
      `UPDATE field_codes SET collector_name = CASE WHEN ? != '' THEN ? ELSE collector_name END, collector_email = ?, collector_whatsapp = ? WHERE album_code = ?`
    )
      .bind(name, name, email, whatsapp, albumCode)
      .run();

    return jsonResponse({
      ok: true,
      collector: { albumCode, name, email, whatsapp },
      message: 'Datos del coleccionista rectificados con éxito.',
    });
  }

  if (action === 'admin-assign-collector') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const whatsapp = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
    let targetAlbumCode =
      typeof body.albumCode === 'string' ? body.albumCode.trim().toUpperCase() : '';

    const row = await env.DB.prepare(`SELECT * FROM field_codes WHERE code = ?`)
      .bind(rawCode)
      .first<Record<string, unknown>>();
    if (!rawCode || !row) {
      return jsonResponse({ ok: false, message: `Pieza "${rawCode}" no encontrada.` }, 404);
    }
    const entry = mapDbRowToPiece(row);

    if (!targetAlbumCode) {
      targetAlbumCode = entry.albumCode || generateAlbumCode();
    }

    entry.status = 'Validado';
    entry.albumCode = targetAlbumCode;
    if (name) entry.collectorName = name;
    entry.collectorEmail = email;
    entry.collectorWhatsapp = whatsapp;
    entry.validatedAt = entry.validatedAt || new Date().toISOString();

    const catalog = await getEffectiveCatalogD1(env.DB);
    const unlockedSpecies = catalog.filter((sp) => entry.plates.includes(sp.plateNumber));

    const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
      .bind(targetAlbumCode)
      .first<Record<string, unknown>>();

    if (colRow) {
      let speciesNames: string[] = [];
      try {
        speciesNames = JSON.parse(String(colRow.species_names_json || '[]'));
      } catch {
        speciesNames = [];
      }
      unlockedSpecies.forEach((sp) => {
        if (!speciesNames.includes(sp.commonName)) speciesNames.push(sp.commonName);
      });

      await env.DB.prepare(
        `UPDATE collectors SET name = CASE WHEN ? != '' THEN ? ELSE name END, email = ?, whatsapp = ?, species_names_json = ? WHERE album_code = ?`
      )
        .bind(name, name, email, whatsapp, JSON.stringify(speciesNames), targetAlbumCode)
        .run();
    } else {
      const rawRules = await getConfigJsonD1<ExpeditionRulesConfig>(
        env.DB,
        'expedition_rules',
        DEFAULT_EXPEDITION_RULES
      );
      const expMap = generateExpeditionMap(catalog, sanitizeExpeditionRules(rawRules));
      await env.DB.prepare(
        `INSERT INTO collectors (album_code, name, email, whatsapp, pieces_validated, species_names_json, first_origin_category, subsequent_commercial_count, created_at, expedition_map_json)
         VALUES (?, ?, ?, ?, 1, ?, ?, 0, ?, ?)`
      )
        .bind(
          targetAlbumCode,
          name || entry.collectorName || 'Coleccionista ANIDA',
          email || entry.collectorEmail || '',
          whatsapp || entry.collectorWhatsapp || '',
          JSON.stringify(unlockedSpecies.map((s) => s.commonName)),
          entry.lotCategory,
          entry.validatedAt,
          JSON.stringify(expMap)
        )
        .run();
    }

    await env.DB.prepare(
      `UPDATE field_codes SET status = 'Validado', album_code = ?, collector_name = ?, collector_email = ?, collector_whatsapp = ?, validated_at = ? WHERE code = ?`
    )
      .bind(
        targetAlbumCode,
        name || entry.collectorName || null,
        email || entry.collectorEmail || null,
        whatsapp || entry.collectorWhatsapp || null,
        entry.validatedAt,
        rawCode
      )
      .run();

    return jsonResponse({
      ok: true,
      entry,
      message: `Coleccionista "${name || entry.collectorName || 'ANIDA'}" asignado a la pieza ${entry.code} (Álbum ${targetAlbumCode}).`,
    });
  }

  if (action === 'admin-save-lot') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const prefix =
      typeof body.prefix === 'string'
        ? body.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
        : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const category = body.category as LotCategory;
    if (!prefix || !name || !LOT_CATEGORY_LABELS[category]) {
      return jsonResponse({ ok: false, message: 'Define prefijo, categoría y descripción del lote.' }, 400);
    }
    const id = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : `LOT-${prefix}`;
    const lot: LotDefinition = { id, prefix, name, category, isCustom: true };
    await env.DB.prepare(
      `INSERT OR REPLACE INTO lots (id, prefix, name, category, is_custom) VALUES (?, ?, ?, ?, 1)`
    )
      .bind(lot.id, lot.prefix, lot.name, lot.category)
      .run();
    return jsonResponse({ ok: true, lot, lots: await listLotsD1(env.DB) });
  }

  if (action === 'admin-delete-lot') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id) return jsonResponse({ ok: false, message: 'Lote no encontrado.' }, 404);
    await env.DB.prepare(`DELETE FROM lots WHERE id = ?`).bind(id).run();
    return jsonResponse({ ok: true, lots: await listLotsD1(env.DB) });
  }

  if (action === 'admin-save-contact') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const prev = await getConfigJsonD1<WorkshopContactConfig>(
      env.DB,
      'workshop_contact',
      DEFAULT_CONTACT
    );
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const next: WorkshopContactConfig = {
      whatsapp: typeof body.whatsapp === 'string' ? body.whatsapp.trim() : prev.whatsapp,
      email: typeof body.email === 'string' ? body.email.trim() : prev.email,
      instagram: typeof body.instagram === 'string' ? body.instagram.trim() : prev.instagram,
      sector: typeof body.sector === 'string' ? body.sector.trim() : prev.sector,
      lat: Number.isFinite(lat) ? lat : prev.lat,
      lng: Number.isFinite(lng) ? lng : prev.lng,
    };
    await setConfigJsonD1(env.DB, 'workshop_contact', next);
    return jsonResponse({ ok: true, contact: next });
  }

  if (action === 'admin-save-nfc-config') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const rawPwdHex =
      typeof body.passwordHex === 'string'
        ? body.passwordHex.trim().toUpperCase().replace(/[^0-9A-F]/g, '')
        : '';
    const rawPackHex =
      typeof body.packHex === 'string'
        ? body.packHex.trim().toUpperCase().replace(/[^0-9A-F]/g, '')
        : '414E';
    if (rawPwdHex && rawPwdHex.length !== 8) {
      return jsonResponse(
        { ok: false, message: 'La clave NTAG215 debe tener exactamente 4 bytes (8 dígitos HEX).' },
        400
      );
    }
    if (rawPackHex.length !== 4) {
      return jsonResponse(
        { ok: false, message: 'El código PACK debe tener exactamente 2 bytes (4 dígitos HEX).' },
        400
      );
    }
    const auth0Raw = Number.parseInt(String(body.auth0Page ?? '4'), 10);
    const auth0Page = Number.isFinite(auth0Raw) ? Math.min(255, Math.max(4, auth0Raw)) : 4;
    const next: NfcWorkshopSecurityConfig = {
      passwordHex: rawPwdHex,
      packHex: rawPackHex,
      auth0Page,
      readProtected: Boolean(body.readProtected),
      updatedAt: new Date().toISOString(),
    };
    await setConfigJsonD1(env.DB, 'nfc_security', next);
    return jsonResponse({ ok: true, nfcSecurity: next });
  }

  if (action === 'admin-save-expedition-rules') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const prevRaw = await getConfigJsonD1<ExpeditionRulesConfig>(
      env.DB,
      'expedition_rules',
      DEFAULT_EXPEDITION_RULES
    );
    const prev = sanitizeExpeditionRules(prevRaw);
    const next = sanitizeExpeditionRules(body as Partial<ExpeditionRulesConfig>, prev);
    await setConfigJsonD1(env.DB, 'expedition_rules', next);
    return jsonResponse({ ok: true, expeditionRules: next });
  }

  if (action === 'admin-save-sound-session') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const audioCheck = validateAdminSoundAudioUrl(body.audioUrl);
    if (audioCheck.ok === false) {
      return jsonResponse({ ok: false, message: audioCheck.message }, 400);
    }

    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const locality = typeof body.locality === 'string' ? body.locality.trim().slice(0, 80) : '';
    const lat = Number(body.lat);
    const lng = Number(body.lng);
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
        { ok: false, message: 'Completa título, localidad y coordenadas válidas.' },
        400
      );
    }

    let speciesEntries = sanitizeSoundSessionSpecies(body.species);
    if (speciesEntries.length === 0 && Array.isArray(body.speciesIds)) {
      const catalog = await getEffectiveCatalogD1(env.DB);
      const idSet = new Set(
        body.speciesIds.map((item) => String(item ?? '').trim().toUpperCase()).filter(Boolean)
      );
      const palette = ['#1b362d', '#7c4d1f', '#255264', '#693449', '#4a5a26', '#3d346b'];
      speciesEntries = catalog
        .filter((sp) => idSet.has(sp.id.toUpperCase()))
        .slice(0, 34)
        .map<SoundSessionSpeciesEntry>((sp, idx) => ({
          key: sp.scientificName.toLowerCase(),
          commonName: sp.commonName,
          scientificName: sp.scientificName,
          anidaSpeciesId: sp.id,
          plateNumber: sp.plateNumber,
          bestConfidence: 95,
          occurrencePct: 100,
          colorHex: palette[idx % palette.length],
          moments: [],
        }));
    }

    const nowIso = new Date().toISOString();
    const rawId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : '';
    const id =
      rawId && /^[A-Z0-9-]{4,48}$/i.test(rawId)
        ? rawId
        : `OFICIAL-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(3)}`;

    const session: OnlineSoundSessionRecord = {
      id,
      title,
      locality,
      lat: Math.round(lat * 1_000_000) / 1_000_000,
      lng: Math.round(lng * 1_000_000) / 1_000_000,
      week: clampNum(body.week, 1, 52, 1),
      durationSec: clampNum(body.durationSec, 1, 7200, 15),
      recordedAt:
        typeof body.recordedAt === 'string' && !Number.isNaN(Date.parse(body.recordedAt))
          ? body.recordedAt
          : nowIso,
      authorLabel: 'Taller ANIDA (Oficial)',
      audioUrl: audioCheck.url,
      species: speciesEntries,
      isOfficial: true,
    };

    await saveSoundSessionD1(env.DB, session);
    const soundSessions = await listSoundSessionsD1(env.DB);
    return jsonResponse({ ok: true, session, soundSessions }, 201);
  }

  if (action === 'admin-delete-sound-session') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!id) {
      return jsonResponse({ ok: false, message: 'ID de sesión requerido.' }, 400);
    }
    await ensureD1Ready(env.DB);
    await env.DB.prepare(`DELETE FROM sound_sessions WHERE id = ?`).bind(id).run();
    const soundSessions = await listSoundSessionsD1(env.DB);
    return jsonResponse({ ok: true, soundSessions });
  }

  if (action === 'bio-claim') {
    const plateNumber = normalizePlateNumber(body.plateNumber);
    if (!plateNumber) {
      return jsonResponse({ ok: false, message: 'Número de lámina requerido.' }, 400);
    }

    const [catalog, rawRules] = await Promise.all([
      getEffectiveCatalogD1(env.DB),
      getConfigJsonD1<ExpeditionRulesConfig>(env.DB, 'expedition_rules', DEFAULT_EXPEDITION_RULES),
    ]);
    const rules = sanitizeExpeditionRules(rawRules);
    const silentSet = new Set(rules.silentReptilePlates.map(normalizePlateNumber));

    const targetSpecies = catalog.find(
      (sp) => normalizePlateNumber(sp.plateNumber) === plateNumber
    );
    if (!targetSpecies) {
      return jsonResponse(
        { ok: false, message: `La lámina ${plateNumber} no existe en el catálogo.` },
        404
      );
    }
    if (silentSet.has(plateNumber)) {
      return jsonResponse(
        {
          ok: false,
          silentReptile: true,
          message:
            'Los reptiles silenciosos (Láminas 13 y 14) se desbloquean al completar la Expedición Bioacústica y enviar el cierre de Ciencia Ciudadana.',
        },
        400
      );
    }

    const rawCollector = body.collector as
      | { name?: string; email?: string; whatsapp?: string }
      | undefined;
    const suppliedName = typeof rawCollector?.name === 'string' ? rawCollector.name.trim().slice(0, 120) : '';
    const suppliedEmail =
      typeof rawCollector?.email === 'string' ? rawCollector.email.trim().slice(0, 160) : '';
    const suppliedWhatsapp =
      typeof rawCollector?.whatsapp === 'string' ? rawCollector.whatsapp.trim().slice(0, 40) : '';

    let albumCode =
      typeof body.albumCode === 'string' ? body.albumCode.trim().toUpperCase() : '';
    const nowIso = new Date().toISOString();
    let collector: CollectorRecord;

    if (albumCode) {
      const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
        .bind(albumCode)
        .first<Record<string, unknown>>();
      if (!colRow) {
        return jsonResponse(
          { ok: false, message: `No encontramos un álbum registrado con el código "${albumCode}".` },
          404
        );
      }
      collector = mapDbRowToCollector(colRow);
      await ensureCollectorExpeditionMapD1(env.DB, collector, catalog, rules);
    } else {
      albumCode = generateAlbumCode();
      for (let attempt = 0; attempt < 8; attempt++) {
        const exists = await env.DB.prepare(`SELECT album_code FROM collectors WHERE album_code = ?`)
          .bind(albumCode)
          .first();
        if (!exists) break;
        albumCode = generateAlbumCode();
      }
      const expMap = generateExpeditionMap(catalog, rules);
      const initialName = suppliedName || 'Explorador Bioacústico';
      await env.DB.prepare(
        `INSERT INTO collectors (album_code, name, email, whatsapp, pieces_validated, species_names_json, first_origin_category, subsequent_commercial_count, created_at, expedition_map_json, bio_plates_json)
         VALUES (?, ?, ?, ?, 0, '[]', 'promocional', 0, ?, ?, '[]')`
      )
        .bind(
          albumCode,
          initialName,
          suppliedEmail,
          suppliedWhatsapp,
          nowIso,
          JSON.stringify(expMap)
        )
        .run();

      collector = {
        albumCode,
        name: initialName,
        email: suppliedEmail,
        whatsapp: suppliedWhatsapp,
        piecesValidated: 0,
        speciesNames: [],
        firstOriginCategory: 'promocional',
        subsequentCommercialCount: 0,
        createdAt: nowIso,
        expeditionMap: expMap,
        bioPlates: [],
      };
    }

    const createdMs = Date.parse(collector.createdAt);
    const elapsedMs = Number.isFinite(createdMs) ? Math.max(0, Date.now() - createdMs) : 0;
    const elapsedDaysExact = elapsedMs / 86400000;
    if (elapsedDaysExact > rules.maxDays) {
      return jsonResponse(
        {
          ok: false,
          expired: true,
          message: 'El plazo de expedición ha cerrado. Puedes iniciar una nueva expedición.',
        },
        400
      );
    }
    const remainingDays = Math.max(0, Math.ceil(rules.maxDays - elapsedDaysExact));

    const expMap = await ensureCollectorExpeditionMapD1(env.DB, collector, catalog, rules);
    const blockEntries: Array<{ key: 'block1' | 'block2' | 'block3' | 'block4'; label: string }> = [
      { key: 'block1', label: 'Bloque 1' },
      { key: 'block2', label: 'Bloque 2' },
      { key: 'block3', label: 'Bloque 3' },
      { key: 'block4', label: 'Bloque 4' },
    ];

    let platesToAdd: string[] = [plateNumber];
    let unlockedBlockName: string | undefined;
    for (const blk of blockEntries) {
      if (normalizePlateNumber(expMap.keyPlates[blk.key]) === plateNumber) {
        platesToAdd = expMap[blk.key].map(normalizePlateNumber).filter((p) => !silentSet.has(p));
        unlockedBlockName = blk.label;
        break;
      }
    }
    if (!platesToAdd.includes(plateNumber)) {
      platesToAdd.push(plateNumber);
    }

    const bioSet = new Set((collector.bioPlates ?? []).map(normalizePlateNumber).filter(Boolean));
    let newlyUnlockedCount = 0;
    for (const p of platesToAdd) {
      if (!silentSet.has(p) && !bioSet.has(p)) {
        bioSet.add(p);
        newlyUnlockedCount += 1;
      }
    }

    const platesToAddSet = new Set(platesToAdd);
    const unlockedSpecies = catalog.filter((sp) =>
      platesToAddSet.has(normalizePlateNumber(sp.plateNumber))
    );

    const speciesNames = [...(collector.speciesNames ?? [])];
    for (const sp of unlockedSpecies) {
      if (!speciesNames.includes(sp.commonName)) {
        speciesNames.push(sp.commonName);
      }
    }

    const nextName =
      suppliedName && (!collector.name || collector.name === 'Explorador Bioacústico')
        ? suppliedName
        : collector.name;
    const nextEmail = suppliedEmail || collector.email;
    const nextWhatsapp = suppliedWhatsapp || collector.whatsapp;

    await env.DB.prepare(
      `UPDATE collectors SET bio_plates_json = ?, species_names_json = ?, name = ?, email = ?, whatsapp = ? WHERE album_code = ?`
    )
      .bind(
        JSON.stringify(Array.from(bioSet)),
        JSON.stringify(speciesNames),
        nextName,
        nextEmail,
        nextWhatsapp,
        albumCode
      )
      .run();

    const rawGps = body.gps as { lat?: unknown; lng?: unknown; locality?: unknown } | undefined;
    if (rawGps) {
      const lat = Number(rawGps.lat);
      const lng = Number(rawGps.lng);
      if (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
      ) {
        const locality =
          typeof rawGps.locality === 'string' && rawGps.locality.trim()
            ? rawGps.locality.trim().slice(0, 120)
            : 'Corredor Secano Costero';
        const sightingId = `BIO-${albumCode}-${plateNumber}-${Date.now()}`;
        await env.DB.prepare(
          `INSERT INTO sightings (id, species_id, common_name, scientific_name, plate_number, locality, lat, lng, observed_at, notes, source, synced_at, explorer_label, album_code)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'gps', ?, ?, ?)`
        )
          .bind(
            sightingId,
            targetSpecies.id,
            targetSpecies.commonName,
            targetSpecies.scientificName,
            targetSpecies.plateNumber,
            locality,
            lat,
            lng,
            nowIso,
            `Registro bioacústico · Álbum ${albumCode}`,
            nowIso,
            nextName || `Álbum ${albumCode}`,
            albumCode
          )
          .run();
        await setConfigJsonD1(env.DB, 'last_sync_timestamp', nowIso);
      }
    }

    return jsonResponse({
      ok: true,
      albumCode,
      unlockedSpecies,
      newlyUnlockedCount,
      totalBioCount: bioSet.size,
      bioPlateNumbers: Array.from(bioSet),
      ...(unlockedBlockName ? { unlockedBlockName } : {}),
      remainingDays,
    });
  }

  if (action === 'bio-close-science') {
    const albumCode =
      typeof body.albumCode === 'string' ? body.albumCode.trim().toUpperCase() : '';
    const originCity =
      typeof body.originCity === 'string' ? body.originCity.trim().slice(0, 120) : '';
    const ageRange =
      typeof body.ageRange === 'string' ? body.ageRange.trim().slice(0, 60) : '';
    const groupMode =
      typeof body.groupMode === 'string' ? body.groupMode.trim().slice(0, 60) : '';
    const testimony =
      typeof body.testimony === 'string' ? body.testimony.trim().slice(0, 1000) : '';

    if (!albumCode) {
      return jsonResponse({ ok: false, message: 'Código de álbum ANIDA requerido.' }, 400);
    }
    if (!originCity || !ageRange || !groupMode) {
      return jsonResponse(
        {
          ok: false,
          message: 'Completa tu ciudad de origen, rango etario y modalidad de recorrido.',
        },
        400
      );
    }

    const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
      .bind(albumCode)
      .first<Record<string, unknown>>();
    if (!colRow) {
      return jsonResponse(
        { ok: false, message: `No encontramos el álbum "${albumCode}".` },
        404
      );
    }
    const collector = mapDbRowToCollector(colRow);

    const [catalog, rawRules] = await Promise.all([
      getEffectiveCatalogD1(env.DB),
      getConfigJsonD1<ExpeditionRulesConfig>(env.DB, 'expedition_rules', DEFAULT_EXPEDITION_RULES),
    ]);
    const rules = sanitizeExpeditionRules(rawRules);
    const silentSet = new Set(rules.silentReptilePlates.map(normalizePlateNumber));
    const nonSilentPlates = catalog
      .map((sp) => normalizePlateNumber(sp.plateNumber))
      .filter((p) => Boolean(p) && !silentSet.has(p));

    const bioSet = new Set((collector.bioPlates ?? []).map(normalizePlateNumber).filter(Boolean));
    const missingPlates = nonSilentPlates.filter((p) => !bioSet.has(p));
    if (missingPlates.length > 0) {
      return jsonResponse(
        {
          ok: false,
          message: `Aún faltan ${missingPlates.length} láminas por desbloquear antes de cerrar la expedición (${bioSet.size}/${nonSilentPlates.length}).`,
          missingCount: missingPlates.length,
          totalBioCount: bioSet.size,
          requiredCount: nonSilentPlates.length,
        },
        400
      );
    }

    const createdMs = Date.parse(collector.createdAt);
    const elapsedMs = Number.isFinite(createdMs) ? Math.max(0, Date.now() - createdMs) : 0;
    const elapsedDaysExact = elapsedMs / 86400000;
    if (elapsedDaysExact > rules.maxDays && !collector.completedAt) {
      return jsonResponse(
        {
          ok: false,
          expired: true,
          message: 'El plazo de expedición ha cerrado. Puedes iniciar una nueva expedición.',
        },
        400
      );
    }

    const { elapsedDays, timeLabel } = formatExpeditionTimeLabel(elapsedMs);
    const { medalRule, medalAwarded } = evaluateExpeditionMedal(elapsedDays, rules, timeLabel);
    const completedAt = collector.completedAt || new Date().toISOString();

    await env.DB.prepare(
      `UPDATE collectors
       SET origin_city = ?, age_range = ?, group_mode = ?, testimony = ?, completed_at = ?, elapsed_days = ?, medal_awarded = ?
       WHERE album_code = ?`
    )
      .bind(
        originCity,
        ageRange,
        groupMode,
        testimony,
        completedAt,
        elapsedDays,
        medalAwarded,
        albumCode
      )
      .run();

    return jsonResponse({
      ok: true,
      albumCode,
      elapsedDays,
      timeLabel,
      medalAwarded,
      medalRule,
      magicReturnPath: `/?desbloqueo=LAGARTOS-${albumCode}`,
    });
  }

  if (action === 'bio-unlock-reptiles') {
    const albumCode =
      typeof body.albumCode === 'string' ? body.albumCode.trim().toUpperCase() : '';
    if (!albumCode) {
      return jsonResponse({ ok: false, message: 'Código de álbum ANIDA requerido.' }, 400);
    }

    const colRow = await env.DB.prepare(`SELECT * FROM collectors WHERE album_code = ?`)
      .bind(albumCode)
      .first<Record<string, unknown>>();
    if (!colRow) {
      return jsonResponse(
        { ok: false, message: `No encontramos el álbum "${albumCode}".` },
        404
      );
    }
    const collector = mapDbRowToCollector(colRow);
    if (!collector.completedAt) {
      return jsonResponse(
        {
          ok: false,
          message:
            'Primero debes completar las 32 láminas bioacústicas y enviar el formulario de Ciencia Ciudadana.',
        },
        400
      );
    }

    const [catalog, rawRules] = await Promise.all([
      getEffectiveCatalogD1(env.DB),
      getConfigJsonD1<ExpeditionRulesConfig>(env.DB, 'expedition_rules', DEFAULT_EXPEDITION_RULES),
    ]);
    const rules = sanitizeExpeditionRules(rawRules);
    const silentSet = new Set(rules.silentReptilePlates.map(normalizePlateNumber));
    const reptileSpecies = catalog.filter((sp) =>
      silentSet.has(normalizePlateNumber(sp.plateNumber))
    );

    const bioSet = new Set((collector.bioPlates ?? []).map(normalizePlateNumber).filter(Boolean));
    for (const p of silentSet) {
      bioSet.add(p);
    }
    const speciesNames = [...(collector.speciesNames ?? [])];
    for (const sp of reptileSpecies) {
      if (!speciesNames.includes(sp.commonName)) {
        speciesNames.push(sp.commonName);
      }
    }

    await env.DB.prepare(
      `UPDATE collectors SET reptiles_unlocked = 1, bio_plates_json = ?, species_names_json = ? WHERE album_code = ?`
    )
      .bind(JSON.stringify(Array.from(bioSet)), JSON.stringify(speciesNames), albumCode)
      .run();

    const elapsedMs =
      typeof collector.elapsedDays === 'number' && Number.isFinite(collector.elapsedDays)
        ? collector.elapsedDays * 86400000
        : Math.max(0, Date.parse(collector.completedAt) - Date.parse(collector.createdAt));
    const { elapsedDays, timeLabel } = formatExpeditionTimeLabel(elapsedMs);

    return jsonResponse({
      ok: true,
      albumCode,
      unlockedSpecies: reptileSpecies,
      bioPlateNumbers: Array.from(bioSet),
      medalAwarded: collector.medalAwarded || '',
      elapsedDays,
      timeLabel,
    });
  }

  if (action === 'admin-record-nfc-write') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const row = await env.DB.prepare(`SELECT * FROM field_codes WHERE code = ?`)
      .bind(code)
      .first<Record<string, unknown>>();
    if (!code || !row) {
      return jsonResponse({ ok: false, message: 'Token no encontrado en inventario.' }, 404);
    }
    const piece = mapDbRowToPiece(row);
    const uid =
      typeof body.nfcTagUid === 'string' && body.nfcTagUid.trim()
        ? body.nfcTagUid.trim().toUpperCase()
        : piece.nfcTagUid;
    piece.nfcTagUid = uid;
    if (typeof body.nfcProtected === 'boolean') piece.nfcProtected = body.nfcProtected;
    piece.nfcWrittenAt = new Date().toISOString();
    await env.DB.prepare(
      `UPDATE field_codes SET nfc_tag_uid = ?, nfc_protected = ?, nfc_written_at = ? WHERE code = ?`
    )
      .bind(piece.nfcTagUid ?? null, piece.nfcProtected ? 1 : 0, piece.nfcWrittenAt, piece.code)
      .run();
    return jsonResponse({ ok: true, piece });
  }

  if (action === 'admin-revoke-code') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const rawCode = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    if (!rawCode) return jsonResponse({ ok: false, message: 'Token no encontrado.' }, 404);
    await env.DB.prepare(`DELETE FROM field_codes WHERE code = ?`).bind(rawCode).run();
    return jsonResponse({ ok: true, revokedCode: rawCode });
  }

  if (action === 'admin-sync') {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse({ ok: false, message: 'Clave maestra requerida o inválida.' }, 403);
    }
    const incoming = Array.isArray(body.sightings) ? body.sightings : [];
    const nowIso = new Date().toISOString();
    let addedCount = 0;

    for (const item of incoming as Array<Record<string, unknown>>) {
      const id = typeof item?.id === 'string' ? item.id.trim() : '';
      const speciesId = typeof item?.speciesId === 'string' ? item.speciesId.trim() : '';
      const locality = typeof item?.locality === 'string' ? item.locality.trim() : '';
      const lat = Number(item?.lat);
      const lng = Number(item?.lng);
      if (!id || !speciesId || !locality || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const exists = await env.DB.prepare(`SELECT id FROM sightings WHERE id = ?`).bind(id).first();
      if (!exists) addedCount += 1;
      await env.DB.prepare(
        `INSERT OR REPLACE INTO sightings (id, species_id, common_name, scientific_name, plate_number, locality, lat, lng, observed_at, notes, source, photo_data_url, sound_session_id, synced_at, explorer_label)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          id,
          speciesId,
          String(item?.commonName ?? speciesId),
          String(item?.scientificName ?? ''),
          String(item?.plateNumber ?? '00'),
          locality,
          lat,
          lng,
          typeof item?.observedAt === 'string' && item.observedAt ? item.observedAt : nowIso,
          typeof item?.notes === 'string' ? item.notes.slice(0, 300) : '',
          item?.source === 'gps' ? 'gps' : 'manual',
          typeof item?.photoDataUrl === 'string' && item.photoDataUrl.startsWith('data:image/')
            ? item.photoDataUrl.slice(0, 1_500_000)
            : null,
          typeof item?.soundSessionId === 'string' && item.soundSessionId.trim()
            ? item.soundSessionId.trim().slice(0, 64)
            : null,
          nowIso,
          typeof item?.explorerLabel === 'string' && item.explorerLabel
            ? item.explorerLabel
            : 'Explorador (Visitante)'
        )
        .run();
    }

    await setConfigJsonD1(env.DB, 'last_sync_timestamp', nowIso);
    const [summary, catalog] = await Promise.all([
      buildSightingsSummaryD1(env.DB),
      getEffectiveCatalogD1(env.DB),
    ]);
    return jsonResponse({
      ok: true,
      addedCount,
      d1Status: 'Sincronizado (D1)',
      r2PlatesVerified: catalog.filter((s) => Boolean(s.svgUrl)).length,
      r2AudioVerified: catalog.filter((s) => Boolean(s.acoustic?.audioUrl)).length,
      ...summary,
    });
  }

  return jsonResponse({ error: 'Acción POST no reconocida en /api.' }, 400);
}
