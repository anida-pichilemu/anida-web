import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  Map as MapIcon,
  MessageCircle,
  Mic,
  Search,
  Send,
  ThumbsDown,
  ThumbsUp,
  Unlock,
  WifiOff,
  X,
} from 'lucide-react';
import { AnidaIsotipo } from './AnidaBrand';

export type AnidaNavTarget =
  | 'album'
  | 'coleccion'
  | 'escuchar'
  | 'territorio'
  | 'registro';

interface QuickActionLink {
  label: string;
  target: AnidaNavTarget;
  href: string;
  icon: 'album' | 'coleccion' | 'escuchar' | 'territorio' | 'registro';
}

interface LocalKnowledgeItem {
  id: string;
  question: string;
  shortLabel: string;
  answer: string;
  keywords: string[];
  actions: QuickActionLink[];
  hidden?: boolean;
}

interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  source?: 'local' | 'gemini' | 'curated' | 'admin_training' | 'fallback';
  memoryId?: number;
  vote?: 1 | -1;
  voteBusy?: boolean;
  actions?: QuickActionLink[];
  showQuickChips?: boolean;
  showWhatsapp?: boolean;
  whatsappQuery?: string;
}

const SESSION_ADMIN_KEY = 'anida2_admin_key_v1';

export interface AsistenteAnidaProps {
  onNavigate: (target: AnidaNavTarget) => void;
  whatsappNumber?: string;
  totalSpeciesCount?: number;
}

