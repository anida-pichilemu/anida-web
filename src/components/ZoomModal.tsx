import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Headphones,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Pause,
  Plus,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { BioClaimResponse, SpeciesCardData } from '../types/species';
import { birdCallPlayer } from '../utils/birdCallSynth';
import { captureSilentGps, type CapturedCorridorGps } from '../utils/corridorGps';
import { EngravingIllustration } from './EngravingIllustration';
import { splitFrontAndBackNotes } from './SvgPlateCompositor';

interface ZoomModalProps {
  species: SpeciesCardData | null;
  unlockedSpecies?: SpeciesCardData[];
  onSelectSpecies?: (species: SpeciesCardData) => void;
  tempRemainingSec?: number | null;
  savedAlbumCode?: string;
  onBioClaimSuccess?: (payload: {
    response: BioClaimResponse;
    gps: CapturedCorridorGps | null;
  }) => void;
  onPauseTempPreview?: (paused: boolean) => void;
  onClose: () => void;
}

const ZOOM_PRESETS = [1, 2, 4, 8] as const;

const WAVE_BARS = [
  0.35, 0.64, 0.88, 0.52, 0.96, 0.7, 0.42, 0.84, 0.92, 0.58, 0.74, 0.86, 0.48, 0.78, 0.6, 0.4,
  0.55, 0.82, 0.45, 0.7, 0.9, 0.62, 0.4, 0.75,
];

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const ZoomModal: React.FC<ZoomModalProps> = ({
  species,
  unlockedSpecies = [],
  onSelectSpecies,
  tempRemainingSec = null,
  savedAlbumCode = '',
  onBioClaimSuccess,
  onPauseTempPreview,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [smoothScale, setSmoothScale] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [viewportSize, setViewportSize] = useState({ width: 460, height: 667 });

  // Audio playback on card back face
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState<number | undefined>(undefined);

  // Bioacoustic expedition claim state (3-minute preview)
  const [claimStep, setClaimStep] = useState<'idle' | 'register' | 'submitting' | 'expired' | 'success'>('idle');
  const [forceNewExpedition, setForceNewExpedition] = useState(false);
  const [claimName, setClaimName] = useState('');
  const [claimWhatsapp, setClaimWhatsapp] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimConsent, setClaimConsent] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimResult, setClaimResult] = useState<BioClaimResponse | null>(null);
  const [claimGps, setClaimGps] = useState<CapturedCorridorGps | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const touchPanStartRef = useRef<{ x: number; y: number } | null>(null);
  const smoothTimerRef = useRef<number | null>(null);
  const gpsPromiseRef = useRef<Promise<CapturedCorridorGps | null> | null>(null);

  const currentIdx = useMemo(() => {
    if (!species || unlockedSpecies.length === 0) return -1;
    return unlockedSpecies.findIndex((s) => s.id === species.id);
  }, [species, unlockedSpecies]);

  const prevSpecies =
    currentIdx > 0
      ? unlockedSpecies[currentIdx - 1]
      : unlockedSpecies.length > 1 && currentIdx === 0
        ? unlockedSpecies[unlockedSpecies.length - 1]
        : null;

  const nextSpecies =
    currentIdx >= 0 && unlockedSpecies.length > 1
      ? unlockedSpecies[(currentIdx + 1) % unlockedSpecies.length]
      : null;

  const triggerSmoothScale = useCallback(() => {
    setSmoothScale(true);
    if (smoothTimerRef.current) window.clearTimeout(smoothTimerRef.current);
    smoothTimerRef.current = window.setTimeout(() => {
      setSmoothScale(false);
      smoothTimerRef.current = null;
    }, 220);
  }, []);

  useEffect(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setIsFlipped(false);
    setIsPlaying(false);
    setPlaybackProgress(0);
    setPlaybackDuration(undefined);
    setClaimStep('idle');
    setForceNewExpedition(false);
    setClaimError(null);
    setClaimResult(null);
    setClaimGps(null);
    gpsPromiseRef.current = null;
    onPauseTempPreview?.(false);
  }, [species?.id, onPauseTempPreview]);

  // Measure actual card viewport so 8X pan bounds and mini-map are mathematically exact
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [species?.id]);

  useEffect(() => {
    return () => {
      if (smoothTimerRef.current) window.clearTimeout(smoothTimerRef.current);
      birdCallPlayer.stop();
    };
  }, []);

  const handleNavigate = useCallback(
    (target: SpeciesCardData | null) => {
      if (!target || !onSelectSpecies) return;
      birdCallPlayer.stop();
      setIsPlaying(false);
      setPlaybackProgress(0);
      onSelectSpecies(target);
    },
    [onSelectSpecies]
  );

  useEffect(() => {
    if (!species) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        birdCallPlayer.stop();
        onClose();
      } else if (e.key === 'ArrowLeft' && zoom === 1 && !isFlipped && prevSpecies) {
        handleNavigate(prevSpecies);
      } else if (e.key === 'ArrowRight' && zoom === 1 && !isFlipped && nextSpecies) {
        handleNavigate(nextSpecies);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [species, zoom, isFlipped, prevSpecies, nextSpecies, handleNavigate, onClose]);

  if (!species) return null;

  const clampZoom = (next: number) => Math.max(1, Math.min(8, Number(next.toFixed(2))));

  const getMaxPan = (targetZoom: number) => ({
    x: Math.max(0, (viewportSize.width * (targetZoom - 1)) / 2),
    y: Math.max(0, (viewportSize.height * (targetZoom - 1)) / 2),
  });

  const clampOffset = (x: number, y: number, targetZoom: number) => {
    if (targetZoom <= 1) return { x: 0, y: 0 };
    const maxPan = getMaxPan(targetZoom);
    return {
      x: Math.max(-maxPan.x, Math.min(maxPan.x, x)),
      y: Math.max(-maxPan.y, Math.min(maxPan.y, y)),
    };
  };

  // Zoom anchored to cursor/pointer position relative to viewport center
  const applyZoom = (nextRaw: number, clientX?: number, clientY?: number, animate = false) => {
    const nextZoom = clampZoom(nextRaw);
    if (animate) triggerSmoothScale();

    if (nextZoom <= 1) {
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      return;
    }

    let cx = 0;
    let cy = 0;
    if (clientX !== undefined && clientY !== undefined && viewportRef.current) {
      const rect = viewportRef.current.getBoundingClientRect();
      cx = clientX - (rect.left + rect.width / 2);
      cy = clientY - (rect.top + rect.height / 2);
    }

    const ratio = nextZoom / zoom;
    const rawX = cx - (cx - offset.x) * ratio;
    const rawY = cy - (cy - offset.y) * ratio;
    setZoom(nextZoom);
    setOffset(clampOffset(rawX, rawY, nextZoom));
  };

  const handleZoomIn = () => {
    const step = zoom >= 4 ? 2 : zoom >= 2 ? 1 : 0.5;
    applyZoom(zoom + step, undefined, undefined, true);
  };

  const handleZoomOut = () => {
    const step = zoom > 4 ? 2 : zoom > 2 ? 1 : 0.5;
    applyZoom(zoom - step, undefined, undefined, true);
  };

  const handleSelectPreset = (preset: number) => {
    applyZoom(preset, undefined, undefined, true);
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isFlipped) return;
    const next = zoom < 2 ? 2 : zoom < 4 ? 4 : zoom < 8 ? 8 : 1;
    applyZoom(next, e.clientX, e.clientY, true);
  };

  const handleResetZoom = () => {
    triggerSmoothScale();
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handleFlip = () => {
    if (isPlaying) {
      birdCallPlayer.stop();
      setIsPlaying(false);
    }
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setIsFlipped((prev) => !prev);
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (isFlipped) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    applyZoom(zoom * factor, e.clientX, e.clientY, false);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isFlipped || e.pointerType === 'touch' || zoom <= 1) return;
    setDragging(true);
    dragStartRef.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isFlipped || e.pointerType === 'touch' || !dragging || zoom <= 1) return;
    setOffset(clampOffset(e.clientX - dragStartRef.current.x, e.clientY - dragStartRef.current.y, zoom));
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const getTouchDistance = (t1: React.Touch, t2: React.Touch) =>
    Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isFlipped) return;
    if (e.touches.length === 2) {
      pinchStartDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
      pinchStartZoomRef.current = zoom;
      touchPanStartRef.current = null;
    } else if (e.touches.length === 1 && zoom > 1) {
      touchPanStartRef.current = {
        x: e.touches[0].clientX - offset.x,
        y: e.touches[0].clientY - offset.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isFlipped) return;
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      const scaleRatio = dist / pinchStartDistRef.current;
      applyZoom(pinchStartZoomRef.current * scaleRatio, midX, midY, false);
    } else if (e.touches.length === 1 && zoom > 1 && touchPanStartRef.current) {
      setOffset(
        clampOffset(
          e.touches[0].clientX - touchPanStartRef.current.x,
          e.touches[0].clientY - touchPanStartRef.current.y,
          zoom
        )
      );
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
    touchPanStartRef.current = null;
  };

  // Interactive mini-map jump when zoomed in
  const handleMiniMapJump = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const normX = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 to +0.5
    const normY = (e.clientY - rect.top) / rect.height - 0.5;
    const targetX = -normX * viewportSize.width * zoom;
    const targetY = -normY * viewportSize.height * zoom;
    triggerSmoothScale();
    setOffset(clampOffset(targetX, targetY, zoom));
  };

  const handleTogglePlay = () => {
    if (isPlaying) {
      birdCallPlayer.stop();
      setIsPlaying(false);
      setPlaybackProgress(0);
      return;
    }

    setIsPlaying(true);
    setPlaybackProgress(0);
    setPlaybackDuration(species.acoustic.durationSec);
    birdCallPlayer.play(
      species.acoustic.synthPreset,
      species.acoustic.durationSec,
      (progress, dur) => {
        setPlaybackProgress(progress);
        if (dur) setPlaybackDuration(dur);
      },
      () => {
        setIsPlaying(false);
        setPlaybackProgress(0);
      },
      species.acoustic.audioUrl
    );
  };

  const handleSeek = (ratio: number) => {
    if (!isPlaying) {
      handleTogglePlay();
      window.setTimeout(() => birdCallPlayer.seek(ratio), 120);
    } else {
      birdCallPlayer.seek(ratio);
    }
  };

  const effectiveDuration = playbackDuration || species.acoustic.durationSec;

  const isTempPreviewActive =
    typeof tempRemainingSec === 'number' && tempRemainingSec >= 0 && !claimResult;

  const executeBioClaim = async (opts: {
    albumCode?: string;
    collector?: { name: string; whatsapp: string; email: string };
  }) => {
    setClaimStep('submitting');
    setClaimError(null);
    onPauseTempPreview?.(true);

    try {
      const gps = gpsPromiseRef.current
        ? await gpsPromiseRef.current
        : await captureSilentGps(4500);
      setClaimGps(gps);

      const res = await fetch('/api?action=bio-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plateNumber: species.plateNumber,
          ...(opts.albumCode ? { albumCode: opts.albumCode } : {}),
          ...(opts.collector ? { collector: opts.collector } : {}),
          ...(gps ? { gps: { lat: gps.lat, lng: gps.lng, locality: gps.locality } } : {}),
        }),
      });
      const data = (await res.json()) as BioClaimResponse;

      if (data.expired) {
        setClaimError(
          data.message || 'El plazo de expedición ha cerrado. Puedes iniciar una nueva expedición.'
        );
        setClaimStep('expired');
        return;
      }

      if (!res.ok || !data.ok) {
        setClaimError(data.message || 'No se pudo guardar este hallazgo en tu álbum.');
        setClaimStep(opts.collector ? 'register' : 'idle');
        onPauseTempPreview?.(Boolean(opts.collector));
        return;
      }

      setClaimResult(data);
      setClaimStep('success');
      onPauseTempPreview?.(false);
      onBioClaimSuccess?.({ response: data, gps });
    } catch {
      setClaimError('Sin conexión con el archivo territorial. Intenta nuevamente con señal.');
      setClaimStep(opts.collector ? 'register' : 'idle');
      onPauseTempPreview?.(Boolean(opts.collector));
    }
  };

  const handleStartBioClaim = () => {
    setClaimError(null);
    gpsPromiseRef.current = captureSilentGps(4500);

    const storedAlbum = (() => {
      if (savedAlbumCode.trim()) return savedAlbumCode.trim().toUpperCase();
      try {
        return (localStorage.getItem('anida2_album_code_v1') ?? '').trim().toUpperCase();
      } catch {
        return '';
      }
    })();

    if (!storedAlbum || forceNewExpedition) {
      onPauseTempPreview?.(true);
      setClaimStep('register');
      return;
    }

    void executeBioClaim({ albumCode: storedAlbum });
  };

  const handleRegisterAndClaimSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = claimName.trim();
    const cleanWhatsapp = claimWhatsapp.trim();
    const cleanEmail = claimEmail.trim();

    if (!cleanName || !cleanWhatsapp || !cleanEmail) {
      setClaimError('Completa tu nombre completo, teléfono WhatsApp y correo electrónico.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setClaimError('Ingresa un correo electrónico válido.');
      return;
    }
    if (!claimConsent) {
      setClaimError('Marca la casilla de consentimiento de ciencia ciudadana para continuar.');
      return;
    }

    void executeBioClaim({
      collector: {
        name: cleanName,
        whatsapp: cleanWhatsapp,
        email: cleanEmail,
      },
    });
  };
  const iucnToneClass =
    species.iucn.code === 'NT'
      ? 'text-[#8c5a3c]'
      : species.iucn.code === 'VU'
        ? 'text-[#9f2d2d]'
        : 'text-[#1b362d]';

  // Reticle coordinates inside the 100%x100% mini-map
  const reticleSizePct = 100 / zoom;
  const reticleLeftPct = Math.max(
    0,
    Math.min(
      100 - reticleSizePct,
      50 - reticleSizePct / 2 - (offset.x / Math.max(1, viewportSize.width * zoom)) * 100
    )
  );
  const reticleTopPct = Math.max(
    0,
    Math.min(
      100 - reticleSizePct,
      50 - reticleSizePct / 2 - (offset.y / Math.max(1, viewportSize.height * zoom)) * 100
    )
  );

  return (
    <div
      className="plate-protected fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0d1411]/90 p-3 sm:p-5 backdrop-blur-md select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`Lámina coleccionable: ${species.commonName}`}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (e.target === e.currentTarget && zoom === 1) {
          birdCallPlayer.stop();
          onClose();
        }
      }}
    >
      {/* Subtle species-tinted museum exhibition aura */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25 transition-colors duration-500"
        style={{
          background: `radial-gradient(circle at 50% 46%, ${species.chromatic.primary}, transparent 62%)`,
        }}
      />

      {/* Quiet Curatorial Header Ribbon */}
      <div className="relative z-10 mb-2.5 flex w-full max-w-[540px] flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#f7f4eb]/80">
        <div className="flex min-w-0 items-center gap-2 truncate">
          <span className="font-semibold tabular-nums text-[#c8a642]">
            Lámina {species.plateNumber}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{species.series}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate font-serif-editorial text-sm font-semibold text-[#fffdf9]">
            {species.commonName}
          </span>
        </div>

        {typeof tempRemainingSec === 'number' && tempRemainingSec >= 0 && (
          <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#c8a642]/70 bg-[#1b362d]/95 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-[#f8efd4] shadow-sm">
            <span>Vista previa bioacústica · {formatSeconds(tempRemainingSec)}</span>
          </div>
        )}

        {onSelectSpecies && unlockedSpecies.length > 1 && tempRemainingSec === null && (
          <div className="flex shrink-0 items-center gap-1 sm:hidden">
            <button
              type="button"
              onClick={() => handleNavigate(prevSpecies)}
              aria-label="Lámina anterior"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-[#fffdf9] hover:bg-white/20"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(nextSpecies)}
              aria-label="Lámina siguiente"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-[#fffdf9] hover:bg-white/20"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Exhibition Stage with Flanking Gallery Arrows */}
      <div className="relative z-10 flex items-center justify-center gap-4">
        {onSelectSpecies && unlockedSpecies.length > 1 && tempRemainingSec === null && (
          <button
            type="button"
            onClick={() => handleNavigate(prevSpecies)}
            aria-label="Lámina anterior"
            className="hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#16221d]/85 text-[#fffdf9] shadow-xl backdrop-blur-md transition-colors hover:border-[#c8a642]/70 hover:bg-[#23352d]"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}

        {/* 3D Perspective Collector Card Container */}
        <div className="plate-perspective relative flex h-[74vh] max-h-[690px] w-auto aspect-[1000/1450] max-w-[92vw] sm:max-w-[475px] items-center justify-center">
          <div
            className={`plate-card-inner relative h-full w-full ${isFlipped ? 'is-flipped' : ''}`}
          >
            {/* ================================================================= */}
            {/* FRONT FACE: Authentic Parchment Plate with Razor-Sharp 8X Vector  */}
            {/* ================================================================= */}
            <div
              className="plate-face plate-protected absolute inset-0 flex flex-col overflow-hidden rounded-2xl border bg-[#f4ecdc] shadow-[0_28px_70px_-12px_rgba(0,0,0,0.78)]"
              style={{ borderColor: 'rgba(226, 218, 200, 0.55)' }}
              onContextMenu={(e) => e.preventDefault()}
            >
              {/* Specimen Frame Viewport (Crisp layout-scaled vector pan & zoom up to 8x) */}
              <div
                ref={viewportRef}
                className={`plate-protected relative h-full w-full overflow-hidden rounded-2xl bg-[#f4ecdc] ${
                  zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
                }`}
                onWheel={handleWheel}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onDoubleClick={handleDoubleClick}
              >
                {/* Scaled vector wrapper: resizing width/height forces native SVG vector re-rasterization up to 8X */}
                <div
                  className={`plate-protected absolute left-1/2 top-1/2 ${
                    smoothScale ? 'transition-all duration-200 ease-out' : ''
                  }`}
                  style={{
                    width: `${zoom * 100}%`,
                    height: `${zoom * 100}%`,
                    transform: `translate3d(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px), 0)`,
                  }}
                >
                  <EngravingIllustration
                    variant={species.engravingVariant ?? 'songbird'}
                    accentColor={species.chromatic.primary}
                    commonName={species.commonName}
                    svgUrl={species.svgUrl}
                    species={species}
                    fallbackImageUrl={species.imageUrl}
                    fallbackCropEdge={species.imageCropEdge}
                  />
                </div>

                {/* Protective transparent shield over artwork */}
                <div
                  aria-hidden="true"
                  className="plate-protected pointer-events-none absolute inset-0 z-10"
                />

                {/* Magnification HUD badge */}
                {zoom > 1 && (
                  <div className="pointer-events-none absolute top-3 right-3 z-20 rounded-full border border-white/15 bg-[#16221d]/85 px-3 py-1 text-xs font-semibold tabular-nums text-[#fffdf9] shadow-lg backdrop-blur-xs">
                    {zoom.toFixed(1)}x · {Math.round(zoom * 100)}%
                  </div>
                )}

                {/* Mini-Mapa de Encuadre (visible when zoomed past 1.25x) */}
                {zoom > 1.25 && (
                  <div
                    onClick={handleMiniMapJump}
                    onPointerDown={(e) => e.stopPropagation()}
                    title="Toca para mover el encuadre"
                    className={`plate-protected absolute right-3 z-20 w-14 aspect-[1000/1450] cursor-crosshair overflow-hidden rounded-lg border border-[#c8a642]/80 bg-[#f4ecdc] shadow-xl sm:w-16 ${
                      isTempPreviewActive ? 'bottom-16' : 'bottom-3'
                    }`}
                  >
                    <div className="pointer-events-none h-full w-full opacity-80">
                      <EngravingIllustration
                        variant={species.engravingVariant ?? 'songbird'}
                        accentColor={species.chromatic.primary}
                        commonName={species.commonName}
                        svgUrl={species.svgUrl}
                        species={species}
                        fallbackImageUrl={species.imageUrl}
                        fallbackCropEdge={species.imageCropEdge}
                      />
                    </div>
                    <div
                      className="pointer-events-none absolute border-[1.5px] border-[#c8a642] bg-[#c8a642]/20 shadow-[0_0_0_9999px_rgba(13,20,17,0.38)]"
                      style={{
                        left: `${reticleLeftPct}%`,
                        top: `${reticleTopPct}%`,
                        width: `${reticleSizePct}%`,
                        height: `${reticleSizePct}%`,
                      }}
                    />
                  </div>
                )}

                {/* Front CTA during 3-minute bioacoustic preview */}
                {isTempPreviewActive && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    onDoubleClick={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    className="absolute inset-x-3 bottom-3 z-20 flex flex-col items-center gap-1.5"
                  >
                    {claimError && claimStep === 'idle' && (
                      <div className="w-full rounded-lg border border-[#8c5a3c]/60 bg-[#fffdf9]/95 px-3 py-1.5 text-center text-[11px] font-medium text-[#8c5a3c] shadow-md">
                        {claimError}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={handleStartBioClaim}
                      disabled={claimStep === 'submitting'}
                      className="inline-flex min-h-[42px] w-full max-w-[330px] items-center justify-center gap-2 rounded-xl border border-[#c8a642] bg-[#1b362d]/95 px-4 py-2 text-xs font-bold text-[#fffdf9] shadow-xl backdrop-blur-sm transition-colors hover:bg-[#25473c] disabled:opacity-60"
                    >
                      {claimStep === 'submitting' ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" aria-hidden="true" />
                          <span>Guardando hallazgo...</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                          <span>Guardar hallazgo en mi Álbum (Gratis)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* ================================================================= */}
            {/* BACK FACE: Natural History Museum Dossier & Audio Player          */}
            {/* ================================================================= */}
            <div
              className="plate-face plate-face-back absolute inset-0 flex flex-col overflow-hidden rounded-2xl border bg-[#f7f4eb] shadow-[0_28px_70px_-12px_rgba(0,0,0,0.78)]"
              style={{ borderColor: species.chromatic.border }}
            >
              <div
                className="h-1.5 w-full shrink-0"
                style={{ backgroundColor: species.chromatic.primary }}
              />

              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#e2dac8] bg-[#fffdf9]/75 px-5 py-3.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#1b362d]/65">
                    <span
                      className="font-serif-editorial text-lg font-semibold tabular-nums"
                      style={{ color: species.chromatic.primary }}
                    >
                      Lámina {species.plateNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${iucnToneClass}`}>
                      IUCN {species.iucn.code} · {species.iucn.label}
                    </span>
                  </div>
                  <h3 className="truncate font-serif-editorial text-2xl font-bold text-[#1b362d]">
                    {species.commonName}
                  </h3>
                  <p className="text-xs italic text-[#1b362d]/70">{species.scientificName}</p>
                </div>
              </div>

              {/* Natural History Content */}
              <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-xs">
                <div>
                  <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                    Clasificación Taxonómica
                  </h4>
                  <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[#e2dac8]/80 pt-2">
                    <div>
                      <dt className="text-[11px] text-[#1b362d]/55">Orden</dt>
                      <dd className="truncate font-medium text-[#1b362d]">
                        {species.taxonomy.order}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#1b362d]/55">Familia</dt>
                      <dd className="truncate font-medium text-[#1b362d]">
                        {species.taxonomy.family}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#1b362d]/55">Género</dt>
                      <dd className="truncate font-medium italic text-[#1b362d]">
                        {species.taxonomy.genus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#1b362d]/55">Especie</dt>
                      <dd className="truncate font-medium italic text-[#1b362d]">
                        {species.taxonomy.species}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="border-t border-[#e2dac8]/80 pt-2.5">
                  <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                    Hábitat en el Secano Costero
                  </h4>
                  <p className="mt-1 leading-relaxed text-[#1b362d]/85">{species.habitat}</p>
                </div>

                <div className="border-t border-[#e2dac8]/80 pt-2.5">
                  <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                    Dieta y Alimentación
                  </h4>
                  <p className="mt-1 leading-relaxed text-[#1b362d]/85">{species.diet}</p>
                </div>

                {(species.behavior || species.keyTrait) && (
                  <div className="border-t border-[#e2dac8]/80 pt-2.5">
                    <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                      Comportamiento y Rasgo Clave
                    </h4>
                    {species.behavior && (
                      <p className="mt-1 leading-relaxed text-[#1b362d]/85">{species.behavior}</p>
                    )}
                    {species.keyTrait && (
                      <p className="mt-1 font-semibold text-[#8c5a3c]">
                        Rasgo clave: {species.keyTrait}
                      </p>
                    )}
                  </div>
                )}

                {species.localities.length > 0 && (
                  <div className="border-t border-[#e2dac8]/80 pt-2.5">
                    <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                      Localidades del Corredor
                    </h4>
                    <p className="mt-1 font-medium text-[#1b362d]/75">
                      {species.localities.join(' · ')}
                    </p>
                  </div>
                )}

                {species.frontDescription &&
                  splitFrontAndBackNotes(species.frontDescription).backOnly && (
                    <div className="border-t border-[#e2dac8]/80 pt-2.5">
                      <h4 className="font-serif-editorial text-sm font-semibold text-[#1b362d]">
                        Nota de Taller ANIDA
                      </h4>
                      <p className="mt-1 leading-relaxed text-[#1b362d]/85">
                        {splitFrontAndBackNotes(species.frontDescription).backOnly}
                      </p>
                    </div>
                  )}

                <div className="rounded-xl border border-[#c8a642]/60 bg-[#fffdf9] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-[#1b362d]">¿Quieres esta ficha oficial?</p>
                      <p className="text-[11px] text-[#1b362d]/70">
                        Impresa en taller con QR + PIN o pase digital completo.
                      </p>
                    </div>
                    <a
                      href={`https://wa.me/56984579886?text=${encodeURIComponent(
                        `Hola Taller ANIDA, me gustaría adquirir la ficha física o el pase digital de ${species.commonName} (Lámina ${species.plateNumber}).`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#1b362d] px-2.5 py-1 text-[11px] font-semibold text-[#fffdf9] hover:bg-[#25473c] shrink-0"
                    >
                      <MessageCircle className="h-3 w-3 text-[#c8a642]" />
                      <span>Taller</span>
                    </a>
                  </div>
                </div>
              </div>

              {/* Back CTA during 3-minute bioacoustic preview */}
              {isTempPreviewActive && (
                <div className="border-t border-[#c8a642]/50 bg-[#fbf7ee] px-5 py-2.5">
                  {claimError && claimStep === 'idle' && (
                    <p className="mb-1.5 text-center text-[11px] font-medium text-[#8c5a3c]">
                      {claimError}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleStartBioClaim}
                    disabled={claimStep === 'submitting'}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-[#c8a642] bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] shadow-sm transition-colors hover:bg-[#25473c] disabled:opacity-60"
                  >
                    {claimStep === 'submitting' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" aria-hidden="true" />
                        <span>Guardando hallazgo...</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                        <span>Guardar hallazgo en mi Álbum (Gratis)</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {/* Back Audio Bar */}
              <div
                className={`${isTempPreviewActive ? '' : 'mt-auto '}border-t border-[#e2dac8] px-5 py-3`}
                style={{ backgroundColor: species.chromatic.softBg }}
              >
                <div className="flex items-center justify-between text-[11px] text-[#1b362d]/75">
                  <span className="font-medium">
                    {species.acoustic.callType} · {species.acoustic.freqRangeHz}
                  </span>
                  <span className="tabular-nums">
                    {isPlaying
                      ? `${formatSeconds(playbackProgress * effectiveDuration)} / ${formatSeconds(
                          effectiveDuration
                        )}`
                      : formatSeconds(effectiveDuration)}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    aria-label={
                      isPlaying
                        ? `Pausar canto de ${species.commonName}`
                        : `Reproducir canto de ${species.commonName}`
                    }
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#8c5a3c] px-3.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#774b31]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pausar</span>
                      </>
                    ) : (
                      <>
                        <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Canto</span>
                      </>
                    )}
                  </button>

                  {/* Interactive Waveform */}
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label={`Progreso de canto de ${species.commonName}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(playbackProgress * 100)}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      if (rect.width > 0) {
                        const r = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        handleSeek(r);
                      }
                    }}
                    className="flex h-8 flex-1 cursor-pointer items-center gap-[2px] px-1"
                  >
                    {WAVE_BARS.map((heightRatio, idx) => {
                      const barThreshold = (idx + 1) / WAVE_BARS.length;
                      const isActiveBar = isPlaying && playbackProgress >= barThreshold - 0.05;
                      const finalHeight = Math.max(15, Math.round(heightRatio * 100));
                      return (
                        <span
                          key={idx}
                          className="flex-1 rounded-full transition-all duration-75"
                          style={{
                            height: `${finalHeight}%`,
                            backgroundColor: isActiveBar
                              ? '#8c5a3c'
                              : isPlaying
                                ? '#c8a642'
                                : '#1b362d',
                            opacity: isActiveBar ? 0.95 : isPlaying ? 0.55 : 0.25,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {onSelectSpecies && unlockedSpecies.length > 1 && tempRemainingSec === null && (
          <button
            type="button"
            onClick={() => handleNavigate(nextSpecies)}
            aria-label="Lámina siguiente"
            className="hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/20 bg-[#16221d]/85 text-[#fffdf9] shadow-xl backdrop-blur-md transition-colors hover:border-[#c8a642]/70 hover:bg-[#23352d]"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Floating Bottom Controls Dock (No Download, No Share — Pure Inspection & Flip) */}
      <div className="relative z-10 mt-3.5 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
        {!isFlipped && (
          <div className="inline-flex items-center gap-0.5 rounded-full border border-white/20 bg-[#16221d]/90 p-1 text-xs text-[#fffdf9] shadow-xl backdrop-blur-md">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= 1}
              aria-label="Alejar"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>

            <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] font-medium text-[#c8a642]">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </span>

            {ZOOM_PRESETS.map((preset) => {
              const isActive = Math.abs(zoom - preset) < 0.25;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`inline-flex h-8 min-w-[34px] items-center justify-center rounded-full px-2.5 text-xs font-semibold tabular-nums transition-colors ${
                    isActive
                      ? 'bg-[#c8a642] text-[#16221d]'
                      : 'text-[#fffdf9]/85 hover:bg-white/15'
                  }`}
                >
                  {preset}x
                </button>
              );
            })}

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= 8}
              aria-label="Acercar hasta 8x"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-white/15 disabled:opacity-35"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            {zoom > 1 && (
              <button
                type="button"
                onClick={handleResetZoom}
                aria-label="Restablecer zoom a 1x"
                title="Restablecer a 1x"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#c8a642] transition-colors hover:bg-white/15"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleFlip}
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/20 bg-[#16221d]/90 px-4 text-xs font-semibold text-[#fffdf9] shadow-xl backdrop-blur-md transition-colors hover:border-[#c8a642]/60 hover:bg-[#23352d] whitespace-nowrap"
        >
          <RotateCw className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
          <span>{isFlipped ? 'Ver lámina' : 'Voltear Ficha'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            birdCallPlayer.stop();
            onClose();
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#fffdf9] px-5 text-xs font-bold text-[#1b362d] shadow-xl transition-colors hover:bg-[#f4ecdc] whitespace-nowrap"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>Cerrar</span>
        </button>
      </div>

      {/* Bio-Claim Quick Registration / Expired / Confirmation Overlay */}
      {(claimStep === 'register' || claimStep === 'expired' || (claimStep === 'success' && claimResult)) && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d1411]/75 p-4 backdrop-blur-sm"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#c8a642]/70 bg-[#fffdf9] p-6 text-[#1b362d] shadow-2xl">
            {claimStep === 'register' && (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8c5a3c]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Expedición Bioacústica · 14 días</span>
                    </p>
                    <h3 className="mt-1 font-serif-editorial text-2xl font-bold text-[#1b362d]">
                      Guarda {species.commonName} en tu Álbum
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setClaimStep('idle');
                      onPauseTempPreview?.(false);
                    }}
                    aria-label="Cerrar registro"
                    className="rounded-lg p-1.5 text-[#1b362d]/60 hover:bg-[#f7f4eb] hover:text-[#1b362d]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/75">
                  Registra tus datos una sola vez para crear tu código único{' '}
                  <strong>ANIDA-XXXX</strong>, guardar este hallazgo gratis e iniciar tu expedición
                  bioacústica de 14 días.
                </p>

                <form onSubmit={handleRegisterAndClaimSubmit} className="mt-4 space-y-3">
                  <div>
                    <label
                      htmlFor="bio-claim-name"
                      className="block text-xs font-semibold text-[#1b362d]"
                    >
                      Nombre completo *
                    </label>
                    <input
                      id="bio-claim-name"
                      type="text"
                      required
                      value={claimName}
                      onChange={(e) => setClaimName(e.target.value)}
                      placeholder="Ej. Camila Rojas Pérez"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bio-claim-whatsapp"
                      className="block text-xs font-semibold text-[#1b362d]"
                    >
                      Teléfono WhatsApp *
                    </label>
                    <input
                      id="bio-claim-whatsapp"
                      type="tel"
                      required
                      value={claimWhatsapp}
                      onChange={(e) => setClaimWhatsapp(e.target.value)}
                      placeholder="Ej. +56 9 1234 5678"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bio-claim-email"
                      className="block text-xs font-semibold text-[#1b362d]"
                    >
                      Correo electrónico *
                    </label>
                    <input
                      id="bio-claim-email"
                      type="email"
                      required
                      value={claimEmail}
                      onChange={(e) => setClaimEmail(e.target.value)}
                      placeholder="tu@correo.cl"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/70 p-3 text-[11px] leading-relaxed text-[#1b362d]/85 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={claimConsent}
                      onChange={(e) => setClaimConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#1b362d]"
                    />
                    <span>
                      Acepto participar en la ciencia ciudadana de ANIDA y que mis hallazgos y
                      ubicación aproximada aporten al registro territorial de biodiversidad.
                    </span>
                  </label>

                  {claimError && (
                    <p className="rounded-lg border border-[#8c5a3c]/40 bg-[#8c5a3c]/10 px-3 py-2 text-xs font-medium text-[#8c5a3c]">
                      {claimError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setClaimStep('idle');
                        onPauseTempPreview?.(false);
                      }}
                      className="min-h-[42px] rounded-lg border border-[#e2dac8] px-4 py-2 text-xs font-medium text-[#1b362d] hover:bg-[#f7f4eb]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] hover:bg-[#25473c]"
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 text-[#c8a642]" />
                      <span>Crear Álbum y Guardar</span>
                    </button>
                  </div>
                </form>
              </>
            )}

            {claimStep === 'expired' && (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8c5a3c]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Plazo de expedición finalizado</span>
                    </p>
                    <h3 className="mt-1 font-serif-editorial text-2xl font-bold text-[#1b362d]">
                      Tu ventana de 14 días cerró
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setClaimStep('idle');
                      onPauseTempPreview?.(false);
                    }}
                    className="rounded-lg p-1.5 text-[#1b362d]/60 hover:bg-[#f7f4eb]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[#1b362d]/80">
                  {claimError ||
                    'El plazo de expedición ha cerrado. Puedes iniciar una nueva expedición de 14 días para seguir registrando hallazgos bioacústicos.'}
                </p>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setClaimStep('idle');
                      onPauseTempPreview?.(false);
                    }}
                    className="min-h-[40px] rounded-lg border border-[#e2dac8] px-4 py-2 text-xs font-medium text-[#1b362d] hover:bg-[#f7f4eb]"
                  >
                    Volver
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForceNewExpedition(true);
                      setClaimError(null);
                      setClaimStep('register');
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] hover:bg-[#25473c]"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#c8a642]" />
                    <span>Iniciar nueva expedición</span>
                  </button>
                </div>
              </div>
            )}

            {claimStep === 'success' && claimResult && (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1b362d] text-[#c8a642]">
                    <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8c5a3c]">
                      {claimResult.unlockedBlockName
                        ? `¡Ave Llave · ${claimResult.unlockedBlockName}!`
                        : 'Hallazgo registrado en tu álbum'}
                    </p>
                    <h3 className="font-serif-editorial text-2xl font-bold text-[#1b362d]">
                      {claimResult.unlockedBlockName
                        ? `Desbloqueaste ${claimResult.unlockedSpecies?.length ?? 8} láminas`
                        : `${species.commonName} desbloqueada`}
                    </h3>
                  </div>
                </div>

                <div className="rounded-xl border border-[#c8a642]/70 bg-[#fbf7ee] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#1b362d]/75">
                      Tu código de Álbum ANIDA
                    </span>
                    <span className="rounded-md bg-[#1b362d] px-2.5 py-1 font-mono text-xs font-bold tracking-wider text-[#fffdf9]">
                      {claimResult.albumCode}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#e2dac8]/80 pt-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-[#1b362d]/80">
                      <Clock className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                      <span>Tiempo restante de expedición</span>
                    </span>
                    <strong className="tabular-nums text-[#1b362d]">
                      {claimResult.remainingDays ?? 14}{' '}
                      {(claimResult.remainingDays ?? 14) === 1 ? 'día' : 'días'}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[#e2dac8]/80 pt-2 text-xs">
                    <span className="text-[#1b362d]/80">Avance bioacústico</span>
                    <strong className="tabular-nums text-[#1b362d]">
                      {claimResult.totalBioCount ?? 1} / 32 especies
                    </strong>
                  </div>
                  {claimGps && (
                    <div className="flex items-center justify-between gap-2 border-t border-[#e2dac8]/80 pt-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#1b362d]/80">
                        <MapPin className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                        <span>Ubicación registrada</span>
                      </span>
                      <strong className="text-[#1b362d]">{claimGps.locality}</strong>
                    </div>
                  )}
                </div>

                {claimResult.unlockedBlockName &&
                  claimResult.unlockedSpecies &&
                  claimResult.unlockedSpecies.length > 1 && (
                    <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb] p-3 text-xs">
                      <p className="font-semibold text-[#1b362d]">
                        Láminas reveladas con esta ave llave:
                      </p>
                      <p className="mt-1 leading-relaxed text-[#1b362d]/80">
                        {claimResult.unlockedSpecies
                          .map((s) => `${s.plateNumber} ${s.commonName}`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setClaimStep('idle');
                      setClaimResult(null);
                    }}
                    className="min-h-[42px] rounded-lg border border-[#e2dac8] px-4 py-2 text-xs font-semibold text-[#1b362d] hover:bg-[#f7f4eb]"
                  >
                    Seguir viendo la lámina
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      birdCallPlayer.stop();
                      onClose();
                    }}
                    className="min-h-[42px] rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] hover:bg-[#25473c]"
                  >
                    Ir a mi Álbum
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
