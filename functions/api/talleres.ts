import { isValidAdminRequest, jsonResponse, type D1Database, type PagesContext } from '../_shared';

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
