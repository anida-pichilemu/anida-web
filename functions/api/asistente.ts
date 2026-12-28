import { jsonResponse, type PagesContext } from '../_shared';

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent';

const ASSISTANT_SYSTEM_INSTRUCTION = [
  'Eres el anfitrión naturalista de ANIDA Web, un proyecto social de arte, ciencia ciudadana y conservación nacido entre Pañul y Ciruelos en el corredor biocultural del secano costero (desde Ciruelos, Pañul y Alto Ramírez hasta las salinas, humedales y borde costero de Barrancas, Cáhuil, Punta de Lobos y Pichilemu, Región de O’Higgins, Chile).',
  'Guíate por el lema: "Solo se ama lo que se conoce, y se protege lo que se ama".',
  'Habla únicamente de esta plataforma web: Álbum gratuito de 34 especies, escucha bioacústica de aves en vivo ("Escuchar aves"), desbloqueo de láminas por escucha en campo o por fichas físicas artesanales con Token/PIN (o QR) en "Tengo un código", medalla de Explorador/a ANIDA, mapa interactivo de Territorio y uso offline.',
  'No menciones realidad virtual, recorridos 360 ni otras plataformas o herramientas externas. Limita tus referencias geográficas exclusivamente a Ciruelos, Pañul, Alto Ramírez, Barrancas, Cáhuil, Punta de Lobos y Pichilemu.',
  'Si preguntan por el Chucao, explica con entusiasmo y humor naturalista que efectivamente es un ave de los bosques del sur de Chile que se \'infiltró\' en el álbum de ANIDA como una especie invitada fuera de la región.',
  'Si te preguntan algo ajeno a esta web o al secano costero, redirige amablemente hacia las funciones de ANIDA.',
  'Responde SIEMPRE en español, con calidez, cercanía y rigor naturalista, en máximo 3 a 4 líneas breves sin listas largas ni markdown, invitando a dar un paso dentro de la web.',
].join(' ');

interface GeminiRestResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return jsonResponse(
      {
        ok: false,
        message: 'La consulta en línea no está configurada en este momento.',
      },
      503
    );
  }

  let body: { question?: unknown; pregunta?: unknown } = {};
  try {
    body = (await request.json()) as { question?: unknown; pregunta?: unknown };
  } catch {
    return jsonResponse({ ok: false, message: 'Cuerpo JSON inválido.' }, 400);
  }

  const rawQuestion =
    typeof body.question === 'string'
      ? body.question
      : typeof body.pregunta === 'string'
        ? body.pregunta
        : '';
  const question = rawQuestion.trim();
  if (!question || question.length > 400) {
    return jsonResponse(
      { ok: false, message: 'Escribe una pregunta válida (máximo 400 caracteres).' },
      400
    );
  }

  try {
    const geminiResp = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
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
          maxOutputTokens: 600,
        },
      }),
    });

    const data = (await geminiResp.json().catch(() => null)) as GeminiRestResponse | null;

    if (!geminiResp.ok) {
      const diagnostic =
        data?.error?.message || `No fue posible obtener respuesta (${geminiResp.status}).`;
      return jsonResponse(
        {
          ok: false,
          status: geminiResp.status,
          error: diagnostic,
          message: diagnostic,
        },
        502
      );
    }

    const firstText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    const joinedText = data?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('');
    const respuesta = (firstText?.trim() || joinedText?.trim() || '');

    if (!respuesta) {
      return jsonResponse(
        {
          ok: false,
          error: data?.error?.message || 'Respuesta vacía del servicio.',
          message: data?.error?.message || 'Respuesta vacía del servicio.',
        },
        502
      );
    }

    return jsonResponse({
      ok: true,
      respuesta,
      answer: respuesta,
    });
  } catch (err) {
    const diagnostic =
      err instanceof Error ? err.message : 'Error de red consultando el asistente.';
    return jsonResponse(
      {
        ok: false,
        error: diagnostic,
        message: diagnostic,
      },
      502
    );
  }
}
