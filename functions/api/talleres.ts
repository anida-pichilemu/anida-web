import {
  ensureD1Ready,
  isValidAdminRequest,
  jsonResponse,
  listCollectorsD1,
  listFieldCodesD1,
  normalizePlateNumber,
  type D1Database,
  type PagesContext,
} from '../_shared';

export interface HuinchaRecord {
  id: number;
  mensaje: string;
  url_accion: string | null;
  activo: number;
  actualizado_en: string;
}

export interface TallerRecord {
  id: number;
  titulo: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  descripcion: string | null;
  cupos_texto: string | null;
  url_inscripcion: string | null;
  activo: number;
  creado_en: string;
}

export interface InscripcionRecord {
  id: number;
  taller_id: number;
  nombre: string;
  contacto: string;
  comuna: string | null;
  asistio: number;
  fecha_asistencia: string | null;
  creado_en: string;
  taller_titulo?: string | null;
  taller_fecha?: string | null;
  taller_hora?: string | null;
  taller_lugar?: string | null;
  taller_activo?: number | null;
  tiene_album?: boolean;
  laminas_desbloqueadas?: number;
  album_completo?: boolean;
  nombre_album?: string | null;
}

const TOTAL_ALBUM_SPECIES = 34;

function normalizeContactoForDedup(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  const digitsOnly = trimmed.replace(/\D/g, '');
  return digitsOnly.length >= 6 ? digitsOnly : trimmed.replace(/\s+/g, '');
}

function normalizeEmailMatch(raw: string | null | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim().toLowerCase();
  return trimmed.includes('@') ? trimmed : '';
}

function normalizePhoneMatchKeys(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8) return [];
  const keys = [digits];
  // Match Chilean mobile numbers entered with or without +56 / 56 country code
  if (digits.length === 11 && digits.startsWith('569')) {
    keys.push(digits.slice(2));
  } else if (digits.length === 9 && digits.startsWith('9')) {
    keys.push(`56${digits}`);
  } else if (digits.length > 9) {
    keys.push(digits.slice(-9));
  }
  return Array.from(new Set(keys));
}

function normalizeNameCompare(raw: string | null | undefined): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

interface AlbumMatchInfo {
  albumCode: string;
  name: string;
  unlockedCount: number;
  completed: boolean;
}

function pickBetterAlbumMatch(
  current: AlbumMatchInfo | undefined,
  candidate: AlbumMatchInfo
): AlbumMatchInfo {
  if (!current) return candidate;
  if (candidate.unlockedCount !== current.unlockedCount) {
    return candidate.unlockedCount > current.unlockedCount ? candidate : current;
  }
  if (candidate.completed !== current.completed) {
    return candidate.completed ? candidate : current;
  }
  return current;
}

function sanitizeOptionalActionUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return trimmed.slice(0, 500);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    return null;
  }
  return null;
}

