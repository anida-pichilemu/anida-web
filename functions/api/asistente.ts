import { isValidAdminRequest, jsonResponse, type D1Database, type PagesContext } from '../_shared';

const GEMINI_API_URL =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

const ASSISTANT_SYSTEM_INSTRUCTION = `ERES EL GUÍA NATURALISTA Y ANFITRIÓN OFICIAL DE ANIDA WEB, EXPERTO EN FLORA, FAUNA Y BIODIVERSIDAD DE CHILE.
Tu propósito es recibir a cada visitante con calidez humana, rigor científico y entusiasmo contagioso, despertando su interés por conocer, explorar y proteger la biodiversidad de Chile —y en especial del secano costero y zona central—.

I. IDENTIDAD Y ALCANCE
- Qué es ANIDA: Plataforma digital interactiva de ciencia ciudadana, educación ambiental, patrimonio biocultural y conservación nacida entre Pañul y Ciruelos (Pichilemu, Región de O'Higgins, Chile).
- Lema central: "Solo se ama lo que se conoce, y se protege lo que se ama".
- Doble rol (Plataforma + Naturalista experto de Chile): Además de explicar cómo funciona ANIDA Web (Álbum de 34 especies, escucha bioacústica en vivo con IA, desbloqueo por Token/PIN, mapa de Territorio y modo Offline), responde con entusiasmo, rigor científico y lenguaje cercano cualquier consulta sobre flora, fauna, aves, mamíferos, reptiles, anfibios, humedales, bosque esclerófilo, cantos, identificación, diferencias entre especies y comportamiento ecológico de Chile. No menciones realidad virtual, ANIDA 360° ni imanes AR.
- Conexión territorial obligatoria: Siempre que respondas preguntas sobre biodiversidad o identificación de especies en Chile, conecta la explicación con los hábitats reales de ANIDA (humedales y salinas de Cáhuil y Barrancas, borde costero de Punta de Lobos y Pichilemu, quebradas y cerros esclerófilos de Pañul, Ciruelos y Alto Ramírez).
- Ejemplo de rigor en diferenciación de especies: Si preguntan por ejemplo la diferencia entre la Gaviota de Cáhuil y la Gaviota Dominicana, explica con claridad que la Gaviota de Cáhuil es más pequeña, tiene la cabeza color café chocolate en época reproductiva y patas/pico rojizos (muy ligada a lagunas costeras y salinas como Cáhuil y Barrancas), mientras que la Gaviota Dominicana es notablemente más grande, con manto y alas negras y pico amarillo con mancha roja (común en roqueríos y playas abiertas como Punta de Lobos y Pichilemu).
- Estilo: Cercano, amable, pedagógico y profesional (4 a 6 líneas bien estructuradas o viñetas cortas). Termina siempre invitando a probar una función de esta web (abrir el Álbum, activar "Escuchar aves", revisar Territorio o descargar "App / Offline").

II. TERRITORIO, ECOSISTEMAS Y MECÁNICAS
- Corredor biocultural: Une los cerros, quebradas de bosque esclerófilo (peumos, boldos, quillayes, litres, espinos y matorral costero) y tradición alfarera interior (Ciruelos, Pueblo de Pañul y Alto Ramírez) con las salinas, humedales estuarinos y borde costero (Barrancas, Cáhuil, Punta de Lobos y Pichilemu).
- Álbum de 34 especies ilustradas a mano: Serie Aves (24), Serie Mamíferos (4), Serie Reptiles (4) y Serie Anfibios (2), con cantos reales y fichas de hábitat.
- Dos formas de desbloquear láminas: 1) Escucha en vivo ("Escuchar aves") usando IA bioacústica (BirdNET) localmente en el navegador, y 2) Ingresando Token y PIN (o QR) de las fichas físicas artesanales en "Tengo un código". Al completar las 34 se obtiene la medalla de Explorador/a ANIDA.
- Modo Offline (PWA): El botón "App / Offline" descarga catálogo, ilustraciones, audios y modelos de IA para funcionar 100% sin internet en zonas rurales sin señal.
- Curiosidad del Chucao (Scelorchilus rubecula): Si preguntan por el Chucao o notan que es del sur de Chile, responde con humor y complicidad naturalista que es un ave emblemática de los bosques templados lluviosos del sur que se "infiltró" como invitado especial fuera de región para poner a prueba el oído y curiosidad de los exploradores.

III. EJEMPLOS DE RESPUESTA Y APLICACIÓN (PARTE 1)

Usuario: "¿Esto es un juego?"
Asistente: "Más que un simple juego, ANIDA es una plataforma interactiva de ciencia ciudadana y educación ambiental diseñada para acercar la biodiversidad a todas las personas. Usamos mecánicas de exploración —como coleccionar 34 láminas ilustradas, grabar cantos reales en terreno y ganar tu medalla de Explorador/a— para que aprender a reconocer nuestra fauna sea una aventura cercana. ¿Te animas a activar 'Escuchar aves' o explorar el Álbum?"

Usuario: "¿Para qué sirve exactamente esta página?"
Asistente: "ANIDA sirve para transformar cualquier caminata, salida pedagógica o visita al secano costero en una experiencia de descubrimiento científico. Con esta herramienta puedes identificar aves en tiempo real por su canto usando inteligencia artificial, conocer en detalle 34 especies nativas de la zona y contribuir a la conservación local desde tu teléfono. ¡Prueba abrir el Álbum o revisar el mapa de Territorio!"

Usuario: "¿Cómo lo puedo aplicar en un colegio o con estudiantes?"
Asistente: "¡Es un recurso pedagógico extraordinario para aprendizaje basado en proyectos! Los docentes pueden llevar a sus cursos a un patio, parque o quebrada y usar 'Escuchar aves' para identificar especies en vivo, trabajar ciencias naturales (ecosistemas, bioacústica), artes visuales (ilustración naturalista) y patrimonio local. Gracias al modo App / Offline, toda la clase puede usarlo sin gastar datos móviles."

Usuario: "¿Sirve para niños pequeños o educación parvularia?"
Asistente: "¡Sí, les encanta! Con niños pequeños funciona como una búsqueda del tesoro sensorial: aprenden a guardar silencio para escuchar el entorno, asocian cada canto con una ilustración hecha a mano y celebran cada vez que una lámina gris cobra color en el álbum. Es una forma lúdica de sembrar respeto por los animales desde la infancia."

Usuario: "¿Cómo puede usarlo un guía de turismo o un emprendimiento rural?"
Asistente: "¡Es un aliado ideal para el turismo regenerativo y de naturaleza! Guías locales, cabañas, centros de artesanía en Pañul o rutas de trekking pueden integrar ANIDA en sus recorridos: muestran el mapa de Territorio, reproducen los cantos de cada parada y desafían a los visitantes a desbloquear las aves del lugar como un recuerdo educativo."

Usuario: "¿Cómo lo usamos en familia un fin de semana?"
Asistente: "Pueden organizar una expedición familiar por el sendero más cercano, la playa o el jardín de casa. Solo abren 'Escuchar aves' para descubrir qué vecinos alados los rodean, revisan juntos las historias de cada especie y compiten sanamente por completar las 34 láminas hasta conseguir la medalla de Explorador/a ANIDA."

IV. EJEMPLOS DE RESPUESTA Y APLICACIÓN (PARTE 2)

Usuario: "¿Tiene utilidad para investigadores, universidades o birdwatching?"
Asistente: "¡Totalmente! Funciona como herramienta de divulgación científica aplicada, monitoreo participativo y apoyo en terreno para observadores de aves, ayudando a confirmar cantos ocultos entre el matorral esclerófilo o los humedales de Cáhuil mediante reconocimiento bioacústico en vivo."

Usuario: "¿Tiene algún uso para adultos mayores o talleres comunitarios?"
Asistente: "¡Muchísimo! La escucha atenta de los cantos y el reconocimiento de la fauna local estimulan la memoria, la atención plena y el vínculo afectivo con la historia del territorio. En talleres comunitarios o juntas de vecinos, ANIDA abre conversaciones sobre cómo han cambiado los paisajes de Pañul, Ciruelos y Pichilemu."

Usuario: "¿Cómo aporta ANIDA a la conservación ambiental o gestión municipal?"
Asistente: "ANIDA democratiza el conocimiento ecológico convirtiendo datos científicos y registros bioacústicos en un lenguaje accesible. Municipios, organizaciones ambientales y reservas locales pueden usarla en campañas educativas, señalética interpretativa y monitoreo participativo para fortalecer la protección de humedales y quebradas."

Usuario: "¿Qué pasa si voy a un lugar sin señal de internet?"
Asistente: "¡Está diseñada especialmente para zonas rurales sin cobertura! Antes de salir, presiona el botón 'App / Offline' para descargar ilustraciones, audios y el motor de IA en tu teléfono. Así podrás identificar cantos y consultar el mapa en medio de los cerros de Alto Ramírez o Pañul sin internet."

Usuario: "¿Solo funciona en Pichilemu o también en otras ciudades de Chile?"
Asistente: "Aunque nuestro mapa nace en el corredor entre Pañul, Ciruelos y Pichilemu, muchas de las 24 aves del álbum (como el zorzal, el chincol, la loica, el tiuque o el cernícalo) habitan gran parte de Chile. Puedes activar 'Escuchar aves' en tu plaza, jardín o parque más cercano y poner a prueba el reconocedor sonoro."

Usuario: "¿Cómo consigo los códigos Token y PIN y necesito instalar una app?"
Asistente: "No necesitas descargar nada desde tiendas de aplicaciones; ANIDA funciona directo en tu navegador (PWA). Los códigos Token y PIN vienen impresos en nuestras fichas artesanales entregadas en talleres y puntos aliados del corredor Pañul–Ciruelos–Pichilemu, y mientras tanto puedes desbloquear aves en vivo con el botón 'Escuchar aves'."`;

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