function normalizeQuery(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildWhatsappUrl(rawNumber: string | undefined, question?: string): string {
  const digits = (rawNumber ?? '+56984579886').replace(/\D/g, '');
  const phone = digits.length >= 8 ? digits : '56984579886';
  const baseMessage = question?.trim()
    ? `Hola equipo ANIDA, tengo una consulta sobre la app: "${question.trim().slice(0, 220)}"`
    : 'Hola equipo ANIDA, necesito ayuda con la aplicación web.';
  return `https://wa.me/${phone}?text=${encodeURIComponent(baseMessage)}`;
}

function createKnowledgeBase(totalSpeciesCount: number): LocalKnowledgeItem[] {
  return [
    {
      id: 'que-es-anida',
      question: '¿Qué es ANIDA?',
      shortLabel: '¿Qué es ANIDA?',
      answer: `¡Qué alegría saludarte! ANIDA es un proyecto vivo de arte, ciencia ciudadana y conservación nacido entre Pañul y Ciruelos. Reunimos ${totalSpeciesCount} especies del secano costero (desde Ciruelos y Alto Ramírez hasta Cáhuil, Punta de Lobos y Pichilemu) en láminas ilustradas, cantos reales y un mapa interactivo para conocer y proteger nuestra biodiversidad.`,
      keywords: ['que es anida'],
      actions: [
        {
          label: 'Ir al Álbum',
          target: 'album',
          href: '#seccion-album',
          icon: 'album',
        },
        {
          label: 'Explorar Territorio',
          target: 'territorio',
          href: '#seccion-territorio',
          icon: 'territorio',
        },
      ],
    },
    {
      id: 'como-funciona',
      question: '¿Cómo funciona la plataforma?',
      shortLabel: '¿Cómo funciona la plataforma?',
      answer: `Es una aventura de ciencia ciudadana en 4 pasos: 1) Activas 'Escuchar aves' en terreno para grabar el paisaje sonoro en vivo, 2) Creas tu álbum gratuito, 3) Desbloqueas las ${totalSpeciesCount} especies mediante tus escuchas en campo o con el Token/PIN de nuestras fichas impresas, y 4) ¡Al completar la colección ganas tu medalla de Explorador/a ANIDA!`,
      keywords: ['como funciona la plataforma', 'como funciona anida', 'medalla'],
      actions: [
        {
          label: 'Activar "Escuchar aves"',
          target: 'escuchar',
          href: '#seccion-escuchar',
          icon: 'escuchar',
        },
      ],
    },
    {
      id: 'desbloquear-lamina',
      question: '¿Cómo desbloqueo una lámina?',
      shortLabel: '¿Cómo desbloqueo una lámina?',
      answer:
        "¡Tienes dos formas de darle color a tu Álbum! La primera es salir a explorar y presionar 'Escuchar aves' en esta web para grabar y registrar los cantos reales en terreno. La segunda es ingresando el Token y PIN (o escaneando el QR) de nuestras fichas artesanales impresas en 'Tengo un código'.",
      keywords: ['token', 'tokens', 'pin', 'qr', 'codigo', 'desbloquear', 'desbloqueo'],
      actions: [
        {
          label: 'Ingresar Token/PIN',
          target: 'registro',
          href: '#seccion-album',
          icon: 'registro',
        },
      ],
    },
    {
      id: 'mapa-territorio',
      question: '¿Cómo explorar el mapa de Territorio?',
      shortLabel: '¿Cómo explorar el mapa de Territorio?',
      answer:
        'En la pestaña Territorio puedes recorrer nuestro mapa vivo desde los cerros de Ciruelos, Pañul y Alto Ramírez hasta las salinas de Barrancas, Cáhuil, Punta de Lobos y Pichilemu. Allí descubrirás los puntos clave del corredor y la fauna que habita cada rincón.',
      keywords: ['mapa', 'territorio'],
      actions: [
        {
          label: 'Abrir Territorio',
          target: 'territorio',
          href: '#seccion-territorio',
          icon: 'territorio',
        },
      ],
    },
    {
      id: 'offline-terreno',
      question: '¿Funciona sin internet en terreno?',
      shortLabel: '¿Funciona sin internet en terreno?',
      answer:
        '¡Sí! Sabemos que en los cerros y quebradas del secano costero la señal va y viene. ANIDA está diseñada como aplicación web offline: una vez cargada, puedes revisar tus láminas desbloqueadas, escuchar sus cantos y consultar el mapa incluso sin conexión.',
      keywords: ['offline', 'sin internet', 'sin conexion', 'sin senal'],
      actions: [
        {
          label: 'Ir al Álbum',
          target: 'coleccion',
          href: '#coleccion-especies',
          icon: 'coleccion',
        },
      ],
    },
    {
      id: 'chucao-invitado',
      hidden: true,
      question: '¿Qué hace el Chucao en el álbum?',
      shortLabel: 'El Chucao, invitado especial',
      answer:
        "¡Buen ojo naturalista! El Chucao es un ave emblemática de los bosques templados del sur de Chile que se 'infiltró' en nuestro álbum como un invitado especial fuera de su región habitual. Es un guiño para poner a prueba tu oído y curiosidad frente a las especies nativas del secano costero.",
      keywords: ['chucao', 'huehue'],
      actions: [
        {
          label: 'Ver láminas del Álbum',
          target: 'coleccion',
          href: '#coleccion-especies',
          icon: 'coleccion',
        },
      ],
    },
  ];
}

function findLocalKnowledgeMatch(
  rawQuery: string,
  items: LocalKnowledgeItem[]
): LocalKnowledgeItem | null {
  const norm = normalizeQuery(rawQuery);
  if (!norm || norm.length < 2) return null;

  const queryTokens = norm.split(' ').filter((t) => t.length >= 2);
  const queryTokenSet = new Set(queryTokens);
  const paddedNorm = ` ${norm} `;

  let bestItem: LocalKnowledgeItem | null = null;
  let bestScore = 0;

  for (const item of items) {
    const normQ = normalizeQuery(item.question);
    if (norm === normQ) {
      return item;
    }

    let score = 0;
    const matchedKeywords = new Set<string>();

    for (const kw of item.keywords) {
      const normKw = normalizeQuery(kw);
      if (!normKw || matchedKeywords.has(normKw)) continue;

      if (norm === normKw) {
        score += 12;
        matchedKeywords.add(normKw);
      } else if (normKw.includes(' ')) {
        // Multi-word phrase matched at word boundaries
        if (paddedNorm.includes(` ${normKw} `)) {
          score += 8;
          matchedKeywords.add(normKw);
        }
      } else if (queryTokenSet.has(normKw)) {
        // Individual word match so natural phrasing always resolves locally
        score += 3;
        matchedKeywords.add(normKw);
      }
    }

    // On exact ties, prefer the more specific topic listed after the general overview
    if (score > 0 && score >= bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestScore >= 3 ? bestItem : null;
}

function renderActionIcon(icon: QuickActionLink['icon']) {
  switch (icon) {
    case 'album':
    case 'coleccion':
      return <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'escuchar':
      return <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'territorio':
      return <MapIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
    case 'registro':
      return <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />;
  }
}

/**
 * Renderiza **negritas** (eliminando **) y listas con `- ` o `* ` usando únicamente
 * nodos JSX seguros (sin dangerouslySetInnerHTML), evitando cualquier inyección HTML.
 */
function renderInlineBold(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(/(\*\*(?:(?!\*\*).)+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className="font-semibold text-[#1b362d]"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}

function renderAssistantMessageText(rawText: string, messageId: string): React.ReactNode {
  const lines = rawText.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let pendingBullets: string[] = [];

  const flushBullets = () => {
    if (pendingBullets.length === 0) return;
    const listIndex = blocks.length;
    blocks.push(
      <ul
        key={`${messageId}-ul-${listIndex}`}
        className="list-disc space-y-1.5 py-0.5 pl-4 marker:text-[#8c5a3c]"
      >
        {pendingBullets.map((item, itemIdx) => (
          <li key={`${messageId}-li-${listIndex}-${itemIdx}`} className="leading-relaxed">
            {renderInlineBold(item, `${messageId}-li-${listIndex}-${itemIdx}`)}
          </li>
        ))}
      </ul>
    );
    pendingBullets = [];
  };

  lines.forEach((line, lineIdx) => {
    const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bulletMatch) {
      pendingBullets.push(bulletMatch[1].trim());
      return;
    }

    flushBullets();
    const trimmed = line.trim();
    if (!trimmed) return;

    blocks.push(
      <p key={`${messageId}-p-${lineIdx}`} className="leading-relaxed">
        {renderInlineBold(trimmed, `${messageId}-p-${lineIdx}`)}
      </p>
    );
  });

  flushBullets();

  if (blocks.length === 0) {
    return null;
  }

  return <div className="space-y-2">{blocks}</div>;
}

export const AsistenteAnida: React.FC<AsistenteAnidaProps> = ({
  onNavigate,
  whatsappNumber,
  totalSpeciesCount = 34,
}) => {
  const [open, setOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [freeInput, setFreeInput] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [adminKey, setAdminKey] = useState<string>('');
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [adminKeyDraft, setAdminKeyDraft] = useState('');
  const [adminModeEnabled, setAdminModeEnabled] = useState(false);
  const [adminVerifying, setAdminVerifying] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const freeInputRef = useRef<HTMLInputElement | null>(null);

  const isTrainingActive = adminModeEnabled && adminKey.trim().length > 0;

  const readStoredAdminKey = (): string => {
    try {
      return (
        sessionStorage.getItem(SESSION_ADMIN_KEY)?.trim() ||
        localStorage.getItem(SESSION_ADMIN_KEY)?.trim() ||
        ''
      );
    } catch {
      return '';
    }
  };

  const removeStoredAdminKey = () => {
    try {
      sessionStorage.removeItem(SESSION_ADMIN_KEY);
      localStorage.removeItem(SESSION_ADMIN_KEY);
    } catch {
      // ignore storage errors
    }
  };

  const clearAdminKey = () => {
    removeStoredAdminKey();
    setAdminKey('');
    setAdminModeEnabled(false);
    setAdminPanelOpen(false);
    setAdminAuthError(null);
  };

  const verifyAndEnableAdminMode = async (candidateKey: string, openFormOnFail: boolean) => {
    const cleaned = candidateKey.trim();
    if (!cleaned) {
      removeStoredAdminKey();
      setAdminKey('');
      setAdminModeEnabled(false);
      setAdminAuthError('Clave maestra incorrecta');
      if (openFormOnFail) setAdminPanelOpen(true);
      return false;
    }

    setAdminVerifying(true);
    setAdminAuthError(null);
    try {
      const resp = await fetch('/api/asistente/admin', {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'x-admin-key': cleaned,
        },
      });

      if (resp.ok) {
        try {
          sessionStorage.setItem(SESSION_ADMIN_KEY, cleaned);
        } catch {
          // ignore storage errors
        }
        setAdminKey(cleaned);
        setAdminKeyDraft('');
        setAdminModeEnabled(true);
        setAdminPanelOpen(false);
        setAdminAuthError(null);
        return true;
      }

      removeStoredAdminKey();
      setAdminKey('');
      setAdminModeEnabled(false);
      setAdminAuthError(
        resp.status === 401 || resp.status === 403
          ? 'Clave maestra incorrecta'
          : 'No se pudo verificar la clave en el servidor.'
      );
      if (openFormOnFail) setAdminPanelOpen(true);
      return false;
    } catch {
      setAdminModeEnabled(false);
      setAdminAuthError('No se pudo verificar la clave en el servidor.');
      if (openFormOnFail) setAdminPanelOpen(true);
      return false;
    } finally {
      setAdminVerifying(false);
    }
  };

  const saveAdminKey = (ev: React.FormEvent) => {
    ev.preventDefault();
    void verifyAndEnableAdminMode(adminKeyDraft, true);
  };

  const handleToggleAdminLock = () => {
    if (adminVerifying) return;
    if (isTrainingActive) {
      setAdminModeEnabled(false);
      setAdminAuthError(null);
      return;
    }
    const stored = readStoredAdminKey();
    if (stored) {
      void verifyAndEnableAdminMode(stored, true);
      return;
    }
    setAdminAuthError(null);
    setAdminPanelOpen((prev) => !prev);
  };

  useEffect(() => {
    const onAdminSessionChanged = (ev: Event) => {
      const customEv = ev as CustomEvent<{ active?: boolean }>;
      if (customEv.detail?.active === false) {
        setAdminKey('');
        setAdminModeEnabled(false);
        setAdminPanelOpen(false);
        setAdminAuthError(null);
        return;
      }
      if (customEv.detail?.active === true) {
        const stored = readStoredAdminKey();
        if (stored) {
          void verifyAndEnableAdminMode(stored, false);
        }
      }
    };

    const onStorageChange = (ev: StorageEvent) => {
      if (ev.key === SESSION_ADMIN_KEY && !ev.newValue) {
        setAdminKey('');
        setAdminModeEnabled(false);
        setAdminPanelOpen(false);
        setAdminAuthError(null);
      }
    };

    window.addEventListener('anida-admin-session-changed', onAdminSessionChanged);
    window.addEventListener('storage', onStorageChange);
    return () => {
      window.removeEventListener('anida-admin-session-changed', onAdminSessionChanged);
      window.removeEventListener('storage', onStorageChange);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const stored = readStoredAdminKey();
    if (!stored) {
      if (adminKey || adminModeEnabled) {
        setAdminKey('');
        setAdminModeEnabled(false);
      }
      return;
    }
    if (!adminModeEnabled && !adminKey) {
      void verifyAndEnableAdminMode(stored, false);
    }
  }, [open]);

  const knowledgeBase = useMemo(
    () => createKnowledgeBase(totalSpeciesCount),
    [totalSpeciesCount]
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loadingAi, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const visibleQuickItems = useMemo(
    () => knowledgeBase.filter((item) => !item.hidden),
    [knowledgeBase]
  );

  const filteredLocalItems = useMemo(() => {
    const norm = normalizeQuery(localSearch);
    if (!norm) return visibleQuickItems;
    const rawTokens = norm.split(' ').filter((t) => t.length >= 2);
    const stopwords = new Set([
      'el',
      'la',
      'los',
      'las',
      'de',
      'del',
      'en',
      'un',
      'una',
      'es',
      'que',
      'se',
      'por',
      'para',
      'con',
      'mi',
      'tu',
      'su',
      'me',
      'te',
      'al',
      'como',
      'cual',
      'donde',
      'sobre',
      'esta',
      'este',
    ]);
    const meaningful = rawTokens.filter((t) => !stopwords.has(t));
    const searchTokens = meaningful.length > 0 ? meaningful : rawTokens;
    if (searchTokens.length === 0) return visibleQuickItems;

    return knowledgeBase
      .map((item) => {
        const hay = normalizeQuery(
          `${item.question} ${item.keywords.join(' ')} ${item.answer}`
        );
        const hayTokens = new Set(hay.split(' '));
        const hits = searchTokens.filter(
          (tok) => hayTokens.has(tok) || (tok.length >= 3 && hay.includes(tok))
        ).length;
        return { item, hits };
      })
      .filter((entry) => entry.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .map((entry) => entry.item);
  }, [localSearch, knowledgeBase, visibleQuickItems]);

  const handleActionClick = (action: QuickActionLink) => {
    onNavigate(action.target);
    if (typeof window !== 'undefined' && window.innerWidth < 640) {
      setOpen(false);
    }
  };

  const pushLocalItem = (item: LocalKnowledgeItem) => {
    const ts = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `u-${ts}`, role: 'user', text: item.question },
      {
        id: `a-${ts + 1}`,
        role: 'assistant',
        text: item.answer,
        source: 'local',
        actions: item.actions,
      },
    ]);
  };

  const handleSubmitLocalSearch = (ev: React.FormEvent) => {
    ev.preventDefault();
    const query = localSearch.trim();
    if (!query) return;

    const match = findLocalKnowledgeMatch(query, knowledgeBase);
    if (match) {
      pushLocalItem(match);
      setLocalSearch('');
      return;
    }

    // If keyword is not in the local dictionary, forward cleanly to free question box
    setFreeInput(query);
    setLocalSearch('');
    freeInputRef.current?.focus();
  };

  const handleSubmitFreeQuestion = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const query = freeInput.trim();
    if (!query || loadingAi) return;

    setFreeInput('');
    const ts = Date.now();

    // Direct Admin Training Mode: bypass local dictionary & Gemini, persist as permanent rule
    if (isTrainingActive) {
      setMessages((prev) => [...prev, { id: `u-${ts}`, role: 'user', text: query }]);
      setLoadingAi(true);
      try {
        const response = await fetch('/api/asistente', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-key': adminKey.trim(),
          },
          body: JSON.stringify({
            question: query,
            modoEntrenamiento: true,
          }),
        });

        const data = (await response.json().catch(() => null)) as {
          ok?: boolean;
          respuesta?: string;
          answer?: string;
          message?: string;
        } | null;

        if (response.status === 401) {
          clearAdminKey();
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: 'assistant',
              text: 'Clave de administrador inválida. Se desactivó el modo entrenamiento.',
              source: 'fallback',
            },
          ]);
          return;
        }

        const confirmText =
          (data?.respuesta ?? data?.answer ?? '').trim() ||
          '✅ Conocimiento guardado y activado para todos los visitantes.';
        if (!response.ok || !data?.ok) {
          throw new Error(data?.message || 'No se pudo guardar el conocimiento.');
        }

        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: confirmText,
            source: 'admin_training',
          },
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error guardando entrenamiento.';
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: msg,
            source: 'fallback',
          },
        ]);
      } finally {
        setLoadingAi(false);
      }
      return;
    }

    // Level 1 first: always check local dictionary (0 ms, works offline) before calling Gemini
    const localMatch = findLocalKnowledgeMatch(query, knowledgeBase);
    if (localMatch) {
      setMessages((prev) => [
        ...prev,
        { id: `u-${ts}`, role: 'user', text: query },
        {
          id: `a-${ts + 1}`,
          role: 'assistant',
          text: localMatch.answer,
          source: 'local',
          actions: localMatch.actions,
        },
      ]);
      return;
    }

    // Add user question to conversation immediately
    setMessages((prev) => [...prev, { id: `u-${ts}`, role: 'user', text: query }]);

    const buildFallbackMessage = (id: string): ConversationMessage => ({
      id,
      role: 'assistant',
      text: `¡Me encantaría ayudarte con esa consulta! Mientras exploras nuestro álbum de ${totalSpeciesCount} especies entre Ciruelos, Pañul y Pichilemu, puedes usar los botones rápidos de arriba o escribirnos directo por WhatsApp para conversar con nuestro equipo.`,
      source: 'fallback',
      showQuickChips: true,
      showWhatsapp: true,
      whatsappQuery: query,
    });

    // Offline immediate helpful fallback (no harsh error)
    if (!navigator.onLine) {
      setMessages((prev) => [...prev, buildFallbackMessage(`a-${ts + 1}`)]);
      return;
    }

    // Level 2: Server-side Gemini API proxy
    setLoadingAi(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 14000);

    try {
      const response = await fetch('/api/asistente', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: query }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        id?: number | null;
        respuesta?: string;
        answer?: string;
        source?: 'gemini' | 'curated';
        error?: string;
        message?: string;
      } | null;

      const replyText = (data?.respuesta ?? data?.answer ?? '').trim();
      if (!response.ok || !data?.ok || !replyText) {
        throw new Error(data?.error || data?.message || 'Respuesta no disponible');
      }

      const memoryId =
        typeof data.id === 'number' && Number.isInteger(data.id) && data.id > 0
          ? data.id
          : undefined;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          source: data.source === 'curated' ? 'curated' : 'gemini',
          memoryId,
        },
      ]);
    } catch {
      setMessages((prev) => [...prev, buildFallbackMessage(`a-${Date.now()}`)]);
    } finally {
      window.clearTimeout(timeoutId);
      setLoadingAi(false);
    }
  };

  const handleVote = async (msgId: string, memoryId: number, valoracion: 1 | -1) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, voteBusy: true } : m))
    );
    try {
      const resp = await fetch('/api/asistente/votar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: memoryId, valoracion }),
      });
      if (!resp.ok) throw new Error('No se pudo registrar el voto');
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId ? { ...m, vote: valoracion, voteBusy: false } : m
        )
      );
    } catch {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, voteBusy: false } : m))
      );
    }
  };

  return (
    <div
      className="fixed right-5 bottom-[84px] z-[9999] flex flex-col items-end font-sans-ui md:bottom-5"
      aria-live="polite"
    >
      {/* Floating Help Panel */}
      {open && (
        <aside
          id="asistente-anida-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Ayuda rápida ¿Cómo funciona ANIDA?"
          className="mb-3 flex max-h-[min(580px,calc(100vh-160px))] w-[min(372px,calc(100vw-40px))] flex-col overflow-hidden rounded-2xl border border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] shadow-[0_18px_48px_rgba(27,54,45,0.22)] md:max-h-[min(580px,calc(100vh-110px))]"
        >
          {/* Editorial Forest Header */}
          <div className="flex items-center justify-between gap-3 border-b border-[#c8a642]/30 bg-[#1b362d] px-4 py-3 text-[#fffdf9]">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#c8a642]/50 bg-[#fffdf9]/10">
                <AnidaIsotipo size={20} variant="inverse" />
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-serif-editorial text-lg leading-tight font-semibold tracking-tight text-[#fffdf9]">
                  ¿Cómo funciona ANIDA?
                </h2>
                <p className="flex items-center gap-1.5 text-[11px] leading-tight text-[#e7d598]">
                  {!isOnline ? (
                    <>
                      <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>Guía offline activa</span>
                    </>
                  ) : (
                    <span>Guía naturalista rápida</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                disabled={adminVerifying}
                onClick={handleToggleAdminLock}
                title={
                  isTrainingActive
                    ? 'Modo entrenamiento activo (clic para desactivar)'
                    : 'Activar modo entrenamiento administrador'
                }
                aria-label="Modo entrenamiento administrador"
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors disabled:opacity-60 ${
                  isTrainingActive
                    ? 'bg-[#c8a642] text-[#1b362d]'
                    : 'text-[#fffdf9]/60 hover:bg-[#fffdf9]/15 hover:text-[#e7d598]'
                }`}
              >
                {adminVerifying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : isTrainingActive ? (
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Cerrar ayuda rápida"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#fffdf9]/80 transition-colors hover:bg-[#fffdf9]/15 hover:text-[#fffdf9]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Inline Admin Key Bar (no pop-up modal) */}
          {adminPanelOpen && !isTrainingActive && (
            <form
              onSubmit={saveAdminKey}
              className="space-y-1.5 border-b border-[#e2dac8] bg-[#f8efd4] px-3 py-2"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
                <input
                  type="password"
                  value={adminKeyDraft}
                  onChange={(e) => {
                    setAdminKeyDraft(e.target.value);
                    if (adminAuthError) setAdminAuthError(null);
                  }}
                  placeholder="Clave ANIDA_ADMIN_KEY"
                  aria-label="Clave de administrador para entrenar el asistente"
                  className="min-w-0 flex-1 rounded-lg border border-[#c8a642]/60 bg-[#fffdf9] px-2.5 py-1 text-[11px] text-[#1b362d] focus:border-[#1b362d] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!adminKeyDraft.trim() || adminVerifying}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1b362d] px-2.5 py-1 text-[11px] font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-50"
                >
                  {adminVerifying ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>Activar</span>
                </button>
              </div>
              {adminAuthError && (
                <p
                  role="alert"
                  className="pl-5 text-[10px] font-semibold text-[#8c5a3c]"
                >
                  {adminAuthError}
                </p>
              )}
            </form>
          )}

          {isTrainingActive && (
            <div className="flex items-center justify-between gap-2 border-b border-[#c8a642]/40 bg-[#f8efd4] px-3.5 py-1.5 text-[10px] font-semibold text-[#7a5812]">
              <span>Modo entrenamiento admin activo · usa &quot;Pregunta :: Respuesta&quot; o escribe un dato</span>
              <button
                type="button"
                onClick={clearAdminKey}
                className="shrink-0 underline hover:text-[#1b362d]"
              >
                Salir
              </button>
            </div>
          )}

          {/* Scrollable Body: Level 1 + Conversation */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#f7f4eb]/65 px-4 py-3.5">
            {/* Brief naturalist greeting */}
            <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-3.5 py-2.5 text-xs leading-relaxed text-[#1b362d]/90 shadow-[0_1px_2px_rgba(27,54,45,0.04)]">
              <p className="font-serif-editorial text-base font-semibold text-[#1b362d]">
                ¡Hola, explorador/a!
              </p>
              <p className="mt-0.5">
                Te doy la bienvenida a ANIDA, entre Pañul, Ciruelos y Pichilemu. Elige una pregunta rápida para explorar al instante —porque «solo se ama lo que se conoce, y se protege lo que se ama».
              </p>
            </div>

            {/* Level 1 Keyword Search (offline dictionary) */}
            <form onSubmit={handleSubmitLocalSearch} className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#1b362d]/45"
                aria-hidden="true"
              />
              <input
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Buscar tema rápido (mapa, aves, offline...)"
                aria-label="Buscar tema rápido en la ayuda offline"
                className="w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] py-2 pr-8 pl-8 text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
              />
              {localSearch && (
                <button
                  type="button"
                  onClick={() => setLocalSearch('')}
                  aria-label="Limpiar búsqueda rápida"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-[#1b362d]/50 hover:text-[#1b362d]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </form>

            {/* 5 Quick-Query Chips (filtered live by keyword search) */}
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold tracking-wider text-[#8c5a3c] uppercase">
                Preguntas frecuentes · respuesta inmediata
              </p>
              {filteredLocalItems.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {filteredLocalItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => pushLocalItem(item)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#e2dac8] bg-[#fffdf9] px-3 py-1.5 text-left text-[11px] font-medium text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#f7f4eb] active:scale-[0.99]"
                    >
                      <span>{item.shortLabel}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-dashed border-[#e2dac8] bg-[#fffdf9]/70 px-3 py-2 text-[11px] text-[#1b362d]/65">
                  No hay coincidencia en la guía rápida. Usa el campo de abajo para hacer tu pregunta libre.
                </p>
              )}
            </div>

            {/* Conversation History */}
            {messages.length > 0 && (
              <div className="space-y-2.5 border-t border-[#e2dac8]/80 pt-3">
                {messages.map((msg) =>
                  msg.role === 'user' ? (
                    <div key={msg.id} className="flex justify-end">
                      <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#1b362d] px-3.5 py-2 text-xs leading-relaxed text-[#fffdf9] shadow-xs">
                        {msg.text}
                      </p>
                    </div>
                  ) : (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-[92%] space-y-2 rounded-2xl rounded-bl-sm border border-[#e2dac8] bg-[#fffdf9] px-3.5 py-2.5 text-xs leading-relaxed text-[#1b362d] shadow-[0_1px_2px_rgba(27,54,45,0.05)]">
                        {msg.source === 'local' && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8c5a3c]">
                            <Compass className="h-3 w-3" aria-hidden="true" />
                            Respuesta instantánea · disponible sin internet
                          </span>
                        )}
                        {(msg.source === 'gemini' || msg.source === 'curated') && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1b362d]/65">
                            <Compass className="h-3 w-3 text-[#c8a642]" aria-hidden="true" />
                            {msg.source === 'curated'
                              ? 'Guía ANIDA · respuesta validada'
                              : 'Guía ANIDA'}
                          </span>
                        )}
                        {renderAssistantMessageText(msg.text, msg.id)}

                        {(msg.source === 'gemini' || msg.source === 'curated') &&
                          typeof msg.memoryId === 'number' && (
                            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#e2dac8]/70 pt-1.5">
                              {msg.vote ? (
                                <span className="text-[10px] font-medium text-[#1b362d]/65">
                                  {msg.vote === 1
                                    ? '¡Gracias por tu feedback!'
                                    : '¡Gracias! Lo revisaremos para mejorar.'}
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={msg.voteBusy}
                                    onClick={() => void handleVote(msg.id, msg.memoryId!, 1)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#e2dac8] bg-[#f7f4eb]/80 px-2 py-0.5 text-[10px] font-medium text-[#1b362d]/75 transition-colors hover:border-[#1b362d]/40 hover:bg-[#e7efe9] hover:text-[#1b362d] disabled:opacity-50"
                                    aria-label="Marcar respuesta como útil"
                                  >
                                    <ThumbsUp className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Útil</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={msg.voteBusy}
                                    onClick={() => void handleVote(msg.id, msg.memoryId!, -1)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#e2dac8] bg-[#f7f4eb]/80 px-2 py-0.5 text-[10px] font-medium text-[#8c5a3c]/85 transition-colors hover:border-[#8c5a3c]/50 hover:bg-[#f6e8df] hover:text-[#8c5a3c] disabled:opacity-50"
                                    aria-label="Sugerir mejorar esta respuesta"
                                  >
                                    <ThumbsDown className="h-2.5 w-2.5" aria-hidden="true" />
                                    <span>Mejorar</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}

                        {msg.actions && msg.actions.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {msg.actions.map((action) => (
                              <a
                                key={`${msg.id}-${action.target}`}
                                href={action.href}
                                onClick={(ev) => {
                                  ev.preventDefault();
                                  handleActionClick(action);
                                }}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#c8a642]/70 bg-[#f7f4eb] px-2.5 py-1.5 text-[11px] font-semibold text-[#1b362d] transition-colors hover:border-[#1b362d] hover:bg-[#1b362d] hover:text-[#fffdf9]"
                              >
                                {renderActionIcon(action.icon)}
                                <span>{action.label}</span>
                                <ArrowRight className="h-3 w-3" aria-hidden="true" />
                              </a>
                            ))}
                          </div>
                        )}

                        {msg.showQuickChips && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {visibleQuickItems.map((item) => (
                              <button
                                key={`${msg.id}-chip-${item.id}`}
                                type="button"
                                onClick={() => pushLocalItem(item)}
                                className="inline-flex items-center rounded-full border border-[#e2dac8] bg-[#f7f4eb] px-2.5 py-1 text-left text-[11px] font-medium text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#fffdf9]"
                              >
                                {item.shortLabel}
                              </button>
                            ))}
                          </div>
                        )}

                        {msg.showWhatsapp && (
                          <div className="pt-0.5">
                            <a
                              href={buildWhatsappUrl(whatsappNumber, msg.whatsappQuery)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2.5 py-1.5 text-[11px] font-medium text-[#8c5a3c] transition-colors hover:border-[#8c5a3c] hover:bg-[#fffdf9]"
                            >
                              <MessageCircle
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>Consultar por WhatsApp</span>
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                )}

                {loadingAi && (
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-[#e2dac8] bg-[#fffdf9] px-3.5 py-2 text-xs text-[#1b362d]/75">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" aria-hidden="true" />
                      <span>Consultando la guía del corredor...</span>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Level 2 Bottom Free-Question Input */}
          <form
            onSubmit={handleSubmitFreeQuestion}
            className={`border-t px-3 py-2.5 ${
              isTrainingActive
                ? 'border-[#c8a642] bg-[#f8efd4]/60'
                : 'border-[#e2dac8] bg-[#fffdf9]'
            }`}
          >
            <div className="flex items-center gap-2">
              <input
                ref={freeInputRef}
                type="text"
                value={freeInput}
                onChange={(e) => setFreeInput(e.target.value)}
                maxLength={isTrainingActive ? 1500 : 400}
                placeholder={
                  isTrainingActive
                    ? 'Enseñar dato o Pregunta :: Respuesta...'
                    : 'Escribe otra duda sobre ANIDA...'
                }
                aria-label={
                  isTrainingActive
                    ? 'Enseñar nuevo conocimiento al asistente'
                    : 'Escribir una pregunta libre sobre ANIDA'
                }
                className="min-w-0 flex-1 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/75 px-3 py-2 text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!freeInput.trim() || loadingAi}
                aria-label={isTrainingActive ? 'Guardar entrenamiento' : 'Enviar pregunta'}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1b362d] text-[#c8a642] transition-colors hover:bg-[#24473c] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {loadingAi ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-2 px-0.5 text-[10px] text-[#1b362d]/55">
              <span>
                {isTrainingActive
                  ? 'Se guardará como regla prioritaria permanente (aprobada = 1, valoración = 1).'
                  : messages.length > 0
                    ? 'Las dudas con palabras clave locales responden al instante.'
                    : 'Offline primero · respaldo en línea para preguntas específicas.'}
              </span>
            </div>
          </form>
        </aside>
      )}

      {/* Compact Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="asistente-anida-panel"
        aria-label={open ? 'Cerrar ayuda rápida de ANIDA' : 'Abrir ayuda rápida ¿Cómo funciona ANIDA?'}
        className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-xs font-semibold shadow-[0_6px_20px_rgba(27,54,45,0.24)] transition-all duration-150 active:scale-95 ${
          open
            ? 'border-[#c8a642] bg-[#8c5a3c] text-[#fffdf9]'
            : 'border-[#c8a642]/80 bg-[#1b362d] text-[#fffdf9] hover:bg-[#24473c]'
        }`}
      >
        {open ? (
          <>
            <X className="h-4 w-4 text-[#fffdf9]" aria-hidden="true" />
            <span>Cerrar ayuda</span>
          </>
        ) : (
          <>
            <HelpCircle className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
            <span className="whitespace-nowrap">¿Cómo funciona ANIDA?</span>
          </>
        )}
      </button>
    </div>
  );
};
