import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ImagePlus,
  Loader2,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { SpeciesCardData } from '../types/species';
import { generateFieldPostcardPng } from '../utils/fieldExports';

export interface FieldPostcardModalProps {
  species?: SpeciesCardData | null;
  commonName: string;
  scientificName: string;
  plateNumber?: string;
  fieldNote?: string;
  isUnlocked: boolean;
  initialLocality: string;
  observedAt: string;
  coordsLabel: string;
  initialNotes?: string;
  initialPhotoDataUrl?: string;
  detectionSource?: 'bioacoustic' | 'field';
  confidencePct?: number;
  initialShareUrl?: string;
  onPrepareShareUrl?: () => Promise<string | null>;
  onClose: () => void;
}

async function compressEnvironmentPhoto(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la fotografía.'));
      el.src = objectUrl;
    });

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Error preparando la imagen.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const FieldPostcardModal: React.FC<FieldPostcardModalProps> = ({
  species = null,
  commonName,
  scientificName,
  plateNumber,
  fieldNote,
  isUnlocked,
  initialLocality,
  observedAt,
  coordsLabel,
  initialNotes = '',
  initialPhotoDataUrl,
  detectionSource = 'bioacoustic',
  confidencePct,
  initialShareUrl,
  onPrepareShareUrl,
  onClose,
}) => {
  const defaultShareUrl = useMemo(() => {
    if (initialShareUrl) return initialShareUrl;
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/?tab=escuchar`;
    }
    return 'https://anida.cl';
  }, [initialShareUrl]);

  const [locality, setLocality] = useState(initialLocality || 'Cáhuil');
  const [notes, setNotes] = useState(initialNotes);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(initialPhotoDataUrl);
  const [shareUrl, setShareUrl] = useState<string>(defaultShareUrl);
  const [resolvingShareUrl, setResolvingShareUrl] = useState(false);

  const [postcardBlob, setPostcardBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const siteDisplayLabel = useMemo(() => {
    try {
      const parsed = new URL(shareUrl);
      return `${parsed.host} · Bioacústico ANIDA`;
    } catch {
      return 'Bioacústico y Álbum ANIDA';
    }
  }, [shareUrl]);

  // If caller provided an online session/share resolver (e.g. from EscucharView with recorded audio),
  // attempt to resolve a direct session link quietly for the QR code & social caption.
  useEffect(() => {
    if (!onPrepareShareUrl || initialShareUrl) return;
    let cancelled = false;
    setResolvingShareUrl(true);
    void onPrepareShareUrl()
      .then((resolved) => {
        if (!cancelled && resolved) {
          setShareUrl(resolved);
        }
      })
      .catch(() => {
        // Keep default ?tab=escuchar URL
      })
      .finally(() => {
        if (!cancelled) setResolvingShareUrl(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onPrepareShareUrl, initialShareUrl]);

  // Render live 1080x1920 PNG preview whenever inputs change
  useEffect(() => {
    let cancelled = false;
    let createdObjectUrl: string | null = null;
    setRendering(true);

    const timer = window.setTimeout(() => {
      void generateFieldPostcardPng({
        species,
        commonName,
        scientificName,
        plateNumber,
        fieldNote,
        isUnlocked,
        locality: locality.trim() || 'Secano Costero',
        observedAt,
        coordsLabel,
        notes,
        customPhotoDataUrl: photoDataUrl,
        detectionSource,
        confidencePct,
        shareUrl,
        siteDisplayLabel,
      })
        .then((blob) => {
          if (cancelled) return;
          createdObjectUrl = URL.createObjectURL(blob);
          setPostcardBlob(blob);
          setPreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return createdObjectUrl;
          });
        })
        .catch(() => {
          if (!cancelled) {
            setFeedback('No se pudo renderizar la vista previa de la postal.');
          }
        })
        .finally(() => {
          if (!cancelled) setRendering(false);
        });
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    species,
    commonName,
    scientificName,
    plateNumber,
    fieldNote,
    isUnlocked,
    locality,
    observedAt,
    coordsLabel,
    notes,
    photoDataUrl,
    detectionSource,
    confidencePct,
    shareUrl,
    siteDisplayLabel,
  ]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setFeedback(null);
      const compressed = await compressEnvironmentPhoto(file);
      setPhotoDataUrl(compressed);
    } catch {
      setFeedback('No se pudo cargar esa fotografía. Intenta con otra imagen.');
    }
  };

  const downloadFilename = useMemo(() => {
    const platePart = plateNumber || species?.plateNumber || 'bio';
    const locSlug = (locality || 'secano')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const nameSlug = commonName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    return `ANIDA-postal-${platePart}-${nameSlug}-${locSlug}.png`;
  }, [plateNumber, species?.plateNumber, locality, commonName]);

  const viralCaption = useMemo(() => {
    const verb =
      detectionSource === 'bioacoustic'
        ? `Acabo de identificar el canto de ${commonName} (${scientificName}) con el Bioacústico de ANIDA en ${locality}`
        : `Avistamiento de ${commonName} (${scientificName}) en ${locality}`;
    return `${verb}.\n\nEscucha e identifica aves del Secano Costero en vivo aquí: ${shareUrl}\n\n#ANIDA #Bioacustico #SecanoCostero #AvesDeChile #Pichilemu #Cahuil`;
  }, [detectionSource, commonName, scientificName, locality, shareUrl]);

  const triggerDownload = (blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = downloadFilename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleDownloadPng = () => {
    if (!postcardBlob) return;
    triggerDownload(postcardBlob);
    setFeedback('Postal PNG (1080×1920) descargada. Lista para subir a tus historias o redes.');
  };

  const handleCopyViralCaption = async () => {
    try {
      await navigator.clipboard.writeText(viralCaption);
      setFeedback('Texto e invitación con el enlace web copiados al portapapeles.');
    } catch {
      setFeedback(`Comparte este enlace: ${shareUrl}`);
    }
  };

  const handleNativeSocialShare = async () => {
    if (!postcardBlob) return;
    setSharing(true);
    setFeedback(null);
    try {
      const pngFile = new File([postcardBlob], downloadFilename, { type: 'image/png' });
      const navWithShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof navigator.share === 'function') {
        if (navWithShare.canShare?.({ files: [pngFile] })) {
          await navigator.share({
            title: `${commonName} · ANIDA Secano Costero`,
            text: viralCaption,
            files: [pngFile],
          });
          setFeedback('Postal compartida junto al enlace web de ANIDA.');
          return;
        }

        // Browser supports navigator.share without file attachment
        triggerDownload(postcardBlob);
        await navigator.share({
          title: `${commonName} · ANIDA Secano Costero`,
          text: viralCaption,
          url: shareUrl,
        });
        setFeedback('Enlace compartido y postal descargada para adjuntar en tu historia.');
        return;
      }

      // Desktop fallback: download PNG + copy caption & link
      triggerDownload(postcardBlob);
      await navigator.clipboard.writeText(viralCaption).catch(() => {});
      setFeedback('Postal descargada y texto con enlace web copiado para publicar en tus redes.');
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        triggerDownload(postcardBlob);
        setFeedback('Postal descargada. Compártela en tus redes junto al enlace de ANIDA.');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#14251f]/80 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Postal de Campo de ${commonName}`}
    >
      <div className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl border border-[#e2dac8] bg-[#fffdf9] shadow-2xl sm:rounded-3xl">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#e2dac8] bg-[#1b362d] px-5 py-3.5 text-[#fffdf9]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#c8a642]">
              {detectionSource === 'bioacoustic'
                ? 'Hallazgo Bioacústico · Compartir en Redes'
                : 'Postal de Campo · Compartir en Redes'}
            </p>
            <h3 className="truncate font-serif-editorial text-2xl font-bold leading-tight">
              {commonName}{' '}
              <span className="text-base font-normal italic text-[#fffdf9]/75">
                ({scientificName})
              </span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Postal de Campo"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fffdf9]/12 text-[#fffdf9] hover:bg-[#fffdf9]/22 focus-visible:outline-2 focus-visible:outline-[#c8a642]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body: 2 Columns (Controls Left + Live 9:16 Preview Right) */}
        <div className="grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-4 sm:p-6 md:grid-cols-[1.1fr_0.9fr]">
          {/* Left Column: Capture Environment Photo + Details + Share Actions */}
          <div className="flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              {/* 1. Environment Photo Capture */}
              <div className="rounded-2xl border border-[#e2dac8] bg-[#f7f4eb]/75 p-4">
                <p className="text-xs font-bold text-[#1b362d]">
                  1. Fotografía de tu entorno o hallazgo
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#1b362d]/70">
                  Saca una foto del paisaje, humedal o árbol donde escuchaste al ave. Se integrará en
                  la postal junto a la web y QR de ANIDA.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#24463b]"
                  >
                    <Camera className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                    <span>{photoDataUrl ? 'Tomar otra foto' : 'Sacar foto ahora'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-4 py-2 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642]"
                  >
                    <ImagePlus className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Subir imagen</span>
                  </button>

                  {photoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl(undefined)}
                      aria-label="Quitar fotografía"
                      title="Quitar fotografía"
                      className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-[#e2dac8] bg-[#fffdf9] text-[#8c5a3c] hover:border-[#8c5a3c]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handlePhotoSelect(e)}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePhotoSelect(e)}
                  className="hidden"
                />
              </div>

              {/* 2. Locality & Field Note */}
              <div className="space-y-3 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                <p className="text-xs font-bold text-[#1b362d]">
                  2. Personaliza tu registro
                </p>

                <div>
                  <label
                    htmlFor="postal-locality"
                    className="block text-[11px] font-semibold text-[#1b362d]/80"
                  >
                    Localidad o sector
                  </label>
                  <input
                    id="postal-locality"
                    type="text"
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    placeholder="Ej. Cáhuil, Hito Pañul, Punta de Lobos..."
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="postal-notes"
                    className="block text-[11px] font-semibold text-[#1b362d]/80"
                  >
                    Nota breve del descubrimiento (opcional)
                  </label>
                  <input
                    id="postal-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ej. Cantando entre totorales al amanecer..."
                    maxLength={140}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
                  />
                </div>

                <div className="border-t border-[#e2dac8]/70 pt-2.5 text-[11px] text-[#1b362d]/70">
                  <span className="font-semibold text-[#1b362d]">Enlace web y QR incluido: </span>
                  <span className="break-all font-mono text-[10px] text-[#8c5a3c]">
                    {resolvingShareUrl ? 'Generando enlace de sesión sonora...' : shareUrl}
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Viral Share & Download Actions */}
            <div className="space-y-2.5 pt-1">
              {feedback && (
                <p
                  role="status"
                  className="flex items-center gap-2 rounded-xl border border-[#1b362d]/20 bg-[#e7efe9] px-3 py-2 text-xs font-medium text-[#1b362d]"
                >
                  <Check className="h-4 w-4 shrink-0 text-[#1b362d]" aria-hidden="true" />
                  <span>{feedback}</span>
                </p>
              )}

              <button
                type="button"
                disabled={rendering || sharing || !postcardBlob}
                onClick={() => void handleNativeSocialShare()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#8c5a3c] px-5 py-3 text-sm font-semibold text-[#fffdf9] shadow-xs transition-colors hover:bg-[#774b31] disabled:opacity-50"
              >
                {sharing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Share2 className="h-4 w-4 text-[#f8efd4]" aria-hidden="true" />
                )}
                <span>Compartir en redes (Instagram, WhatsApp…)</span>
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={rendering || !postcardBlob}
                  onClick={handleDownloadPng}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#1b362d]/25 bg-[#f7f4eb] px-4 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                  <span>Descargar PNG (1080×1920)</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyViralCaption()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-4 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
                >
                  <Copy className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                  <span>Copiar texto y enlace web</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Live 9:16 Preview */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[#e2dac8] bg-[#f2ede0] p-3">
            <div className="relative aspect-[9/16] w-full max-w-[270px] overflow-hidden rounded-xl border border-[#d6ccba] bg-[#f7f4eb] shadow-md">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={`Vista previa de Postal de Campo para ${commonName}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#8c5a3c]" />
                </div>
              )}

              {rendering && previewUrl && (
                <div className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-lg bg-[#1b362d]/85 px-2.5 py-1 text-[10px] font-medium text-[#fffdf9]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#c8a642]" />
                  <span>Actualizando…</span>
                </div>
              )}
            </div>
            <p className="mt-2 text-center text-[11px] text-[#1b362d]/65">
              Formato vertical 1080×1920 con QR directo al Bioacústico ANIDA
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
