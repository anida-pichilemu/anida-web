import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bird,
  BookOpen,
  Camera,
  CheckCircle2,
  Download,
  FileAudio,
  FolderOpen,
  Globe,
  Info,
  Loader2,
  MapPin,
  Mic,
  Pause,
  Play,
  Save,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  SoundSessionMoment,
  SoundSessionSpeciesEntry,
  SpeciesCardData,
} from '../types/species';
import {
  buildGeoSeasonalContext,
  CHILEAN_BIRDNET_COMMON_NAMES,
  encodeMp3Blob,
  extractLatestResampled48kHzWindow,
  resampleMonoPcmTo48kHz,
  resolveAnidaSpeciesFromBirdNet,
} from '../utils/bioacousticEngine';
import {
  buildLocalAudioFilename,
  deleteLocalSoundSession,
  getLocalSoundSession,
  listLocalSoundSessions,
  saveLocalSoundSession,
  triggerLocalBlobDownload,
  type LocalSoundSessionRecord,
} from '../utils/localSoundSessions';
import { useResolvedBirdInfo } from '../utils/birdFieldGuide';
import { birdCallPlayer } from '../utils/birdCallSynth';
import type { UserSighting } from '../utils/fieldExports';
import { FieldPostcardModal } from './FieldPostcardModal';
import { MerlinSpeciesModal, type MerlinModalSpeciesInput } from './MerlinSpeciesModal';
import { SpeciesCard } from './SpeciesCard';
import type {
  BirdNetExpectedSpeciesItem,
  BirdNetInferenceResult,
  BirdNetPredictionItem,
} from '../workers/birdnetWorker';

interface EscucharViewProps {
  speciesList: SpeciesCardData[];
  unlockedIds: Set<string>;
  onRequestUnlock: (species: SpeciesCardData) => void;
  onZoomSpecies: (species: SpeciesCardData) => void;
  onOpenTempAnidaPreview?: (species: SpeciesCardData) => void;
  activeTempPreviewSpeciesId?: string | null;
  activeTempPreviewRemainingSec?: number | null;
  exhaustedTempPreviewIds?: Set<string>;
  initialSessionId?: string;
  initialSpeciesKey?: string;
  initialSeekSec?: number | null;
  onAddSighting?: (sighting: UserSighting) => void;
  onOpenTerritorioSession?: (sessionId: string) => void;
}

interface SessionSpeciesDetection {
  key: string;
  anidaSpecies: SpeciesCardData | null;
  commonName: string;
  scientificName: string;
  bestConfidence: number;
  occurrencePct: number | null;
  colorHex: string;
  moments: SoundSessionMoment[];
  lastHeardAtMs: number;
}

interface PhotoMatchResult {
  species: SpeciesCardData;
  confidence: number;
  visualReasoning: string;
}

interface PhotoIdentificationState {
  previewUrl: string;
  loading: boolean;
  error: string | null;
  detectedSubject?: string;
  summary?: string;
  matches: PhotoMatchResult[];
}

type EngineStatus = 'checking' | 'not_cached' | 'loading' | 'ready' | 'error';

const MARKER_PALETTE = [
  '#c8a642',
  '#2f6d52',
  '#d16636',
  '#356f8c',
  '#8c5a3c',
  '#6a8d4d',
  '#a14a5c',
];

const ExpectedBirdTag: React.FC<{
  scientificName: string;
  anidaSpecies: SpeciesCardData | null;
  fallbackName: string;
  occurrenceProb: number;
}> = ({ scientificName, anidaSpecies, fallbackName, occurrenceProb }) => {
  const { commonName } = useResolvedBirdInfo(scientificName, anidaSpecies, fallbackName);
  return (
    <span className="tabular-nums">
      {commonName} ({Math.round(occurrenceProb * 100)}%)
    </span>
  );
};

interface DetectedBirdRowProps {
  det: SessionSpeciesDetection;
  listening: boolean;
  paused: boolean;
  nowMs: number;
  isPlaybackPlaying: boolean;
  playbackCurrentSec: number;
  playbackSrc: string | null;
  activePlayingMomentId: string | null;
  canSaveOrDownload: boolean;
  isAnidaUnlocked: boolean;
  isTempPreviewExhausted: boolean;
  onOpenMerlin: (key: string) => void;
  onPlayMomentAt: (moment: SoundSessionMoment) => void;
  onOpenPostcard: (det: SessionSpeciesDetection) => void;
  onShareSpecies: (det: SessionSpeciesDetection, moment?: SoundSessionMoment) => void;
  onOpenAnidaCard?: (species: SpeciesCardData) => void;
  onSaveToMap: (det: SessionSpeciesDetection) => void;
  isSavedToMap: boolean;
  onDismiss: (key: string) => void;
}

