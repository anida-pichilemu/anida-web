import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Headphones,
  KeyRound,
  Lock,
  Maximize2,
  Pause,
  Play,
  RotateCw,
  Search,
  Volume2,
} from 'lucide-react';
import type { SpeciesCardData } from '../types/species';
import { birdCallPlayer } from '../utils/birdCallSynth';
import { EngravingIllustration } from './EngravingIllustration';
import { splitFrontAndBackNotes } from './SvgPlateCompositor';

interface SpeciesCardProps {
  species: SpeciesCardData;
  isUnlocked: boolean;
  isPlaying: boolean;
  onTogglePlay: (species: SpeciesCardData) => void;
  onSeekAudio: (species: SpeciesCardData, ratio: number) => void;
  playbackProgress: number;
  playbackDuration?: number;
  onZoom: (species: SpeciesCardData) => void;
  onRequestUnlock: (species: SpeciesCardData) => void;
  isNewlyUnlocked?: boolean;
  isHighlighted?: boolean;
  allowBackDossierWhenLocked?: boolean;
  defaultFlipped?: boolean;
}

const WAVE_BARS = [
  0.32, 0.56, 0.85, 0.44, 0.94, 0.62, 0.36, 0.78, 0.92, 0.48, 0.68, 0.88,
  0.41, 0.76, 0.96, 0.54, 0.38, 0.84, 0.66, 0.45, 0.72, 0.52, 0.34, 0.48,
];

