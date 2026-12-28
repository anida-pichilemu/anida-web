import { jsonResponse, type CloudflareEnv } from './_shared';
import { onRequestGet as apiGet, onRequestPost as apiPost } from './api';
import {
  onRequestAdminApprovePost as asistenteAdminApprovePost,
  onRequestAdminGet as asistenteAdminGet,
  onRequestPost as asistentePost,
  onRequestVotePost as asistenteVotePost,
} from './api/asistente';
import { onRequestGet as birdInfoGet } from './api/bird-info';
import { onRequestGet as birdnetAssetGet } from './api/birdnet-asset';
import { onRequestPost as identifyPhotoPost } from './api/identify-photo';
import {
  onRequestAsistenciaPost as talleresAsistenciaPost,
  onRequestGet as talleresGet,
  onRequestInscribirPost as talleresInscribirPost,
  onRequestInscripcionesGet as talleresInscripcionesGet,
  onRequestPost as talleresPost,
} from './api/talleres';
import { onRequestGet as sightingsGet, onRequestPost as sightingsPost } from './api/sightings';
import {
  onRequestGet as soundSessionsGet,
  onRequestPost as soundSessionsPost,
} from './api/sound-sessions';
import {
  onRequestDelete as soundSessionDelete,
  onRequestGet as soundSessionGet,
} from './api/sound-sessions/[id]';
import { onRequestGet as soundSessionAudioGet } from './api/sound-sessions/[id]/audio';

export default {
  async fetch(request: Request, env: CloudflareEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = request.method.toUpperCase();

    if (pathname === '/api') {
      if (method === 'GET') return apiGet({ request, env, params: {} });
      if (method === 'POST') return apiPost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido en /api.' }, 405);
    }

    if (pathname === '/api/identify-photo') {
      if (method === 'POST') return identifyPhotoPost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/asistente') {
      if (method === 'POST') return asistentePost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/asistente/votar') {
      if (method === 'POST') return asistenteVotePost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/asistente/admin') {
      if (method === 'GET') return asistenteAdminGet({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/asistente/admin/aprobar') {
      if (method === 'POST') return asistenteAdminApprovePost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/talleres') {
      if (method === 'GET') return talleresGet({ request, env, params: {} });
      if (method === 'POST') return talleresPost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/talleres/inscribir') {
      if (method === 'POST') return talleresInscribirPost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/talleres/inscripciones') {
      if (method === 'GET') return talleresInscripcionesGet({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/talleres/asistencia') {
      if (method === 'POST') return talleresAsistenciaPost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/sightings') {
      if (method === 'GET') return sightingsGet({ request, env, params: {} });
      if (method === 'POST') return sightingsPost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/bird-info') {
      if (method === 'GET') return birdInfoGet({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/birdnet-asset') {
      if (method === 'GET') return birdnetAssetGet({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname === '/api/sound-sessions') {
      if (method === 'GET') return soundSessionsGet({ request, env, params: {} });
      if (method === 'POST') return soundSessionsPost({ request, env, params: {} });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    const audioMatch = pathname.match(/^\/api\/sound-sessions\/([^/]+)\/audio$/);
    if (audioMatch) {
      if (method === 'GET') {
        return soundSessionAudioGet({
          request,
          env,
          params: { id: decodeURIComponent(audioMatch[1]) },
        });
      }
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    const sessionMatch = pathname.match(/^\/api\/sound-sessions\/([^/]+)$/);
    if (sessionMatch) {
      const id = decodeURIComponent(sessionMatch[1]);
      if (method === 'GET') return soundSessionGet({ request, env, params: { id } });
      if (method === 'DELETE') return soundSessionDelete({ request, env, params: { id } });
      return jsonResponse({ ok: false, message: 'Método no permitido.' }, 405);
    }

    if (pathname.startsWith('/api/')) {
      return jsonResponse({ ok: false, message: 'Endpoint API no encontrado.' }, 404);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Static assets binding (ASSETS) no configurado.', { status: 404 });
  },
};
