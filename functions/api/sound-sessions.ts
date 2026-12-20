import { jsonResponse, listSoundSessionsD1, type PagesContext } from '../_shared';

const LOCAL_ONLY_MESSAGE =
  'Las grabaciones de visitantes no se suben a Cloudflare R2. Para compartir una sesión comunitaria en el mapa, registra un enlace externo https:// en /api/sightings.';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const { env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'D1 (DB) no configurado.' }, 500);
  }
  const sessions = await listSoundSessionsD1(env.DB);
  return jsonResponse({ ok: true, sessions });
}

export async function onRequestPost(_context: PagesContext): Promise<Response> {
  return jsonResponse(
    {
      ok: false,
      localOnly: true,
      message: LOCAL_ONLY_MESSAGE,
    },
    410
  );
}