const FRONT_WAVE_BARS = [
  0.35, 0.64, 0.88, 0.52, 0.96, 0.7, 0.42, 0.84, 0.92, 0.58, 0.74, 0.86, 0.48, 0.78, 0.6, 0.4,
];

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const SpeciesCard: React.FC<SpeciesCardProps> = ({
  species,
  isUnlocked,
  isPlaying,
  onTogglePlay,
  onSeekAudio,
  playbackProgress,
  playbackDuration,
  onZoom,
  onRequestUnlock,
  isNewlyUnlocked = false,
  isHighlighted = false,
  allowBackDossierWhenLocked = false,
  defaultFlipped = false,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isFlipped, setIsFlipped] = useState(
    defaultFlipped || (!isUnlocked && allowBackDossierWhenLocked)
  );
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const effectiveDuration =
    playbackDuration && Number.isFinite(playbackDuration) && playbackDuration > 0
      ? playbackDuration
      : species.acoustic.durationSec;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isUnlocked || isFlipped || prefersReducedMotion) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 10;
    const rx = (0.5 - py) * 10;
    setTilt({
      rx: Number(rx.toFixed(2)),
      ry: Number(ry.toFixed(2)),
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const handleFlip = () => {
    if (!isUnlocked && !allowBackDossierWhenLocked) return;
    resetTilt();
    if (isFlipped && isPlaying) {
      birdCallPlayer.stop();
    }
    setIsFlipped((prev) => !prev);
  };

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeekAudio(species, ratio);
  };

  const iucnToneClass =
    species.iucn.code === 'NT'
      ? 'text-[#8c5a3c]'
      : species.iucn.code === 'VU'
        ? 'text-[#9f2d2d]'
        : 'text-[#1b362d]';

  // LOCKED STATE in Album Grid: Faint grayscale base without overlay text, "???", no Zoom / Girar / Audio
  if (!isUnlocked && !allowBackDossierWhenLocked) {
    return (
      <article
        id={`species-card-${species.id}`}
        onClick={() => onRequestUnlock(species)}
        className={`plate-protected relative flex h-[650px] w-full cursor-pointer flex-col overflow-hidden rounded-2xl border bg-[#fffdf9] p-3 text-center shadow-[0_6px_20px_-10px_rgba(27,54,45,0.1)] transition-colors hover:border-[#c8a642] ${
          isHighlighted ? 'border-[#c8a642] ring-2 ring-[#c8a642]/50' : 'border-[#e2dac8]'
        }`}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={`Lámina ${species.plateNumber} bloqueada por descubrir`}
      >
        <div className="relative flex-1 overflow-hidden rounded-xl border border-[#e2dac8]/70 bg-[#f4ecdc]">
          <span className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-md border border-[#e2dac8] bg-[#fff3cd]/95 px-2 py-0.5 text-[11px] font-semibold text-[#856404]">
            <Lock className="h-3 w-3" aria-hidden="true" />
            <span>Por descubrir</span>
          </span>

          <EngravingIllustration
            variant={species.engravingVariant ?? 'songbird'}
            accentColor={species.chromatic.primary}
            commonName={species.commonName}
            svgUrl={species.svgUrl}
            species={species}
            isLocked={true}
            fallbackImageUrl={species.imageUrl}
            fallbackCropEdge={species.imageCropEdge}
          />
        </div>

        <div className="pt-3 pb-1">
          <h3 className="font-serif-editorial text-2xl font-bold text-[#1b362d]/85">???</h3>
          <p className="text-xs text-[#1b362d]/55">{species.series}</p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRequestUnlock(species);
          }}
          className="mt-2 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#fffdf9]"
        >
          <KeyRound className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
          <span>Ingresar Token y PIN</span>
        </button>
      </article>
    );
  }

  return (
    <article
      id={`species-card-${species.id}`}
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      onPointerCancel={resetTilt}
      onContextMenu={(e) => e.preventDefault()}
      className="plate-perspective plate-protected relative h-[650px] w-full select-none"
    >
      <div
        className="h-full w-full transition-transform duration-200 ease-out"
        style={{
          transform:
            !isFlipped && tilt.active
              ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(4px)`
              : 'rotateX(0deg) rotateY(0deg)',
        }}
      >
        <div className={`plate-card-inner relative h-full w-full ${isFlipped ? 'is-flipped' : ''}`}>
          {/* FRONT FACE: Calibrated Plate (or Protected Base Sketch if locked with dossier access) */}
          <div
            className={`plate-face absolute inset-0 flex flex-col overflow-hidden rounded-2xl border bg-[#fffdf9] p-2.5 shadow-[0_8px_24px_-12px_rgba(27,54,45,0.14)] ${
              isHighlighted ? 'ring-2 ring-[#c8a642]/70' : ''
            }`}
            style={{ borderColor: species.chromatic.border }}
          >
            {tilt.active && !isFlipped && (
              <div
                className="pointer-events-none absolute inset-0 z-20 opacity-60 transition-opacity"
                style={{
                  background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,253,249,0.45), transparent 55%)`,
                }}
              />
            )}

            {/* Specimen Plate Frame */}
            <div
              onClick={() => (isUnlocked ? onZoom(species) : onRequestUnlock(species))}
              className="plate-protected relative flex-1 cursor-pointer overflow-hidden rounded-xl border border-[#e2dac8]/80 bg-[#f4ecdc]"
            >
              {isUnlocked ? (
                <span
                  className={`absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold shadow-xs ${
                    isNewlyUnlocked
                      ? 'animate-anida-seal border-[#155724]/40 bg-[#dcfce7] text-[#155724] ring-2 ring-[#c8a642]/50'
                      : 'border-[#bbf7d0] bg-[#dcfce7]/95 text-[#155724]'
                  }`}
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  <span>{isNewlyUnlocked ? 'Sello desbloqueado' : 'Desbloqueada'}</span>
                </span>
              ) : (
                <span className="absolute top-2.5 right-2.5 z-10 inline-flex items-center gap-1 rounded-md border border-[#e2dac8] bg-[#fff3cd]/95 px-2 py-0.5 text-[11px] font-semibold text-[#856404]">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>Lámina protegida</span>
                </span>
              )}

              <EngravingIllustration
                variant={species.engravingVariant ?? 'songbird'}
                accentColor={species.chromatic.primary}
                commonName={species.commonName}
                svgUrl={species.svgUrl}
                species={species}
                isLocked={!isUnlocked}
                fallbackImageUrl={species.imageUrl}
                fallbackCropEdge={species.imageCropEdge}
              />
            </div>

            {/* Title & Series */}
            <div className="pt-2 pb-1.5 text-center">
              <h3 className="truncate font-serif-editorial text-[1.35rem] font-bold leading-tight text-[#1b362d]">
                {isUnlocked ? species.commonName : `Lámina ${species.plateNumber} · ${species.commonName}`}
              </h3>
              <p className="text-[11px] text-[#1b362d]/65">
                {species.series} · Lámina {species.plateNumber}
              </p>
            </div>

            {/* Dual Action Row */}
            <div className={`grid gap-2 ${isUnlocked ? 'grid-cols-2' : 'grid-cols-[auto_1fr]'}`}>
              <button
                type="button"
                onClick={handleFlip}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#fffdf9] whitespace-nowrap"
              >
                <RotateCw
                  className="h-3.5 w-3.5"
                  style={{ color: species.chromatic.primary }}
                  aria-hidden="true"
                />
                <span>{isUnlocked ? 'Girar' : 'Ver ficha técnica'}</span>
              </button>

              {isUnlocked ? (
                <button
                  type="button"
                  onClick={() => onZoom(species)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2.5 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#fffdf9] whitespace-nowrap"
                >
                  <Search
                    className="h-3.5 w-3.5 shrink-0 text-[#8c5a3c]"
                    aria-hidden="true"
                  />
                  <span>Zoom 8x</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onRequestUnlock(species)}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-[#c8a642]/60 bg-[#fff3cd]/70 px-2.5 py-1.5 text-[11px] font-semibold text-[#856404] transition-colors hover:bg-[#fff3cd] whitespace-nowrap"
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Desbloquear con Token y PIN</span>
                </button>
              )}
            </div>

            {/* Front Interactive Audio Bar with Soundwave & Progress */}
            <div className="mt-2 rounded-xl border border-[#e2dac8]/90 bg-[#f7f4eb]/80 p-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onTogglePlay(species)}
                  aria-label={
                    isPlaying
                      ? `Pausar canto de ${species.commonName}`
                      : `Escuchar canto de ${species.commonName}`
                  }
                  className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#8c5a3c] px-3 text-xs font-semibold text-[#fffdf9] shadow-xs transition-colors hover:bg-[#774b31] active:scale-[0.99] whitespace-nowrap"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pausar</span>
                    </>
                  ) : (
                    <>
                      <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Escuchar canto</span>
                    </>
                  )}
                </button>

                {/* Synchronized Interactive Soundwave */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={`Progreso de audio de ${species.commonName}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(playbackProgress * 100)}
                  onClick={handleSeekClick}
                  className="flex h-8 flex-1 cursor-pointer items-center gap-[2px] px-1"
                  title="Toca para adelantar o retroceder el canto"
                >
                  {FRONT_WAVE_BARS.map((heightRatio, idx) => {
                    const barThreshold = (idx + 1) / FRONT_WAVE_BARS.length;
                    const isActiveBar = isPlaying && playbackProgress >= barThreshold - 0.05;
                    const animatedPulse = isPlaying
                      ? 0.45 + 0.55 * Math.abs(Math.sin(playbackProgress * 18 + idx * 0.7))
                      : 1;
                    const finalHeight = Math.max(
                      22,
                      Math.round(heightRatio * 100 * animatedPulse)
                    );

                    return (
                      <span
                        key={idx}
                        className="flex-1 rounded-full transition-all duration-100"
                        style={{
                          height: `${finalHeight}%`,
                          backgroundColor: isActiveBar
                            ? '#8c5a3c'
                            : isPlaying
                              ? '#c8a642'
                              : '#1b362d',
                          opacity: isActiveBar ? 0.95 : isPlaying ? 0.55 : 0.24,
                        }}
                      />
                    );
                  })}
                </div>

                <span className="shrink-0 text-[10px] font-medium tabular-nums text-[#1b362d]/70">
                  {isPlaying
                    ? `${formatSeconds(playbackProgress * effectiveDuration)}/${formatSeconds(
                        effectiveDuration
                      )}`
                    : formatSeconds(effectiveDuration)}
                </span>
              </div>

              {/* Interactive Progress Track */}
              <div
                onClick={handleSeekClick}
                className="mt-1.5 h-1.5 w-full cursor-pointer overflow-hidden rounded-full bg-[#e2dac8]"
              >
                <div
                  className="h-full rounded-full bg-[#8c5a3c] transition-[width] duration-75"
                  style={{ width: `${Math.round((isPlaying ? playbackProgress : 0) * 100)}%` }}
                />
              </div>
            </div>
          </div>

          {/* BACK FACE: Scientific Dossier & Bioacoustic Player */}
          <div
            className="plate-face plate-face-back absolute inset-0 flex flex-col overflow-hidden rounded-2xl border bg-[#fffdf9] shadow-[0_8px_24px_-12px_rgba(27,54,45,0.14)]"
            style={{ borderColor: species.chromatic.border }}
          >
            <div
              className="h-1 w-full shrink-0"
              style={{ backgroundColor: species.chromatic.primary }}
            />

            <div className="flex items-start justify-between gap-3 border-b border-[#e2dac8]/80 px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#1b362d]/65">
                  <span
                    className="font-serif-editorial text-lg font-semibold tabular-nums"
                    style={{ color: species.chromatic.primary }}
                  >
                    {species.plateNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={`font-medium ${iucnToneClass}`}>
                    IUCN {species.iucn.code} · {species.iucn.label}
                  </span>
                </div>
                <h3 className="truncate font-serif-editorial text-xl font-semibold text-[#1b362d]">
                  {species.commonName}
                </h3>
              </div>

              <button
                type="button"
                onClick={handleFlip}
                aria-label={`Volver al anverso de ${species.commonName}`}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-medium text-[#1b362d] transition-colors hover:border-[#c8a642] whitespace-nowrap"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ver lámina</span>
              </button>
            </div>

            <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-3.5 text-xs">
              <div>
                <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                  Taxonomía
                </h4>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[#e2dac8]/70 pt-2">
                  <div>
                    <dt className="text-[11px] text-[#1b362d]/55">Orden</dt>
                    <dd className="truncate font-medium text-[#1b362d]">{species.taxonomy.order}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#1b362d]/55">Familia</dt>
                    <dd className="truncate font-medium text-[#1b362d]">{species.taxonomy.family}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#1b362d]/55">Género</dt>
                    <dd className="truncate font-medium italic text-[#1b362d]">{species.taxonomy.genus}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#1b362d]/55">Especie</dt>
                    <dd className="truncate font-medium italic text-[#1b362d]">{species.taxonomy.species}</dd>
                  </div>
                </dl>
              </div>

              <div className="border-t border-[#e2dac8]/70 pt-2.5">
                <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                  Hábitat en el secano costero
                </h4>
                <p className="mt-1 leading-relaxed text-[#1b362d]/80">{species.habitat}</p>
              </div>

              <div className="border-t border-[#e2dac8]/70 pt-2.5">
                <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                  Dieta y alimentación
                </h4>
                <p className="mt-1 leading-relaxed text-[#1b362d]/80">{species.diet}</p>
              </div>

              {(species.behavior || species.keyTrait) && (
                <div className="border-t border-[#e2dac8]/70 pt-2.5">
                  <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                    Comportamiento y rasgo clave
                  </h4>
                  {species.behavior && (
                    <p className="mt-1 leading-relaxed text-[#1b362d]/80">{species.behavior}</p>
                  )}
                  {species.keyTrait && (
                    <p className="mt-1 text-[11px] font-medium text-[#8c5a3c]">
                      Rasgo clave: {species.keyTrait}
                    </p>
                  )}
                </div>
              )}

              {species.frontDescription &&
                splitFrontAndBackNotes(species.frontDescription).backOnly && (
                  <div className="border-t border-[#e2dac8]/70 pt-2.5">
                    <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                      Nota de campo extendida
                    </h4>
                    <p className="mt-1 leading-relaxed text-[#1b362d]/80">
                      {splitFrontAndBackNotes(species.frontDescription).backOnly}
                    </p>
                  </div>
                )}
            </div>

            <div
              className="mt-auto border-t border-[#e2dac8] px-5 py-3.5"
              style={{ backgroundColor: species.chromatic.softBg }}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] text-[#1b362d]/70">
                <span className="inline-flex items-center gap-1.5 truncate font-medium text-[#1b362d]">
                  <Volume2
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: species.chromatic.primary }}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {species.acoustic.audioUrl
                      ? `${species.acoustic.callType} · MP3`
                      : species.acoustic.callType}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{species.acoustic.freqRangeHz}</span>
              </div>

              <div className="mt-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onTogglePlay(species)}
                  aria-label={
                    isPlaying
                      ? `Pausar canto de ${species.commonName}`
                      : `Reproducir canto de ${species.commonName}`
                  }
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#fffdf9] shadow-xs transition-transform active:scale-95"
                  style={{ backgroundColor: species.chromatic.primary }}
                >
                  {isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                  )}
                </button>

                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={`Barra de audio de ${species.commonName}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(playbackProgress * 100)}
                  onClick={handleSeekClick}
                  className="flex h-9 flex-1 cursor-pointer items-center gap-[3px]"
                  title="Toca para navegar en el canto"
                >
                  {WAVE_BARS.map((heightRatio, idx) => {
                    const barThreshold = (idx + 1) / WAVE_BARS.length;
                    const isActiveBar = isPlaying && playbackProgress >= barThreshold - 0.04;
                    const animatedPulse = isPlaying
                      ? 0.45 + 0.55 * Math.abs(Math.sin(playbackProgress * 18 + idx * 0.65))
                      : 1;
                    const finalHeight = Math.max(
                      18,
                      Math.round(heightRatio * 100 * animatedPulse)
                    );

                    return (
                      <span
                        key={idx}
                        className="flex-1 rounded-full transition-all duration-100"
                        style={{
                          height: `${finalHeight}%`,
                          backgroundColor: isActiveBar
                            ? species.chromatic.primary
                            : isPlaying
                              ? '#c8a642'
                              : '#1b362d',
                          opacity: isActiveBar ? 0.95 : isPlaying ? 0.55 : 0.22,
                        }}
                      />
                    );
                  })}
                </div>

                <span className="shrink-0 text-[11px] font-medium tabular-nums text-[#1b362d]/70">
                  {isPlaying
                    ? `${(playbackProgress * effectiveDuration).toFixed(1)}s`
                    : `${effectiveDuration.toFixed(1)}s`}
                </span>
              </div>

              <div
                onClick={handleSeekClick}
                className="mt-2 h-1.5 w-full cursor-pointer overflow-hidden rounded-full bg-[#e2dac8]"
              >
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round((isPlaying ? playbackProgress : 0) * 100)}%`,
                    backgroundColor: species.chromatic.primary,
                  }}
                />
              </div>

              <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-[#1b362d]/70">
                {species.acoustic.description}
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