const DetectedBirdRow: React.FC<DetectedBirdRowProps> = ({
  det,
  listening,
  paused,
  nowMs,
  isPlaybackPlaying,
  playbackCurrentSec,
  playbackSrc,
  activePlayingMomentId,
  canSaveOrDownload,
  isAnidaUnlocked,
  isTempPreviewExhausted,
  onOpenMerlin,
  onPlayMomentAt,
  onOpenPostcard,
  onShareSpecies,
  onOpenAnidaCard,
  onSaveToMap,
  isSavedToMap,
  onDismiss,
}) => {
  const { photoUrl, commonName, onImageError } = useResolvedBirdInfo(
    det.scientificName,
    det.anidaSpecies,
    det.commonName
  );
  const isSingingLive = listening && !paused && nowMs - det.lastHeardAtMs < 3600;
  const isSingingInPlayback =
    isPlaybackPlaying &&
    det.moments.some((m) => Math.abs(m.timestampSec - playbackCurrentSec) <= 1.6);
  const isHighlighted = isSingingLive || isSingingInPlayback;
  const resolvedDet: SessionSpeciesDetection =
    commonName !== det.commonName ? { ...det, commonName } : det;
  const isLowConfidence = det.bestConfidence < 65;

  return (
    <article
      className={`py-3 transition-colors duration-200 ${
        isHighlighted
          ? '-mx-2 rounded-xl bg-[#c8a642]/16 px-2 ring-1 ring-[#c8a642]/70'
          : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onOpenMerlin(det.key)}
          className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-[#e2dac8] bg-[#141c18]"
          aria-label={`Ver especie ${commonName}`}
        >
          <img
            src={photoUrl}
            alt={commonName}
            referrerPolicy="no-referrer"
            onError={onImageError}
            className="h-full w-full object-cover"
          />
          <span
            className="absolute bottom-1 left-1 h-2.5 w-2.5 rounded-full border border-[#fffdf9]"
            style={{ backgroundColor: det.colorHex }}
          />
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpenMerlin(det.key)}
            className="block w-full text-left"
          >
            <div className="flex items-baseline gap-2">
              <h3 className="truncate font-serif-editorial text-xl font-bold text-[#1b362d]">
                {commonName}
              </h3>
              {isHighlighted && (
                <span className="shrink-0 text-[11px] font-bold text-[#8c5a3c]">
                  Cantando
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#1b362d]/70">
              <span className="italic">{det.scientificName}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold tabular-nums ${
                  isLowConfidence ? 'text-[#8c5a3c]' : 'text-[#1b362d]'
                }`}
              >
                {det.bestConfidence}%
              </span>
            </div>
          </button>

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {det.moments.slice(0, 4).map((m) => {
              const isMPlaying = activePlayingMomentId === m.id && isPlaybackPlaying;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!playbackSrc || listening}
                  onClick={() => onPlayMomentAt(m)}
                  title={`Reproducir desde ${m.timeLabel} (${m.confidence}%)`}
                  className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold tabular-nums transition-colors disabled:opacity-50 ${
                    isMPlaying
                      ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                      : 'border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d] hover:border-[#c8a642]'
                  }`}
                >
                  <Play className="h-2.5 w-2.5 fill-current" />
                  <span>{m.timeLabel}</span>
                </button>
              );
            })}
            {det.moments.length > 4 && (
              <button
                type="button"
                onClick={() => onOpenMerlin(det.key)}
                className="text-[11px] font-semibold text-[#8c5a3c] hover:underline"
              >
                +{det.moments.length - 4} más
              </button>
            )}
            {det.anidaSpecies && onOpenAnidaCard && (isAnidaUnlocked || !isTempPreviewExhausted) && (
              <button
                type="button"
                onClick={() => onOpenAnidaCard(det.anidaSpecies!)}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-[#c8a642]/70 bg-[#fffbeb] px-2 py-0.5 text-[11px] font-semibold text-[#8c5a3c] hover:bg-[#f8efd4]"
              >
                <BookOpen className="h-3 w-3 text-[#c8a642]" aria-hidden="true" />
                <span>
                  {isAnidaUnlocked
                    ? `Lám. ${det.anidaSpecies.plateNumber}`
                    : `Ficha ANIDA · 3 min`}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onSaveToMap(resolvedDet)}
            title={isSavedToMap ? 'Guardado en el mapa territorial' : `Guardar avistamiento de ${commonName} en el mapa`}
            aria-label={`Guardar avistamiento de ${commonName} en el mapa`}
            className={`inline-flex h-10 items-center justify-center gap-1 rounded-xl border px-2 text-xs font-semibold transition-colors ${
              isSavedToMap
                ? 'border-[#155724]/40 bg-[#dcfce7] text-[#155724]'
                : 'border-[#1b362d]/25 bg-[#f4f8f5] text-[#1b362d] hover:border-[#1b362d]'
            }`}
          >
            {isSavedToMap ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-[#155724]" aria-hidden="true" />
                <span className="hidden sm:inline">Guardado</span>
              </>
            ) : (
              <>
                <MapPin className="h-4 w-4 text-[#2f6d52]" aria-hidden="true" />
                <span className="hidden sm:inline">En Mapa</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onOpenPostcard(resolvedDet)}
            title={`Sacar foto y crear Postal de Campo de ${commonName}`}
            aria-label={`Crear Postal de Campo de ${commonName}`}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-[#c8a642]/70 bg-[#f8efd4]/70 px-2 text-xs font-semibold text-[#1b362d] hover:bg-[#f8efd4]"
          >
            <Camera className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
            <span className="hidden sm:inline">Postal</span>
          </button>

          {canSaveOrDownload && (
            <button
              type="button"
              onClick={() => onShareSpecies(resolvedDet, det.moments[0])}
              title={`Compartir cantos de ${commonName}`}
              aria-label={`Compartir cantos de ${commonName}`}
              className="hidden sm:inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d] hover:border-[#c8a642]"
            >
              <Share2 className="h-4 w-4 text-[#8c5a3c]" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenMerlin(det.key)}
            title="Ver ficha de identificación en campo"
            aria-label={`Ver características de ${commonName}`}
            className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
          >
            <Info className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
            <span className="hidden sm:inline">Guía</span>
          </button>

          <button
            type="button"
            onClick={() => onDismiss(det.key)}
            title="Descartar posible falso positivo"
            aria-label={`Descartar ${commonName}`}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2dac8] bg-[#fffdf9] text-[#1b362d]/60 hover:border-[#8c5a3c] hover:text-[#8c5a3c]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatSessionDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('es-CL', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

async function resizeImageToJpegBase64(
  file: File
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      el.src = objectUrl;
    });

    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Error preparando la fotografía.');
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    const base64 = dataUrl.split(',')[1] ?? '';
    return { dataUrl, base64, mimeType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const EscucharView: React.FC<EscucharViewProps> = ({
  speciesList,
  unlockedIds,
  onRequestUnlock,
  onZoomSpecies,
  onOpenTempAnidaPreview,
  activeTempPreviewSpeciesId = null,
  activeTempPreviewRemainingSec = null,
  exhaustedTempPreviewIds,
  initialSessionId,
  initialSpeciesKey,
  initialSeekSec,
  onAddSighting,
  onOpenTerritorioSession,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioFileInputRef = useRef<HTMLInputElement | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const localAudioUrlRef = useRef<string | null>(null);
  const currentAudioBlobRef = useRef<Blob | null>(null);
  const handledDeepLinkRef = useRef<boolean>(false);

  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const detectIntervalRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);

  const recordedChunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(48000);
  const isPausedRef = useRef<boolean>(false);
  const elapsedSecRef = useRef<number>(0);

  const pendingInferResolversRef = useRef<Map<number, (res: BirdNetInferenceResult) => void>>(
    new Map()
  );
  const readyWaitersRef = useRef<Array<() => void>>([]);
  const liveInferBusyRef = useRef<boolean>(false);
  const nextRequestIdRef = useRef<number>(1);
  const liveSettingsRef = useRef<{
    territorialFilter: boolean;
    sensitivity: number;
    minConfidence: number;
  }>({
    territorialFilter: true,
    sensitivity: 1.0,
    minConfidence: 0.25,
  });
  const dismissedKeysRef = useRef<Set<string>>(new Set());

  // View submode: live workbench vs saved online sessions library
  const [subView, setSubView] = useState<'field' | 'library'>('field');

  // Field capture state
  const [listening, setListening] = useState(false);
  const [paused, setPaused] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedSamples, setRecordedSamples] = useState(0);
  const [micGain, setMicGain] = useState<number>(1.3);
  const [liveLevelPct, setLiveLevelPct] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Unified session playback state (local recording OR saved online session)
  const [playbackSrc, setPlaybackSrc] = useState<string | null>(null);
  const [playbackDurationSec, setPlaybackDurationSec] = useState<number>(0);
  const [playbackCurrentSec, setPlaybackCurrentSec] = useState<number>(0);
  const [isPlaybackPlaying, setIsPlaybackPlaying] = useState<boolean>(false);
  const [activePlayingMomentId, setActivePlayingMomentId] = useState<string | null>(null);

  // BirdNET V2.4 neural engine state
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('checking');
  const [engineProgressPct, setEngineProgressPct] = useState<number>(0);
  const [engineStage, setEngineStage] = useState<string>('Verificando...');
  const [engineError, setEngineError] = useState<string | null>(null);

  // Calibration & Settings drawer (hidden by default; Chile birds filter active by default)
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [sensitivity, setSensitivity] = useState<number>(1.0);
  const [minConfidence, setMinConfidence] = useState<number>(0.25);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [resolvedCustomLocality, setResolvedCustomLocality] = useState<string | null>(null);
  const [territorialFilter, setTerritorialFilter] = useState<boolean>(true);
  const geoContext = useMemo(
    () => buildGeoSeasonalContext(coords, new Date(), resolvedCustomLocality),
    [coords, resolvedCustomLocality]
  );
  const [expectedLocalCount, setExpectedLocalCount] = useState<number | null>(null);
  const [topExpectedLocal, setTopExpectedLocal] = useState<BirdNetExpectedSpeciesItem[]>([]);

  // File analysis state
  const [fileAnalyzing, setFileAnalyzing] = useState<{
    filename: string;
    currentWindow: number;
    totalWindows: number;
  } | null>(null);

  // Deduplicated session species & singing moments
  const [sessionSpecies, setSessionSpecies] = useState<SessionSpeciesDetection[]>([]);
  const [dismissedCount, setDismissedCount] = useState<number>(0);

  // Local device saved session + library state (100% on user's phone via IndexedDB)
  const [activeLocalSession, setActiveLocalSession] = useState<LocalSoundSessionRecord | null>(
    null
  );
  const [savedSessions, setSavedSessions] = useState<LocalSoundSessionRecord[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState<boolean>(false);
  const [savingLocal, setSavingLocal] = useState<boolean>(false);
  const [sessionTitleDraft, setSessionTitleDraft] = useState<string>('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [savedToMapKeys, setSavedToMapKeys] = useState<Set<string>>(() => new Set());
  const [externalAudioUrlInput, setExternalAudioUrlInput] = useState<string>('');
  const [sharingOnline, setSharingOnline] = useState<boolean>(false);
  const [onlineSharedId, setOnlineSharedId] = useState<string | null>(null);
  const [shareOnlineError, setShareOnlineError] = useState<string | null>(null);

  const handlePublishOnlineSession = async () => {
    setShareOnlineError(null);
    const rawUrl = externalAudioUrlInput.trim();
    if (!rawUrl.startsWith('https://')) {
      setShareOnlineError('El enlace externo debe comenzar estrictamente con https:// (ej. Google Drive, SoundCloud, Dropbox).');
      return;
    }
    setSharingOnline(true);
    try {
      const title = activeLocalSession?.title || sessionTitleDraft.trim() || `Grabación en ${geoContext.nearestLocality}`;
      const albumCode = (() => {
        try { return localStorage.getItem('anida2_album_code_v1') || ''; } catch { return ''; }
      })();
      const durationSec = activeLocalSession?.durationSec || playbackDurationSec || elapsedSec || 15;
      const species = activeLocalSession?.species || sessionSpecies.map(sp => ({
        key: sp.key,
        commonName: sp.commonName,
        scientificName: sp.scientificName,
        anidaSpeciesId: sp.anidaSpecies?.id || null,
        plateNumber: sp.anidaSpecies?.plateNumber || null,
        bestConfidence: sp.bestConfidence,
        occurrencePct: sp.occurrencePct,
        colorHex: sp.colorHex,
        moments: sp.moments,
      }));

      const res = await fetch('/api/sightings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'sound_session',
          audioUrl: rawUrl,
          title,
          locality: geoContext.nearestLocality,
          lat: geoContext.lat,
          lng: geoContext.lon,
          week: geoContext.week,
          durationSec,
          recordedAt: activeLocalSession?.recordedAt || new Date().toISOString(),
          albumCode: albumCode || undefined,
          species,
        }),
      });
      const data = await res.json() as { ok?: boolean; session?: { id: string }; message?: string };
      if (!res.ok || !data.ok || !data.session) {
        setShareOnlineError(data.message || 'No se pudo publicar la sesión en el mapa.');
        return;
      }
      setOnlineSharedId(data.session.id);
    } catch {
      setShareOnlineError('Error de red al publicar en el mapa territorial.');
    } finally {
      setSharingOnline(false);
    }
  };

  // Merlin Species Profile modal + Official call + 3D Card modal + Photo ID
  const [merlinModalKey, setMerlinModalKey] = useState<string | null>(null);
  const [officialPlayingId, setOfficialPlayingId] = useState<string | null>(null);
  const [officialProgress, setOfficialProgress] = useState<number>(0);
  const [officialDuration, setOfficialDuration] = useState<number | undefined>(undefined);
  const [modalSpecies, setModalSpecies] = useState<SpeciesCardData | null>(null);
  const [photoState, setPhotoState] = useState<PhotoIdentificationState | null>(null);
  const [postcardSpecies, setPostcardSpecies] = useState<SessionSpeciesDetection | null>(null);

  const engineStatusRef = useRef<EngineStatus>(engineStatus);
  useEffect(() => {
    engineStatusRef.current = engineStatus;
  }, [engineStatus]);

  useEffect(() => {
    liveSettingsRef.current = {
      territorialFilter,
      sensitivity,
      minConfidence,
    };
  }, [territorialFilter, sensitivity, minConfidence]);

  useEffect(() => {
    if (!listening || paused) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 600);
    return () => window.clearInterval(id);
  }, [listening, paused]);

  const requestGps = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setCoords({ lat, lon });
        // Fast reverse geocoding via OpenStreetMap Nominatim
        fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&zoom=14`,
          { headers: { 'Accept-Language': 'es' } }
        )
          .then((r) => r.json())
          .then((data: { address?: { suburb?: string; village?: string; town?: string; city?: string; county?: string } }) => {
            const addr = data.address;
            const name =
              addr?.suburb ||
              addr?.village ||
              addr?.town ||
              addr?.city ||
              addr?.county;
            if (name) {
              setResolvedCustomLocality(name);
            }
          })
          .catch(() => {});
      },
      () => {
        setCoords(null);
      },
      { timeout: 7000, maximumAge: 60000, enableHighAccuracy: true }
    );
  }, []);

  useEffect(() => {
    requestGps();
  }, [requestGps]);

  useEffect(() => {
    isPausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setTargetAtTime(micGain, audioCtxRef.current.currentTime, 0.04);
    }
  }, [micGain]);

  const revokeLocalAudioUrl = useCallback(() => {
    if (localAudioUrlRef.current) {
      URL.revokeObjectURL(localAudioUrlRef.current);
      localAudioUrlRef.current = null;
    }
  }, []);

  const refreshSavedLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    try {
      const localRows = await listLocalSoundSessions();
      setSavedSessions(localRows);
    } catch {
      // Ignore storage edge cases
    } finally {
      setLoadingLibrary(false);
    }
  }, []);

  useEffect(() => {
    void refreshSavedLibrary();
  }, [refreshSavedLibrary]);

  const loadLocalSessionIntoWorkbench = useCallback(
    (
      session: LocalSoundSessionRecord,
      options?: { openSpeciesKey?: string; seekSec?: number | null }
    ) => {
      revokeLocalAudioUrl();
      const url = URL.createObjectURL(session.audioBlob);
      localAudioUrlRef.current = url;
      currentAudioBlobRef.current = session.audioBlob;
      recordedChunksRef.current = [];
      setActiveLocalSession(session);
      setSessionTitleDraft(session.title);
      setElapsedSec(Math.round(session.durationSec));
      setPlaybackDurationSec(session.durationSec);
      setPlaybackCurrentSec(
        options?.seekSec !== undefined && options.seekSec !== null
          ? Math.max(0, Math.min(session.durationSec, options.seekSec))
          : 0
      );
      setIsPlaybackPlaying(false);
      setActivePlayingMomentId(null);
      setPlaybackSrc(url);
      setSubView('field');

      const mapped: SessionSpeciesDetection[] = session.species.map((sp, idx) => {
        const matchedAnida =
          (sp.anidaSpeciesId
            ? speciesList.find((item) => item.id === sp.anidaSpeciesId)
            : null) || resolveAnidaSpeciesFromBirdNet(sp.scientificName, speciesList);
        return {
          key: sp.key,
          anidaSpecies: matchedAnida ?? null,
          commonName: matchedAnida?.commonName || sp.commonName,
          scientificName: sp.scientificName,
          bestConfidence: sp.bestConfidence,
          occurrencePct: sp.occurrencePct,
          colorHex: sp.colorHex || MARKER_PALETTE[idx % MARKER_PALETTE.length],
          moments: sp.moments,
          lastHeardAtMs: 0,
        };
      });
      setSessionSpecies(mapped);

      if (options?.openSpeciesKey) {
        const target = mapped.find(
          (item) => item.key.toLowerCase() === options.openSpeciesKey!.toLowerCase()
        );
        if (target) {
          setMerlinModalKey(target.key);
        }
      }

      if (options?.seekSec !== undefined && options.seekSec !== null) {
        window.setTimeout(() => {
          if (playbackAudioRef.current) {
            playbackAudioRef.current.currentTime = Math.max(0, options.seekSec! - 0.5);
          }
        }, 250);
      }
    },
    [revokeLocalAudioUrl, speciesList]
  );

  // Handle local session deep-link if present on this device
  useEffect(() => {
    if (!initialSessionId || handledDeepLinkRef.current) return;
    handledDeepLinkRef.current = true;
    void getLocalSoundSession(initialSessionId)
      .then((session) => {
        if (session) {
          loadLocalSessionIntoWorkbench(session, {
            openSpeciesKey: initialSpeciesKey,
            seekSec: initialSeekSec,
          });
        } else {
          setShareFeedback(
            'Las grabaciones se guardan de forma local en el dispositivo donde fueron capturadas.'
          );
        }
      })
      .catch(() => {});
  }, [initialSessionId, initialSpeciesKey, initialSeekSec, loadLocalSessionIntoWorkbench]);

  const upsertSessionPredictions = useCallback(
    (predictions: BirdNetPredictionItem[], timestampSec: number) => {
      if (predictions.length === 0) return;
      const heardAt = Date.now();
      setNowMs(heardAt);

      setSessionSpecies((prev) => {
        const next = [...prev];
        for (const pred of predictions) {
          const key = pred.scientificName.toLowerCase();
          if (dismissedKeysRef.current.has(key)) continue;
          const confPct = Math.round(pred.confidence * 100);
          const occPct =
            pred.occurrenceProb !== null ? Math.round(pred.occurrenceProb * 100) : null;
          const cleanSec = Number(Math.max(0, timestampSec).toFixed(1));
          const existingIdx = next.findIndex((item) => item.key === key);

          if (existingIdx >= 0) {
            const existing = next[existingIdx];
            const updatedMoments = [...existing.moments];
            const nearMomentIdx = updatedMoments.findIndex(
              (m) => Math.abs(m.timestampSec - cleanSec) < 2.6
            );
            if (nearMomentIdx >= 0) {
              if (confPct > updatedMoments[nearMomentIdx].confidence) {
                updatedMoments[nearMomentIdx] = {
                  ...updatedMoments[nearMomentIdx],
                  confidence: confPct,
                };
              }
            } else {
              updatedMoments.push({
                id: `${key}-${Math.round(cleanSec * 10)}-${updatedMoments.length + 1}`,
                timestampSec: cleanSec,
                timeLabel: formatClock(cleanSec),
                confidence: confPct,
              });
              updatedMoments.sort((a, b) => a.timestampSec - b.timestampSec);
            }

            next[existingIdx] = {
              ...existing,
              bestConfidence: Math.max(existing.bestConfidence, confPct),
              occurrencePct: occPct ?? existing.occurrencePct,
              moments: updatedMoments,
              lastHeardAtMs: heardAt,
            };
          } else {
            const anidaSpecies = resolveAnidaSpeciesFromBirdNet(
              pred.scientificName,
              speciesList
            );
            const chileanCommon = CHILEAN_BIRDNET_COMMON_NAMES[key];
            const commonName = anidaSpecies
              ? anidaSpecies.commonName
              : chileanCommon || pred.commonNameEn;

            next.push({
              key,
              anidaSpecies,
              commonName,
              scientificName: pred.scientificName,
              bestConfidence: confPct,
              occurrencePct: occPct,
              colorHex: MARKER_PALETTE[next.length % MARKER_PALETTE.length],
              moments: [
                {
                  id: `${key}-${Math.round(cleanSec * 10)}-1`,
                  timestampSec: cleanSec,
                  timeLabel: formatClock(cleanSec),
                  confidence: confPct,
                },
              ],
              lastHeardAtMs: heardAt,
            });
          }
        }

        next.sort((a, b) => b.lastHeardAtMs - a.lastHeardAtMs);
        return next;
      });
    },
    [speciesList]
  );

  const handleDismissSpecies = useCallback((key: string) => {
    const cleanKey = key.toLowerCase();
    dismissedKeysRef.current.add(cleanKey);
    setDismissedCount(dismissedKeysRef.current.size);
    setSessionSpecies((prev) => prev.filter((item) => item.key !== cleanKey));
    setMerlinModalKey((curr) => (curr === cleanKey ? null : curr));
  }, []);

  const handleDismissBelow65 = useCallback(() => {
    setSessionSpecies((prev) => {
      const removedKeys: string[] = [];
      const kept = prev.filter((item) => {
        if (item.bestConfidence < 65) {
          removedKeys.push(item.key);
          dismissedKeysRef.current.add(item.key);
          return false;
        }
        return true;
      });
      if (removedKeys.length > 0) {
        setDismissedCount(dismissedKeysRef.current.size);
        setMerlinModalKey((curr) => (curr && removedKeys.includes(curr) ? null : curr));
      }
      return kept;
    });
  }, []);

  const handleRestoreDismissed = useCallback(() => {
    dismissedKeysRef.current.clear();
    setDismissedCount(0);
  }, []);

  // Initialize BirdNET V2.4 Web Worker
  useEffect(() => {
    const worker = new Worker(new URL('../workers/birdnetWorker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data as
        | { type: 'cache_status'; cachedOffline: boolean }
        | { type: 'progress'; pct: number; stage: string }
        | { type: 'ready'; totalClasses: number; cachedOffline: boolean }
        | {
            type: 'location_mask';
            expectedCount: number;
            topExpected: BirdNetExpectedSpeciesItem[];
          }
        | { type: 'inference_result'; result: BirdNetInferenceResult }
        | { type: 'error'; message: string };

      if (msg.type === 'cache_status') {
        if (msg.cachedOffline) {
          setEngineStatus('loading');
          setEngineStage('Cargando offline...');
          worker.postMessage({ type: 'init' });
        } else {
          setEngineStatus('not_cached');
          setEngineStage('Requiere descarga (~61 MB)');
        }
        return;
      }

      if (msg.type === 'progress') {
        setEngineStatus('loading');
        setEngineProgressPct(msg.pct);
        setEngineStage(msg.stage);
        return;
      }

      if (msg.type === 'ready') {
        setEngineStatus('ready');
        setEngineProgressPct(100);
        setEngineStage('BirdNET V2.4 listo');
        setEngineError(null);
        const waiters = readyWaitersRef.current.splice(0);
        waiters.forEach((resolve) => resolve());
        return;
      }

      if (msg.type === 'location_mask') {
        setExpectedLocalCount(msg.expectedCount);
        setTopExpectedLocal(msg.topExpected || []);
        return;
      }

      if (msg.type === 'inference_result') {
        const res = msg.result;
        const resolver = pendingInferResolversRef.current.get(res.requestId);
        if (resolver) {
          pendingInferResolversRef.current.delete(res.requestId);
          resolver(res);
          return;
        }

        liveInferBusyRef.current = false;
        upsertSessionPredictions(res.predictions, elapsedSecRef.current);
        return;
      }

      if (msg.type === 'error') {
        liveInferBusyRef.current = false;
        setEngineStatus('error');
        setEngineError(msg.message || 'Error cargando BirdNET V2.4');
        pendingInferResolversRef.current.clear();
        readyWaitersRef.current.splice(0);
      }
    };

    const handleExternalCacheUpdate = () => {
      if (engineStatusRef.current !== 'ready' && engineStatusRef.current !== 'loading') {
        worker.postMessage({ type: 'check_cache' });
      }
    };
    window.addEventListener('anida-birdnet-cache-updated', handleExternalCacheUpdate);

    worker.postMessage({ type: 'check_cache' });

    return () => {
      window.removeEventListener('anida-birdnet-cache-updated', handleExternalCacheUpdate);
      worker.terminate();
      workerRef.current = null;
    };
  }, [upsertSessionPredictions]);

  useEffect(() => {
    if (engineStatus === 'ready' && workerRef.current) {
      workerRef.current.postMessage({
        type: 'update_location',
        lat: geoContext.lat,
        lon: geoContext.lon,
        week: geoContext.week,
      });
    }
  }, [engineStatus, geoContext.lat, geoContext.lon, geoContext.week]);

  const ensureBirdNetReady = useCallback(async (): Promise<boolean> => {
    if (engineStatusRef.current === 'ready') return true;
    const worker = workerRef.current;
    if (!worker) return false;

    setEngineError(null);
    setEngineStatus('loading');
    setEngineProgressPct(2);
    setEngineStage('Descargando BirdNET V2.4...');
    worker.postMessage({ type: 'init' });

    return new Promise<boolean>((resolve) => {
      const checkDone = window.setInterval(() => {
        if (engineStatusRef.current === 'ready') {
          window.clearInterval(checkDone);
          resolve(true);
        } else if (engineStatusRef.current === 'error') {
          window.clearInterval(checkDone);
          resolve(false);
        }
      }, 200);
      readyWaitersRef.current.push(() => {
        window.clearInterval(checkDone);
        resolve(true);
      });
    });
  }, []);

  const handleClearModelCache = () => {
    if (!workerRef.current || listening) return;
    workerRef.current.postMessage({ type: 'clear_cache' });
    setExpectedLocalCount(null);
    setTopExpectedLocal([]);
  };

  const drawEmptyGrid = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#141c18';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgba(226, 218, 200, 0.12)';
    ctx.lineWidth = 1;
    const rows = 4;
    for (let r = 1; r < rows; r++) {
      const y = Math.round((canvas.height / rows) * r);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    if (subView === 'field') {
      drawEmptyGrid();
    }
  }, [drawEmptyGrid, subView]);

  const prepareLocalPlaybackUrl = useCallback(() => {
    if (recordedChunksRef.current.length === 0) return;
    revokeLocalAudioUrl();
    const mp3Blob = encodeMp3Blob(recordedChunksRef.current, sampleRateRef.current, 32000, 96);
    currentAudioBlobRef.current = mp3Blob;
    const url = URL.createObjectURL(mp3Blob);
    localAudioUrlRef.current = url;
    const totalSamples = recordedChunksRef.current.reduce((a, c) => a + c.length, 0);
    const dur = totalSamples / Math.max(1, sampleRateRef.current);
    setPlaybackDurationSec(dur);
    setPlaybackCurrentSec(0);
    setPlaybackSrc(url);
  }, [revokeLocalAudioUrl]);

  const stopCapture = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerIntervalRef.current !== null) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (detectIntervalRef.current !== null) {
      window.clearInterval(detectIntervalRef.current);
      detectIntervalRef.current = null;
    }
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    gainNodeRef.current = null;
    liveInferBusyRef.current = false;
    setListening(false);
    setPaused(false);
    setLiveLevelPct(0);
    prepareLocalPlaybackUrl();
  }, [prepareLocalPlaybackUrl]);

  useEffect(() => {
    return () => {
      stopCapture();
      revokeLocalAudioUrl();
    };
  }, [stopCapture, revokeLocalAudioUrl]);

  const startSpectrogramAndNeuralLoop = useCallback(() => {
    const canvas = canvasRef.current;
    const analyser = analyserRef.current;
    const ctxAudio = audioCtxRef.current;
    if (!canvas || !analyser || !ctxAudio) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    const width = canvas.width;
    const height = canvas.height;
    const freqBins = new Uint8Array(analyser.frequencyBinCount);
    const binHz = ctxAudio.sampleRate / analyser.fftSize;
    const maxDisplayBin = Math.min(freqBins.length - 1, Math.ceil(8500 / binHz));
    const minDisplayBin = Math.max(1, Math.floor(250 / binHz));
    const displaySpan = Math.max(1, maxDisplayBin - minDisplayBin);

    let uiCounter = 0;

    const renderFrame = () => {
      if (!analyserRef.current) return;
      if (!isPausedRef.current) {
        analyserRef.current.getByteFrequencyData(freqBins);

        const colWidth = 2;
        ctx2d.drawImage(
          canvas,
          colWidth,
          0,
          width - colWidth,
          height,
          0,
          0,
          width - colWidth,
          height
        );

        let maxVal = 0;
        for (let py = 0; py < height; py += 2) {
          const normY = 1 - py / height;
          const binIndex = Math.min(
            maxDisplayBin,
            Math.floor(minDisplayBin + normY * displaySpan)
          );
          const val = freqBins[binIndex];
          if (val > maxVal) maxVal = val;
          const intensity = val / 255;

          if (intensity < 0.08) {
            ctx2d.fillStyle = '#141c18';
          } else if (intensity < 0.36) {
            ctx2d.fillStyle = `rgba(27, 84, 62, ${(0.35 + intensity * 0.65).toFixed(2)})`;
          } else if (intensity < 0.66) {
            ctx2d.fillStyle = `rgba(200, 166, 66, ${(0.5 + intensity * 0.5).toFixed(2)})`;
          } else {
            ctx2d.fillStyle = `rgba(209, 102, 54, ${(0.72 + intensity * 0.28).toFixed(2)})`;
          }
          ctx2d.fillRect(width - colWidth, py, colWidth, 2);
        }

        ctx2d.fillStyle = 'rgba(226, 218, 200, 0.12)';
        for (let r = 1; r < 4; r++) {
          ctx2d.fillRect(width - colWidth, Math.round((height / 4) * r), colWidth, 1);
        }

        uiCounter += 1;
        if (uiCounter % 6 === 0) {
          setLiveLevelPct(Math.round((maxVal / 255) * 100));
        }
      }

      rafRef.current = window.requestAnimationFrame(renderFrame);
    };

    rafRef.current = window.requestAnimationFrame(renderFrame);

    detectIntervalRef.current = window.setInterval(() => {
      if (isPausedRef.current) return;
      if (engineStatusRef.current !== 'ready' || !workerRef.current) return;
      if (liveInferBusyRef.current) return;

      const pcm48k = extractLatestResampled48kHzWindow(
        recordedChunksRef.current,
        sampleRateRef.current,
        3.0
      );
      if (!pcm48k) return;

      const requestId = nextRequestIdRef.current++;
      const snap = liveSettingsRef.current;
      liveInferBusyRef.current = true;

      workerRef.current.postMessage(
        {
          type: 'infer',
          requestId,
          pcm48k,
          useLocationFilter: snap.territorialFilter,
          sensitivity: snap.sensitivity,
          minConfidence: snap.minConfidence,
          locationThreshold: 0.03,
          topK: 3,
        },
        [pcm48k.buffer]
      );
    }, 1500);
  }, []);

  const wireRecordingGraph = useCallback(
    (ctx: AudioContext, sourceNode: AudioNode) => {
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(micGain, ctx.currentTime);
      gainNodeRef.current = gainNode;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;
      analyserRef.current = analyser;

      const processor = ctx.createScriptProcessor(2048, 1, 1);
      const zeroOut = ctx.createGain();
      zeroOut.gain.setValueAtTime(0, ctx.currentTime);

      processor.onaudioprocess = (ev) => {
        if (isPausedRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(input.length);
        copy.set(input);
        recordedChunksRef.current.push(copy);

        const maxChunks = Math.ceil((ctx.sampleRate * 480) / 2048);
        if (recordedChunksRef.current.length > maxChunks) {
          recordedChunksRef.current.shift();
        }
        setRecordedSamples((prev) => prev + copy.length);
      };

      sourceNode.connect(gainNode);
      gainNode.connect(analyser);
      gainNode.connect(processor);
      processor.connect(zeroOut);
      zeroOut.connect(ctx.destination);
      processorRef.current = processor;
    },
    [micGain]
  );

  const handleToggleListening = async () => {
    if (listening) {
      stopCapture();
      return;
    }

    setMicError(null);
    setShareFeedback(null);
    const ready = await ensureBirdNetReady();
    if (!ready) return;

    revokeLocalAudioUrl();
    currentAudioBlobRef.current = null;
    setPlaybackSrc(null);
    setPlaybackCurrentSec(0);
    setPlaybackDurationSec(0);
    setIsPlaybackPlaying(false);
    setActiveLocalSession(null);
    setSessionTitleDraft('');
    drawEmptyGrid();
    recordedChunksRef.current = [];
    elapsedSecRef.current = 0;
    setElapsedSec(0);
    setRecordedSamples(0);
    setPaused(false);
    dismissedKeysRef.current.clear();
    setDismissedCount(0);
    setSessionSpecies([]);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Navegador sin acceso a micrófono');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      audioCtxRef.current = ctx;
      sampleRateRef.current = ctx.sampleRate;

      const micSource = ctx.createMediaStreamSource(stream);
      wireRecordingGraph(ctx, micSource);

      timerIntervalRef.current = window.setInterval(() => {
        if (!isPausedRef.current) {
          elapsedSecRef.current += 1;
          setElapsedSec(elapsedSecRef.current);
        }
      }, 1000);

      setListening(true);
      startSpectrogramAndNeuralLoop();
    } catch {
      stopCapture();
      setMicError('Permite el micrófono o selecciona un archivo en "Audio".');
    }
  };

  const handleAnalyzeAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (listening) stopCapture();
    setMicError(null);
    setShareFeedback(null);
    currentAudioBlobRef.current = null;
    setActiveLocalSession(null);
    setSessionTitleDraft(file.name.replace(/\.[^.]+$/, ''));

    const ready = await ensureBirdNetReady();
    if (!ready || !workerRef.current) return;

    try {
      const arrayBuf = await file.arrayBuffer();
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const decodeCtx = new AudioCtx();
      const audioBuffer = await decodeCtx.decodeAudioData(arrayBuf);
      await decodeCtx.close();

      const numChannels = audioBuffer.numberOfChannels;
      const length = audioBuffer.length;
      const mono = new Float32Array(length);
      for (let ch = 0; ch < numChannels; ch++) {
        const chData = audioBuffer.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          mono[i] += chData[i] / numChannels;
        }
      }

      const pcm48kAll = resampleMonoPcmTo48kHz(mono, audioBuffer.sampleRate);
      recordedChunksRef.current = [pcm48kAll];
      sampleRateRef.current = 48000;
      setRecordedSamples(pcm48kAll.length);
      const totalDurSec = pcm48kAll.length / 48000;
      setElapsedSec(Math.round(totalDurSec));
      dismissedKeysRef.current.clear();
      setDismissedCount(0);
      setSessionSpecies([]);
      prepareLocalPlaybackUrl();

      const windowSamples = 144000;
      const hopSamples = 72000;
      const effectivePcm =
        pcm48kAll.length < windowSamples
          ? (() => {
              const padded = new Float32Array(windowSamples);
              padded.set(pcm48kAll);
              return padded;
            })()
          : pcm48kAll;

      const starts: number[] = [0];
      for (let pos = hopSamples; pos + windowSamples <= effectivePcm.length; pos += hopSamples) {
        starts.push(pos);
      }

      const snap = liveSettingsRef.current;
      for (let idx = 0; idx < starts.length; idx++) {
        setFileAnalyzing({
          filename: file.name,
          currentWindow: idx + 1,
          totalWindows: starts.length,
        });

        const startSample = starts[idx];
        const slice = new Float32Array(windowSamples);
        slice.set(effectivePcm.subarray(startSample, startSample + windowSamples));

        const requestId = nextRequestIdRef.current++;
        const inferResult = await new Promise<BirdNetInferenceResult>((resolve) => {
          pendingInferResolversRef.current.set(requestId, resolve);
          workerRef.current?.postMessage(
            {
              type: 'infer',
              requestId,
              pcm48k: slice,
              useLocationFilter: snap.territorialFilter,
              sensitivity: snap.sensitivity,
              minConfidence: snap.minConfidence,
              locationThreshold: 0.03,
              topK: 3,
            },
            [slice.buffer]
          );
        });

        const windowMidSec = Number(((startSample + windowSamples / 2) / 48000).toFixed(1));
        upsertSessionPredictions(inferResult.predictions, windowMidSec);
      }

      setFileAnalyzing(null);
    } catch {
      setFileAnalyzing(null);
      setMicError('No se pudo leer ese archivo de audio.');
    }
  };

  const handleTogglePause = () => {
    if (!listening) return;
    setPaused((prev) => !prev);
  };

  const getOrBuildCurrentAudioBlob = useCallback((): Blob | null => {
    if (currentAudioBlobRef.current && currentAudioBlobRef.current.size > 0) {
      return currentAudioBlobRef.current;
    }
    if (activeLocalSession?.audioBlob && activeLocalSession.audioBlob.size > 0) {
      currentAudioBlobRef.current = activeLocalSession.audioBlob;
      return activeLocalSession.audioBlob;
    }
    if (recordedChunksRef.current.length === 0) return null;
    const mp3Blob = encodeMp3Blob(recordedChunksRef.current, sampleRateRef.current, 32000, 96);
    currentAudioBlobRef.current = mp3Blob;
    return mp3Blob;
  }, [activeLocalSession]);

  const handleDownloadAudio = () => {
    const blob = getOrBuildCurrentAudioBlob();
    if (!blob) return;
    const label =
      activeLocalSession?.title ||
      sessionTitleDraft.trim() ||
      `ANIDA-campo-${formatClock(elapsedSec).replace(':', '-')}`;
    const filename = buildLocalAudioFilename(label, blob);
    triggerLocalBlobDownload(blob, filename);
    setShareFeedback('Audio descargado en tu dispositivo.');
  };

  // Unified timeline audio controls
  const handleToggleSessionPlayback = () => {
    const audio = playbackAudioRef.current;
    if (!audio || !playbackSrc) return;
    if (audio.paused) {
      void audio.play();
    } else {
      audio.pause();
      setActivePlayingMomentId(null);
    }
  };

  const handlePlayMomentAt = useCallback(
    (moment: SoundSessionMoment) => {
      const audio = playbackAudioRef.current;
      if (!audio || !playbackSrc) return;
      if (activePlayingMomentId === moment.id && !audio.paused) {
        audio.pause();
        setActivePlayingMomentId(null);
        return;
      }
      const targetTime = Math.max(0, moment.timestampSec - 0.8);
      audio.currentTime = targetTime;
      setPlaybackCurrentSec(targetTime);
      setActivePlayingMomentId(moment.id);
      void audio.play();
    },
    [activePlayingMomentId, playbackSrc]
  );

  const handleScrubTimeline = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = playbackAudioRef.current;
    if (!audio || playbackDurationSec <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const target = ratio * playbackDurationSec;
    audio.currentTime = target;
    setPlaybackCurrentSec(target);
  };

  // Save current recording + BirdNET species markers 100% locally on the user's phone (IndexedDB)
  const saveCurrentSessionLocally = useCallback(async (): Promise<LocalSoundSessionRecord | null> => {
    if (activeLocalSession) return activeLocalSession;
    const audioBlob = getOrBuildCurrentAudioBlob();
    if (!audioBlob) return null;

    setSavingLocal(true);
    setShareFeedback(null);
    try {
      const totalSamples = recordedChunksRef.current.reduce((a, c) => a + c.length, 0);
      const durationSec = Math.max(
        1,
        Number(
          (
            playbackDurationSec ||
            totalSamples / Math.max(1, sampleRateRef.current)
          ).toFixed(1)
        )
      );

      const defaultTitle =
        sessionTitleDraft.trim() ||
        `${geoContext.nearestLocality} · ${new Date().toLocaleDateString('es-CL', {
          day: '2-digit',
          month: 'short',
        })}`;

      const localId = `LOC-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`;

      const mappedSpecies: SoundSessionSpeciesEntry[] = sessionSpecies.map((sp) => ({
        key: sp.key,
        commonName: sp.commonName,
        scientificName: sp.scientificName,
        anidaSpeciesId: sp.anidaSpecies?.id ?? null,
        plateNumber: sp.anidaSpecies?.plateNumber ?? null,
        bestConfidence: sp.bestConfidence,
        occurrencePct: sp.occurrencePct,
        colorHex: sp.colorHex,
        moments: sp.moments,
      }));

      const saved = await saveLocalSoundSession({
        id: localId,
        title: defaultTitle,
        locality: geoContext.nearestLocality,
        lat: geoContext.lat,
        lng: geoContext.lon,
        week: geoContext.week,
        durationSec,
        recordedAt: new Date().toISOString(),
        authorLabel: 'Grabación local en dispositivo',
        audioBlob,
        audioMimeType: audioBlob.type || 'audio/mpeg',
        species: mappedSpecies,
      });

      setActiveLocalSession(saved);
      setSavedSessions((prev) => [saved, ...prev.filter((s) => s.id !== saved.id)]);
      setShareFeedback('Grabación guardada en tu dispositivo (100% local, sin subir audio a la nube).');
      return saved;
    } catch (err) {
      setShareFeedback(
        err instanceof Error ? err.message : 'No se pudo guardar en este dispositivo.'
      );
      return null;
    } finally {
      setSavingLocal(false);
    }
  }, [
    activeLocalSession,
    geoContext,
    getOrBuildCurrentAudioBlob,
    playbackDurationSec,
    sessionSpecies,
    sessionTitleDraft,
  ]);

  const shareLocalAudioFromDevice = useCallback(
    async (params: {
      audioBlob: Blob;
      title: string;
      locality: string;
      durationSec: number;
      species: Array<{
        commonName: string;
        scientificName: string;
        moments: SoundSessionMoment[];
      }>;
      focusSpecies?: MerlinModalSpeciesInput;
      focusMoment?: SoundSessionMoment;
    }) => {
      const baseLabel = params.focusSpecies
        ? `${params.focusSpecies.commonName}-${params.title}`
        : params.title;
      const filename = buildLocalAudioFilename(baseLabel, params.audioBlob);
      const audioFile = new File([params.audioBlob], filename, {
        type: params.audioBlob.type || 'audio/mpeg',
      });

      const speciesSummaryLines = params.species
        .slice(0, 8)
        .map(
          (sp) =>
            `• ${sp.commonName}: ${sp.moments.map((m) => m.timeLabel).join(', ')}`
        )
        .join('\n');

      const shareTitle = params.focusSpecies
        ? `${params.focusSpecies.commonName} · ${params.title}`
        : params.title;

      const shareText = params.focusSpecies
        ? params.focusMoment
          ? `🎙️ ${params.focusSpecies.commonName} (${params.focusSpecies.scientificName}) cantando en ${params.focusMoment.timeLabel} — ${params.title} (${params.locality})`
          : `🎙️ ${params.focusSpecies.commonName} (${params.focusSpecies.moments
              .map((m) => m.timeLabel)
              .join(', ')}) — ${params.title} (${params.locality})`
        : `🎙️ ${params.title} (${formatClock(params.durationSec)} · ${params.locality})${
            speciesSummaryLines ? `\n${speciesSummaryLines}` : ''
          }`;

      const navWithShare = navigator as Navigator & {
        canShare?: (data: ShareData) => boolean;
      };

      if (typeof navigator.share === 'function') {
        try {
          if (navWithShare.canShare?.({ files: [audioFile] })) {
            await navigator.share({
              title: shareTitle,
              text: shareText,
              files: [audioFile],
            });
            setShareFeedback('Audio compartido directamente desde tu dispositivo.');
            return;
          }

          triggerLocalBlobDownload(params.audioBlob, filename);
          await navigator.share({
            title: shareTitle,
            text: shareText,
          });
          setShareFeedback('Audio descargado en tu dispositivo y detalle compartido.');
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }

      triggerLocalBlobDownload(params.audioBlob, filename);
      try {
        await navigator.clipboard.writeText(shareText);
        setShareFeedback('Audio descargado en tu dispositivo y marcas copiadas al portapapeles.');
      } catch {
        setShareFeedback('Audio descargado en tu dispositivo.');
      }
    },
    []
  );

  const handleShareSessionOrMoment = useCallback(
    async (focusSpecies?: MerlinModalSpeciesInput, focusMoment?: SoundSessionMoment) => {
      const audioBlob = getOrBuildCurrentAudioBlob();
      if (!audioBlob) return;

      const title =
        activeLocalSession?.title ||
        sessionTitleDraft.trim() ||
        `${geoContext.nearestLocality} · ${new Date().toLocaleDateString('es-CL', {
          day: '2-digit',
          month: 'short',
        })}`;
      const locality = activeLocalSession?.locality || geoContext.nearestLocality;
      const durationSec = Math.max(
        1,
        Math.round(activeLocalSession?.durationSec || playbackDurationSec || elapsedSec)
      );

      await shareLocalAudioFromDevice({
        audioBlob,
        title,
        locality,
        durationSec,
        species: sessionSpecies,
        focusSpecies,
        focusMoment,
      });
    },
    [
      activeLocalSession,
      elapsedSec,
      geoContext.nearestLocality,
      getOrBuildCurrentAudioBlob,
      playbackDurationSec,
      sessionSpecies,
      sessionTitleDraft,
      shareLocalAudioFromDevice,
    ]
  );

  const handleSaveSpeciesToMap = useCallback(
    async (det: SessionSpeciesDetection) => {
      if (savedToMapKeys.has(det.key)) return;

      const newSighting: UserSighting = {
        id: `bio-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        speciesId: det.anidaSpecies?.id ?? det.scientificName,
        commonName: det.commonName,
        scientificName: det.scientificName,
        plateNumber: det.anidaSpecies?.plateNumber ?? '00',
        locality: geoContext.nearestLocality,
        lat: geoContext.lat,
        lng: geoContext.lon,
        observedAt: new Date().toISOString(),
        notes: `Registro bioacústico BirdNET (${det.bestConfidence}% conf.) · ${
          det.moments.length
        } ${det.moments.length === 1 ? 'canto' : 'cantos'}`,
        source: coords ? 'gps' : 'manual',
        synced: false,
      };

      try {
        const res = await fetch('/api/sightings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newSighting),
        });
        if (res.ok) {
          newSighting.synced = true;
        }
      } catch {
        // Offline fallback keeps local sighting
      }

      onAddSighting?.(newSighting);
      setSavedToMapKeys((prev) => new Set(prev).add(det.key));
      setShareFeedback(
        `¡Avistamiento de ${det.commonName} guardado en el mapa (${geoContext.nearestLocality})!`
      );
    },
    [
      coords,
      geoContext.lat,
      geoContext.lon,
      geoContext.nearestLocality,
      onAddSighting,
      savedToMapKeys,
    ]
  );

  const handleDeleteLocalSession = async (id: string) => {
    try {
      await deleteLocalSoundSession(id);
      setSavedSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeLocalSession?.id === id) {
        revokeLocalAudioUrl();
        currentAudioBlobRef.current = null;
        setActiveLocalSession(null);
        setPlaybackSrc(null);
        setSessionSpecies([]);
      }
    } catch {
      // Ignore storage edge cases
    }
  };

  const handleCompareOfficialCall = useCallback(
    (sp: SpeciesCardData) => {
      if (officialPlayingId === sp.id) {
        birdCallPlayer.stop();
        setOfficialPlayingId(null);
        setOfficialProgress(0);
        setOfficialDuration(undefined);
        return;
      }

      setOfficialPlayingId(sp.id);
      setOfficialProgress(0);
      setOfficialDuration(sp.acoustic.durationSec);
      birdCallPlayer.play(
        sp.acoustic.synthPreset,
        sp.acoustic.durationSec,
        (progress, dur) => {
          setOfficialProgress(progress);
          if (dur) setOfficialDuration(dur);
        },
        () => {
          setOfficialPlayingId((curr) => (curr === sp.id ? null : curr));
          setOfficialProgress(0);
          setOfficialDuration(undefined);
        },
        sp.acoustic.audioUrl
      );
    },
    [officialPlayingId]
  );

  const handleSeekOfficialAudio = useCallback(
    (sp: SpeciesCardData, ratio: number) => {
      if (officialPlayingId === sp.id) {
        birdCallPlayer.seek(ratio);
        return;
      }
      handleCompareOfficialCall(sp);
      window.setTimeout(() => birdCallPlayer.seek(ratio), 120);
    },
    [officialPlayingId, handleCompareOfficialCall]
  );

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const { dataUrl, base64, mimeType } = await resizeImageToJpegBase64(file);
      setPhotoState({
        previewUrl: dataUrl,
        loading: true,
        error: null,
        matches: [],
      });

      const res = await fetch('/api/identify-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        detectedSubject?: string;
        summary?: string;
        matches?: PhotoMatchResult[];
      };

      if (!res.ok || !data.ok) {
        setPhotoState({
          previewUrl: dataUrl,
          loading: false,
          error: data.message || 'No se pudo identificar la foto.',
          matches: [],
        });
        return;
      }

      setPhotoState({
        previewUrl: dataUrl,
        loading: false,
        error: null,
        detectedSubject: data.detectedSubject,
        summary: data.summary,
        matches: data.matches ?? [],
      });
    } catch (err) {
      setPhotoState({
        previewUrl: '',
        loading: false,
        error: err instanceof Error ? err.message : 'Error procesando la foto.',
        matches: [],
      });
    }
  };

  const activeMerlinEntry = useMemo(
    () => sessionSpecies.find((sp) => sp.key === merlinModalKey) ?? null,
    [sessionSpecies, merlinModalKey]
  );

  const recordedDurationSec = recordedSamples / Math.max(1, sampleRateRef.current);
  const canSaveOrDownload = !listening && (recordedDurationSec >= 0.4 || Boolean(activeLocalSession) || Boolean(playbackSrc));

  // Flatten all moments across species for timeline ticks
  const allTimelineMoments = useMemo(
    () =>
      sessionSpecies.flatMap((sp) =>
        sp.moments.map((m) => ({
          ...m,
          speciesKey: sp.key,
          commonName: sp.commonName,
          colorHex: sp.colorHex,
        }))
      ),
    [sessionSpecies]
  );

  return (
    <section className="mx-auto max-w-4xl space-y-4 pb-8" aria-labelledby="escuchar-heading">
      {/* Unified Audio element for local recording playback on device */}
      <audio
        ref={playbackAudioRef}
        src={playbackSrc ?? undefined}
        preload="metadata"
        playsInline
        onPlay={() => setIsPlaybackPlaying(true)}
        onPause={() => {
          setIsPlaybackPlaying(false);
          setActivePlayingMomentId(null);
        }}
        onEnded={() => {
          setIsPlaybackPlaying(false);
          setActivePlayingMomentId(null);
        }}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setPlaybackDurationSec(dur);
          }
        }}
        onTimeUpdate={(e) => {
          setPlaybackCurrentSec(e.currentTarget.currentTime);
        }}
        className="hidden"
      />

      {/* Top Switch: Field Recorder vs Saved Online Sessions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-1">
          <button
            type="button"
            onClick={() => setSubView('field')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === 'field'
                ? 'bg-[#1b362d] text-[#fffdf9]'
                : 'text-[#1b362d]/70 hover:text-[#1b362d]'
            }`}
          >
            Grabación en vivo
          </button>
          <button
            type="button"
            onClick={() => {
              setSubView('library');
              void refreshSavedLibrary();
            }}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              subView === 'library'
                ? 'bg-[#1b362d] text-[#fffdf9]'
                : 'text-[#1b362d]/70 hover:text-[#1b362d]'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">Guardadas ({savedSessions.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {engineStatus === 'not_cached' || engineStatus === 'error' ? (
            <button
              type="button"
              onClick={() => void ensureBirdNetReady()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-3 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24463b] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
              <span>Descargar BirdNET (44 MB)</span>
            </button>
          ) : engineStatus === 'loading' ? (
            <div className="flex items-center gap-2 rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#1b362d]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8c5a3c]" aria-hidden="true" />
              <span>{engineProgressPct}%</span>
            </div>
          ) : engineStatus === 'ready' ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b362d]">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#1b362d]" aria-hidden="true" />
              <span>BirdNET offline</span>
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => setShowSettings((prev) => !prev)}
            aria-expanded={showSettings}
            aria-label="Ajustes de campo"
            className={`inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border px-2.5 text-xs font-medium transition-colors ${
              showSettings
                ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                : 'border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] hover:border-[#c8a642]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {subView === 'library' ? (
        /* Local Device Saved Sound Sessions Library */
        <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-serif-editorial text-2xl font-bold text-[#1b362d]">
              Grabaciones en este dispositivo
            </h2>
            {loadingLibrary && (
              <Loader2 className="h-4 w-4 animate-spin text-[#8c5a3c]" aria-hidden="true" />
            )}
          </div>

          {savedSessions.length > 0 ? (
            <div className="mt-4 divide-y divide-[#e2dac8]/80">
              {savedSessions.map((sess) => {
                const topNames = sess.species
                  .slice(0, 3)
                  .map((s) => s.commonName)
                  .join(' · ');
                return (
                  <div
                    key={sess.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => loadLocalSessionIntoWorkbench(sess)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#1b362d]/65">
                        <span className="font-semibold text-[#8c5a3c]">{sess.locality}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatClock(sess.durationSec)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatSessionDate(sess.recordedAt)}</span>
                      </div>
                      <h3 className="mt-0.5 truncate font-serif-editorial text-xl font-bold text-[#1b362d] hover:text-[#8c5a3c]">
                        {sess.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-[#1b362d]/75">
                        {sess.species.length > 0
                          ? `${sess.species.length} especies: ${topNames}`
                          : 'Audio guardado sin aves marcadas'}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadLocalSessionIntoWorkbench(sess)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-3.5 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24463b]"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Abrir</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          triggerLocalBlobDownload(
                            sess.audioBlob,
                            buildLocalAudioFilename(sess.title, sess.audioBlob)
                          );
                          setShareFeedback('Audio descargado en tu dispositivo.');
                        }}
                        aria-label={`Descargar audio ${sess.title}`}
                        title={`Descargar audio ${sess.title}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] hover:border-[#c8a642]"
                      >
                        <Download className="h-4 w-4 text-[#8c5a3c]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          loadLocalSessionIntoWorkbench(sess);
                          void shareLocalAudioFromDevice({
                            audioBlob: sess.audioBlob,
                            title: sess.title,
                            locality: sess.locality,
                            durationSec: sess.durationSec,
                            species: sess.species,
                          });
                        }}
                        aria-label={`Compartir ${sess.title}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d] hover:border-[#c8a642]"
                      >
                        <Share2 className="h-4 w-4 text-[#8c5a3c]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteLocalSession(sess.id)}
                        aria-label={`Borrar ${sess.title}`}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#e2dac8] bg-[#fffdf9] text-[#1b362d]/65 hover:border-[#8c5a3c] hover:text-[#8c5a3c]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[#1b362d]/60">
              Aún no hay grabaciones guardadas en este dispositivo. Graba un canto y toca “Guardar en dispositivo”.
            </div>
          )}
        </div>
      ) : (
        /* Main Merlin-Style Field Workbench */
        <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-3.5 sm:p-5">
          {/* Top Compact Mode + Active Session Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <h2 id="escuchar-heading" className="sr-only">
                Identificador de cantos en terreno
              </h2>
              <button
                type="button"
                role="switch"
                aria-checked={territorialFilter}
                onClick={() => setTerritorialFilter((prev) => !prev)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  territorialFilter
                    ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                    : 'border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d] hover:border-[#c8a642]'
                }`}
                title={
                  territorialFilter
                    ? `Filtro local activo (${geoContext.nearestLocality}). Toca para quitar el límite geográfico.`
                    : 'Sin límite geográfico. Toca si deseas filtrar por tu sector más cercano.'
                }
              >
                {territorialFilter ? (
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#c8a642]" aria-hidden="true" />
                ) : (
                  <Globe className="h-3.5 w-3.5 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
                )}
                <span>
                  {activeLocalSession
                    ? activeLocalSession.locality
                    : territorialFilter
                      ? `Aves de Chile (${geoContext.nearestLocality})`
                      : 'Sin límite geográfico'}
                </span>
              </button>

              <span className="truncate text-xs text-[#1b362d]/65">
                {activeLocalSession
                  ? activeLocalSession.title
                  : territorialFilter
                    ? `Sem. ${geoContext.week}${
                        expectedLocalCount !== null ? ` · ${expectedLocalCount} aves en Chile` : ''
                      }`
                    : 'Modo abierto (incluye aves de todo el mundo)'}
              </span>
            </div>

            {activeLocalSession && (
              <span className="text-[11px] font-semibold text-[#1b362d]">
                En tu dispositivo
              </span>
            )}
          </div>

          {engineStatus === 'loading' && (
            <div className="mt-2.5 space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e2dac8]">
                <div
                  className="h-full rounded-full bg-[#1b362d] transition-[width] duration-200"
                  style={{ width: `${Math.max(4, engineProgressPct)}%` }}
                />
              </div>
              <p className="text-[11px] text-[#1b362d]/65">{engineStage}</p>
            </div>
          )}

          {engineError && (
            <p className="mt-2 text-xs font-medium text-[#8c5a3c]">{engineError}</p>
          )}

          {/* Collapsible Settings Drawer */}
          {showSettings && (
            <div className="mt-3 space-y-3 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/75 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#1b362d]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Filtro de zona:</span>
                  <button
                    type="button"
                    onClick={() => setTerritorialFilter((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      territorialFilter
                        ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                        : 'border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] hover:border-[#c8a642]'
                    }`}
                  >
                    {territorialFilter ? (
                      <>
                        <MapPin className="h-3 w-3 text-[#c8a642]" aria-hidden="true" />
                        <span>Solo aves de Chile ({geoContext.nearestLocality})</span>
                      </>
                    ) : (
                      <>
                        <Globe className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                        <span>Sin límite geográfico (abierto)</span>
                      </>
                    )}
                  </button>
                </div>
                {engineStatus === 'ready' && !listening && (
                  <button
                    type="button"
                    onClick={handleClearModelCache}
                    className="inline-flex items-center gap-1 font-medium text-[#8c5a3c] hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Borrar caché BirdNET</span>
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3 sm:items-center">
                <div className="flex items-center gap-2">
                  <label htmlFor="mic-gain-slider" className="text-xs font-medium text-[#1b362d]">
                    Mic: <strong className="tabular-nums">{micGain.toFixed(1)}×</strong>
                  </label>
                  <input
                    id="mic-gain-slider"
                    type="range"
                    min={0.5}
                    max={3.0}
                    step={0.1}
                    value={micGain}
                    onChange={(e) => setMicGain(Number(e.target.value))}
                    className="h-1.5 flex-1 cursor-pointer accent-[#8c5a3c]"
                  />
                  <div className="h-2 w-12 overflow-hidden rounded-full bg-[#e2dac8]">
                    <div
                      className="h-full rounded-full bg-[#1b362d]"
                      style={{ width: `${liveLevelPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#1b362d]/80">Sensibilidad:</span>
                  <div className="inline-flex rounded-lg bg-[#fffdf9] p-0.5">
                    {[
                      { label: '0.8×', val: 0.8 },
                      { label: '1.0×', val: 1.0 },
                      { label: '1.25×', val: 1.25 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setSensitivity(opt.val)}
                        className={`rounded-md px-2 py-1 text-xs font-semibold tabular-nums ${
                          sensitivity === opt.val
                            ? 'bg-[#1b362d] text-[#fffdf9]'
                            : 'text-[#1b362d]/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 sm:justify-end">
                  <span className="text-xs font-medium text-[#1b362d]/80">Umbral:</span>
                  <div className="inline-flex rounded-lg bg-[#fffdf9] p-0.5">
                    {[
                      { label: '25%', val: 0.25 },
                      { label: '45%', val: 0.45 },
                      { label: '65%', val: 0.65 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setMinConfidence(opt.val)}
                        className={`rounded-md px-2 py-1 text-xs font-semibold tabular-nums ${
                          minConfidence === opt.val
                            ? 'bg-[#1b362d] text-[#fffdf9]'
                            : 'text-[#1b362d]/70'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {topExpectedLocal.length > 0 && (
                <div className="border-t border-[#e2dac8] pt-2.5">
                  <p className="text-[11px] font-semibold text-[#1b362d]/75">
                    Frecuentes en esta semana ({geoContext.nearestLocality}{expectedLocalCount !== null ? ` · ${expectedLocalCount} especies` : ''}):
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#1b362d]/75">
                    {topExpectedLocal.slice(0, 8).map((item) => {
                      const key = item.scientificName.toLowerCase();
                      const anida = resolveAnidaSpeciesFromBirdNet(
                        item.scientificName,
                        speciesList
                      );
                      return (
                        <ExpectedBirdTag
                          key={item.classIndex}
                          scientificName={item.scientificName}
                          anidaSpecies={anida}
                          fallbackName={CHILEAN_BIRDNET_COMMON_NAMES[key] || item.commonNameEn}
                          occurrenceProb={item.occurrenceProb}
                        />
                      );
                    })}
                  </div>
                  {!territorialFilter && (
                    <p className="mt-1 text-[10px] text-[#1b362d]/60">
                      (Modo actual sin límite: el detector identificará cualquier especie aunque no esté en esta lista).
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* HD Spectrogram Focal Viewport */}
          <div className="relative mt-3 overflow-hidden rounded-xl border border-[#1b362d]/25 bg-[#141c18]">
            <canvas
              ref={canvasRef}
              width={960}
              height={220}
              className="h-[160px] w-full sm:h-[200px]"
              aria-label="Espectrograma en vivo"
            />

            <div className="pointer-events-none absolute top-2 bottom-2 left-2 flex flex-col justify-between text-[10px] font-medium tabular-nums text-[#fffdf9]/55">
              <span>8k</span>
              <span>4k</span>
              <span>0.3k</span>
            </div>

            {(listening || elapsedSec > 0 || fileAnalyzing) && (
              <div className="pointer-events-none absolute top-2 right-2.5 rounded-md bg-[#141c18]/80 px-2 py-0.5 text-xs font-semibold tabular-nums text-[#fffdf9]">
                {fileAnalyzing
                  ? `${fileAnalyzing.currentWindow}/${fileAnalyzing.totalWindows}`
                  : paused
                    ? `Pausa · ${formatClock(elapsedSec)}`
                    : formatClock(elapsedSec)}
              </div>
            )}
          </div>

          {/* Interactive Timeline Scrubber with Singing Moments + Save Online & Share Bar */}
          {playbackSrc && !listening && (
            <div className="mt-3 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/80 p-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleToggleSessionPlayback}
                  aria-label={isPlaybackPlaying ? 'Pausar grabación' : 'Reproducir grabación'}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1b362d] text-[#fffdf9] hover:bg-[#24463b]"
                >
                  {isPlaybackPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                </button>

                {/* Scrubber Track with Colored Bird Singing Markers */}
                <div className="flex-1 space-y-1">
                  <div
                    role="slider"
                    aria-label="Línea de tiempo de la grabación con marcas de aves"
                    aria-valuemin={0}
                    aria-valuemax={Math.round(playbackDurationSec)}
                    aria-valuenow={Math.round(playbackCurrentSec)}
                    tabIndex={0}
                    onClick={handleScrubTimeline}
                    className="relative h-5 cursor-pointer rounded-lg bg-[#e2dac8]/90"
                  >
                    <div
                      className="h-full rounded-lg bg-[#1b362d]/20 transition-[width] duration-75"
                      style={{
                        width: `${
                          playbackDurationSec > 0
                            ? Math.min(100, (playbackCurrentSec / playbackDurationSec) * 100)
                            : 0
                        }%`,
                      }}
                    />

                    {/* Moment pins */}
                    {playbackDurationSec > 0 &&
                      allTimelineMoments.map((m) => {
                        const leftPct = Math.max(
                          1,
                          Math.min(99, (m.timestampSec / playbackDurationSec) * 100)
                        );
                        return (
                          <span
                            key={m.id}
                            title={`${m.commonName} (${m.timeLabel})`}
                            className="pointer-events-none absolute top-0.5 bottom-0.5 w-1 -translate-x-1/2 rounded-full"
                            style={{ left: `${leftPct}%`, backgroundColor: m.colorHex }}
                          />
                        );
                      })}

                    {/* Playhead */}
                    {playbackDurationSec > 0 && (
                      <span
                        className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-[#1b362d]"
                        style={{
                          left: `${Math.min(
                            100,
                            (playbackCurrentSec / playbackDurationSec) * 100
                          )}%`,
                        }}
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px] tabular-nums text-[#1b362d]/70">
                    <span>{formatClock(playbackCurrentSec)}</span>
                    <span>{allTimelineMoments.length} marcas de canto</span>
                    <span>{formatClock(playbackDurationSec)}</span>
                  </div>
                </div>
              </div>

              {/* Local Device Save, Download & Direct Share Row */}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e2dac8] pt-2.5">
                {!activeLocalSession && (
                  <input
                    type="text"
                    value={sessionTitleDraft}
                    onChange={(e) => setSessionTitleDraft(e.target.value)}
                    placeholder={`Título (ej: Mañana en ${geoContext.nearestLocality})`}
                    className="min-h-[38px] min-w-[160px] flex-1 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-1.5 text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
                  />
                )}

                {!activeLocalSession ? (
                  <button
                    type="button"
                    disabled={savingLocal}
                    onClick={() => void saveCurrentSessionLocally()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-3.5 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24463b] disabled:opacity-50 whitespace-nowrap"
                  >
                    {savingLocal ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                    )}
                    <span>{savingLocal ? 'Guardando...' : 'Guardar en dispositivo'}</span>
                  </button>
                ) : (
                  <span className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1b362d]/20 bg-[#fffdf9] px-3 py-1.5 text-xs font-semibold text-[#1b362d]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2f6d52]" aria-hidden="true" />
                    <span>Guardada en tu dispositivo</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleDownloadAudio}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-1.5 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642] whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                  <span>Descargar audio</span>
                </button>

                <button
                  type="button"
                  disabled={savingLocal}
                  onClick={() => void handleShareSessionOrMoment()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#8c5a3c] px-3.5 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#774b31] disabled:opacity-50 whitespace-nowrap"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Compartir audio</span>
                </button>
              </div>
            </div>
          )}

          {shareFeedback && (
            <p className="mt-2.5 rounded-xl border border-[#1b362d]/20 bg-[#1b362d]/8 px-3 py-2 text-xs font-medium text-[#1b362d]">
              {shareFeedback}
            </p>
          )}

          {(Boolean(playbackSrc) || Boolean(activeLocalSession)) && (
            <div className="mt-3 rounded-xl border border-[#c8a642]/50 bg-[#fffdf9] p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1b362d]">
                <Globe className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                <span>Compartir sesión en el mapa territorial</span>
              </div>
              <p className="text-[11px] text-[#1b362d]/70">
                Pega un enlace externo <code className="font-mono">https://</code> donde hayas alojado tu grabación (ej. Google Drive, SoundCloud, Internet Archive o Dropbox). 0 bytes consumidos en R2.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="url"
                  value={externalAudioUrlInput}
                  onChange={(e) => setExternalAudioUrlInput(e.target.value)}
                  placeholder="https://soundcloud.com/... o enlace .mp3 directo"
                  className="min-h-[38px] flex-1 rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={sharingOnline}
                  onClick={() => void handlePublishOnlineSession()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-4 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-50 whitespace-nowrap"
                >
                  {sharingOnline ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5 text-[#c8a642]" />}
                  <span>{sharingOnline ? 'Publicando...' : 'Publicar en Mapa'}</span>
                </button>
              </div>
              {shareOnlineError && (
                <p className="text-xs font-semibold text-[#9f2d2d]">{shareOnlineError}</p>
              )}
              {onlineSharedId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2d574a]/30 bg-[#eef5f0] p-2 text-xs text-[#1b362d]">
                  <span className="font-semibold">¡Sesión publicada exitosamente en el mapa territorial!</span>
                  {onOpenTerritorioSession && (
                    <button
                      type="button"
                      onClick={() => onOpenTerritorioSession(onlineSharedId)}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#1b362d] px-3 py-1 font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                    >
                      <span>Ver en el mapa territorial</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {micError && (
            <p role="status" className="mt-2.5 text-center text-xs font-medium text-[#8c5a3c]">
              {micError}
            </p>
          )}

          {/* Species Feed with False-Positive Cleanup Controls */}
          <div className="mt-4">
            {(sessionSpecies.length > 0 || dismissedCount > 0) && (
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#e2dac8]/70 pb-2 text-xs">
                <span className="font-semibold text-[#1b362d]/75 tabular-nums">
                  {sessionSpecies.length}{' '}
                  {sessionSpecies.length === 1 ? 'ave detectada' : 'aves detectadas'}
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {sessionSpecies.some((sp) => sp.bestConfidence < 65) && (
                    <button
                      type="button"
                      onClick={handleDismissBelow65}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#8c5a3c]/40 bg-[#f7f4eb] px-2.5 py-1 text-[11px] font-semibold text-[#8c5a3c] hover:border-[#8c5a3c]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>Descartar &lt; 65%</span>
                    </button>
                  )}
                  {dismissedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleRestoreDismissed}
                      className="text-[11px] font-medium text-[#1b362d]/65 hover:underline"
                    >
                      Permitir descartadas ({dismissedCount})
                    </button>
                  )}
                </div>
              </div>
            )}

            {sessionSpecies.length > 0 ? (
              <div className="divide-y divide-[#e2dac8]/80">
                {sessionSpecies.map((det) => {
                  const sp = det.anidaSpecies;
                  const isAnidaUnlocked = sp ? unlockedIds.has(sp.id) : false;
                  const isTempPreviewExhausted = sp
                    ? Boolean(exhaustedTempPreviewIds?.has(sp.id))
                    : false;
                  return (
                    <DetectedBirdRow
                      key={det.key}
                      det={det}
                      listening={listening}
                      paused={paused}
                      nowMs={nowMs}
                      isPlaybackPlaying={isPlaybackPlaying}
                      playbackCurrentSec={playbackCurrentSec}
                      playbackSrc={playbackSrc}
                      activePlayingMomentId={activePlayingMomentId}
                      canSaveOrDownload={canSaveOrDownload}
                      isAnidaUnlocked={isAnidaUnlocked}
                      isTempPreviewExhausted={isTempPreviewExhausted}
                      onOpenMerlin={(k) => setMerlinModalKey(k)}
                      onPlayMomentAt={handlePlayMomentAt}
                      onOpenPostcard={(resolvedDet) => setPostcardSpecies(resolvedDet)}
                      onShareSpecies={(resolvedDet, moment) =>
                        void handleShareSessionOrMoment(resolvedDet, moment)
                      }
                      onOpenAnidaCard={(anidaSp) => {
                        if (unlockedIds.has(anidaSp.id)) {
                          onZoomSpecies(anidaSp);
                        } else {
                          onOpenTempAnidaPreview?.(anidaSp);
                        }
                      }}
                      onSaveToMap={(resolvedDet) => void handleSaveSpeciesToMap(resolvedDet)}
                      isSavedToMap={savedToMapKeys.has(det.key)}
                      onDismiss={handleDismissSpecies}
                    />
                  );
                })}
              </div>
            ) : (
              <div className="py-5 text-center text-xs text-[#1b362d]/60">
                {listening
                  ? elapsedSec < 3
                    ? 'Escuchando primeros 3 segundos...'
                    : 'Esperando canto de aves de Chile...'
                  : fileAnalyzing
                    ? `Analizando ${fileAnalyzing.filename}...`
                    : 'Toca el micrófono para identificar aves de Chile y marcar sus momentos de canto.'}
              </div>
            )}
          </div>

          {/* Thumb-First Bottom Action Dock */}
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#e2dac8]/80 pt-4">
            <div className="flex flex-1 items-center gap-1.5">
              {listening ? (
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs font-semibold text-[#1b362d] whitespace-nowrap"
                >
                  {paused ? (
                    <>
                      <Play className="h-4 w-4 text-[#1b362d]" aria-hidden="true" />
                      <span>Seguir</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
                      <span>Pausa</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => audioFileInputRef.current?.click()}
                  disabled={Boolean(fileAnalyzing)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50 whitespace-nowrap"
                >
                  <FileAudio className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
                  <span>Audio</span>
                </button>
              )}

              <input
                ref={audioFileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleAnalyzeAudioFile}
                className="hidden"
                aria-label="Analizar archivo de audio"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleToggleListening()}
              disabled={engineStatus === 'loading' || Boolean(fileAnalyzing)}
              aria-pressed={listening}
              aria-label={listening ? 'Detener escucha' : 'Iniciar escucha'}
              className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-4 border-[#fffdf9] shadow-lg transition-transform duration-150 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c8a642] disabled:opacity-50 ${
                listening
                  ? 'bg-[#8c5a3c] text-[#fffdf9]'
                  : 'bg-[#1b362d] text-[#c8a642] hover:bg-[#24463b]'
              }`}
            >
              {engineStatus === 'loading' ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : listening ? (
                <Square className="h-6 w-6 fill-current" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </button>

            <div className="flex flex-1 items-center justify-end gap-1.5">
              {canSaveOrDownload && (
                <button
                  type="button"
                  onClick={handleDownloadAudio}
                  title="Descargar audio MP3"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-3 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642] whitespace-nowrap"
                >
                  <Download className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
                  <span>MP3</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642] whitespace-nowrap"
              >
                <Camera className="h-4 w-4 text-[#1b362d]" aria-hidden="true" />
                <span>Foto</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoSelected}
                className="hidden"
                aria-label="Identificar por foto"
              />
            </div>
          </div>
        </div>
      )}

      {/* Photo Identification Results Panel */}
      {photoState && (
        <div className="rounded-2xl border border-[#c8a642]/50 bg-[#fffdf9] p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
              <h3 className="font-serif-editorial text-xl font-semibold text-[#1b362d]">
                Identificación por foto
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setPhotoState(null)}
              aria-label="Cerrar resultados de fotografía"
              className="rounded-lg p-1.5 text-[#1b362d]/60 hover:bg-[#f7f4eb] hover:text-[#1b362d]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            {photoState.previewUrl && (
              <img
                src={photoState.previewUrl}
                alt="Fotografía capturada"
                className="h-32 w-full shrink-0 rounded-xl border border-[#e2dac8] object-cover sm:w-40"
              />
            )}

            <div className="flex-1 text-xs">
              {photoState.loading ? (
                <div className="flex items-center gap-2 py-3 font-medium text-[#1b362d]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#8c5a3c]" aria-hidden="true" />
                  <span>Identificando especie...</span>
                </div>
              ) : photoState.error ? (
                <p className="font-medium text-[#8c5a3c]">{photoState.error}</p>
              ) : (
                <>
                  {photoState.detectedSubject && (
                    <p className="font-semibold text-[#8c5a3c]">{photoState.detectedSubject}</p>
                  )}
                  <p className="mt-1 leading-relaxed text-[#1b362d]/85">{photoState.summary}</p>
                </>
              )}
            </div>
          </div>

          {!photoState.loading && photoState.matches.length > 0 && (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {photoState.matches.map((match) => {
                const isOfficialPlaying = officialPlayingId === match.species.id;
                return (
                  <div
                    key={match.species.id}
                    className="flex flex-col justify-between rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/70 p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#8c5a3c]">
                          Lám. {match.species.plateNumber}
                        </span>
                        <span className="font-semibold tabular-nums text-[#1b362d]">
                          {match.confidence}%
                        </span>
                      </div>
                      <h4 className="mt-1 font-serif-editorial text-lg font-bold text-[#1b362d]">
                        {match.species.commonName}
                      </h4>
                    </div>

                    <div className="mt-2.5 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCompareOfficialCall(match.species)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#8c5a3c] px-2 text-xs font-semibold text-[#fffdf9]"
                      >
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isOfficialPlaying ? 'Pausa' : 'Canto'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setModalSpecies(match.species)}
                        className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2 text-xs font-semibold text-[#1b362d]"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Ficha</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Subtle BirdNET Attribution */}
      <p className="text-center text-[11px] text-[#1b362d]/45">
        BirdNET V2.4 (Cornell Lab of Ornithology &amp; TU Chemnitz · CC BY-NC-SA 4.0)
      </p>

      {/* Species Profile Modal (Wildlife Photo + Field ID Traits + Audio Moments + 3-Min ANIDA Card) */}
      {activeMerlinEntry && (
        <MerlinSpeciesModal
          entry={activeMerlinEntry}
          playingMomentId={activePlayingMomentId}
          savingForShare={savingLocal}
          shareFeedback={shareFeedback}
          isAnidaUnlocked={
            activeMerlinEntry.anidaSpecies
              ? unlockedIds.has(activeMerlinEntry.anidaSpecies.id)
              : false
          }
          isTempPreviewExhausted={
            activeMerlinEntry.anidaSpecies
              ? Boolean(exhaustedTempPreviewIds?.has(activeMerlinEntry.anidaSpecies.id))
              : false
          }
          tempRemainingSec={
            activeMerlinEntry.anidaSpecies &&
            activeTempPreviewSpeciesId === activeMerlinEntry.anidaSpecies.id
              ? activeTempPreviewRemainingSec ?? null
              : null
          }
          onClose={() => setMerlinModalKey(null)}
          onPlayMoment={handlePlayMomentAt}
          onShareSpeciesMoments={(entry, moment) =>
            void handleShareSessionOrMoment(entry, moment)
          }
          onOpenPostcard={(entry) => {
            setMerlinModalKey(null);
            const found = sessionSpecies.find((s) => s.key === entry.key);
            if (found) setPostcardSpecies(found);
          }}
          onOpenAnidaCard={(anidaSp) => {
            setMerlinModalKey(null);
            if (unlockedIds.has(anidaSp.id)) {
              onZoomSpecies(anidaSp);
            } else {
              onOpenTempAnidaPreview?.(anidaSp);
            }
          }}
        />
      )}

      {/* Viral Field Postcard + Environment Photo Modal (100% client-side, no cloud audio upload) */}
      {postcardSpecies && (
        <FieldPostcardModal
          species={postcardSpecies.anidaSpecies}
          commonName={postcardSpecies.commonName}
          scientificName={postcardSpecies.scientificName}
          plateNumber={postcardSpecies.anidaSpecies?.plateNumber}
          isUnlocked={
            postcardSpecies.anidaSpecies
              ? unlockedIds.has(postcardSpecies.anidaSpecies.id)
              : true
          }
          initialLocality={geoContext.nearestLocality}
          observedAt={new Date().toISOString()}
          coordsLabel={`${Math.abs(geoContext.lat).toFixed(4)}°S · ${Math.abs(geoContext.lon).toFixed(4)}°O`}
          detectionSource="bioacoustic"
          confidencePct={postcardSpecies.bestConfidence}
          onClose={() => setPostcardSpecies(null)}
        />
      )}

      {/* Non-Interrupting 3D Collectible Card Modal */}
      {modalSpecies && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14251f]/80 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Ficha 3D de ${modalSpecies.commonName}`}
        >
          <div className="relative w-full max-w-[390px]">
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[#fffdf9]/20 bg-[#1b362d] px-3.5 py-2 text-xs text-[#fffdf9]">
              <span className="truncate font-medium">
                {listening && !paused
                  ? 'Escuchando en segundo plano'
                  : `Lámina ${modalSpecies.plateNumber} · ${modalSpecies.commonName}`}
              </span>
              <button
                type="button"
                onClick={() => setModalSpecies(null)}
                aria-label="Cerrar ficha 3D"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#fffdf9]/10 text-[#fffdf9] hover:bg-[#fffdf9]/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <SpeciesCard
              species={modalSpecies}
              isUnlocked={unlockedIds.has(modalSpecies.id)}
              isPlaying={officialPlayingId === modalSpecies.id}
              playbackProgress={officialPlayingId === modalSpecies.id ? officialProgress : 0}
              playbackDuration={officialPlayingId === modalSpecies.id ? officialDuration : undefined}
              onTogglePlay={handleCompareOfficialCall}
              onSeekAudio={handleSeekOfficialAudio}
              onZoom={onZoomSpecies}
              onRequestUnlock={onRequestUnlock}
              allowBackDossierWhenLocked={true}
              defaultFlipped={!unlockedIds.has(modalSpecies.id)}
            />
          </div>
        </div>
      )}
    </section>
  );
};
