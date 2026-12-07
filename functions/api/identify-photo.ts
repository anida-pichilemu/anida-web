import { getEffectiveCatalogD1, jsonResponse, type PagesContext } from '../_shared';

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return jsonResponse(
      {
        ok: false,
        message:
          'El identificador fotográfico requiere configurar la variable GEMINI_API_KEY en Cloudflare Pages.',
      },
      503
    );
  }

  let body: { imageBase64?: unknown; mimeType?: unknown } = {};
  try {
    body = (await request.json()) as { imageBase64?: unknown; mimeType?: unknown };
  } catch {
    return jsonResponse({ ok: false, message: 'Cuerpo JSON inválido.' }, 400);
  }

  const rawBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const mimeType =
    typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
      ? body.mimeType
      : 'image/jpeg';

  if (!rawBase64) {
    return jsonResponse(
      { ok: false, message: 'Adjunta o captura una fotografía para analizarla.' },
      400
    );
  }

  const base64Data = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
  const effectiveCatalog = await getEffectiveCatalogD1(env.DB);
  const catalogGuide = effectiveCatalog
    .map(
      (sp) =>
        `${sp.id} | Lámina ${sp.plateNumber} | ${sp.commonName} (${sp.scientificName}) | ${sp.series} | Rasgo: ${sp.keyTrait}`
    )
    .join('\n');

  try {
    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [
              {
                text:
                  'Eres un ornitólogo y naturalista experto en fauna de Chile central (Región de O’Higgins). Responde siempre en español naturalista claro, preciso y conciso usando exactamente los IDs del catálogo ANIDA (ej. ANIDA-04).',
              },
            ],
          },
          contents: [
            {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: base64Data,
                  },
                },
                {
                  text:
                    'Analiza esta fotografía tomada en terreno en Chile (corredor del secano costero entre Ciruelos y Pichilemu, Región de O’Higgins). ' +
                    'Compara el animal o ave observada con el catálogo oficial de especies ANIDA listado abajo y devuelve entre 1 y 3 especies candidatas ordenadas por probabilidad visual. ' +
                    'Si la foto no muestra fauna silvestre clara o corresponde a otro objeto, indícalo en el resumen pero sugiere solo coincidencias razonables si las hay (o un arreglo vacío).\n\n' +
                    `CATÁLOGO ANIDA:\n${catalogGuide}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: {
                detectedSubject: {
                  type: 'STRING',
                  description: 'Descripción breve de lo que se observa en la fotografía.',
                },
                summary: {
                  type: 'STRING',
                  description: 'Diagnóstico visual breve en español (máximo 2 oraciones).',
                },
                matches: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      id: {
                        type: 'STRING',
                        description: 'ID exacto del catálogo ANIDA, por ejemplo ANIDA-01.',
                      },
                      confidence: {
                        type: 'NUMBER',
                        description: 'Porcentaje de confianza visual entre 1 y 99.',
                      },
                      visualReasoning: {
                        type: 'STRING',
                        description:
                          'Rasgos visuales observados (plumaje, pico, silueta, coloración).',
                      },
                    },
                  },
                },
              },
            },
          },
        }),
      }
    );

    if (!geminiResp.ok) {
      const errText = await geminiResp.text().catch(() => '');
      return jsonResponse(
        {
          ok: false,
          message: `No se pudo completar el análisis visual con Gemini (${geminiResp.status}): ${errText.slice(0, 180)}`,
        },
        502
      );
    }

    const geminiJson = (await geminiResp.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '{}';
    const parsed = JSON.parse(rawText) as {
      detectedSubject?: string;
      summary?: string;
      matches?: Array<{ id?: string; confidence?: number; visualReasoning?: string }>;
    };

    const enrichedMatches = (Array.isArray(parsed.matches) ? parsed.matches : [])
      .map((m) => {
        const sp = effectiveCatalog.find(
          (item) => item.id.toUpperCase() === String(m.id ?? '').trim().toUpperCase()
        );
        if (!sp) return null;
        return {
          species: sp,
          confidence: Math.max(15, Math.min(99, Math.round(Number(m.confidence) || 65))),
          visualReasoning: m.visualReasoning || sp.fieldNote,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .slice(0, 3);

    return jsonResponse({
      ok: true,
      detectedSubject: parsed.detectedSubject || 'Observación de campo',
      summary:
        parsed.summary ||
        (enrichedMatches.length > 0
          ? `Se identificaron ${enrichedMatches.length} coincidencias probables en el catálogo ANIDA.`
          : 'No se distinguieron rasgos claros de fauna del catálogo ANIDA en esta fotografía.'),
      matches: enrichedMatches,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error analizando la fotografía.';
    return jsonResponse(
      { ok: false, message: `No se pudo completar el análisis visual con Gemini: ${msg}` },
      502
    );
  }
}