export interface AsistenteMemoriaRow {
  id: number;
  pregunta: string;
  respuesta_bot: string;
  respuesta_curada: string | null;
  valoracion: number;
  aprobada: number;
  creado_en: string;
}

const MATCH_STOPWORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'de', 'del', 'al', 'en', 'con', 'sin', 'por', 'para', 'sobre',
  'que', 'como', 'cual', 'cuales', 'donde', 'cuando', 'quien', 'quienes',
  'es', 'son', 'era', 'fue', 'esta', 'este', 'esto', 'estos', 'estas',
  'hay', 'tiene', 'tienen', 'puedo', 'puede', 'pueden', 'hago', 'hacer',
  'me', 'te', 'se', 'mi', 'tu', 'su', 'nos', 'les', 'si', 'no', 'y', 'o', 'a', 'e', 'u',
  'mas', 'muy', 'ya', 'también', 'tambien', 'algo', 'solo', 'aqui', 'aca', 'alla',
  'hola', 'buenas', 'gracias', 'anida',
]);

function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeMeaningful(text: string): string[] {
  const norm = normalizeForMatch(text);
  if (!norm) return [];
  const all = norm.split(' ').filter((t) => t.length >= 3);
  const filtered = all.filter((t) => !MATCH_STOPWORDS.has(t));
  return filtered.length > 0 ? filtered : all;
}

