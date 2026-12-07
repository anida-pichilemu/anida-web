import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Headphones,
  KeyRound,
  Leaf,
  Loader2,
  Pause,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  SpeciesCardData,
  TokenInspectResponse,
  UnlockApiResponse,
} from '../types/species';
import { SvgPlateCompositor } from './SvgPlateCompositor';

interface TokenPieceSpotlightProps {
  inspectData: TokenInspectResponse;
  species: SpeciesCardData;
  savedAlbumCode: string;
  isUnlockedLocally: boolean;
  prefilledPin?: string;
  remainingSeconds: number | null;
  isPlaying: boolean;
  onTogglePlaySample: (sp: SpeciesCardData) => void;
  onUnlockedSuccess: (
    unlockedSpecies: SpeciesCardData[],
    message: string,
    albumCode?: string
  ) => void;
  onOpenRecoverModal: () => void;
  onReturnHome: () => void;
}

function formatMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TokenPieceSpotlight: React.FC<TokenPieceSpotlightProps> = ({
  inspectData,
  species,
  savedAlbumCode,
  isUnlockedLocally,
  prefilledPin = '',
  remainingSeconds,
  isPlaying,
  onTogglePlaySample,
  onUnlockedSuccess,
  onOpenRecoverModal,
  onReturnHome,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [pin, setPin] = useState(
    prefilledPin ? prefilledPin.toUpperCase().replace(/[^A-Z0-9]/g, '') : ''
  );
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [justActivatedCode, setJustActivatedCode] = useState<string>('');
  const [svgFailed, setSvgFailed] = useState(false);

  const activeOwnerAlbum = justActivatedCode || inspectData.ownerAlbumCode || '';
  const isOwnedByVisitor =
    Boolean(justActivatedCode) ||
    (Boolean(activeOwnerAlbum) && Boolean(savedAlbumCode) && activeOwnerAlbum === savedAlbumCode);
  const isClaimedByOther =
    !isOwnedByVisitor &&
    inspectData.isClaimed &&
    Boolean(inspectData.ownerAlbumCode) &&
    inspectData.ownerAlbumCode !== savedAlbumCode;

  const showUnlockedPlate =
    isOwnedByVisitor || Boolean(species.unlockedByDefault) || isUnlockedLocally;

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPin = pin.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

    if (!savedAlbumCode && !name.trim()) {
      setFeedback({
        ok: false,
        text: 'Ingresa tu nombre para registrar esta pieza en tu álbum personal.',
      });
      return;
    }

    if (!savedAlbumCode && !email.trim() && !whatsapp.trim()) {
      setFeedback({
        ok: false,
        text: 'Ingresa tu correo o WhatsApp para poder recuperar tu álbum ANIDA.',
      });
      return;
    }

    if (!cleanedPin || cleanedPin.length < 4) {
      setFeedback({
        ok: false,
        text: 'Ingresa el PIN alfanumérico de 4 a 8 caracteres impreso en tu pieza.',
      });
      return;
    }

    setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch('/api?action=unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: inspectData.code,
          pin: cleanedPin,
          collector: {
            name: name.trim() || undefined,
            email: email.trim() || undefined,
            whatsapp: whatsapp.trim() || undefined,
            albumCode: savedAlbumCode.trim() || undefined,
          },
        }),
      });
      const data = (await res.json()) as UnlockApiResponse;
      if (!res.ok || !data.ok) {
        setFeedback({
          ok: false,
          text: data.message || 'No se pudo validar tu pieza con ese PIN.',
        });
      } else {
        const assigned = data.albumCode || savedAlbumCode || 'ANIDA';
        setJustActivatedCode(assigned);
        setFeedback({ ok: true, text: data.message });
        onUnlockedSuccess(data.unlockedSpecies, data.message, data.albumCode);
      }
    } catch {
      setFeedback({
        ok: false,
        text: 'Sin conexión para validar el token. Intenta nuevamente con señal.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label={`Pieza escaneada: ${species.commonName}`}
      className="mx-auto mb-6 max-w-md rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-[0_14px_38px_-16px_rgba(27,54,45,0.22)] sm:p-6"
    >
      {/* Top Status & Countdown Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isOwnedByVisitor ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#dcfce7] px-3 py-1 text-[11px] font-bold text-[#155724]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tu Pieza ({activeOwnerAlbum})</span>
          </span>
        ) : isClaimedByOther ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c8a642]/50 bg-[#fff3cd] px-3 py-1 text-[11px] font-bold text-[#856404]">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pieza ya tiene coleccionista</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#1b362d]/20 bg-[#f7f4eb] px-3 py-1 text-[11px] font-bold text-[#1b362d]">
            <Sparkles className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
            <span>Pieza física detectada</span>
          </span>
        )}

        <div className="flex items-center gap-1.5">
          {!isOwnedByVisitor && remainingSeconds !== null && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-[#8c5a3c]/30 bg-[#8c5a3c]/10 px-2.5 py-1 font-mono text-[11px] font-bold tabular-nums text-[#8c5a3c]"
              title="Tiempo restante antes de volver automáticamente a la portada"
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>{formatMMSS(remainingSeconds)}</span>
            </span>
          )}
          <button
            type="button"
            onClick={onReturnHome}
            aria-label="Volver al álbum principal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#1b362d]/60 hover:bg-[#f7f4eb] hover:text-[#1b362d]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Title */}
      <div className="mt-2.5">
        <h2 className="font-serif-editorial text-2xl font-bold text-[#1b362d] sm:text-3xl">
          {species.commonName}
        </h2>
        <p className="text-xs italic text-[#1b362d]/65">
          {species.scientificName} · Lámina N° {species.plateNumber} / 34
        </p>
      </div>

      {/* Plate Visual */}
      <div className="mt-4 overflow-hidden rounded-xl border border-[#e2dac8] bg-[#f7f4eb]">
        {species.svgUrl && !svgFailed ? (
          <div className="relative mx-auto aspect-[7/10] w-full max-w-[300px]">
            <SvgPlateCompositor
              species={species}
              svgUrl={species.svgUrl}
              isLocked={!showUnlockedPlate}
              onImageError={() => setSvgFailed(true)}
            />
          </div>
        ) : (
          <div className="flex aspect-[7/10] w-full items-center justify-center p-6 text-center text-xs text-[#1b362d]/65">
            {species.commonName} · Lámina {species.plateNumber}
          </div>
        )}
      </div>

      {/* Listen Call Preview / Official Sound Button */}
      <button
        type="button"
        onClick={() => onTogglePlaySample(species)}
        className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#8c5a3c] px-4 py-2.5 text-xs font-bold text-[#fffdf9] shadow-xs transition-colors hover:bg-[#774b31]"
      >
        {isPlaying ? (
          <>
            <Pause className="h-4 w-4" aria-hidden="true" />
            <span>Pausar canto</span>
          </>
        ) : (
          <>
            <Headphones className="h-4 w-4" aria-hidden="true" />
            <span>Escuchar canto</span>
          </>
        )}
      </button>

      {/* Bottom Ownership / Activation Section */}
      {isOwnedByVisitor ? (
        <div className="mt-3.5 space-y-2.5">
          <div className="flex items-center gap-2 rounded-xl border border-[#155724]/25 bg-[#dcfce7]/55 px-3.5 py-2.5 text-xs font-semibold text-[#155724]">
            <Leaf className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Esta pieza forma parte de tu álbum ({activeOwnerAlbum}).</span>
          </div>
          <button
            type="button"
            onClick={onReturnHome}
            className="min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-4 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
          >
            Explorar todo mi Álbum
          </button>
        </div>
      ) : isClaimedByOther ? (
        <div className="mt-4 space-y-3 rounded-xl border border-[#c8a642]/55 bg-[#fff3cd]/55 p-4 text-xs text-[#1b362d]">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#856404]" aria-hidden="true" />
            <div>
              <p className="font-bold text-[#856404]">
                Esta pieza ya tiene un coleccionista
              </p>
              <p className="mt-1 leading-relaxed text-[#1b362d]/80">
                Esta pieza física ya fue activada previamente y forma parte de una colección
                registrada
                {inspectData.ownerAlbumCode ? ` (${inspectData.ownerAlbumCode})` : ''}.
              </p>
              {remainingSeconds !== null && (
                <p className="mt-1.5 text-[11px] font-medium text-[#8c5a3c]">
                  Si solo estás explorando, volverás a la página principal en{' '}
                  {formatMMSS(remainingSeconds)}.
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenRecoverModal}
              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-1.5 text-[11px] font-semibold text-[#fffdf9] hover:bg-[#24473c]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Soy el dueño · Recuperar</span>
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="min-h-[38px] rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-1.5 text-[11px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
            >
              Ir al inicio
            </button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleActivateSubmit}
          className="mt-4 space-y-2.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/80 p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#1b362d]">
                Anidar esta pieza en tu Álbum
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-[#1b362d]/70">
                Ingresa tus datos y el <strong>PIN alfanumérico</strong> de la pieza antes de que
                termine el contador (3 min) para guardarla y desbloquear la lámina completa.
              </p>
            </div>
          </div>

          {savedAlbumCode ? (
            <div className="flex items-center justify-between rounded-lg border border-[#c8a642]/50 bg-[#fffdf9] px-3 py-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#1b362d]">
                <UserCheck className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                <span>Álbum activo:</span>
              </span>
              <strong className="font-mono tracking-wider text-[#1b362d]">
                {savedAlbumCode}
              </strong>
            </div>
          ) : (
            <div className="space-y-2">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre completo *"
                className="min-h-[40px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Correo electrónico *"
                  className="min-h-[40px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="WhatsApp (+569...)"
                  className="min-h-[40px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="spotlight-pin-input"
              className="block text-[11px] font-semibold text-[#1b362d]/80"
            >
              PIN alfanumérico impreso en tu pieza
            </label>
            <div className="relative mt-1">
              <KeyRound
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8c5a3c]"
                aria-hidden="true"
              />
              <input
                id="spotlight-pin-input"
                type="text"
                maxLength={8}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                }
                placeholder="Ej. 4086 o A7K2"
                autoComplete="off"
                className="min-h-[42px] w-full rounded-lg border border-dashed border-[#8c5a3c]/60 bg-[#fffdf9] py-2 pr-3 pl-9 text-center font-mono text-sm font-bold tracking-[0.22em] text-[#1b362d] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:font-normal placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:outline-none"
              />
            </div>
          </div>

          {feedback && (
            <p
              role="status"
              className={`rounded-lg border px-3 py-2 text-[11px] font-medium ${
                feedback.ok
                  ? 'border-[#155724]/25 bg-[#dcfce7] text-[#155724]'
                  : 'border-[#8c5a3c]/35 bg-[#8c5a3c]/10 text-[#8c5a3c]'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] transition-colors hover:bg-[#24473c] disabled:opacity-55"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              <span>{loading ? 'Validando pieza...' : 'Adquirir y Anidar en mi Álbum'}</span>
            </button>
            <button
              type="button"
              onClick={onReturnHome}
              className="text-center text-[11px] font-medium text-[#1b362d]/65 hover:text-[#1b362d] hover:underline"
            >
              Solo estoy mirando · Volver a la página principal
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
