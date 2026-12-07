import { jsonResponse, type PagesContext } from '../_shared';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const url = new URL(context.request.url);
  const q = String(url.searchParams.get('q') || url.searchParams.get('scientificName') || '').trim();
  if (!q) {
    return jsonResponse({ ok: false, message: 'Parámetro q o scientificName requerido.' }, 400);
  }
  const cleanKey = q.toLowerCase();

  let foundPhoto: string | null = null;
  let foundExtract = '';
  let foundCommon: string | undefined = undefined;

  try {
    const inatUrls = [
      `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q)}&taxon_id=3&locale=es&preferred_place_id=7182&per_page=4&is_active=true`,
      `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q)}&locale=es&preferred_place_id=7182&per_page=3`,
    ];
    for (const inatUrl of inatUrls) {
      const resp = await fetch(inatUrl, {
        headers: {
          'User-Agent': 'AnidaBioacoustics/2.0 (https://anida.cl; edu@anida.cl)',
          Accept: 'application/json',
        },
      });
      if (!resp.ok) continue;
      const data = (await resp.json()) as {
        results?: Array<{
          name?: string;
          preferred_common_name?: string;
          default_photo?: { medium_url?: string; url?: string };
        }>;
      };
      const results = Array.isArray(data.results) ? data.results : [];
      const exact =
        results.find(
          (r) =>
            r.name?.trim().toLowerCase() === cleanKey &&
            (r.default_photo?.medium_url || r.default_photo?.url)
        ) ?? results.find((r) => Boolean(r.default_photo?.medium_url || r.default_photo?.url));

      if (exact) {
        if (exact.default_photo?.medium_url || exact.default_photo?.url) {
          foundPhoto = exact.default_photo.medium_url || exact.default_photo.url || null;
        }
        if (
          exact.preferred_common_name &&
          exact.preferred_common_name.trim().toLowerCase() !== cleanKey
        ) {
          foundCommon = exact.preferred_common_name.trim();
        }
        if (foundPhoto) break;
      }
    }
  } catch {
    // Fallback to Wikipedia
  }

  const querySlug = encodeURIComponent(q.replace(/\s+/g, '_'));
  const langs = ['es', 'en'];
  for (const lang of langs) {
    try {
      const resp = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${querySlug}`, {
        headers: {
          'User-Agent': 'AnidaBioacoustics/2.0 (https://anida.cl; edu@anida.cl)',
          Accept: 'application/json',
        },
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          title?: string;
          thumbnail?: { source: string };
          originalimage?: { source: string };
          extract?: string;
          description?: string;
        };
        if (!foundExtract && (data.extract || data.description)) {
          foundExtract = data.extract || data.description || '';
        }
        if (
          !foundCommon &&
          lang === 'es' &&
          data.title &&
          data.title.trim().toLowerCase() !== cleanKey
        ) {
          foundCommon = data.title.trim();
        }
        if (!foundPhoto && (data.originalimage?.source || data.thumbnail?.source)) {
          foundPhoto = data.originalimage?.source || data.thumbnail?.source || null;
        }
        if (foundExtract && foundPhoto && foundCommon) break;
      }
    } catch {
      // Fallback to next language
    }
  }

  return jsonResponse(
    { ok: true, photoUrl: foundPhoto, extract: foundExtract, commonName: foundCommon },
    200,
    { 'Cache-Control': 'public, max-age=3600' }
  );
}