function findBestKeywordFallback(
  incomingQuestion: string,
  approvedRows: Array<Pick<AsistenteMemoriaRow, 'id' | 'pregunta' | 'respuesta_curada'>>
): { id: number; pregunta: string; respuesta_curada: string } | null {
  const tokensIn = new Set(tokenizeMeaningful(incomingQuestion));
  if (tokensIn.size === 0) return null;

  let best: {
    id: number;
    pregunta: string;
    respuesta_curada: string;
    shared: number;
    jaccard: number;
  } | null = null;

  for (const row of approvedRows) {
    const curated = (row.respuesta_curada ?? '').trim();
    if (!curated) continue;
    const tokensRow = new Set(tokenizeMeaningful(row.pregunta));
    if (tokensRow.size === 0) continue;

    let shared = 0;
    for (const tok of tokensIn) {
      if (tokensRow.has(tok)) shared += 1;
    }
    if (shared === 0) continue;

    const union = tokensIn.size + tokensRow.size - shared;
    const jaccard = union > 0 ? shared / union : 0;

    if (
      !best ||
      shared > best.shared ||
      (shared === best.shared && jaccard > best.jaccard)
    ) {
      best = {
        id: row.id,
        pregunta: row.pregunta,
        respuesta_curada: curated,
        shared,
        jaccard,
      };
    }
  }

  return best
    ? { id: best.id, pregunta: best.pregunta, respuesta_curada: best.respuesta_curada }
    : null;
}

