import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LayoutGrid,
  Map as MapIcon,
  Mic,
  Search,
  X,
} from 'lucide-react';
import { AdminModal, type SpeciesLayoutPatch } from './components/AdminModal';
import { AnidaIsotipo, AnidaLogoLockup } from './components/AnidaBrand';
import { EscucharView } from './components/EscucharView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PortadaAlbum } from './components/PortadaAlbum';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SpeciesCard } from './components/SpeciesCard';
import { TerritorioView } from './components/TerritorioView';
import { TokenPieceSpotlight } from './components/TokenPieceSpotlight';
import { UnlockModal } from './components/UnlockModal';
import { ZoomModal } from './components/ZoomModal';
import { INITIAL_SPECIES } from './data/initialSpecies';
import type {
  AlbumApiResponse,
  SpeciesCardData,
  TokenInspectResponse,
  UnlockApiResponse,
  WorkshopContactConfig,
} from './types/species';
import { birdCallPlayer } from './utils/birdCallSynth';
import type { UserSighting } from './utils/fieldExports';

type ActiveTab = 'album' | 'escuchar' | 'territorio';
type AlbumViewMode = 'grid' | 'libro';

const QUICK_FILTERS = [
  'Todas',
  'Desbloqueadas',
  'Aves rapaces',
  'Humedal y costa',
  'Bosque y matorral',
] as const;

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchesCategoryFilter(
  sp: SpeciesCardData,
  filter: string,
  unlockedIds: Set<string>
): boolean {
  if (filter === 'Todas') return true;
  if (filter === 'Desbloqueadas') return unlockedIds.has(sp.id);
  if (filter === 'Aves rapaces') {
    return (
      sp.series === 'Aves' &&
      (sp.engravingVariant === 'raptor' ||
        sp.engravingVariant === 'owl' ||
        ['Accipitriformes', 'Falconiformes', 'Strigiformes'].includes(sp.taxonomy.order))
    );
  }
  if (filter === 'Humedal y costa') {
    return (
      ['waterbird', 'seabird', 'amphibian'].includes(sp.engravingVariant ?? '') ||
      /humedal|laguna|salina|estero|litoral|islotes|nilahue|charcas|vegas|orillas|aguas fr[ií]as|desembocadura|semiacu[aá]tic/i.test(
        `${sp.habitat} ${sp.biome}`
      ) ||
      sp.commonName === 'Nuco' ||
      sp.commonName === 'Lagarto Nítido'
    );
  }
  if (filter === 'Bosque y matorral') {
    return /matorral|bosque|quebrada|espino|espinal|pradera|lomas|sotobosque|follaje|cerros|jardines|huertas/i.test(
      `${sp.habitat} ${sp.biome}`
    );
  }
  return (
    sp.series === filter ||
    sp.localities.some((loc) => loc.toLowerCase().includes(filter.toLowerCase()))
  );
}

const STORAGE_UNLOCKED_KEY = 'anida2_unlocked_species_v1';
const STORAGE_UNLOCKED_IDS_KEY = 'anida2_unlocked_ids_v1';
const STORAGE_ALBUM_CODE_KEY = 'anida2_album_code_v1';
const STORAGE_ALBUM_MODE_KEY = 'anida2_album_view_mode_v1';
const STORAGE_LAYOUT_OVERRIDES_KEY = 'anida2_svg_layout_overrides_v1';
const STORAGE_SIGHTINGS_KEY = 'anida2_user_sightings_v1';
const TOTAL_ARCHIVE_SPECIES_COUNT = 34;

