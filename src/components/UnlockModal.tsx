import React, { useEffect, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  KeyRound,
  Lock,
  MessageCircle,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  BioCloseScienceResponse,
  CollectorRecord,
  SpeciesCardData,
  UnlockApiResponse,
} from '../types/species';
import { formatWhatsappDigits } from '../utils/corridorGps';

interface UnlockModalProps {
  open: boolean;
  onClose: () => void;
  onUnlocked: (species: SpeciesCardData[], message: string, albumCode?: string) => void;
  initialToken?: string;
  initialPin?: string;
  targetSpecies?: SpeciesCardData | null;
  savedAlbumCode?: string;
  onAlbumCodeAssigned?: (albumCode: string) => void;
  onRecoverMetadata?: (payload: {
    albumCode: string;
    medalAwarded?: string;
    elapsedDays?: number;
    timeLabel?: string;
    reptilesUnlocked?: boolean;
    completedAt?: string;
  }) => void;
  workshopWhatsapp?: string;
  savedScienceResult?: BioCloseScienceResponse | null;
  onScienceClosed?: (result: BioCloseScienceResponse, originCity: string) => void;
  initialMode?: 'unlock' | 'recover' | 'science';
}

const AGE_RANGE_OPTIONS = [
  'Niñez (hasta 12 años)',
  'Juventud (13 a 29 años)',
  'Adultez (30 a 59 años)',
  'Persona Mayor (60+ años)',
] as const;

const GROUP_MODE_OPTIONS = ['Individual', 'Familia', 'Grupo de amigos'] as const;

