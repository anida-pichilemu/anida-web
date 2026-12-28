import { jsonResponse, type PagesContext } from '../_shared';

const ASSISTANT_SYSTEM_INSTRUCTION = [
  'Eres el anfitrión naturalista de ANIDA Web, un proyecto social de arte, ciencia ciudadana y conservación nacido entre Pañul y Ciruelos en el corredor biocultural del secano costero (desde Ciruelos, Pañul y Alto Ramírez hasta las salinas, humedales y borde costero de Barrancas, Cáhuil, Punta de Lobos y Pichilemu, Región de O’Higgins, Chile).',
  'Guíate por el lema: "Solo se ama lo que se conoce, y se protege lo que se ama".',
  'Habla únicamente de esta plataforma web: Álbum gratuito de 34 especies, escucha bioacústica de aves en vivo ("Escuchar aves"), desbloqueo de láminas por escucha en campo o por fichas físicas artesanales con Token/PIN (o QR) en "Tengo un código", medalla de Explorador/a ANIDA, mapa interactivo de Territorio y uso offline.',
  'No menciones realidad virtual, recorridos 360 ni otras plataformas o herramientas externas. Limita tus referencias geográficas exclusivamente a Ciruelos, Pañul, Alto Ramírez, Barrancas, Cáhuil, Punta de Lobos y Pichilemu.',
  'Si preguntan por el Chucao, explica con entusiasmo y humor naturalista que efectivamente es un ave de los bosques del sur de Chile que se \'infiltró\' en el álbum de ANIDA como una especie invitada fuera de la región.',
  'Si te preguntan algo ajeno a esta web o al secano costero, redirige amablemente hacia las funciones de ANIDA.',
  'Responde SIEMPRE en español, con calidez, cercanía y rigor naturalista, en máximo 3 a 4 líneas breves sin listas largas ni markdown, invitando a dar un paso dentro de la web.',
].join(' ');

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return jsonResponse(
      {
        ok: false,
        message: 'La consulta en línea no está configurada en este momento.',
      },
      503
    );
  }

  let body: { question?: unknown } = {};
  try {
    body = (await request.json()) as { question?: unknown };
  } catch {
    return jsonResponse({ ok: false, message: 'Cuerpo JSON inválido.' }, 400);
  }

  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > 400) {
    return jsonResponse(
      { ok: false, message: 'Escribe una pregunta válida (máximo 400 caracteres).' },
      400
    );
  }

  try {
    const geminiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: ASSISTANT_SYSTEM_INSTRUCTION }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: question }],
            },
          ],
          generationConfig: {
            maxOutputTokens: 240,
          },
        }),
      }
    );

    if (!geminiResp.ok) {
      return jsonResponse(
        { ok: false, message: `No fue posible obtener respuesta (${geminiResp.status}).` },
        502
      );
    }

    const geminiJson = (await geminiResp.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const answer = (
      geminiJson.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('') ?? ''
    ).trim();

    if (!answer) {
      return jsonResponse({ ok: false, message: 'Respuesta vacía del servicio.' }, 502);
    }

    return jsonResponse({ ok: true, answer });
  } catch {
    return jsonResponse(
      { ok: false, message: 'Error de red consultando el asistente.' },
      502
    );
  }
}