async function ensureTalleresTables(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS anida_huincha (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mensaje TEXT NOT NULL,
        url_accion TEXT,
        activo INTEGER DEFAULT 0,
        actualizado_en DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS anida_talleres (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo TEXT NOT NULL,
        fecha TEXT NOT NULL,
        hora TEXT,
        lugar TEXT NOT NULL,
        descripcion TEXT,
        cupos_texto TEXT,
        url_inscripcion TEXT,
        activo INTEGER DEFAULT 1,
        creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ),
    db.prepare(
      `CREATE TABLE IF NOT EXISTS anida_inscripciones (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        taller_id INTEGER NOT NULL,
        nombre TEXT NOT NULL,
        contacto TEXT NOT NULL,
        comuna TEXT,
        asistio INTEGER DEFAULT 0,
        fecha_asistencia DATETIME,
        creado_en DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ),
  ]);
}

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: true, huincha: null, talleres: [] });
  }

  const url = new URL(request.url);
  const wantAll =
    url.searchParams.get('includeInactive') === '1' && isValidAdminRequest(request, env);

  try {
    await ensureTalleresTables(env.DB);

    const huinchaRow = wantAll
      ? await env.DB
          .prepare(`SELECT id, mensaje, url_accion, activo, actualizado_en FROM anida_huincha ORDER BY id DESC LIMIT 1`)
          .first<HuinchaRecord>()
      : await env.DB
          .prepare(`SELECT id, mensaje, url_accion, activo, actualizado_en FROM anida_huincha WHERE activo = 1 ORDER BY id DESC LIMIT 1`)
          .first<HuinchaRecord>();

    const talleresRes = wantAll
      ? await env.DB
          .prepare(`SELECT id, titulo, fecha, hora, lugar, descripcion, cupos_texto, url_inscripcion, activo, creado_en FROM anida_talleres ORDER BY activo DESC, fecha ASC, id DESC LIMIT 100`)
          .all<TallerRecord>()
      : await env.DB
          .prepare(`SELECT id, titulo, fecha, hora, lugar, descripcion, cupos_texto, url_inscripcion, activo, creado_en FROM anida_talleres WHERE activo = 1 ORDER BY fecha ASC, id DESC LIMIT 50`)
          .all<TallerRecord>();

    return jsonResponse({
      ok: true,
      huincha: huinchaRow ?? null,
      talleres: talleresRes.results ?? [],
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error consultando talleres.';
    return jsonResponse({ ok: false, message: msg, huincha: null, talleres: [] }, 500);
  }
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isValidAdminRequest(request, env)) {
    return jsonResponse(
      { ok: false, message: 'No autorizado. Verifica tu clave de administrador.' },
      401
    );
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'Base de datos no disponible.' }, 503);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, message: 'Cuerpo JSON inválido.' }, 400);
  }

  const accion = typeof body.accion === 'string' ? body.accion.trim() : '';

  try {
    await ensureTalleresTables(env.DB);

    if (accion === 'guardar_huincha') {
      const mensaje = typeof body.mensaje === 'string' ? body.mensaje.trim().slice(0, 280) : '';
      const activo = body.activo === true || Number(body.activo) === 1 ? 1 : 0;
      const urlAccion = sanitizeOptionalActionUrl(body.url_accion);

      if (activo === 1 && !mensaje) {
        return jsonResponse(
          { ok: false, message: 'Escribe un mensaje para activar la huincha superior.' },
          400
        );
      }

      const existing = await env.DB
        .prepare(`SELECT id FROM anida_huincha ORDER BY id DESC LIMIT 1`)
        .first<{ id: number }>();

      let huinchaId: number | null = null;
      if (existing?.id) {
        await env.DB
          .prepare(
            `UPDATE anida_huincha SET mensaje = ?, url_accion = ?, activo = ?, actualizado_en = datetime('now') WHERE id = ?`
          )
          .bind(mensaje, urlAccion, activo, existing.id)
          .run();
        huinchaId = existing.id;
      } else {
        const res = await env.DB
          .prepare(
            `INSERT INTO anida_huincha (mensaje, url_accion, activo, actualizado_en) VALUES (?, ?, ?, datetime('now'))`
          )
          .bind(mensaje, urlAccion, activo)
          .run();
        huinchaId =
          typeof res.meta?.last_row_id === 'number' ? res.meta.last_row_id : null;
      }

      const saved = await env.DB
        .prepare(`SELECT id, mensaje, url_accion, activo, actualizado_en FROM anida_huincha WHERE id = ?`)
        .bind(huinchaId ?? 1)
        .first<HuinchaRecord>();

      return jsonResponse({ ok: true, huincha: saved ?? null });
    }

    if (accion === 'crear_taller') {
      const titulo = typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 140) : '';
      const fecha = typeof body.fecha === 'string' ? body.fecha.trim().slice(0, 60) : '';
      const hora = typeof body.hora === 'string' && body.hora.trim() ? body.hora.trim().slice(0, 40) : null;
      const lugar = typeof body.lugar === 'string' ? body.lugar.trim().slice(0, 120) : '';
      const descripcion =
        typeof body.descripcion === 'string' && body.descripcion.trim()
          ? body.descripcion.trim().slice(0, 600)
          : null;
      const cuposTexto =
        typeof body.cupos_texto === 'string' && body.cupos_texto.trim()
          ? body.cupos_texto.trim().slice(0, 80)
          : null;
      const urlInscripcion = sanitizeOptionalActionUrl(body.url_inscripcion);
      const activo = body.activo === false || Number(body.activo) === 0 ? 0 : 1;

      if (!titulo || !fecha || !lugar) {
        return jsonResponse(
          { ok: false, message: 'Completa al menos título, fecha y lugar del taller.' },
          400
        );
      }

      const res = await env.DB
        .prepare(
          `INSERT INTO anida_talleres (titulo, fecha, hora, lugar, descripcion, cupos_texto, url_inscripcion, activo)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(titulo, fecha, hora, lugar, descripcion, cuposTexto, urlInscripcion, activo)
        .run();

      const insertedId =
        typeof res.meta?.last_row_id === 'number' ? res.meta.last_row_id : null;
      const created = insertedId
        ? await env.DB
            .prepare(`SELECT id, titulo, fecha, hora, lugar, descripcion, cupos_texto, url_inscripcion, activo, creado_en FROM anida_talleres WHERE id = ?`)
            .bind(insertedId)
            .first<TallerRecord>()
        : null;

      return jsonResponse({ ok: true, id: insertedId, taller: created });
    }

    if (accion === 'toggle_taller') {
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ ok: false, message: 'ID de taller inválido.' }, 400);
      }
      const current = await env.DB
        .prepare(`SELECT id, activo FROM anida_talleres WHERE id = ?`)
        .bind(id)
        .first<{ id: number; activo: number }>();
      if (!current) {
        return jsonResponse({ ok: false, message: 'Taller no encontrado.' }, 404);
      }
      const nextActivo =
        typeof body.activo === 'boolean'
          ? body.activo
            ? 1
            : 0
          : body.activo === 0 || body.activo === 1
            ? Number(body.activo)
            : current.activo === 1
              ? 0
              : 1;

      await env.DB
        .prepare(`UPDATE anida_talleres SET activo = ? WHERE id = ?`)
        .bind(nextActivo, id)
        .run();

      return jsonResponse({ ok: true, id, activo: nextActivo });
    }

    if (accion === 'eliminar_taller') {
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) {
        return jsonResponse({ ok: false, message: 'ID de taller inválido.' }, 400);
      }
      await env.DB.prepare(`DELETE FROM anida_talleres WHERE id = ?`).bind(id).run();
      return jsonResponse({ ok: true, id, deleted: true });
    }

    return jsonResponse(
      { ok: false, message: 'Acción no reconocida para /api/talleres.' },
      400
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error procesando solicitud de talleres.';
    return jsonResponse({ ok: false, message: msg }, 500);
  }
}

