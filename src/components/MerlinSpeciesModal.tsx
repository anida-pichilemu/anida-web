import React from 'react';
import {
  BookOpen,
  Camera,
  Clock,
  Feather,
  Play,
  Share2,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type { SoundSessionMoment, SpeciesCardData } from '../types/species';
import { useBirdFieldInfo } from '../utils/birdFieldGuide';

export interface MerlinModalSpeciesInput {
  key: string;
  commonName: string;
  scientificName: string;
  bestConfidence: number;
  occurrencePct: number | null;
  colorHex: string;
  moments: SoundSessionMoment[];
  anidaSpecies: SpeciesCardData | null;
}

interface MerlinSpeciesModalProps {
  entry: MerlinModalSpeciesInput;
  playingMomentId: string | null;
  savingForShare: boolean;
  shareFeedback: string | null;
  isAnidaUnlocked?: boolean;
  isTempPreviewExhausted?: boolean;
  tempRemainingSec?: number | null;
  onClose: () => void;
  onPlayMoment: (moment: SoundSessionMoment) => void;
  onShareSpeciesMoments: (entry: MerlinModalSpeciesInput, moment?: SoundSessionMoment) => void;
  onOpenPostcard?: (entry: MerlinModalSpeciesInput) => void;
  onOpenAnidaCard?: (species: SpeciesCardData) => void;
}

export const MerlinSpeciesModal: React.FC<MerlinSpeciesModalProps> = ({
  entry,
  playingMomentId,
  savingForShare,
  shareFeedback,
  isAnidaUnlocked = false,
  isTempPreviewExhausted = false,
  tempRemainingSec = null,
  onClose,
  onPlayMoment,
  onShareSpeciesMoments,
  onOpenPostcard,
  onOpenAnidaCard,
}) => {
  const sp = entry.anidaSpecies;
  const { photoUrl, commonName: resolvedCommonName, extract, fieldTraits, onImageError } =
    useBirdFieldInfo(entry.scientificName, sp);
  const displayCommonName = resolvedCommonName || entry.commonName;
  const resolvedEntry =
    displayCommonName !== entry.commonName ? { ...entry, commonName: displayCommonName } : entry;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#14251f]/80 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Guía de campo ANIDA: ${displayCommonName}`}
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#e2dac8] bg-[#fffdf9] shadow-2xl sm:rounded-3xl">
        {/* Merlin-style Hero Real Wildlife Photo */}
        <div className="relative h-60 w-full overflow-hidden bg-[#141c18] sm:h-72">
          <img
            src={photoUrl}
            alt={displayCommonName}
            referrerPolicy="no-referrer"
            onError={onImageError}
            className="h-full w-full object-cover object-center transition-opacity duration-300"
          />

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#141c18] via-[#141c18]/40 to-transparent" />

          {/* Close Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar guía de especie"
            className="absolute top-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#141c18]/75 text-[#fffdf9] backdrop-blur-xs hover:bg-[#141c18] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Overlay Tag & Identification Banner */}
          <div className="absolute right-4 bottom-4 left-4 text-[#fffdf9]">
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#fffdf9]/80">
              <span className="font-medium text-[#c8a642]">Fotografía silvestre de campo</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold text-[#fffdf9]">
                {entry.bestConfidence}% coincidencia
              </span>
              {entry.occurrencePct !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Presencia {entry.occurrencePct}%</span>
                </>
              )}
            </div>
            <h3 className="mt-1 font-serif-editorial text-3xl font-bold leading-tight">
              {displayCommonName}
            </h3>
            <p className="text-sm italic text-[#fffdf9]/85">{entry.scientificName}</p>
          </div>
        </div>

        <div className="space-y-5 p-4 sm:p-6">
          {/* Audio Captured During Current Session (Merlin "Sounds" style) */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-serif-editorial text-lg font-bold text-[#1b362d]">
                Cantos grabados en esta sesión ({entry.moments.length})
              </h4>
              <div className="flex flex-wrap items-center gap-1.5">
                {onOpenPostcard && (
                  <button
                    type="button"
                    onClick={() => onOpenPostcard(resolvedEntry)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#8c5a3c] px-3 py-1.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#774b31]"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#f8efd4]" aria-hidden="true" />
                    <span>Postal y foto</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingForShare}
                  onClick={() => onShareSpeciesMoments(resolvedEntry)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#1b362d]/25 bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] disabled:opacity-50"
                >
                  <Share2 className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                  <span>{savingForShare ? 'Guardando...' : 'Compartir'}</span>
                </button>
              </div>
            </div>

            {shareFeedback && (
              <p className="mt-2 rounded-xl border border-[#1b362d]/20 bg-[#1b362d]/8 px-3 py-2 text-xs font-medium text-[#1b362d]">
                {shareFeedback}
              </p>
            )}

            <div className="mt-2.5 divide-y divide-[#e2dac8]/75 rounded-2xl border border-[#e2dac8] bg-[#fffdf9]">
              {entry.moments.map((moment, idx) => {
                const isMomentPlaying = playingMomentId === moment.id;
                return (
                  <div
                    key={moment.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayMoment(moment)}
                      className="flex min-h-[40px] flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                          isMomentPlaying
                            ? 'bg-[#1b362d] text-[#fffdf9]'
                            : 'bg-[#f7f4eb] text-[#1b362d]'
                        }`}
                      >
                        {isMomentPlaying ? (
                          <Square className="h-3.5 w-3.5 fill-current" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                      </span>
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold tabular-nums text-[#1b362d]">
                          <Clock className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                          <span>{moment.timeLabel}</span>
                          <span className="text-xs font-normal text-[#1b362d]/60">
                            · Canto capturado #{idx + 1}
                          </span>
                        </div>
                        <p className="text-xs tabular-nums text-[#1b362d]/65">
                          Confianza bioacústica: {moment.confidence}%
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={savingForShare}
                      onClick={() => onShareSpeciesMoments(resolvedEntry, moment)}
                      title={`Compartir momento ${moment.timeLabel}`}
                      aria-label={`Compartir momento ${moment.timeLabel}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50"
                    >
                      <Share2 className="h-3.5 w-3.5 text-[#8c5a3c]" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Merlin Bird ID Style Field Identification Traits */}
          <div className="space-y-3 rounded-2xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-4 text-xs leading-relaxed text-[#1b362d]/85">
            <div className="flex items-center gap-2 font-semibold text-[#1b362d]">
              <Feather className="h-4 w-4 text-[#8c5a3c]" />
              <span className="text-sm">Identificación en Campo · Guía ANIDA</span>
            </div>

            {fieldTraits.shapeSize && (
              <div>
                <strong className="font-semibold text-[#1b362d]">Forma y Rasgo Clave: </strong>
                <span>{fieldTraits.shapeSize}</span>
              </div>
            )}

            {fieldTraits.plumage && (
              <div>
                <strong className="font-semibold text-[#1b362d]">Plumaje y Aspecto: </strong>
                <span>{fieldTraits.plumage}</span>
              </div>
            )}

            {fieldTraits.habitat && (
              <div>
                <strong className="font-semibold text-[#1b362d]">Hábitat y Distribución: </strong>
                <span>{fieldTraits.habitat}</span>
              </div>
            )}

            {fieldTraits.behavior && (
              <div>
                <strong className="font-semibold text-[#1b362d]">Comportamiento de Forrajeo: </strong>
                <span>{fieldTraits.behavior}</span>
              </div>
            )}

            {!sp && extract && (
              <div>
                <strong className="font-semibold text-[#1b362d]">Historia Natural: </strong>
                <span>{extract}</span>
              </div>
            )}

            {sp?.taxonomy?.order && sp?.taxonomy?.family && (
              <div className="border-t border-[#e2dac8] pt-2 text-[11px] text-[#1b362d]/70">
                <span className="font-semibold">Taxonomía: </span>
                <span>
                  Orden {sp.taxonomy.order} · Familia {sp.taxonomy.family}
                </span>
              </div>
            )}
          </div>

          {/* Protected ANIDA Collection Access (3-Minute Temporary Acoustic Preview or Unlocked View) */}
          {sp && (
            <div className="rounded-2xl border border-[#c8a642]/60 bg-[#fffbeb] p-4 text-xs text-[#1b362d]">
              <div className="flex items-center gap-2 font-semibold text-[#8c5a3c]">
                <Sparkles className="h-4 w-4 text-[#c8a642]" />
                <span>Especie presente en la Colección ANIDA · Serie {sp.series}</span>
              </div>
              <p className="mt-1.5 leading-relaxed text-[#1b362d]/85">
                {isAnidaUnlocked
                  ? `Ya tienes desbloqueada la Lámina #${sp.plateNumber} en tu álbum ANIDA.`
                  : isTempPreviewExhausted
                    ? `Finalizó tu vista previa de 3 minutos para la Lámina #${sp.plateNumber}. Escanea tu pieza física con NFC o ingresa tu código en Álbum para tenerla siempre.`
                    : `Esta especie cuenta con lámina ilustrada y audio de estudio en el catálogo ANIDA (Lámina #${sp.plateNumber}). Por haberla detectado en terreno puedes explorar su ficha temporalmente durante 3 minutos.`}
              </p>

              {onOpenAnidaCard && (isAnidaUnlocked || !isTempPreviewExhausted) && (
                <button
                  type="button"
                  onClick={() => onOpenAnidaCard(sp)}
                  className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#24463b]"
                >
                  <BookOpen className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                  <span>
                    {isAnidaUnlocked
                      ? `Abrir Lámina #${sp.plateNumber} en mi álbum`
                      : typeof tempRemainingSec === 'number' && tempRemainingSec > 0
                        ? `Seguir viendo ficha ANIDA (${Math.floor(tempRemainingSec / 60)}:${String(
                            tempRemainingSec % 60
                          ).padStart(2, '0')} rest.)`
                        : `Ver ficha ANIDA (acceso temporal 3 min)`}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
