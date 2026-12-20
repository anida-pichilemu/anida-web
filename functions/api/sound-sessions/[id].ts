import { jsonResponse, type PagesContext } from '../../_shared';

const LOCAL_ONLY_MESSAGE =
  'Las grabaciones de visitantes son 100% locales en el dispositivo donde fueron capturadas y no se almacenan en Cloudflare.';

export async function onRequestGet(_context: PagesContext<{ id: string }>): Promise<Response> {
  return jsonResponse({ ok: false, localOnly: true, message: LOCAL_ONLY_MESSAGE }, 410);
}

export async function onRequestDelete(_context: PagesContext<{ id: string }>): Promise<Response> {
  return jsonResponse({ ok: false, localOnly: true, message: LOCAL_ONLY_MESSAGE }, 410);
}