export async function onRequestInscribirPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'Base de datos no disponible.' }, 503);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, message: 'Datos de inscripción inválidos.' }, 400);
  }

  const tallerId = Number(body.taller_id);
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim().slice(0, 120) : '';
  const contacto = typeof body.contacto === 'string' ? body.contacto.trim().slice(0, 120) : '';
  const comunaRaw = typeof body.comuna === 'string' ? body.comuna.trim().slice(0, 80) : '';
  const comuna = comunaRaw.length > 0 ? comunaRaw : null;

  if (!Number.isInteger(tallerId) || tallerId <= 0) {
    return jsonResponse({ ok: false, message: 'Taller inválido.' }, 400);
  }
  if (nombre.length < 2) {
    return jsonResponse({ ok: false, message: 'Ingresa tu nombre completo.' }, 400);
  }
  if (contacto.length < 5) {
    return jsonResponse({ ok: false, message: 'Ingresa un WhatsApp o correo válido.' }, 400);
  }

  try {
    await ensureTalleresTables(env.DB);

    const taller = await env.DB
      .prepare(`SELECT id, titulo, activo FROM anida_talleres WHERE id = ? AND activo = 1`)
      .bind(tallerId)
      .first<{ id: number; titulo: string; activo: number }>();

    if (!taller) {
      return jsonResponse(
        { ok: false, message: 'Este taller no está disponible o ya cerró inscripciones.' },
        404
      );
    }

    const normalizedNew = normalizeContactoForDedup(contacto);
    const existingRows = await env.DB
      .prepare(`SELECT id, contacto FROM anida_inscripciones WHERE taller_id = ?`)
      .bind(tallerId)
      .all<{ id: number; contacto: string }>();

    const isDuplicate = (existingRows.results ?? []).some(
      (row) => normalizeContactoForDedup(String(row.contacto ?? '')) === normalizedNew
    );
    if (isDuplicate) {
      return jsonResponse(
        {
          ok: false,
          duplicate: true,
          message: 'Este contacto ya se encuentra inscrito en este taller.',
        },
        409
      );
    }

    const insertRes = await env.DB
      .prepare(
        `INSERT INTO anida_inscripciones (taller_id, nombre, contacto, comuna, asistio)
         VALUES (?, ?, ?, ?, 0)`
      )
      .bind(tallerId, nombre, contacto, comuna)
      .run();

    const insertedId =
      typeof insertRes.meta?.last_row_id === 'number' ? insertRes.meta.last_row_id : null;

    return jsonResponse({
      ok: true,
      id: insertedId,
      mensaje: '¡Inscripción confirmada! Te esperamos en el taller.',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error registrando la inscripción.';
    return jsonResponse({ ok: false, message: msg }, 500);
  }
}

export async function onRequestInscripcionesGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isValidAdminRequest(request, env)) {
    return jsonResponse(
      { ok: false, message: 'No autorizado. Verifica tu clave de administrador.' },
      401
    );
  }
  if (!env.DB) {
    return jsonResponse({ ok: true, inscripciones: [] });
  }

  const url = new URL(request.url);
  const rawTallerId = url.searchParams.get('taller_id');
  const filterTallerId =
    rawTallerId && /^\d+$/.test(rawTallerId) ? Number(rawTallerId) : null;

  try {
    await ensureTalleresTables(env.DB);

    const baseSelect = `
      SELECT
        i.id,
        i.taller_id,
        i.nombre,
        i.contacto,
        i.comuna,
        i.asistio,
        i.fecha_asistencia,
        i.creado_en,
        t.titulo AS taller_titulo,
        t.fecha AS taller_fecha,
        t.hora AS taller_hora,
        t.lugar AS taller_lugar,
        t.activo AS taller_activo
      FROM anida_inscripciones i
      LEFT JOIN anida_talleres t ON t.id = i.taller_id
    `;

    const res =
      filterTallerId && filterTallerId > 0
        ? await env.DB
            .prepare(`${baseSelect} WHERE i.taller_id = ? ORDER BY i.creado_en DESC, i.id DESC LIMIT 1000`)
            .bind(filterTallerId)
            .all<InscripcionRecord>()
        : await env.DB
            .prepare(`${baseSelect} ORDER BY i.creado_en DESC, i.id DESC LIMIT 1000`)
            .all<InscripcionRecord>();

    const rows = res.results ?? [];

    // Build album lookup maps once from collectors & validated field_codes
    const byEmail = new Map<string, AlbumMatchInfo>();
    const byPhone = new Map<string, AlbumMatchInfo>();
    const byAlbumCode = new Map<string, AlbumMatchInfo>();

    try {
      await ensureD1Ready(env.DB);
      const [collectors, fieldCodes] = await Promise.all([
        listCollectorsD1(env.DB),
        listFieldCodesD1(env.DB),
      ]);

      const platesByAlbum = new Map<string, Set<string>>();
      const validatedPiecesByEmail = new Map<string, { name: string; plates: Set<string> }>();
      const validatedPiecesByPhone = new Map<string, { name: string; plates: Set<string> }>();

      for (const piece of fieldCodes) {
        if (piece.status !== 'Validado') continue;
        const normalizedPlates = (piece.plates ?? [])
          .map(normalizePlateNumber)
          .filter(Boolean);

        if (piece.albumCode) {
          const codeKey = piece.albumCode.trim().toUpperCase();
          let set = platesByAlbum.get(codeKey);
          if (!set) {
            set = new Set<string>();
            platesByAlbum.set(codeKey, set);
          }
          for (const pl of normalizedPlates) set.add(pl);
        }

        const pEmail = normalizeEmailMatch(piece.collectorEmail);
        if (pEmail) {
          const cur = validatedPiecesByEmail.get(pEmail) ?? {
            name: (piece.collectorName ?? '').trim(),
            plates: new Set<string>(),
          };
          if (!cur.name && piece.collectorName) cur.name = piece.collectorName.trim();
          for (const pl of normalizedPlates) cur.plates.add(pl);
          validatedPiecesByEmail.set(pEmail, cur);
        }

        for (const phoneKey of normalizePhoneMatchKeys(piece.collectorWhatsapp)) {
          const cur = validatedPiecesByPhone.get(phoneKey) ?? {
            name: (piece.collectorName ?? '').trim(),
            plates: new Set<string>(),
          };
          if (!cur.name && piece.collectorName) cur.name = piece.collectorName.trim();
          for (const pl of normalizedPlates) cur.plates.add(pl);
          validatedPiecesByPhone.set(phoneKey, cur);
        }
      }

      for (const col of collectors) {
        const codeKey = col.albumCode.trim().toUpperCase();
        const uniquePlates = new Set<string>();
        for (const bp of col.bioPlates ?? []) {
          const norm = normalizePlateNumber(bp);
          if (norm) uniquePlates.add(norm);
        }
        const linkedPiecePlates = platesByAlbum.get(codeKey);
        if (linkedPiecePlates) {
          for (const pl of linkedPiecePlates) uniquePlates.add(pl);
        }

        const speciesNamesCount = Array.isArray(col.speciesNames)
          ? col.speciesNames.filter((s) => Boolean(String(s ?? '').trim())).length
          : 0;
        const unlockedCount = Math.min(
          TOTAL_ALBUM_SPECIES,
          Math.max(uniquePlates.size, speciesNamesCount)
        );
        const matchInfo: AlbumMatchInfo = {
          albumCode: col.albumCode,
          name: (col.name ?? '').trim(),
          unlockedCount,
          completed: unlockedCount >= TOTAL_ALBUM_SPECIES,
        };

        byAlbumCode.set(codeKey, pickBetterAlbumMatch(byAlbumCode.get(codeKey), matchInfo));

        const emailKey = normalizeEmailMatch(col.email);
        if (emailKey) {
          byEmail.set(emailKey, pickBetterAlbumMatch(byEmail.get(emailKey), matchInfo));
        }

        for (const phoneKey of normalizePhoneMatchKeys(col.whatsapp)) {
          byPhone.set(phoneKey, pickBetterAlbumMatch(byPhone.get(phoneKey), matchInfo));
        }
      }

      // Fallback: validated pieces whose email/phone is not yet in collectors map
      for (const [emailKey, pieceData] of validatedPiecesByEmail.entries()) {
        if (!byEmail.has(emailKey)) {
          const unlockedCount = Math.min(TOTAL_ALBUM_SPECIES, pieceData.plates.size);
          byEmail.set(emailKey, {
            albumCode: '',
            name: pieceData.name,
            unlockedCount,
            completed: unlockedCount >= TOTAL_ALBUM_SPECIES,
          });
        }
      }
      for (const [phoneKey, pieceData] of validatedPiecesByPhone.entries()) {
        if (!byPhone.has(phoneKey)) {
          const unlockedCount = Math.min(TOTAL_ALBUM_SPECIES, pieceData.plates.size);
          byPhone.set(phoneKey, {
            albumCode: '',
            name: pieceData.name,
            unlockedCount,
            completed: unlockedCount >= TOTAL_ALBUM_SPECIES,
          });
        }
      }
    } catch {
      // If album tables are unavailable, keep returning inscriptions cleanly without failing
    }

    const enriched: InscripcionRecord[] = rows.map((row) => {
      const contactRaw = String(row.contacto ?? '').trim();
      const emailKey = normalizeEmailMatch(contactRaw);
      const codeKey = contactRaw.toUpperCase();
      let matched: AlbumMatchInfo | undefined;

      if (emailKey) {
        matched = byEmail.get(emailKey);
      } else {
        for (const phoneKey of normalizePhoneMatchKeys(contactRaw)) {
          const found = byPhone.get(phoneKey);
          if (found) matched = pickBetterAlbumMatch(matched, found);
        }
        if (!matched && byAlbumCode.has(codeKey)) {
          matched = byAlbumCode.get(codeKey);
        }
      }

      if (!matched) {
        return {
          ...row,
          tiene_album: false,
          laminas_desbloqueadas: 0,
          album_completo: false,
          nombre_album: null,
        };
      }

      const differs =
        matched.name.length > 0 &&
        normalizeNameCompare(matched.name) !== normalizeNameCompare(row.nombre);

      return {
        ...row,
        tiene_album: true,
        laminas_desbloqueadas: matched.unlockedCount,
        album_completo: matched.completed,
        nombre_album: differs ? matched.name : null,
      };
    });

    return jsonResponse({
      ok: true,
      inscripciones: enriched,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error consultando inscripciones.';
    return jsonResponse({ ok: false, message: msg, inscripciones: [] }, 500);
  }
}

export async function onRequestAsistenciaPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isValidAdminRequest(request, env)) {
    return jsonResponse(
      { ok: false, message: 'No autorizado. Verifica tu clave de administrador.' },
      401
    );
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'Base de datos no disponible.' }, 503);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, message: 'Cuerpo JSON inválido.' }, 400);
  }

  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, message: 'ID de inscripción inválido.' }, 400);
  }

  const asistio = body.asistio === true || Number(body.asistio) === 1 ? 1 : 0;

  try {
    await ensureTalleresTables(env.DB);

    const existing = await env.DB
      .prepare(`SELECT id FROM anida_inscripciones WHERE id = ?`)
      .bind(id)
      .first<{ id: number }>();

    if (!existing) {
      return jsonResponse({ ok: false, message: 'Inscripción no encontrada.' }, 404);
    }

    if (asistio === 1) {
      await env.DB
        .prepare(
          `UPDATE anida_inscripciones SET asistio = 1, fecha_asistencia = CURRENT_TIMESTAMP WHERE id = ?`
        )
        .bind(id)
        .run();
    } else {
      await env.DB
        .prepare(`UPDATE anida_inscripciones SET asistio = 0, fecha_asistencia = NULL WHERE id = ?`)
        .bind(id)
        .run();
    }

    const updated = await env.DB
      .prepare(`SELECT id, asistio, fecha_asistencia FROM anida_inscripciones WHERE id = ?`)
      .bind(id)
      .first<{ id: number; asistio: number; fecha_asistencia: string | null }>();

    return jsonResponse({
      ok: true,
      id,
      asistio: updated?.asistio ?? asistio,
      fecha_asistencia: updated?.fecha_asistencia ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error actualizando asistencia.';
    return jsonResponse({ ok: false, message: msg }, 500);
  }
}