function loadSavedSightings(): UserSighting[] {
  try {
    const raw = localStorage.getItem(STORAGE_SIGHTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as UserSighting[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

function loadUnlockedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_UNLOCKED_IDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as string[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return new Set(parsed);
      }
    }
  } catch {
    // Ignore storage errors
  }
  return new Set(['ANIDA-01']);
}

function clearStaleLocalCatalogCaches(): void {
  try {
    localStorage.removeItem(STORAGE_LAYOUT_OVERRIDES_KEY);
    localStorage.removeItem(STORAGE_UNLOCKED_KEY);
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('album');
  const [albumMode, setAlbumMode] = useState<AlbumViewMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ALBUM_MODE_KEY);
      if (saved === 'libro' || saved === 'grid') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'grid';
  });

  const [speciesList, setSpeciesList] = useState<SpeciesCardData[]>(() => {
    clearStaleLocalCatalogCaches();
    return [...INITIAL_SPECIES].sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber));
  });

  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => loadUnlockedIds());
  const [albumCode, setAlbumCode] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_ALBUM_CODE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [workshopContact, setWorkshopContact] = useState<WorkshopContactConfig>({
    whatsapp: '+56984579886',
    email: 'anida.pichilemu@gmail.com',
    instagram: '',
    sector: 'Sector Pañul',
    lat: -34.478018,
    lng: -71.956629,
  });
  const [newlyUnlockedIds, setNewlyUnlockedIds] = useState<Set<string>>(new Set());
  const [activeFilter, setActiveFilter] = useState<string>('Todas');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Pagination & dynamic 34-species manifest loading
  const [archiveOffset, setArchiveOffset] = useState<number>(0);
  const [hasMoreArchive, setHasMoreArchive] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // Audio playback state across cards
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playbackProgress, setPlaybackProgress] = useState<number>(0);
  const [playbackDuration, setPlaybackDuration] = useState<number | undefined>(undefined);

  // Modals
  const [zoomSpecies, setZoomSpecies] = useState<SpeciesCardData | null>(null);
  const [unlockOpen, setUnlockOpen] = useState<boolean>(false);
  const [unlockInitialMode, setUnlockInitialMode] = useState<'unlock' | 'recover'>('unlock');
  const [unlockTargetSpecies, setUnlockTargetSpecies] = useState<SpeciesCardData | null>(null);
  const [urlToken, setUrlToken] = useState<string>('');
  const [urlPin, setUrlPin] = useState<string>('');
  const [tokenSpotlight, setTokenSpotlight] = useState<TokenInspectResponse | null>(null);
  const [tokenPrefillPin, setTokenPrefillPin] = useState<string>('');
  const [tokenRemainingSec, setTokenRemainingSec] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [sharedSessionId, setSharedSessionId] = useState<string>('');
  const [sharedSpeciesKey, setSharedSpeciesKey] = useState<string>('');
  const [sharedSeekSec, setSharedSeekSec] = useState<number | null>(null);
  const [sharedSightingId, setSharedSightingId] = useState<string>('');
  const [sharedTerritorioSessionId, setSharedTerritorioSessionId] = useState<string>('');

  // Temporary 3-minute preview for ANIDA cards discovered by bioacoustics
  const [tempPreview, setTempPreview] = useState<{
    species: SpeciesCardData;
    remainingSec: number;
  } | null>(null);
  const [exhaustedTempPreviewIds, setExhaustedTempPreviewIds] = useState<Set<string>>(
    () => new Set()
  );
  const tempRemainingMapRef = useRef<Map<string, number>>(new Map());

  // Hidden Admin Modal (only via #admin, ?admin=1, Ctrl+Shift+A, or 3x tap on footer colophon)
  const [adminOpen, setAdminOpen] = useState<boolean>(false);
  const [userSightings, setUserSightings] = useState<UserSighting[]>(() => loadSavedSightings());
  const colophonTapCount = useRef<number>(0);
  const colophonTimer = useRef<number | null>(null);
  const logoHoldTimer = useRef<number | null>(null);
  const handledUrlEspecieRef = useRef<boolean>(false);
  const bootSearchRef = useRef<string>(
    typeof window !== 'undefined'
      ? window.__ANIDA_BOOT_SEARCH__ ?? window.location.search ?? ''
      : ''
  );

  const collectionRef = useRef<HTMLDivElement | null>(null);
  const notebookScrollRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 4500);
  }, []);

  const handleAlbumCodeAssigned = useCallback((nextCode: string) => {
    const cleaned = nextCode.trim().toUpperCase();
    if (!cleaned) return;
    setAlbumCode(cleaned);
    try {
      localStorage.setItem(STORAGE_ALBUM_CODE_KEY, cleaned);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const applyUnlockedSpecies = useCallback(
    (unlockedSpecies: SpeciesCardData[], message: string, nextAlbumCode?: string) => {
      if (nextAlbumCode) {
        handleAlbumCodeAssigned(nextAlbumCode);
      }

      if (unlockedSpecies.length > 0) {
        setSpeciesList((prev) => {
          const merged = new Map<string, SpeciesCardData>();
          prev.forEach((s) => merged.set(s.id, s));
          unlockedSpecies.forEach((s) => merged.set(s.id, s));
          const sorted = Array.from(merged.values()).sort(
            (a, b) => Number(a.plateNumber) - Number(b.plateNumber)
          );
          return sorted;
        });

        setUnlockedIds((prev) => {
          const next = new Set(prev);
          unlockedSpecies.forEach((s) => next.add(s.id));
          try {
            localStorage.setItem(STORAGE_UNLOCKED_IDS_KEY, JSON.stringify(Array.from(next)));
          } catch {
            // Ignore storage errors
          }
          return next;
        });

        setNewlyUnlockedIds((prev) => {
          const next = new Set(prev);
          unlockedSpecies.forEach((s) => next.add(s.id));
          return next;
        });

        if (unlockedSpecies.length === 1) {
          setHighlightedId(unlockedSpecies[0].id);
        }
      }

      setUnlockOpen(false);
      setUnlockTargetSpecies(null);
      setActiveTab((curr) => (curr === 'escuchar' ? 'escuchar' : 'album'));
      setActiveFilter('Todas');
      showToast(message);
    },
    [showToast, handleAlbumCodeAssigned]
  );

  // Dynamically load full 34-species catalog from /api?action=catalog with fallback to /anida-manifest.json
  useEffect(() => {
    let cancelled = false;

    const loadFullCatalog = async () => {
      setCatalogLoading(true);
      try {
        const catRes = await fetch('/api?action=catalog', { cache: 'no-store' });
        if (catRes.ok) {
          const catData = (await catRes.json()) as { ok?: boolean; species?: SpeciesCardData[] };
          if (!cancelled && Array.isArray(catData?.species) && catData.species.length > 0) {
            setSpeciesList(
              [...catData.species].sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber))
            );
            setArchiveOffset(catData.species.length);
            setHasMoreArchive(false);
            setArchiveError(null);
            setCatalogLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to /api?action=album or manifest below
      }

      try {
        const apiRes = await fetch('/api?action=album&all=1&offset=0&limit=50', { cache: 'no-store' });
        if (apiRes.ok) {
          const data = (await apiRes.json()) as AlbumApiResponse;
          if (!cancelled && Array.isArray(data.items) && data.items.length > 0) {
            setSpeciesList(
              [...data.items].sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber))
            );
            setArchiveOffset(data.offset + data.items.length);
            setHasMoreArchive(data.hasMore);
            setArchiveError(null);
            setCatalogLoading(false);
            return;
          }
        }
      } catch {
        // Fallback to static manifest below
      }

      try {
        const manifestRes = await fetch('/anida-manifest.json', { cache: 'no-store' });
        if (manifestRes.ok) {
          const manifestData = (await manifestRes.json()) as { species?: SpeciesCardData[] };
          if (Array.isArray(manifestData?.species) && manifestData.species.length > 0) {
            if (cancelled) return;
            setSpeciesList(
              [...manifestData.species].sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber))
            );
            setArchiveOffset(manifestData.species.length);
            setHasMoreArchive(false);
            setArchiveError(null);
            return;
          }
        }
      } catch {
        if (!cancelled) {
          setArchiveError('Modo sin conexión: mostrando láminas guardadas localmente.');
        }
      } finally {
        if (!cancelled) {
          setCatalogLoading(false);
        }
      }
    };

    void loadFullCatalog().finally(() => {
      if (!cancelled) setCatalogLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleReturnHomeFromSpotlight = useCallback(
    (expiredByTimeout = false) => {
      birdCallPlayer.stop();
      setPlayingId(null);
      setPlaybackProgress(0);
      setPlaybackDuration(undefined);
      setTokenSpotlight(null);
      setTokenPrefillPin('');
      setTokenRemainingSec(null);
      setUnlockOpen(false);
      setZoomSpecies(null);
      setUnlockTargetSpecies(null);
      setUrlToken('');
      setUrlPin('');
      setActiveTab('album');
      setActiveFilter('Todas');
      setSearchQuery('');
      setHighlightedId(null);
      if (typeof window !== 'undefined') {
        window.__ANIDA_BOOT_SEARCH__ = undefined;
        window.history.replaceState(null, '', '/');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      if (expiredByTimeout) {
        showToast(
          'Sesión temporal de 3 minutos finalizada. Volviste a la página principal de ANIDA.'
        );
      }
    },
    [showToast]
  );

  // 3-minute (180s) preview timer for scanned NFC/QR tokens & locked deep-links
  useEffect(() => {
    if (tokenRemainingSec === null) return;
    if (tokenRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setTokenRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [tokenRemainingSec]);

  // 3-minute (180s) temporary bioacoustic preview timer per ANIDA card
  const handleExpireTempPreview = useCallback(
    (expiredSpecies: SpeciesCardData) => {
      birdCallPlayer.stop();
      setPlayingId(null);
      setPlaybackProgress(0);
      setPlaybackDuration(undefined);
      setZoomSpecies(null);
      setTempPreview(null);
      tempRemainingMapRef.current.delete(expiredSpecies.id);
      setExhaustedTempPreviewIds((prev) => {
        const next = new Set(prev);
        next.add(expiredSpecies.id);
        return next;
      });
      setSharedSessionId('');
      setSharedSpeciesKey('');
      setSharedSeekSec(null);
      setActiveTab('album');
      setActiveFilter('Todas');
      setSearchQuery('');
      setHighlightedId(null);
      if (typeof window !== 'undefined') {
        window.__ANIDA_BOOT_SEARCH__ = undefined;
        // Replace browser history entry cleanly so the temporary card cannot be reopened via Back
        window.history.replaceState(null, '', '/');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      showToast(
        `Finalizaron los 3 minutos de vista previa de ${expiredSpecies.commonName}. Escanea tu pieza NFC para desbloquearla permanentemente.`
      );
    },
    [showToast]
  );

  useEffect(() => {
    if (!tempPreview || !zoomSpecies || zoomSpecies.id !== tempPreview.species.id) return;
    if (tempPreview.remainingSec <= 0) {
      handleExpireTempPreview(tempPreview.species);
      return;
    }
    const timer = window.setInterval(() => {
      setTempPreview((curr) => {
        if (!curr) return null;
        const nextSec = curr.remainingSec - 1;
        tempRemainingMapRef.current.set(curr.species.id, nextSec);
        return { ...curr, remainingSec: nextSec };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [tempPreview, zoomSpecies, handleExpireTempPreview]);

  useEffect(() => {
    const checkHiddenAndUnlockParams = async () => {
      const capturedSearch = bootSearchRef.current || window.location.search || '';
      const params = new URLSearchParams(capturedSearch);
      if (params.get('admin') === '1' || window.location.hash === '#admin') {
        setAdminOpen(true);
      }

      const rawTab = (params.get('tab') ?? '').trim().toLowerCase();
      if (rawTab === 'escuchar' || rawTab === 'territorio' || rawTab === 'album') {
        setActiveTab(rawTab as ActiveTab);
      }

      const rawSightingId = (params.get('sighting') ?? '').trim();
      if (rawSightingId) {
        setSharedSightingId(rawSightingId);
        setActiveTab('territorio');
      }

      const rawSessionId = (params.get('session') ?? '').trim();
      const rawSharedSp = (params.get('sp') ?? '').trim();
      const rawSharedT = params.get('t');
      if (rawSessionId) {
        if (rawTab === 'territorio') {
          setSharedTerritorioSessionId(rawSessionId);
          setActiveTab('territorio');
        } else {
          setSharedSessionId(rawSessionId);
          if (rawSharedSp) setSharedSpeciesKey(rawSharedSp);
          if (rawSharedT !== null) {
            const parsedT = Number.parseFloat(rawSharedT);
            if (Number.isFinite(parsedT) && parsedT >= 0) {
              setSharedSeekSec(parsedT);
            }
          }
          setActiveTab('escuchar');
        }
      }

      const rawCode = (params.get('code') ?? params.get('token') ?? '').trim().toUpperCase();
      const rawPin = (params.get('pin') ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

      // Ensure sensitive NFC/QR query parameters are completely stripped from address bar & history
      if (
        rawCode ||
        rawPin ||
        params.has('especie') ||
        window.location.search.includes('token=') ||
        window.location.search.includes('code=')
      ) {
        window.__ANIDA_BOOT_SEARCH__ = undefined;
        const preservedHash = window.location.hash === '#admin' ? '#admin' : '';
        window.history.replaceState(null, '', `${window.location.pathname}${preservedHash}`);
      }

      if (rawCode) {
        void fetch('/api?action=track-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: rawCode }),
        }).catch(() => {});

        try {
          const inspectRes = await fetch(
            `/api?action=inspect-token&token=${encodeURIComponent(rawCode)}`
          );
          const inspectData = (await inspectRes.json()) as TokenInspectResponse;
          if (inspectRes.ok && inspectData.ok && inspectData.species) {
            setActiveTab('album');
            setTokenSpotlight(inspectData);
            setTokenPrefillPin(rawPin);
            const savedOwnAlbum = (() => {
              try {
                return localStorage.getItem(STORAGE_ALBUM_CODE_KEY) ?? '';
              } catch {
                return '';
              }
            })();
            const isAlreadyMine =
              Boolean(inspectData.ownerAlbumCode) &&
              Boolean(savedOwnAlbum) &&
              inspectData.ownerAlbumCode === savedOwnAlbum;
            setTokenRemainingSec(isAlreadyMine ? null : 180);
            bootSearchRef.current = '';
            return;
          }
        } catch {
          // Offline fallback below
        }

        setUrlToken(rawCode);
        setUrlPin(rawPin);
        setUnlockInitialMode('unlock');
        setUnlockTargetSpecies(null);
        setUnlockOpen(true);
        setTokenRemainingSec(180);
        bootSearchRef.current = '';
      }
    };

    void checkHiddenAndUnlockParams();
    const handleHashChange = () => {
      if (window.location.hash === '#admin') {
        setAdminOpen(true);
      }
    };
    window.addEventListener('hashchange', handleHashChange);

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAdminOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      window.removeEventListener('keydown', handleKeyDown);
      birdCallPlayer.stop();
    };
  }, [applyUnlockedSpecies]);

  // Handle ?especie=... QR / NFC deep-link parameter once catalog is available
  useEffect(() => {
    if (handledUrlEspecieRef.current || speciesList.length === 0) return;
    const params = new URLSearchParams(bootSearchRef.current || window.location.search);
    const especieParam = params.get('especie');
    if (!especieParam || !especieParam.trim()) return;

    const query = normalizeText(especieParam);
    const match = speciesList.find(
      (sp) =>
        normalizeText(sp.id) === query ||
        normalizeText(sp.plateNumber) === query ||
        Number(sp.plateNumber) === Number(query) ||
        normalizeText(sp.commonName).replace(/\s+/g, '-') === query ||
        normalizeText(sp.commonName) === query
    );
    if (!match) return;

    handledUrlEspecieRef.current = true;
    bootSearchRef.current = '';
    window.history.replaceState(null, '', window.location.pathname);

    void fetch('/api?action=track-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ speciesId: match.id }),
    }).catch(() => {});
    setActiveTab('album');
    setActiveFilter('Todas');
    setSearchQuery('');
    setHighlightedId(match.id);

    window.setTimeout(() => {
      const cardEl = document.getElementById(`species-card-${match.id}`);
      cardEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 180);

    if (!unlockedIds.has(match.id) && !params.get('code') && !params.get('token')) {
      setUnlockTargetSpecies(match);
      setUnlockInitialMode('unlock');
      setUrlToken(match.id);
      setUrlPin('');
      setUnlockOpen(true);
      setTokenRemainingSec(180);
    }
  }, [speciesList, unlockedIds]);

  const handleSetAlbumMode = (mode: AlbumViewMode) => {
    setAlbumMode(mode);
    try {
      localStorage.setItem(STORAGE_ALBUM_MODE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const handleRequestUnlock = useCallback(
    (species?: SpeciesCardData | null, mode: 'unlock' | 'recover' = 'unlock') => {
      setUnlockTargetSpecies(species ?? null);
      setUnlockInitialMode(mode);
      setUrlToken('');
      setUrlPin('');
      setUnlockOpen(true);
    },
    []
  );

  const handleToggleSpotlightSamplePlay = useCallback(
    (species: SpeciesCardData) => {
      if (playingId === species.id) {
        birdCallPlayer.stop();
        setPlayingId(null);
        setPlaybackProgress(0);
        setPlaybackDuration(undefined);
        return;
      }
      setPlayingId(species.id);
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
          setPlayingId((current) => (current === species.id ? null : current));
          setPlaybackProgress(0);
          setPlaybackDuration(undefined);
        },
        species.acoustic.audioUrl
      );
    },
    [playingId]
  );

  const handleTogglePlay = useCallback(
    (species: SpeciesCardData) => {
      if (!unlockedIds.has(species.id)) {
        handleRequestUnlock(species);
        return;
      }

      if (playingId === species.id) {
        birdCallPlayer.stop();
        setPlayingId(null);
        setPlaybackProgress(0);
        setPlaybackDuration(undefined);
        return;
      }

      setPlayingId(species.id);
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
          setPlayingId((current) => (current === species.id ? null : current));
          setPlaybackProgress(0);
          setPlaybackDuration(undefined);
        },
        species.acoustic.audioUrl
      );
    },
    [playingId, unlockedIds, handleRequestUnlock]
  );

  const handleSeekAudio = useCallback(
    (species: SpeciesCardData, ratio: number) => {
      if (!unlockedIds.has(species.id)) {
        handleRequestUnlock(species);
        return;
      }
      if (playingId === species.id) {
        birdCallPlayer.seek(ratio);
        return;
      }
      setPlayingId(species.id);
      setPlaybackProgress(ratio);
      setPlaybackDuration(species.acoustic.durationSec);
      birdCallPlayer.play(
        species.acoustic.synthPreset,
        species.acoustic.durationSec,
        (progress, dur) => {
          setPlaybackProgress(progress);
          if (dur) setPlaybackDuration(dur);
        },
        () => {
          setPlayingId((current) => (current === species.id ? null : current));
          setPlaybackProgress(0);
          setPlaybackDuration(undefined);
        },
        species.acoustic.audioUrl
      );
      window.setTimeout(() => {
        birdCallPlayer.seek(ratio);
      }, 120);
    },
    [playingId, unlockedIds, handleRequestUnlock]
  );

  const handleZoomSpecies = useCallback(
    (species: SpeciesCardData) => {
      if (!unlockedIds.has(species.id)) {
        handleRequestUnlock(species);
        return;
      }
      setTempPreview(null);
      setZoomSpecies(species);
    },
    [unlockedIds, handleRequestUnlock]
  );

  const handleOpenTempAnidaPreview = useCallback(
    (species: SpeciesCardData) => {
      if (unlockedIds.has(species.id)) {
        setTempPreview(null);
        setZoomSpecies(species);
        return;
      }
      if (exhaustedTempPreviewIds.has(species.id)) {
        showToast(
          `Ya agotaste los 3 minutos de vista previa de ${species.commonName}. Escanea su pieza NFC para desbloquearla.`
        );
        return;
      }
      const existingRemaining = tempRemainingMapRef.current.get(species.id) ?? 180;
      if (existingRemaining <= 0) {
        handleExpireTempPreview(species);
        return;
      }
      tempRemainingMapRef.current.set(species.id, existingRemaining);
      setTempPreview({ species, remainingSec: existingRemaining });
      setZoomSpecies(species);
    },
    [unlockedIds, exhaustedTempPreviewIds, showToast, handleExpireTempPreview]
  );

  const handleTabChange = (nextTab: ActiveTab) => {
    if (nextTab !== 'album' && playingId) {
      birdCallPlayer.stop();
      setPlayingId(null);
      setPlaybackProgress(0);
    }
    setActiveTab(nextTab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLoadMore = async () => {
    if (loadingMore || !hasMoreArchive) return;
    setLoadingMore(true);
    setArchiveError(null);

    try {
      const res = await fetch(`/api?action=album&offset=${archiveOffset}&limit=7`);
      if (!res.ok) throw new Error('Error al consultar el archivo');
      const data = (await res.json()) as AlbumApiResponse;

      setSpeciesList((prev) => {
        const merged = new Map<string, SpeciesCardData>();
        prev.forEach((s) => merged.set(s.id, s));
        data.items.forEach((s) => merged.set(s.id, s));
        return Array.from(merged.values()).sort(
          (a, b) => Number(a.plateNumber) - Number(b.plateNumber)
        );
      });

      setArchiveOffset(data.offset + data.items.length);
      setHasMoreArchive(data.hasMore);
    } catch {
      setArchiveError('No fue posible cargar láminas adicionales del archivo.');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleUnlocked = (
    unlockedSpecies: SpeciesCardData[],
    message: string,
    nextAlbumCode?: string
  ) => {
    applyUnlockedSpecies(unlockedSpecies, message, nextAlbumCode);
  };

  const filteredSpecies = useMemo(() => {
    const query = normalizeText(searchQuery);
    return speciesList.filter((sp) => {
      if (!matchesCategoryFilter(sp, activeFilter, unlockedIds)) return false;
      if (!query) return true;
      return (
        normalizeText(sp.commonName).includes(query) ||
        normalizeText(sp.scientificName).includes(query) ||
        normalizeText(sp.plateNumber).includes(query)
      );
    });
  }, [speciesList, activeFilter, unlockedIds, searchQuery]);

  const unlockedSpeciesList = useMemo(
    () => speciesList.filter((sp) => unlockedIds.has(sp.id)),
    [speciesList, unlockedIds]
  );

  const activeZoomSpecies = useMemo(() => {
    if (!zoomSpecies) return null;
    return speciesList.find((s) => s.id === zoomSpecies.id) ?? zoomSpecies;
  }, [zoomSpecies, speciesList]);

  const handleNotebookStep = (dir: -1 | 1) => {
    const el = notebookScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 360, behavior: 'smooth' });
  };

  const handleApplySpeciesLayout = useCallback((patch: SpeciesLayoutPatch) => {
    setSpeciesList((prev) =>
      prev.map((sp) =>
        sp.id === patch.id
          ? {
              ...sp,
              commonName: patch.commonName,
              scientificName: patch.scientificName,
              frontDescription: patch.frontDescription,
              svgLayout: patch.svgLayout,
              svgUrl: patch.svgUrl || sp.svgUrl,
              acoustic: {
                ...sp.acoustic,
                audioUrl: patch.audioUrl || sp.acoustic?.audioUrl,
              },
            }
          : sp
      )
    );
  }, []);

  const handleSecretColophonTap = () => {
    colophonTapCount.current += 1;
    if (colophonTimer.current) {
      window.clearTimeout(colophonTimer.current);
    }
    if (colophonTapCount.current >= 3) {
      colophonTapCount.current = 0;
      setAdminOpen(true);
      return;
    }
    colophonTimer.current = window.setTimeout(() => {
      colophonTapCount.current = 0;
    }, 1400);
  };

  const handleLogoPressStart = () => {
    if (logoHoldTimer.current) window.clearTimeout(logoHoldTimer.current);
    logoHoldTimer.current = window.setTimeout(() => {
      logoHoldTimer.current = null;
      setAdminOpen(true);
    }, 750);
  };

  const handleLogoPressEnd = () => {
    if (logoHoldTimer.current) {
      window.clearTimeout(logoHoldTimer.current);
      logoHoldTimer.current = null;
    }
  };

  const handleAddSighting = useCallback((sighting: UserSighting) => {
    setUserSightings((prev) => {
      const next = [sighting, ...prev];
      try {
        localStorage.setItem(STORAGE_SIGHTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const handleMarkSightingsSynced = useCallback(() => {
    setUserSightings((prev) => {
      const next = prev.map((s) => ({ ...s, synced: true }));
      try {
        localStorage.setItem(STORAGE_SIGHTINGS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#f7f4eb] text-[#1b362d] pb-24">
      {/* Minimalist Editorial Masthead matching reference schema */}
      <header className="border-b border-[#e2dac8] bg-[#fffdf9]/90">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div
            className="min-w-0 select-none"
            onPointerDown={handleLogoPressStart}
            onPointerUp={handleLogoPressEnd}
            onPointerLeave={handleLogoPressEnd}
            onPointerCancel={handleLogoPressEnd}
          >
            <AnidaLogoLockup
              interactive
              isLoading={catalogLoading}
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton speciesList={speciesList} />
            <button
              type="button"
              onClick={() => handleRequestUnlock(null)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-2 text-xs font-medium text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#f7f4eb] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a642]"
            >
              <KeyRound className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
              <span>Tengo un código</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="mx-auto max-w-[1600px] px-4 pt-5 sm:px-6 lg:px-8">
        {toastMessage && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between rounded-xl border border-[#c8a642]/50 bg-[#fffdf9] px-4 py-3 text-xs font-medium text-[#1b362d] shadow-xs sm:text-sm"
          >
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="ml-4 text-xs text-[#8c5a3c] hover:underline"
            >
              Ocultar
            </button>
          </div>
        )}

        {activeTab === 'album' && tokenSpotlight && tokenSpotlight.species && (
          <TokenPieceSpotlight
            inspectData={tokenSpotlight}
            species={
              speciesList.find((s) => s.id === tokenSpotlight.species?.id) ??
              tokenSpotlight.species
            }
            savedAlbumCode={albumCode}
            isUnlockedLocally={unlockedIds.has(tokenSpotlight.species.id)}
            prefilledPin={tokenPrefillPin}
            remainingSeconds={tokenRemainingSec}
            isPlaying={playingId === tokenSpotlight.species.id}
            onTogglePlaySample={handleToggleSpotlightSamplePlay}
            onUnlockedSuccess={(unlockedSpecies, msg, assignedCode) => {
              applyUnlockedSpecies(unlockedSpecies, msg, assignedCode);
              setTokenRemainingSec(null);
              setTokenSpotlight((prev) =>
                prev
                  ? {
                      ...prev,
                      status: 'Validado',
                      isClaimed: true,
                      ownerAlbumCode: assignedCode || albumCode,
                    }
                  : null
              );
            }}
            onOpenRecoverModal={() => {
              setTokenRemainingSec(null);
              setTokenSpotlight(null);
              handleRequestUnlock(null, 'recover');
            }}
            onReturnHome={() => handleReturnHomeFromSpotlight(false)}
          />
        )}

        {activeTab === 'album' && (
          <section aria-label="Álbum naturalista">
            {/* Portada Schema (Manifesto, 4 Pilares, Callout, Qué es ANIDA, Progress Bar, Series Strip) */}
            <PortadaAlbum
              speciesList={speciesList}
              unlockedIds={unlockedIds}
              totalCatalogCount={TOTAL_ARCHIVE_SPECIES_COUNT}
              savedAlbumCode={albumCode}
              onGoToAudio={() => handleTabChange('escuchar')}
              onScrollToCollection={() =>
                collectionRef.current?.scrollIntoView({ behavior: 'smooth' })
              }
              onOpenUnlockModal={() => handleRequestUnlock(null, 'unlock')}
              onOpenRecoverModal={() => handleRequestUnlock(null, 'recover')}
            />

            {/* Collection Controls, Search & Quick Filters */}
            <div ref={collectionRef} className="mt-6 space-y-3">
              {/* Quick Filters + Instant Search Row */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div
                  className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0"
                  role="group"
                  aria-label="Filtros rápidos de especies"
                >
                  {QUICK_FILTERS.map((opt) => {
                    const active = activeFilter === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setActiveFilter(opt)}
                        className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-[#1b362d] text-[#fffdf9]'
                            : 'border border-[#e2dac8] bg-[#fffdf9] text-[#1b362d]/80 hover:border-[#c8a642] hover:text-[#1b362d]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}

                  {!QUICK_FILTERS.includes(activeFilter as (typeof QUICK_FILTERS)[number]) && (
                    <button
                      type="button"
                      onClick={() => setActiveFilter('Todas')}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#8c5a3c] px-3 py-2 text-xs font-medium text-[#fffdf9] whitespace-nowrap shrink-0"
                    >
                      <span>{activeFilter}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Instant Search Input */}
                <div className="relative w-full lg:max-w-xs shrink-0">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#1b362d]/50"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar por nombre común o científico..."
                    aria-label="Buscar especie por nombre común o científico"
                    className="min-h-[40px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] py-2 pr-9 pl-9 text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-[#1b362d]/55 hover:text-[#1b362d]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* View Mode Switch (.barra-vistas-album): Colección Completa vs Cuaderno de Campo */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2dac8] pb-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetAlbumMode('grid')}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      albumMode === 'grid'
                        ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                        : 'border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] hover:border-[#c8a642]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Colección Completa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetAlbumMode('libro')}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      albumMode === 'libro'
                        ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                        : 'border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] hover:border-[#c8a642]'
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cuaderno de Campo</span>
                  </button>
                </div>

                <span className="text-xs font-medium tabular-nums text-[#1b362d]/70">
                  {filteredSpecies.length}{' '}
                  {filteredSpecies.length === 1 ? 'lámina en vista' : 'láminas en vista'}
                </span>
              </div>
            </div>

            {/* Cards Stage: Grid Mode or Cuaderno de Campo Horizontal Notebook */}
            {filteredSpecies.length > 0 ? (
              albumMode === 'grid' ? (
                <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredSpecies.map((sp) => (
                    <SpeciesCard
                      key={sp.id}
                      species={sp}
                      isUnlocked={unlockedIds.has(sp.id)}
                      isPlaying={playingId === sp.id}
                      playbackProgress={playingId === sp.id ? playbackProgress : 0}
                      playbackDuration={playingId === sp.id ? playbackDuration : undefined}
                      onTogglePlay={handleTogglePlay}
                      onSeekAudio={handleSeekAudio}
                      onZoom={handleZoomSpecies}
                      onRequestUnlock={handleRequestUnlock}
                      isNewlyUnlocked={newlyUnlockedIds.has(sp.id)}
                      isHighlighted={highlightedId === sp.id}
                    />
                  ))}
                </div>
              ) : (
                <div className="relative mt-5">
                  <button
                    type="button"
                    onClick={() => handleNotebookStep(-1)}
                    aria-label="Lámina anterior en cuaderno"
                    className="hidden md:flex absolute top-1/2 left-2 z-30 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#e2dac8] bg-[#1b362d]/85 text-[#fffdf9] shadow-lg backdrop-blur-xs transition-transform hover:scale-105"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>

                  <div
                    ref={notebookScrollRef}
                    className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-2 py-3"
                  >
                    {filteredSpecies.map((sp) => (
                      <div
                        key={sp.id}
                        className="w-[88%] max-w-[390px] shrink-0 snap-center sm:w-[46%] lg:w-[32%] xl:w-[27%]"
                      >
                        <SpeciesCard
                          species={sp}
                          isUnlocked={unlockedIds.has(sp.id)}
                          isPlaying={playingId === sp.id}
                          playbackProgress={playingId === sp.id ? playbackProgress : 0}
                          playbackDuration={playingId === sp.id ? playbackDuration : undefined}
                          onTogglePlay={handleTogglePlay}
                          onSeekAudio={handleSeekAudio}
                          onZoom={handleZoomSpecies}
                          onRequestUnlock={handleRequestUnlock}
                          isNewlyUnlocked={newlyUnlockedIds.has(sp.id)}
                          isHighlighted={highlightedId === sp.id}
                        />
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleNotebookStep(1)}
                    aria-label="Siguiente lámina en cuaderno"
                    className="hidden md:flex absolute top-1/2 right-2 z-30 h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#e2dac8] bg-[#1b362d]/85 text-[#fffdf9] shadow-lg backdrop-blur-xs transition-transform hover:scale-105"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              )
            ) : (
              <div className="mt-6 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-8 text-center">
                <p className="font-serif-editorial text-2xl font-semibold text-[#1b362d]">
                  {searchQuery
                    ? `Sin coincidencias para "${searchQuery}" en ${activeFilter}`
                    : `Sin láminas registradas en ${activeFilter} aún`}
                </p>
                <p className="mt-1.5 text-sm text-[#1b362d]/70">
                  Ajusta el filtro o limpia el buscador para explorar las 34 especies del catálogo.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('Todas');
                    setSearchQuery('');
                  }}
                  className="mt-4 min-h-[44px] rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-medium text-[#fffdf9]"
                >
                  Ver todas las láminas
                </button>
              </div>
            )}

            {/* Catalog Status / Fallback Archive Loader */}
            <div className="mt-8 flex flex-col items-center gap-2 border-t border-[#e2dac8] pt-6">
              {catalogLoading && (
                <p className="inline-flex items-center gap-2.5 text-xs font-medium text-[#5B4430]">
                  <AnidaIsotipo size={24} variant="earth" isLoading />
                  <span>Cargando catálogo completo de 34 especies...</span>
                </p>
              )}

              {archiveError && (
                <p className="text-xs font-medium text-[#8c5a3c]">{archiveError}</p>
              )}

              {hasMoreArchive && !catalogLoading ? (
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#5B4430]/25 bg-[#fffdf9] px-5 py-2.5 text-xs font-medium text-[#5B4430] transition-colors hover:border-[#c8a642] disabled:opacity-60"
                >
                  {loadingMore && <AnidaIsotipo size={20} variant="earth" isLoading />}
                  <span>
                    {loadingMore
                      ? 'Consultando archivo territorial...'
                      : 'Cargar láminas restantes del archivo'}
                  </span>
                </button>
              ) : (
                !catalogLoading && (
                  <p className="text-xs text-[#1b362d]/60">
                    Catálogo completo cargado ({speciesList.length} / {TOTAL_ARCHIVE_SPECIES_COUNT}{' '}
                    especies del secano costero).
                  </p>
                )
              )}
            </div>
          </section>
        )}

        {activeTab === 'escuchar' && (
          <EscucharView
            speciesList={speciesList}
            unlockedIds={unlockedIds}
            onRequestUnlock={handleRequestUnlock}
            onZoomSpecies={handleZoomSpecies}
            onOpenTempAnidaPreview={handleOpenTempAnidaPreview}
            activeTempPreviewSpeciesId={tempPreview?.species.id ?? null}
            activeTempPreviewRemainingSec={tempPreview?.remainingSec ?? null}
            exhaustedTempPreviewIds={exhaustedTempPreviewIds}
            initialSessionId={sharedSessionId || undefined}
            initialSpeciesKey={sharedSpeciesKey || undefined}
            initialSeekSec={sharedSeekSec}
            onAddSighting={handleAddSighting}
          />
        )}

        {activeTab === 'territorio' && (
          <TerritorioView
            speciesList={speciesList}
            unlockedIds={unlockedIds}
            userSightings={userSightings}
            onAddSighting={handleAddSighting}
            workshopContact={workshopContact}
            initialSightingId={sharedSightingId || undefined}
            initialSoundSessionId={sharedTerritorioSessionId || undefined}
            onOpenSoundSession={(sid) => {
              setSharedSessionId(sid);
              setSharedSpeciesKey('');
              setSharedSeekSec(null);
              setActiveTab('escuchar');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {/* Quiet Editorial Colophon (triple tap opens hidden Admin) */}
        <footer className="mt-10 border-t border-[#e2dac8]/80 py-5 text-center text-xs text-[#1b362d]/55">
          <button
            type="button"
            onClick={handleSecretColophonTap}
            className="cursor-default select-none font-medium text-[#1b362d]/70 transition-colors hover:text-[#1b362d] focus:outline-none"
          >
            ANIDA · Conocer · Amar · Proteger
          </button>
        </footer>
      </main>

      {/* Fixed Bottom Glassmorphism Navigation Bar with Elevated Center Mic Button (ANIDA Schema) */}
      <nav
        aria-label="Navegación principal"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-[#e2dac8] bg-[#fffdf9]/88 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(27,54,45,0.08)]"
      >
        <div className="mx-auto flex h-16 max-w-lg items-center justify-around px-4">
          <button
            type="button"
            onClick={() => handleTabChange('album')}
            aria-current={activeTab === 'album' ? 'page' : undefined}
            className={`flex min-h-[44px] min-w-[76px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 transition-colors ${
              activeTab === 'album'
                ? 'font-semibold text-[#1b362d]'
                : 'text-[#1b362d]/55 hover:text-[#1b362d]'
            }`}
          >
            <BookOpen
              className={`h-5 w-5 ${activeTab === 'album' ? 'text-[#8c5a3c]' : ''}`}
              aria-hidden="true"
            />
            <span className="text-[11px] leading-none whitespace-nowrap">Álbum</span>
          </button>

          {/* Elevated Circular Center Mic Button */}
          <div className="-mt-6 flex flex-col items-center">
            <button
              type="button"
              onClick={() => handleTabChange('escuchar')}
              aria-current={activeTab === 'escuchar' ? 'page' : undefined}
              aria-label="Escuchar aves"
              className={`flex h-14 w-14 items-center justify-center rounded-full border-4 border-[#fffdf9] shadow-lg transition-transform duration-150 active:scale-95 ${
                activeTab === 'escuchar'
                  ? 'bg-[#8c5a3c] text-[#fffdf9] ring-2 ring-[#c8a642]/60'
                  : 'bg-[#1b362d] text-[#c8a642] hover:bg-[#24473c]'
              }`}
            >
              <Mic className="h-6 w-6" aria-hidden="true" />
            </button>
            <span
              className={`mt-0.5 text-[10px] leading-none whitespace-nowrap ${
                activeTab === 'escuchar' ? 'font-semibold text-[#8c5a3c]' : 'text-[#1b362d]/60'
              }`}
            >
              Escuchar
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleTabChange('territorio')}
            aria-current={activeTab === 'territorio' ? 'page' : undefined}
            className={`flex min-h-[44px] min-w-[76px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 transition-colors ${
              activeTab === 'territorio'
                ? 'font-semibold text-[#1b362d]'
                : 'text-[#1b362d]/55 hover:text-[#1b362d]'
            }`}
          >
            <MapIcon
              className={`h-5 w-5 ${activeTab === 'territorio' ? 'text-[#8c5a3c]' : ''}`}
              aria-hidden="true"
            />
            <span className="text-[11px] leading-none whitespace-nowrap">Territorio</span>
          </button>
        </div>
      </nav>

      {/* Modals & Offline Indicator */}
      <ZoomModal
        species={activeZoomSpecies}
        unlockedSpecies={
          tempPreview && activeZoomSpecies?.id === tempPreview.species.id ? [] : unlockedSpeciesList
        }
        onSelectSpecies={
          tempPreview && activeZoomSpecies?.id === tempPreview.species.id
            ? undefined
            : setZoomSpecies
        }
        tempRemainingSec={
          tempPreview && activeZoomSpecies?.id === tempPreview.species.id
            ? tempPreview.remainingSec
            : null
        }
        onClose={() => {
          setZoomSpecies(null);
          setTempPreview(null);
        }}
      />
      <UnlockModal
        open={unlockOpen}
        onClose={() => {
          setUnlockOpen(false);
          setUnlockTargetSpecies(null);
          setUrlPin('');
          setTokenRemainingSec(null);
        }}
        onUnlocked={(unlockedSpecies, msg, nextCode) => {
          setTokenRemainingSec(null);
          handleUnlocked(unlockedSpecies, msg, nextCode);
        }}
        initialToken={urlToken}
        initialPin={urlPin}
        targetSpecies={unlockTargetSpecies}
        savedAlbumCode={albumCode}
        onAlbumCodeAssigned={handleAlbumCodeAssigned}
        initialMode={unlockInitialMode}
      />
      <AdminModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        onApplySpeciesLayout={handleApplySpeciesLayout}
        onCatalogUpdated={(nextSpecies) =>
          setSpeciesList(
            [...nextSpecies].sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber))
          )
        }
        onContactUpdated={(nextContact) => setWorkshopContact(nextContact)}
        userSightings={userSightings}
        onMarkSightingsSynced={handleMarkSightingsSynced}
      />
      <OfflineIndicator />
    </div>
  );
}