export const UnlockModal: React.FC<UnlockModalProps> = ({
  open,
  onClose,
  onUnlocked,
  initialToken = '',
  initialPin = '',
  targetSpecies = null,
  savedAlbumCode = '',
  onAlbumCodeAssigned,
  onRecoverMetadata,
  workshopWhatsapp = '+56984579886',
  savedScienceResult = null,
  onScienceClosed,
  initialMode = 'unlock',
}) => {
  const [mode, setMode] = useState<'unlock' | 'recover' | 'science'>('unlock');
  const [token, setToken] = useState('');
  const [pin, setPin] = useState('');
  const [showCollectorForm, setShowCollectorForm] = useState(false);
  const [collectorName, setCollectorName] = useState('');
  const [collectorEmail, setCollectorEmail] = useState('');
  const [collectorWhatsapp, setCollectorWhatsapp] = useState('');
  const [recoverCode, setRecoverCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Citizen Science 32/34 closure state
  const [scienceAlbumCode, setScienceAlbumCode] = useState('');
  const [originCity, setOriginCity] = useState('');
  const [ageRange, setAgeRange] = useState<string>(AGE_RANGE_OPTIONS[2]);
  const [groupMode, setGroupMode] = useState<string>(GROUP_MODE_OPTIONS[0]);
  const [testimony, setTestimony] = useState('');
  const [scienceResult, setScienceResult] = useState<BioCloseScienceResponse | null>(null);
  const [scienceOriginLabel, setScienceOriginLabel] = useState('');

  useEffect(() => {
    if (!open) return;
    setFeedback(null);
    setMode(initialMode);
    setPin(initialPin ? initialPin.toUpperCase().replace(/[^A-Z0-9]/g, '') : '');
    setToken(initialToken ? initialToken.toUpperCase() : '');
    setRecoverCode(savedAlbumCode || '');
    setScienceAlbumCode(savedAlbumCode || '');
    setScienceResult(savedScienceResult ?? null);
  }, [open, initialToken, initialPin, savedAlbumCode, savedScienceResult, initialMode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedToken = token.trim().toUpperCase();
    const cleanedPin = pin.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (!cleanedToken || !cleanedPin) {
      setFeedback({
        ok: false,
        text: 'Ingresa tanto tu Token como el PIN alfanumérico de 4 a 8 caracteres.',
      });
      return;
    }

    setLoading(true);
    setFeedback(null);

    const hasCollectorInfo =
      Boolean(collectorName.trim()) ||
      Boolean(collectorEmail.trim()) ||
      Boolean(collectorWhatsapp.trim()) ||
      Boolean(savedAlbumCode.trim());

    try {
      const res = await fetch('/api?action=unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: cleanedToken,
          pin: cleanedPin,
          ...(hasCollectorInfo
            ? {
                collector: {
                  name: collectorName.trim() || undefined,
                  email: collectorEmail.trim() || undefined,
                  whatsapp: collectorWhatsapp.trim() || undefined,
                  albumCode: savedAlbumCode.trim() || undefined,
                },
              }
            : {}),
        }),
      });
      const data = (await res.json()) as UnlockApiResponse;
      if (!res.ok || !data.ok) {
        setFeedback({
          ok: false,
          text: data.message || 'No se pudo validar el Token y PIN alfanumérico.',
        });
      } else {
        if (data.albumCode) {
          onAlbumCodeAssigned?.(data.albumCode);
        }
        setFeedback({ ok: true, text: data.message });
        onUnlocked(data.unlockedSpecies, data.message, data.albumCode);
        setToken('');
        setPin('');
      }
    } catch {
      setFeedback({
        ok: false,
        text: 'Sin conexión con el archivo territorial. Intenta nuevamente con señal.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = recoverCode.trim().toUpperCase();
    if (!cleaned) {
      setFeedback({
        ok: false,
        text: 'Ingresa tu código único ANIDA-XXXX para restaurar tus láminas.',
      });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch('/api?action=recover-album', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ albumCode: cleaned }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        albumCode?: string;
        collector?: CollectorRecord;
        unlockedSpecies?: SpeciesCardData[];
        medalAwarded?: string;
        elapsedDays?: number;
        timeLabel?: string;
        reptilesUnlocked?: boolean;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedback({
          ok: false,
          text: data.message || 'No encontramos un álbum registrado con ese código.',
        });
      } else {
        if (data.albumCode) {
          onAlbumCodeAssigned?.(data.albumCode);
        }
        onRecoverMetadata?.({
          albumCode: data.albumCode ?? cleaned,
          medalAwarded: data.medalAwarded,
          elapsedDays: data.elapsedDays,
          timeLabel: data.timeLabel,
          reptilesUnlocked: data.reptilesUnlocked,
          completedAt: data.collector?.completedAt,
        });
        const msg = data.message || `Álbum ${cleaned} restaurado.`;
        setFeedback({ ok: true, text: msg });
        onUnlocked(data.unlockedSpecies ?? [], msg, data.albumCode ?? cleaned);
      }
    } catch {
      setFeedback({
        ok: false,
        text: 'Sin conexión con el archivo territorial. Intenta nuevamente con señal.',
      });
    } finally {
      setLoading(false);
    }
  };

  const buildMagicWhatsappUrl = (res: BioCloseScienceResponse, cityLabel: string) => {
    const waDigits = formatWhatsappDigits(workshopWhatsapp);
    const originBase =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://anida-web.anida-pichilemu.workers.dev';
    const path = res.magicReturnPath || `/?desbloqueo=LAGARTOS-${res.albumCode || scienceAlbumCode}`;
    const magicReturnUrl = path.startsWith('http') ? path : `${originBase}${path}`;
    const lines = [
      '¡Hola Taller ANIDA! Completé las 32 voces del Secano Costero 🌿',
      `• Código de álbum: ${res.albumCode || scienceAlbumCode}`,
      ...(cityLabel ? [`• Comuna / Ciudad: ${cityLabel}`] : []),
      `• Medalla obtenida: ${res.medalAwarded || 'Medalla de Expedición'}`,
      '',
      'Toca este enlace mágico para desbloquear mis 2 reptiles silenciosos (34/34):',
      magicReturnUrl,
    ];
    return {
      waUrl: `https://wa.me/${waDigits}?text=${encodeURIComponent(lines.join('\n'))}`,
      magicReturnUrl,
    };
  };

  const handleScienceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedAlbum = (scienceAlbumCode || savedAlbumCode).trim().toUpperCase();
    const cleanCity = originCity.trim();
    const cleanTestimony = testimony.trim();

    if (!cleanedAlbum) {
      setFeedback({
        ok: false,
        text: 'Necesitamos tu código de álbum ANIDA-XXXX para registrar el cierre.',
      });
      return;
    }
    if (!cleanCity || !ageRange || !groupMode) {
      setFeedback({
        ok: false,
        text: 'Completa tu ciudad/comuna de procedencia, rango etario y modalidad.',
      });
      return;
    }
    if (!cleanTestimony) {
      setFeedback({
        ok: false,
        text: 'Comparte un breve testimonio de tu experiencia recorriendo el territorio.',
      });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch('/api?action=bio-close-science', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          albumCode: cleanedAlbum,
          originCity: cleanCity,
          ageRange,
          groupMode,
          testimony: cleanTestimony,
        }),
      });
      const data = (await res.json()) as BioCloseScienceResponse;
      if (!res.ok || !data.ok) {
        setFeedback({
          ok: false,
          text: data.message || 'No se pudo registrar el cierre de Ciencia Ciudadana.',
        });
      } else {
        setScienceResult(data);
        setScienceOriginLabel(cleanCity);
        onScienceClosed?.(data, cleanCity);
        const { waUrl } = buildMagicWhatsappUrl(data, cleanCity);
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }
    } catch {
      setFeedback({
        ok: false,
        text: 'Sin conexión con el archivo territorial. Intenta nuevamente con señal.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b362d]/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8c5a3c]">
              {mode === 'science' ? (
                <>
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cierre de Ciencia Ciudadana · 32 / 34</span>
                </>
              ) : (
                <>
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Validación de pieza física</span>
                </>
              )}
            </p>
            <h2
              id="unlock-modal-title"
              className="mt-0.5 font-serif-editorial text-2xl font-semibold text-[#1b362d]"
            >
              {mode === 'science'
                ? 'Reclama tus 2 especies silenciosas'
                : mode === 'recover'
                  ? 'Recuperar mi álbum'
                  : targetSpecies
                    ? `Desbloquear Lámina ${targetSpecies.plateNumber}`
                    : 'Desbloquear láminas'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de desbloqueo"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#1b362d]/70 hover:bg-[#f7f4eb] hover:text-[#1b362d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs: Desbloquear pieza vs Recuperar álbum ANIDA-XXXX (hidden in Science closure focus) */}
        {mode !== 'science' && (
          <div
            className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] p-1"
            role="tablist"
            aria-label="Acción de código"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'unlock'}
              onClick={() => {
                setMode('unlock');
                setFeedback(null);
              }}
              className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                mode === 'unlock'
                  ? 'bg-[#1b362d] text-[#fffdf9]'
                  : 'text-[#1b362d]/75 hover:text-[#1b362d]'
              }`}
            >
              Activar Token + PIN
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'recover'}
              onClick={() => {
                setMode('recover');
                setFeedback(null);
              }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                mode === 'recover'
                  ? 'bg-[#1b362d] text-[#fffdf9]'
                  : 'text-[#1b362d]/75 hover:text-[#1b362d]'
              }`}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Recuperar álbum</span>
            </button>
          </div>
        )}

        {savedAlbumCode && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#c8a642]/50 bg-[#fff3cd]/55 px-3 py-2 text-[11px] text-[#1b362d]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <UserCheck className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>Álbum conectado:</span>
              <strong className="font-mono tracking-wider text-[#1b362d]">{savedAlbumCode}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                const text = `Hola, este es mi código de coleccionista ANIDA: ${savedAlbumCode}. Guardo este mensaje para restaurar mis láminas desbloqueadas en cualquier teléfono: https://anida-web.anida-pichilemu.workers.dev`;
                window.open(
                  `https://wa.me/?text=${encodeURIComponent(text)}`,
                  '_blank',
                  'noopener,noreferrer'
                );
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#1b362d]/20 bg-[#fffdf9] px-2 py-1 text-[10px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
            >
              <Share2 className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
              <span>Respaldar en WhatsApp</span>
            </button>
          </div>
        )}

        {mode === 'unlock' ? (
          <>
            <p className="mt-3 text-xs leading-relaxed text-[#1b362d]/75 sm:text-sm">
              Para revelar la lámina completa, su ficha técnica y canto real, ingresa el{' '}
              <strong>Token</strong> y el <strong>PIN alfanumérico</strong> impresos en tu ficha
              oficial o pase digital ANIDA.
            </p>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="field-token-input"
                  className="block text-xs font-medium text-[#1b362d]"
                >
                  Token de pieza o libreta
                </label>
                <div className="relative mt-1">
                  <KeyRound
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8c5a3c]"
                    aria-hidden="true"
                  />
                  <input
                    id="field-token-input"
                    type="text"
                    value={token}
                    onChange={(e) => setToken(e.target.value.toUpperCase())}
                    placeholder="Ej. ANIDA-0124"
                    autoComplete="off"
                    className="min-h-[44px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] py-2.5 pr-3.5 pl-10 text-sm font-medium tracking-wider text-[#1b362d] placeholder:tracking-normal placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="field-pin-input"
                  className="block text-xs font-medium text-[#1b362d]"
                >
                  PIN alfanumérico (4 a 8 caracteres)
                </label>
                <div className="relative mt-1">
                  <ShieldCheck
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#1b362d]/70"
                    aria-hidden="true"
                  />
                  <input
                    id="field-pin-input"
                    type="text"
                    maxLength={8}
                    value={pin}
                    onChange={(e) =>
                      setPin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    placeholder="Ej. A7K2"
                    autoComplete="off"
                    className="min-h-[44px] w-full rounded-lg border border-dashed border-[#8c5a3c]/60 bg-[#f7f4eb] py-2.5 pr-3.5 pl-10 text-center text-sm font-bold tracking-[0.22em] text-[#1b362d] uppercase placeholder:tracking-normal placeholder:font-normal placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
                  />
                </div>
              </div>

              {/* Optional Collector Registration: Anidar en el Álbum (ANIDA-XXXX) */}
              <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/70">
                <button
                  type="button"
                  onClick={() => setShowCollectorForm((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#1b362d]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Anidar en mi Álbum (Código ANIDA-XXXX)</span>
                  </span>
                  {showCollectorForm ? (
                    <ChevronUp className="h-4 w-4 text-[#1b362d]/60" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-[#1b362d]/60" aria-hidden="true" />
                  )}
                </button>

                {showCollectorForm && (
                  <div className="space-y-2.5 border-t border-[#e2dac8]/80 px-3.5 py-3">
                    <p className="text-[11px] leading-relaxed text-[#1b362d]/70">
                      Opcional: registra tu nombre, correo o WhatsApp para recibir un código{' '}
                      <strong>ANIDA-XXXX</strong> y recuperar tu colección desde cualquier teléfono.
                    </p>
                    <input
                      type="text"
                      value={collectorName}
                      onChange={(e) => setCollectorName(e.target.value)}
                      placeholder="Tu nombre"
                      className="min-h-[38px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                    />
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="email"
                        value={collectorEmail}
                        onChange={(e) => setCollectorEmail(e.target.value)}
                        placeholder="Correo (opcional)"
                        className="min-h-[38px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                      <input
                        type="tel"
                        value={collectorWhatsapp}
                        onChange={(e) => setCollectorWhatsapp(e.target.value)}
                        placeholder="WhatsApp (opcional)"
                        className="min-h-[38px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {feedback && (
                <p
                  role="status"
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    feedback.ok
                      ? 'border-[#1b362d]/25 bg-[#1b362d]/5 text-[#1b362d]'
                      : 'border-[#8c5a3c]/35 bg-[#8c5a3c]/10 text-[#8c5a3c]'
                  }`}
                >
                  {feedback.text}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] rounded-lg border border-[#e2dac8] px-4 py-2 text-xs font-medium text-[#1b362d] hover:bg-[#f7f4eb]"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  disabled={loading || !token.trim() || !pin.trim()}
                  className="min-h-[44px] rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#25473c] disabled:opacity-50"
                >
                  {loading ? 'Validando...' : 'Desbloquear lámina'}
                </button>
              </div>
            </form>

            <div className="mt-4 rounded-xl border border-[#c8a642]/50 bg-[#fbf7ee] p-3 text-[11px] text-[#1b362d]">
              <p className="font-bold text-[#8c5a3c]">¿Aún no tienes tu ficha o PIN?</p>
              <p className="mt-0.5 leading-relaxed text-[#1b362d]/80">
                Encarga fichas oficiales impresas con código QR y PIN o adquiere la colección
                digital completa directo con Taller ANIDA en Pañul.
              </p>
              <a
                href={`https://wa.me/56984579886?text=${encodeURIComponent(
                  targetSpecies
                    ? `Hola Taller ANIDA, me gustaría consultar por la ficha física impresa o el pase digital de ${targetSpecies.commonName}.`
                    : 'Hola Taller ANIDA, me gustaría consultar por las fichas impresas con QR/PIN y la colección digital.'
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-1 font-semibold text-[#fffdf9] hover:bg-[#25473c]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>Consultar por WhatsApp (+56 9 8457 9886)</span>
              </a>
            </div>
          </>
        ) : mode === 'recover' ? (
          <form onSubmit={handleRecoverSubmit} className="mt-3 space-y-3">
            <p className="text-xs leading-relaxed text-[#1b362d]/75 sm:text-sm">
              Si ya anidaste tus piezas anteriormente, ingresa tu código personal{' '}
              <strong>ANIDA-XXXX</strong> para restaurar tus láminas en este dispositivo.
            </p>

            <div>
              <label
                htmlFor="recover-album-input"
                className="block text-xs font-medium text-[#1b362d]"
              >
                Código único de álbum
              </label>
              <input
                id="recover-album-input"
                type="text"
                value={recoverCode}
                onChange={(e) => setRecoverCode(e.target.value.toUpperCase())}
                placeholder="Ej. ANIDA-4821"
                autoComplete="off"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3.5 py-2.5 text-center font-mono text-sm font-bold tracking-widest text-[#1b362d] uppercase placeholder:tracking-normal placeholder:font-normal placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
              />
            </div>

            {feedback && (
              <p
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  feedback.ok
                    ? 'border-[#1b362d]/25 bg-[#1b362d]/5 text-[#1b362d]'
                    : 'border-[#8c5a3c]/35 bg-[#8c5a3c]/10 text-[#8c5a3c]'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-[#e2dac8] px-4 py-2 text-xs font-medium text-[#1b362d] hover:bg-[#f7f4eb]"
              >
                Cerrar
              </button>
              <button
                type="submit"
                disabled={loading || !recoverCode.trim()}
                className="min-h-[44px] rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#25473c] disabled:opacity-50"
              >
                {loading ? 'Buscando...' : 'Restaurar mi álbum'}
              </button>
            </div>
          </form>
        ) : scienceResult && scienceResult.ok ? (
          (() => {
            const { waUrl } = buildMagicWhatsappUrl(scienceResult, scienceOriginLabel);
            return (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-[#c8a642] bg-[#fffbeb] p-4 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#1b362d] text-[#c8a642]">
                    <Award className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="mt-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#8c5a3c]">
                    {scienceResult.medalRule?.subtitle || 'Expedición Bioacústica'}
                  </p>
                  <h3 className="mt-0.5 font-serif-editorial text-2xl font-bold text-[#1b362d]">
                    {scienceResult.medalAwarded}
                  </h3>
                  {scienceResult.timeLabel && (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#1b362d]/80">
                      <Clock className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                      <span>Tiempo registrado: {scienceResult.timeLabel}</span>
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/80 p-3.5 text-xs leading-relaxed text-[#1b362d]/85">
                  <p className="font-semibold text-[#1b362d]">
                    Último paso para liberar al Lagarto Llorón (13) y Lagarto Nítido (14):
                  </p>
                  <p className="mt-1">
                    Envía tu mensaje de cierre al WhatsApp de Taller ANIDA y toca el enlace mágico
                    de respuesta automática para revelar tus últimas 2 láminas silenciosas.
                  </p>
                </div>

                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2.5 text-xs font-bold text-[#fffdf9] shadow-md transition-colors hover:bg-[#25473c]"
                >
                  <MessageCircle className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                  <span>Enviar mensaje por WhatsApp al Taller</span>
                  <ExternalLink className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                </a>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onClose}
                    className="min-h-[40px] rounded-lg border border-[#e2dac8] px-4 py-2 text-xs font-medium text-[#1b362d] hover:bg-[#f7f4eb]"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <form onSubmit={handleScienceSubmit} className="mt-3.5 space-y-3">
            <p className="text-xs leading-relaxed text-[#1b362d]/80">
              Completa estos 4 datos de ciencia ciudadana para recibir tu{' '}
              <strong>Medalla con el tiempo exacto</strong> y desbloquear al{' '}
              <strong>Lagarto Llorón (13)</strong> y <strong>Lagarto Nítido (14)</strong>.
            </p>

            {!savedAlbumCode && (
              <div>
                <label
                  htmlFor="science-album-input"
                  className="block text-xs font-semibold text-[#1b362d]"
                >
                  Código de álbum ANIDA-XXXX *
                </label>
                <input
                  id="science-album-input"
                  type="text"
                  required
                  value={scienceAlbumCode}
                  onChange={(e) => setScienceAlbumCode(e.target.value.toUpperCase())}
                  placeholder="Ej. ANIDA-4821"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 font-mono text-xs font-bold uppercase text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="science-city-input"
                className="block text-xs font-semibold text-[#1b362d]"
              >
                Ciudad / Comuna de procedencia *
              </label>
              <input
                id="science-city-input"
                type="text"
                required
                value={originCity}
                onChange={(e) => setOriginCity(e.target.value)}
                placeholder="Ej. Pichilemu, Santiago, Rancagua..."
                className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="science-age-select"
                className="block text-xs font-semibold text-[#1b362d]"
              >
                Rango etario *
              </label>
              <select
                id="science-age-select"
                value={ageRange}
                onChange={(e) => setAgeRange(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
              >
                {AGE_RANGE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#1b362d]">Modalidad *</span>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {GROUP_MODE_OPTIONS.map((opt) => {
                  const selected = groupMode === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setGroupMode(opt)}
                      className={`min-h-[38px] rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                        selected
                          ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                          : 'border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d] hover:border-[#c8a642]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="science-testimony-input"
                className="block text-xs font-semibold text-[#1b362d]"
              >
                Breve testimonio de la experiencia *
              </label>
              <textarea
                id="science-testimony-input"
                rows={3}
                required
                maxLength={1000}
                value={testimony}
                onChange={(e) => setTestimony(e.target.value)}
                placeholder="¿Qué ave o sonido te sorprendió más en el Secano Costero?"
                className="mt-1 w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
              />
            </div>

            {feedback && (
              <p
                role="status"
                className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                  feedback.ok
                    ? 'border-[#1b362d]/25 bg-[#1b362d]/5 text-[#1b362d]'
                    : 'border-[#8c5a3c]/35 bg-[#8c5a3c]/10 text-[#8c5a3c]'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-lg border border-[#e2dac8] px-4 py-2 text-xs font-medium text-[#1b362d] hover:bg-[#f7f4eb]"
              >
                Cerrar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] transition-colors hover:bg-[#25473c] disabled:opacity-50"
              >
                <Award className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                <span>{loading ? 'Registrando...' : 'Obtener Medalla y abrir WhatsApp'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
