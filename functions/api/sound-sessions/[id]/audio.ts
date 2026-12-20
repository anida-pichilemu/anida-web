import { jsonResponse, type PagesContext } from '../../../_shared';

export async function onRequestGet(_context: PagesContext<{ id: string }>): Promise<Response> {
  return jsonResponse(
    {
      ok: false,
      localOnly: true,
      message:
        'Los audios de visitantes se reproducen, descargan y comparten 100% en forma local en el dispositivo del usuario y no se almacenan en MEDIA_BUCKET.',
    },
    410
  );
}