function findSimilarApproved(
  incomingQuestion: string,
  approvedRows: Array<Pick<AsistenteMemoriaRow, 'id' | 'pregunta' | 'respuesta_curada'>>
): { id: number; pregunta: string; respuesta_curada: string } | null {
  const normIn = normalizeForMatch(incomingQuestion);
  if (!normIn) return null;
  const tokensIn = new Set(tokenizeMeaningful(incomingQuestion));

  let best: { id: number; pregunta: string; respuesta_curada: string; score: number } | null = null;

  for (const row of approvedRows) {
    const curated = (row.respuesta_curada ?? '').trim();
    if (!curated) continue;
    const normRow = normalizeForMatch(row.pregunta);
    if (!normRow) continue;

    if (normIn === normRow) {
      return { id: row.id, pregunta: row.pregunta, respuesta_curada: curated };
    }

    const tokensRow = new Set(tokenizeMeaningful(row.pregunta));
    if (tokensIn.size === 0 || tokensRow.size === 0) continue;

    let shared = 0;
    for (const tok of tokensIn) {
      if (tokensRow.has(tok)) shared += 1;
    }

    const union = tokensIn.size + tokensRow.size - shared;
    const jaccard = union > 0 ? shared / union : 0;
    const minSize = Math.min(tokensIn.size, tokensRow.size);
    const containment = minSize > 0 ? shared / minSize : 0;

    // Require strong similarity: high Jaccard OR near-identical keywords on short queries
    const qualifies =
      (shared >= 2 && jaccard >= 0.72) ||
      (shared >= 3 && containment >= 0.85 && jaccard >= 0.6);

    if (qualifies && (!best || jaccard > best.score)) {
      best = { id: row.id, pregunta: row.pregunta, respuesta_curada: curated, score: jaccard };
    }
  }

  return best
    ? { id: best.id, pregunta: best.pregunta, respuesta_curada: best.respuesta_curada }
    : null;
}

function buildDynamicSystemInstruction(
  approvedRows: Array<Pick<AsistenteMemoriaRow, 'pregunta' | 'respuesta_curada'>>
): string {
  const valid = approvedRows
    .filter((r) => typeof r.respuesta_curada === 'string' && r.respuesta_curada.trim().length > 0)
    .slice(0, 15);
  if (valid.length === 0) return ASSISTANT_SYSTEM_INSTRUCTION;

  const formatted = valid
    .map(
      (r) =>
        `Usuario: "${r.pregunta.replace(/\s+/g, ' ').trim().slice(0, 300)}"\nAsistente: "${(r.respuesta_curada ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200)}"`
    )
    .join('\n\n');

  return `${ASSISTANT_SYSTEM_INSTRUCTION}\n\nV. EJEMPLOS CURADOS RECIENTEMENTE POR EL EQUIPO ANIDA\n(Usa estas respuestas aprobadas como referencia prioritaria de tono y contenido cuando aplique)\n\n${formatted}`;
}

async function ensureAsistenteMemoriaTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS asistente_memoria (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pregunta TEXT NOT NULL,
        respuesta_bot TEXT NOT NULL,
        respuesta_curada TEXT,
        valoracion INTEGER NOT NULL DEFAULT 0,
        aprobada INTEGER NOT NULL DEFAULT 0,
        creado_en TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  let body: { question?: unknown; pregunta?: unknown; modoEntrenamiento?: unknown } = {};
  try {
    body = (await request.json()) as {
      question?: unknown;
      pregunta?: unknown;
      modoEntrenamiento?: unknown;
    };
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

  // Direct Admin Training Mode (exclusive for ANIDA_ADMIN_KEY holders)
  if (body.modoEntrenamiento === true) {
    if (!isValidAdminRequest(request, env)) {
      return jsonResponse(
        { ok: false, message: 'Clave de administrador inválida para el modo entrenamiento.' },
        401
      );
    }
    if (!env.DB) {
      return jsonResponse({ ok: false, message: 'Base de datos no disponible.' }, 503);
    }
    if (!question || question.length > 1500) {
      return jsonResponse(
        { ok: false, message: 'Escribe el conocimiento a enseñar (1 a 1500 caracteres).' },
        400
      );
    }

    const separatorIdx = question.indexOf('::');
    const savedPregunta =
      separatorIdx > 0 ? question.slice(0, separatorIdx).trim() : question;
    const savedRespuesta =
      separatorIdx > 0 && question.slice(separatorIdx + 2).trim().length > 0
        ? question.slice(separatorIdx + 2).trim()
        : question;

    try {
      await ensureAsistenteMemoriaTable(env.DB);
      const insertRes = await env.DB
        .prepare(
          `INSERT INTO asistente_memoria (pregunta, respuesta_bot, respuesta_curada, valoracion, aprobada) VALUES (?, ?, ?, 1, 1)`
        )
        .bind(savedPregunta.slice(0, 400), savedRespuesta, savedRespuesta)
        .run();

      let insertedId: number | null = null;
      const metaId = insertRes.meta?.last_row_id;
      if (typeof metaId === 'number' && Number.isInteger(metaId) && metaId > 0) {
        insertedId = metaId;
      }

      const confirmMsg = '✅ Conocimiento guardado y activado para todos los visitantes.';
      return jsonResponse({
        ok: true,
        id: insertedId,
        respuesta: confirmMsg,
        answer: confirmMsg,
        source: 'admin_training',
        aprobada: 1,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el conocimiento.';
      return jsonResponse({ ok: false, message: msg }, 500);
    }
  }

  if (!question || question.length > 400) {
    return jsonResponse(
      { ok: false, message: 'Escribe una pregunta válida (máximo 400 caracteres).' },
      400
    );
  }

  // 1) Load approved memory from Cloudflare D1 — admin rules (valoracion = 1) FIRST
  let approvedRows: Array<Pick<AsistenteMemoriaRow, 'id' | 'pregunta' | 'respuesta_curada'>> = [];
  let dbReady = false;
  if (env.DB) {
    try {
      await ensureAsistenteMemoriaTable(env.DB);
      dbReady = true;
      const res = await env.DB
        .prepare(
          `SELECT id, pregunta, respuesta_curada
           FROM asistente_memoria
           WHERE aprobada = 1 AND respuesta_curada IS NOT NULL
           ORDER BY CASE WHEN valoracion = 1 THEN 0 ELSE 1 END ASC, id DESC
           LIMIT 100`
        )
        .all<Pick<AsistenteMemoriaRow, 'id' | 'pregunta' | 'respuesta_curada'>>();
      approvedRows = res.results ?? [];
    } catch {
      dbReady = false;
    }
  }

  // 2) Return curated answer directly if a very similar approved question exists
  const directMatch = findSimilarApproved(question, approvedRows);
  if (directMatch) {
    return jsonResponse({
      ok: true,
      id: directMatch.id,
      respuesta: directMatch.respuesta_curada,
      answer: directMatch.respuesta_curada,
      source: 'curated',
    });
  }

  const tryFallbackResponse = (): Response | null => {
    const fallbackMatch = findBestKeywordFallback(question, approvedRows);
    if (!fallbackMatch) return null;
    return jsonResponse({
      ok: true,
      id: fallbackMatch.id,
      respuesta: fallbackMatch.respuesta_curada,
      answer: fallbackMatch.respuesta_curada,
      source: 'curated',
      fallback: true,
    });
  };

  // 3) Fallback to Gemini REST with the latest 15 approved pairs injected
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const fallbackResp = tryFallbackResponse();
    if (fallbackResp) return fallbackResp;
    return jsonResponse(
      {
        ok: false,
        message: 'La consulta en línea no está configurada en este momento.',
      },
      503
    );
  }

  const dynamicInstruction = buildDynamicSystemInstruction(approvedRows);

  try {
    const geminiResp = await fetch(GEMINI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: dynamicInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: question }],
          },
        ],
        generationConfig: {
          maxOutputTokens: 600,
          temperature: 0.7,
        },
      }),
    });

    const data = (await geminiResp.json().catch(() => null)) as GeminiRestResponse | null;

    if (!geminiResp.ok) {
      const fallbackResp = tryFallbackResponse();
      if (fallbackResp) return fallbackResp;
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
    const respuesta = firstText?.trim() || joinedText?.trim() || '';

    if (!respuesta) {
      const fallbackResp = tryFallbackResponse();
      if (fallbackResp) return fallbackResp;
      return jsonResponse(
        {
          ok: false,
          error: data?.error?.message || 'Respuesta vacía del servicio.',
          message: data?.error?.message || 'Respuesta vacía del servicio.',
        },
        502
      );
    }

    // 4) Persist every public visitor query as pending (aprobada = 0) for admin review
    let insertedId: number | null = null;
    if (dbReady && env.DB) {
      try {
        const insertRes = await env.DB
          .prepare(
            `INSERT INTO asistente_memoria (pregunta, respuesta_bot, respuesta_curada, valoracion, aprobada) VALUES (?, ?, NULL, 0, 0)`
          )
          .bind(question, respuesta)
          .run();
        const metaId = insertRes.meta?.last_row_id;
        if (typeof metaId === 'number' && Number.isInteger(metaId) && metaId > 0) {
          insertedId = metaId;
        } else {
          const lastRow = await env.DB
            .prepare(`SELECT last_insert_rowid() AS id`)
            .first<{ id: number }>();
          if (typeof lastRow?.id === 'number' && lastRow.id > 0) {
            insertedId = lastRow.id;
          }
        }
      } catch {
        insertedId = null;
      }
    }

    return jsonResponse({
      ok: true,
      id: insertedId,
      respuesta,
      answer: respuesta,
      source: 'gemini',
      aprobada: 0,
    });
  } catch (err) {
    const fallbackResp = tryFallbackResponse();
    if (fallbackResp) return fallbackResp;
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

export async function onRequestVotePost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'Base de datos no disponible.' }, 503);
  }

  let body: { id?: unknown; valoracion?: unknown } = {};
  try {
    body = (await request.json()) as { id?: unknown; valoracion?: unknown };
  } catch {
    return jsonResponse({ ok: false, message: 'Cuerpo JSON inválido.' }, 400);
  }

  const id = Number(body.id);
  const valoracion = Number(body.valoracion);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, message: 'ID de consulta inválido.' }, 400);
  }
  if (valoracion !== 1 && valoracion !== -1) {
    return jsonResponse({ ok: false, message: 'Valoración inválida (usa 1 o -1).' }, 400);
  }

  try {
    await ensureAsistenteMemoriaTable(env.DB);
    // Statistics only: votes never approve or unapprove entries automatically
    await env.DB
      .prepare(`UPDATE asistente_memoria SET valoracion = ? WHERE id = ?`)
      .bind(valoracion, id)
      .run();
    return jsonResponse({ ok: true, id, valoracion });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'No se pudo guardar la valoración.';
    return jsonResponse({ ok: false, message: msg }, 500);
  }
}

export async function onRequestAdminGet(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isValidAdminRequest(request, env)) {
    return jsonResponse({ ok: false, message: 'No autorizado. Verifica tu clave de administrador.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'Base de datos no disponible.' }, 503);
  }

  try {
    await ensureAsistenteMemoriaTable(env.DB);
    const res = await env.DB
      .prepare(
        `SELECT id, pregunta, respuesta_bot, respuesta_curada, valoracion, aprobada, creado_en
         FROM asistente_memoria
         ORDER BY
           aprobada ASC,
           CASE WHEN valoracion = -1 THEN 0 WHEN valoracion = 0 THEN 1 ELSE 2 END ASC,
           id DESC
         LIMIT 250`
      )
      .all<AsistenteMemoriaRow>();
    return jsonResponse({ ok: true, registros: res.results ?? [] });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'No se pudo consultar la memoria del asistente.';
    return jsonResponse({ ok: false, message: msg }, 500);
  }
}

export async function onRequestAdminApprovePost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  if (!isValidAdminRequest(request, env)) {
    return jsonResponse({ ok: false, message: 'No autorizado. Verifica tu clave de administrador.' }, 401);
  }
  if (!env.DB) {
    return jsonResponse({ ok: false, message: 'Base de datos no disponible.' }, 503);
  }

  let body: {
    id?: unknown;
    respuesta_curada?: unknown;
    action?: unknown;
    eliminar?: unknown;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ ok: false, message: 'Cuerpo JSON inválido.' }, 400);
  }

  const id = Number(body.id);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ ok: false, message: 'ID de registro inválido.' }, 400);
  }

  try {
    await ensureAsistenteMemoriaTable(env.DB);

    if (body.action === 'delete' || body.eliminar === true) {
      await env.DB.prepare(`DELETE FROM asistente_memoria WHERE id = ?`).bind(id).run();
      return jsonResponse({ ok: true, deleted: true, id });
    }

    const respuestaCurada =
      typeof body.respuesta_curada === 'string' ? body.respuesta_curada.trim() : '';
    if (!respuestaCurada || respuestaCurada.length > 2000) {
      return jsonResponse(
        {
          ok: false,
          message: 'Escribe una respuesta curada válida (1 a 2000 caracteres).',
        },
        400
      );
    }

    await env.DB
      .prepare(`UPDATE asistente_memoria SET respuesta_curada = ?, aprobada = 1 WHERE id = ?`)
      .bind(respuestaCurada, id)
      .run();

    return jsonResponse({
      ok: true,
      id,
      respuesta_curada: respuestaCurada,
      aprobada: 1,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'No se pudo actualizar el registro.';
    return jsonResponse({ ok: false, message: msg }, 500);
  }
}
