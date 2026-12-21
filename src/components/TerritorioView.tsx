import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import {
  Camera,
  Check,
  Compass,
  Crosshair,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  MapPin,
  Maximize2,
  Mic,
  Minimize2,
  Mountain,
  Navigation,
  Radio,
  Share2,
  X,
} from 'lucide-react';

function isDirectPlayableAudioUrl(url: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/api?action=media') || trimmed.includes('.r2.dev')) return true;
  return /\.(mp3|wav|ogg|m4a|aac|flac|webm)(\?|$)/i.test(trimmed);
}

function getExternalPlatformLabel(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('drive.google.com')) return 'Google Drive';
  if (lower.includes('soundcloud.com')) return 'SoundCloud';
  if (lower.includes('archive.org')) return 'Internet Archive';
  if (lower.includes('dropbox.com')) return 'Dropbox';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  return 'Enlace externo https://';
}
import type {
  OnlineSoundSessionRecord,
  SpeciesCardData,
  WorkshopContactConfig,
} from '../types/species';
import {
  downloadTextFile,
  sightingsToCsv,
  sightingsToGeoJson,
  type UserSighting,
} from '../utils/fieldExports';
import { CORRIDOR_ROAD_SEGMENTS } from '../data/corridorRoads';
import { FieldPostcardModal } from './FieldPostcardModal';

interface CorridorLandmark {
  id: string;
  name: string;
  localityTag: string;
  mapLabel?: string;
  labelPlacement?: 'top' | 'bottom';
  elevation: string;
  biome: string;
  summary: string;
  lat: number;
  lng: number;
}

const CORRIDOR_LANDMARKS: CorridorLandmark[] = [
  {
    id: 'ciruelos',
    name: 'Ciruelos',
    localityTag: 'Ciruelos',
    elevation: '160 m s. n. m.',
    biome: 'Secano interior y espinal antiguo',
    summary:
      'Lomas de cultivo tradicional, cercos de espino y quebradas estacionales en la Ruta I-50.',
    lat: -34.461778,
    lng: -71.972047,
  },
  {
    id: 'pueblo-panul',
    name: 'Pueblo de Pañul · Centro Alfarero',
    localityTag: 'Pueblo de Pañul',
    mapLabel: 'Pueblo de Pañul',
    labelPlacement: 'bottom',
    elevation: '185 m s. n. m.',
    biome: 'Centro alfarero tradicional y matorral de arcilla',
    summary:
      'Corazón artesanal de la greda en Pañul, rodeado de talleres alfareros familiares y quebradas del secano costero.',
    lat: -34.495489,
    lng: -71.96412,
  },
  {
    id: 'panul',
    name: 'Hito Pañul y Cruce Pañul',
    localityTag: 'Pañul',
    mapLabel: 'Hito Pañul',
    labelPlacement: 'top',
    elevation: '195 m s. n. m.',
    biome: 'Lomeríos de arcilla y matorral esclerófilo',
    summary:
      'Territorio alfarero de arcilla y boldos en el cruce de caminos del secano costero.',
    lat: -34.478018,
    lng: -71.956629,
  },
  {
    id: 'alto-ramirez',
    name: 'Alto Ramírez',
    localityTag: 'Alto Ramírez',
    elevation: '240 m s. n. m.',
    biome: 'Quebradas húmedas de neblina costera',
    summary:
      'Refugio relicto de helechos, peumos y sotobosque sombrío en las quebradas interiores.',
    lat: -34.481844,
    lng: -71.904775,
  },
  {
    id: 'barrancas',
    name: 'Salinas de Barrancas',
    localityTag: 'Barrancas',
    elevation: '18 m s. n. m.',
    biome: 'Vegas y terrazas del estero Nilahue',
    summary:
      'Zona de transición entre aguas dulces del estero Nilahue y terrazas salinas interiores.',
    lat: -34.501639,
    lng: -71.986232,
  },
  {
    id: 'cahuil',
    name: 'Cáhuil',
    localityTag: 'Cáhuil',
    elevation: '2 m s. n. m.',
    biome: 'Estuario, totorales y salinas artesanales',
    summary:
      'Laguna salobre, totorales y salinas artesanales en la desembocadura del estero Nilahue.',
    lat: -34.486898,
    lng: -72.009676,
  },
  {
    id: 'punta-de-lobos',
    name: 'Punta de Lobos',
    localityTag: 'Punta de Lobos',
    elevation: '45 m s. n. m.',
    biome: 'Acantilados graníticos y praderas marinas',
    summary:
      'Farellones expuestos al océano Pacífico donde convergen aves marinas, roqueríos y viento costero.',
    lat: -34.425527,
    lng: -72.047613,
  },
  {
    id: 'pichilemu',
    name: 'Pichilemu',
    localityTag: 'Pichilemu',
    elevation: '12 m s. n. m.',
    biome: 'Borde litoral, dunas y laguna Petrel',
    summary:
      'Extremo norte del corredor territorial, articulando humedales urbanos, dunas y borde costero.',
    lat: -34.381661,
    lng: -72.015759,
  },
];

const MAP_CAMERA_PADDING: maplibregl.PaddingOptions = {
  top: 64,
  bottom: 24,
  left: 24,
  right: 24,
};

const CORRIDOR_BOUNDS: [[number, number], [number, number]] = [
  [-72.055, -34.514],
  [-71.898, -34.376],
];

interface TerritorioViewProps {
  speciesList: SpeciesCardData[];
  unlockedIds: Set<string>;
  userSightings: UserSighting[];
  onAddSighting: (sighting: UserSighting) => void;
  workshopContact?: WorkshopContactConfig;
  initialSightingId?: string;
  initialSoundSessionId?: string;
  onOpenSoundSession?: (sessionId: string) => void;
}

type BasemapStyle = 'light' | 'satellite';

function formatCoords(lat: number, lng: number): string {
  return `${Math.abs(lat).toFixed(5)}°S · ${Math.abs(lng).toFixed(5)}°O`;
}

async function compressFieldPhoto(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      el.src = objectUrl;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Error preparando foto.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface FlightPathData {
  coords: Array<[number, number]>; // [lng, lat]
  cumDist: number[];
  totalDist: number;
}

function buildFlightPathData(): FlightPathData {
  const byId = new Map(CORRIDOR_ROAD_SEGMENTS.map((s) => [s.id, s.coords]));
  const rutaI50 = byId.get('ruta-i50') ?? [];
  const ramalPuebloPanul = byId.get('ramal-pueblo-panul') ?? [];
  const ramal = byId.get('ramal-barrancas-cahuil') ?? [];
  const costaPunta = byId.get('costa-cahuil-punta') ?? [];
  const costaPichilemu = byId.get('costa-punta-pichilemu') ?? [];

  const toLngLat = (arr: Array<[number, number]>): Array<[number, number]> =>
    arr.map(([lat, lng]) => [lng, lat]);

  const rawPoints: Array<[number, number]> = [
    ...toLngLat(rutaI50.slice(0, 36)), // Alto Ramírez -> Hito Pañul
    ...toLngLat(ramalPuebloPanul), // Bajada Hito Pañul -> Pueblo de Pañul -> empalme [-34.495531, -71.980596]
    ...toLngLat(ramal.slice(0, 22).reverse()), // Empalme -> subida hacia desvío El Copao / Ciruelos
    ...toLngLat(ramal.slice(0, 34)), // Bajada completa El Copao -> empalme -> Salinas de Barrancas
    ...toLngLat(ramal.slice(34)), // Salinas de Barrancas -> Cáhuil
    ...toLngLat(costaPunta), // Cáhuil -> Punta de Lobos
    ...toLngLat(costaPunta.slice(-7).reverse()),
    ...toLngLat(costaPichilemu), // Punta de Lobos -> Pichilemu
    [-72.015759, -34.381661], // Pichilemu landmark
    ...toLngLat(rutaI50.slice().reverse()), // Pichilemu -> Ciruelos -> Hito Pañul -> Alto Ramírez
  ];

  // Deduplicate adjacent identical coordinates
  const coords: Array<[number, number]> = [];
  for (const pt of rawPoints) {
    const prev = coords[coords.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 1e-6) {
      coords.push(pt);
    }
  }

  const cumDist: number[] = [0];
  let totalDist = 0;
  for (let i = 1; i < coords.length; i += 1) {
    const segLen = Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
    totalDist += segLen;
    cumDist.push(totalDist);
  }

  return { coords, cumDist, totalDist };
}

const CORRIDOR_FLIGHT_PATH = buildFlightPathData();

function interpolateFlightPoint(path: FlightPathData, progress: number): [number, number] {
  const { coords, cumDist, totalDist } = path;
  if (coords.length === 0) return [-71.976, -34.455];
  if (coords.length === 1 || totalDist <= 0) return coords[0];

  const wrapped = ((progress % 1) + 1) % 1;
  const targetDist = wrapped * totalDist;

  let lo = 0;
  let hi = cumDist.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cumDist[mid] <= targetDist) lo = mid;
    else hi = mid;
  }

  const d0 = cumDist[lo];
  const d1 = cumDist[hi];
  const span = d1 - d0;
  const ratio = span > 0 ? (targetDist - d0) / span : 0;
  const p0 = coords[lo];
  const p1 = coords[hi];

  return [p0[0] + (p1[0] - p0[0]) * ratio, p0[1] + (p1[1] - p0[1]) * ratio];
}

export const TerritorioView: React.FC<TerritorioViewProps> = ({
  speciesList,
  unlockedIds,
  userSightings,
  onAddSighting,
  workshopContact,
  initialSightingId,
  initialSoundSessionId,
  onOpenSoundSession,
}) => {
  const [activeLandmarkId, setActiveLandmarkId] = useState<string>('cahuil');
  const [selectedSightingId, setSelectedSightingId] = useState<string | null>(
    initialSightingId || null
  );
  const [selectedSoundSessionId, setSelectedSoundSessionId] = useState<string | null>(
    initialSoundSessionId || null
  );
  const [basemap, setBasemap] = useState<BasemapStyle>('light');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [currentGps, setCurrentGps] = useState<{ lat: number; lng: number } | null>(null);

  // Remote community sightings & real Bioacústico listening recordings
  const [publicSightings, setPublicSightings] = useState<UserSighting[]>([]);
  const [soundSessions, setSoundSessions] = useState<OnlineSoundSessionRecord[]>([]);

  // Event logger form state (exact spot pin + photo + optional real listening link)
  const [loggerOpen, setLoggerOpen] = useState<boolean>(false);
  const [logSpeciesId, setLogSpeciesId] = useState<string>(speciesList[0]?.id ?? 'ANIDA-01');
  const [logLocality, setLogLocality] = useState<string>('Cáhuil');
  const [logLat, setLogLat] = useState<number>(-34.486898);
  const [logLng, setLogLng] = useState<number>(-72.009676);
  const [logSource, setLogSource] = useState<'gps' | 'manual'>('manual');
  const [logNotes, setLogNotes] = useState<string>('');
  const [logPhotoDataUrl, setLogPhotoDataUrl] = useState<string | undefined>(undefined);
  const [logSoundSessionId, setLogSoundSessionId] = useState<string>('');
  const [locatingForForm, setLocatingForForm] = useState<boolean>(false);
  const [savingEvent, setSavingEvent] = useState<boolean>(false);

  const [postcardDraft, setPostcardDraft] = useState<{
    species: SpeciesCardData | null;
    commonName: string;
    scientificName: string;
    plateNumber?: string;
    locality: string;
    observedAt: string;
    coordsLabel: string;
    notes?: string;
    customPhotoDataUrl?: string;
    detectionSource: 'bioacoustic' | 'field';
    shareUrl?: string;
  } | null>(null);

  // Unified persistent MapLibre GL refs & view state
  const mapStageRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<maplibregl.Map | null>(null);
  const mapMarkersRef = useRef<maplibregl.Marker[]>([]);
  const draftMarkerRef = useRef<maplibregl.Marker | null>(null);
  const loggerOpenRef = useRef<boolean>(false);
  const viewMode3DRef = useRef<boolean>(false);
  const basemapRef = useRef<BasemapStyle>('light');
  const hasToggled3DRef = useRef<boolean>(false);
  const isTourActiveRef = useRef<boolean>(false);
  const tourStepRef = useRef<number>(0);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [viewMode3D, setViewMode3D] = useState<boolean>(false);
  const [isTourActive, setIsTourActive] = useState<boolean>(false);
  const [isMapExpanded, setIsMapExpanded] = useState<boolean>(false);
  const [mapReady, setMapReady] = useState<boolean>(false);

  useEffect(() => {
    isTourActiveRef.current = isTourActive;
  }, [isTourActive]);

  useEffect(() => {
    loggerOpenRef.current = loggerOpen;
  }, [loggerOpen]);

  useEffect(() => {
    viewMode3DRef.current = viewMode3D;
  }, [viewMode3D]);

  useEffect(() => {
    basemapRef.current = basemap;
  }, [basemap]);

  // Load real field sound sessions and community sightings with locations/photos
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/sound-sessions')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; sessions?: OnlineSoundSessionRecord[] } | null) => {
        if (!cancelled && data?.ok && Array.isArray(data.sessions)) {
          setSoundSessions(data.sessions);
        }
      })
      .catch(() => {});

    void fetch('/api/sightings')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; sightings?: UserSighting[] } | null) => {
        if (!cancelled && data?.ok && Array.isArray(data.sightings)) {
          setPublicSightings(data.sightings);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  // Combine local user sightings + public sightings cleanly (prefer local record if duplicate ID)
  const allSightings = useMemo(() => {
    const map = new Map<string, UserSighting>();
    publicSightings.forEach((s) => map.set(s.id, s));
    userSightings.forEach((s) => map.set(s.id, s));
    return Array.from(map.values()).sort((a, b) => b.observedAt.localeCompare(a.observedAt));
  }, [publicSightings, userSightings]);

  const geolocatedSoundSessions = useMemo(
    () =>
      soundSessions.filter(
        (s): s is OnlineSoundSessionRecord & { lat: number; lng: number } =>
          typeof s.lat === 'number' &&
          Number.isFinite(s.lat) &&
          typeof s.lng === 'number' &&
          Number.isFinite(s.lng)
      ),
    [soundSessions]
  );

  const activeLandmark = useMemo(
    () =>
      CORRIDOR_LANDMARKS.find((s) => s.id === activeLandmarkId) ??
      CORRIDOR_LANDMARKS.find((s) => s.id === 'cahuil') ??
      CORRIDOR_LANDMARKS[0],
    [activeLandmarkId]
  );

  const activeSighting = useMemo(
    () => allSightings.find((s) => s.id === selectedSightingId) ?? null,
    [allSightings, selectedSightingId]
  );

  const activeSoundSession = useMemo(
    () => soundSessions.find((s) => s.id === selectedSoundSessionId) ?? null,
    [soundSessions, selectedSoundSessionId]
  );

  const activeSightingSpecies = useMemo(() => {
    if (!activeSighting) return null;
    return speciesList.find((s) => s.id === activeSighting.speciesId) ?? null;
  }, [activeSighting, speciesList]);

  const activeSightingSound = useMemo(() => {
    if (!activeSighting?.soundSessionId) return null;
    return soundSessions.find((s) => s.id === activeSighting.soundSessionId) ?? null;
  }, [activeSighting, soundSessions]);

  // Nearby real listening sessions & photo sightings for selected landmark
  const nearbySoundSessions = useMemo(
    () =>
      geolocatedSoundSessions.filter(
        (s) =>
          s.locality.toLowerCase().includes(activeLandmark.localityTag.toLowerCase()) ||
          haversineKm(s.lat, s.lng, activeLandmark.lat, activeLandmark.lng) <= 3.5
      ),
    [geolocatedSoundSessions, activeLandmark]
  );

  const nearbySightings = useMemo(
    () =>
      allSightings.filter(
        (s) =>
          s.locality.toLowerCase().includes(activeLandmark.localityTag.toLowerCase()) ||
          haversineKm(s.lat, s.lng, activeLandmark.lat, activeLandmark.lng) <= 3.5
      ),
    [allSightings, activeLandmark]
  );

  const focusCameraOnCoords = (lat: number, lng: number, zoom = 14) => {
    const map = mapInstanceRef.current;
    if (!map) return;
    map.flyTo({
      center: [lng, lat],
      zoom,
      pitch: viewMode3DRef.current ? 60 : 0,
      bearing: viewMode3DRef.current ? -20 : 0,
      padding: MAP_CAMERA_PADDING,
      essential: true,
    });
  };

  // Sync deep-link selections if provided
  useEffect(() => {
    if (initialSightingId) {
      const found = allSightings.find((s) => s.id === initialSightingId);
      if (found) {
        setSelectedSightingId(found.id);
        setSelectedSoundSessionId(null);
        focusCameraOnCoords(found.lat, found.lng, 14);
      }
    }
  }, [initialSightingId, allSightings]);

  useEffect(() => {
    if (initialSoundSessionId) {
      const found = geolocatedSoundSessions.find((s) => s.id === initialSoundSessionId);
      if (found) {
        setSelectedSoundSessionId(found.id);
        setSelectedSightingId(null);
        focusCameraOnCoords(found.lat, found.lng, 14);
      }
    }
  }, [initialSoundSessionId, geolocatedSoundSessions]);

  // Initialize single persistent MapLibre GL instance once (illustrated + satellite + DEM terrain)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    let cancelled = false;
    let map: maplibregl.Map | null = null;
    let resizeTimer: number | null = null;
    let tileErrorCount = 0;

    const initMap = async () => {
      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          await window.caches.delete('anida-map-tiles');
        } catch {
          // Ignore legacy cache cleanup errors
        }
      }
      if (cancelled || !mapContainerRef.current || mapInstanceRef.current) return;

      try {
        map = new maplibregl.Map({
          container: mapContainerRef.current,
          center: [-71.976, -34.455],
          zoom: 11,
          pitch: 0,
          bearing: 0,
          maxPitch: 85,
          style: {
            version: 8,
            sources: {
              'basemap-illustrated': {
                type: 'raster',
                tiles: [
                  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
                ],
                tileSize: 256,
                maxzoom: 18,
                attribution: 'Tiles © Esri',
              },
              'basemap-satellite': {
                type: 'raster',
                tiles: [
                  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                ],
                tileSize: 256,
                maxzoom: 18,
                attribution: 'Imagery © Esri',
              },
              'terrain-dem': {
                type: 'raster-dem',
                tiles: [
                  'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
                ],
                tileSize: 256,
                encoding: 'terrarium',
                maxzoom: 15,
              },
            },
            layers: [
              {
                id: 'layer-illustrated',
                type: 'raster',
                source: 'basemap-illustrated',
                layout: {
                  visibility: basemapRef.current === 'light' ? 'visible' : 'none',
                },
              },
              {
                id: 'layer-satellite',
                type: 'raster',
                source: 'basemap-satellite',
                layout: {
                  visibility: basemapRef.current === 'satellite' ? 'visible' : 'none',
                },
              },
            ],
            sky: {
              'sky-color': '#d8e6ea',
              'horizon-color': '#f7f4eb',
              'fog-color': '#efe8d6',
              'sky-horizon-blend': 0.5,
              'horizon-fog-blend': 0.6,
              'fog-ground-blend': 0.75,
            },
          },
        });
      } catch {
        if (!cancelled) {
          setStatusMsg('No se pudo inicializar el visor cartográfico WebGL en este navegador.');
        }
        return;
      }

      map.addControl(
        new maplibregl.NavigationControl({
          showCompass: true,
          showZoom: true,
          visualizePitch: true,
        }),
        'top-left'
      );

      map.on('error', () => {
        tileErrorCount += 1;
        if (tileErrorCount === 8 && !cancelled) {
          setStatusMsg('Algunas teselas del mapa no cargaron desde la red en este momento.');
        }
      });

      map.on('load', () => {
        if (!map || cancelled) return;
        try {
          map.addSource('corridor-roads', {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: CORRIDOR_ROAD_SEGMENTS.map((seg) => ({
                type: 'Feature',
                properties: { id: seg.id, name: seg.name },
                geometry: {
                  type: 'LineString',
                  coordinates: seg.coords.map(([lat, lng]) => [lng, lat]),
                },
              })),
            },
          });
          map.addLayer({
            id: 'corridor-roads-casing',
            type: 'line',
            source: 'corridor-roads',
            layout: {
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-color': '#1b362d',
              'line-width': 4.2,
              'line-opacity': 0.5,
            },
          });
          map.addLayer({
            id: 'corridor-roads-line',
            type: 'line',
            source: 'corridor-roads',
            layout: {
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-color': '#c8a642',
              'line-width': 2.4,
              'line-dasharray': [2.5, 2],
              'line-opacity': 0.92,
            },
          });

          const startPt = CORRIDOR_FLIGHT_PATH.coords[0] ?? [-71.90478, -34.481836];
          map.addSource('flight-pulse', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'Point',
                coordinates: startPt,
              },
            },
          });
          map.addLayer({
            id: 'flight-pulse-halo',
            type: 'circle',
            source: 'flight-pulse',
            paint: {
              'circle-radius': 15,
              'circle-color': '#e7d598',
              'circle-blur': 0.9,
              'circle-opacity': 0.68,
            },
          });
          map.addLayer({
            id: 'flight-pulse-core',
            type: 'circle',
            source: 'flight-pulse',
            paint: {
              'circle-radius': 5.2,
              'circle-color': '#c8a642',
              'circle-stroke-width': 1.8,
              'circle-stroke-color': '#fffdf9',
              'circle-opacity': 0.98,
            },
          });
        } catch {
          // Ignore non-critical road overlay errors
        }

        if (map.getLayer('layer-illustrated')) {
          map.setLayoutProperty(
            'layer-illustrated',
            'visibility',
            basemapRef.current === 'light' ? 'visible' : 'none'
          );
        }
        if (map.getLayer('layer-satellite')) {
          map.setLayoutProperty(
            'layer-satellite',
            'visibility',
            basemapRef.current === 'satellite' ? 'visible' : 'none'
          );
        }
        if (viewMode3DRef.current) {
          map.setTerrain({ source: 'terrain-dem', exaggeration: 1.6 });
          map.fitBounds(CORRIDOR_BOUNDS, {
            padding: MAP_CAMERA_PADDING,
            pitch: 60,
            bearing: -20,
            duration: 0,
            maxZoom: 12,
          });
        } else if (!initialSightingId && !initialSoundSessionId) {
          map.fitBounds(CORRIDOR_BOUNDS, {
            padding: MAP_CAMERA_PADDING,
            duration: 0,
            maxZoom: 12,
          });
        }
        setMapReady(true);
      });

      map.on('click', (ev: maplibregl.MapMouseEvent) => {
        if (!loggerOpenRef.current) return;
        const lat = Number(ev.lngLat.lat.toFixed(6));
        const lng = Number(ev.lngLat.lng.toFixed(6));
        setLogLat(lat);
        setLogLng(lng);
        setLogSource('manual');

        let nearest =
          CORRIDOR_LANDMARKS.find((l) => l.id === 'cahuil') ?? CORRIDOR_LANDMARKS[0];
        let minD = Number.POSITIVE_INFINITY;
        CORRIDOR_LANDMARKS.forEach((loc) => {
          const d = Math.hypot(loc.lat - lat, loc.lng - lng);
          if (d < minD) {
            minD = d;
            nearest = loc;
          }
        });
        setLogLocality(nearest.localityTag);
        setStatusMsg(`Punto exacto fijado en el mapa: ${formatCoords(lat, lng)}`);
      });

      mapInstanceRef.current = map;
      resizeTimer = window.setTimeout(() => {
        map?.resize();
      }, 150);
    };

    void initMap();

    return () => {
      cancelled = true;
      if (resizeTimer !== null) window.clearTimeout(resizeTimer);
      mapMarkersRef.current.forEach((m) => m.remove());
      mapMarkersRef.current = [];
      draftMarkerRef.current?.remove();
      draftMarkerRef.current = null;
      if (map) {
        map.remove();
      }
      mapInstanceRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Instant basemap switching without destroying or recreating the map
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    if (map.getLayer('layer-illustrated')) {
      map.setLayoutProperty(
        'layer-illustrated',
        'visibility',
        basemap === 'light' ? 'visible' : 'none'
      );
    }
    if (map.getLayer('layer-satellite')) {
      map.setLayoutProperty(
        'layer-satellite',
        'visibility',
        basemap === 'satellite' ? 'visible' : 'none'
      );
    }
  }, [basemap, mapReady]);

  // Instant 2D Plano <-> 3D Relieve switching using always-loaded AWS Terrarium DEM
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    if (!hasToggled3DRef.current && !viewMode3D) {
      return;
    }
    hasToggled3DRef.current = true;

    if (viewMode3D) {
      map.setTerrain({ source: 'terrain-dem', exaggeration: 1.6 });
      if (!isTourActiveRef.current) {
        map.easeTo({ pitch: 60, bearing: -20, padding: MAP_CAMERA_PADDING, duration: 650 });
      }
    } else {
      map.setTerrain(null);
      map.easeTo({ pitch: 0, bearing: 0, padding: MAP_CAMERA_PADDING, duration: 650 });
    }
  }, [viewMode3D, mapReady]);

  // Continuous luminous flight pulse along the corridor road loop
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    let rafId = 0;
    let startTs = 0;
    let lastUpdateTs = 0;
    const LOOP_DURATION_MS = 34000;

    const tick = (now: number) => {
      if (!startTs) startTs = now;
      if (now - lastUpdateTs >= 32) {
        lastUpdateTs = now;
        const src = map.getSource('flight-pulse') as maplibregl.GeoJSONSource | undefined;
        if (src) {
          const progress = ((now - startTs) % LOOP_DURATION_MS) / LOOP_DURATION_MS;
          const coord = interpolateFlightPoint(CORRIDOR_FLIGHT_PATH, progress);
          src.setData({
            type: 'Feature',
            properties: {},
            geometry: {
              type: 'Point',
              coordinates: coord,
            },
          });
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mapReady]);

  // Cinematic "Sobrevuelo 3D" guided tour visiting every corridor sector every 3.5s
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!isTourActive || !map || !mapReady) return;

    const flyToSector = (idx: number) => {
      const landmark = CORRIDOR_LANDMARKS[idx % CORRIDOR_LANDMARKS.length];
      if (!landmark) return;
      if (!map.getTerrain()) {
        map.setTerrain({ source: 'terrain-dem', exaggeration: 1.6 });
      }
      setSelectedSightingId(null);
      setSelectedSoundSessionId(null);
      setActiveLandmarkId(landmark.id);
      const bearing = -34 + (idx % CORRIDOR_LANDMARKS.length) * 14;
      map.flyTo({
        center: [landmark.lng, landmark.lat],
        zoom: 13.4,
        pitch: 62,
        bearing,
        padding: MAP_CAMERA_PADDING,
        duration: 2400,
        essential: true,
      });
    };

    flyToSector(tourStepRef.current);

    const intervalId = window.setInterval(() => {
      tourStepRef.current = (tourStepRef.current + 1) % CORRIDOR_LANDMARKS.length;
      flyToSector(tourStepRef.current);
    }, 3500);

    const stopOnUserInteraction = () => {
      setIsTourActive(false);
    };
    const stopOnMapGesture = (ev: { originalEvent?: unknown }) => {
      if (ev?.originalEvent) {
        setIsTourActive(false);
      }
    };

    const canvas = map.getCanvas();
    canvas.addEventListener('pointerdown', stopOnUserInteraction, { passive: true });
    canvas.addEventListener('touchstart', stopOnUserInteraction, { passive: true });
    canvas.addEventListener('wheel', stopOnUserInteraction, { passive: true });
    map.on('dragstart', stopOnMapGesture);
    map.on('rotatestart', stopOnMapGesture);
    map.on('pitchstart', stopOnMapGesture);

    return () => {
      window.clearInterval(intervalId);
      canvas.removeEventListener('pointerdown', stopOnUserInteraction);
      canvas.removeEventListener('touchstart', stopOnUserInteraction);
      canvas.removeEventListener('wheel', stopOnUserInteraction);
      map.off('dragstart', stopOnMapGesture);
      map.off('rotatestart', stopOnMapGesture);
      map.off('pitchstart', stopOnMapGesture);
    };
  }, [isTourActive, mapReady]);

  // Sync fullscreen / expanded state with Escape key, native fullscreenchange, and MapLibre resize
  useEffect(() => {
    const handleFullscreenChange = () => {
      if (document.fullscreenElement === null) {
        setIsMapExpanded(false);
      }
      window.setTimeout(() => mapInstanceRef.current?.resize(), 80);
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && isMapExpanded) {
        if (document.fullscreenElement === mapStageRef.current && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        }
        setIsMapExpanded(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMapExpanded]);

  useEffect(() => {
    const t1 = window.setTimeout(() => mapInstanceRef.current?.resize(), 60);
    const t2 = window.setTimeout(() => mapInstanceRef.current?.resize(), 220);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isMapExpanded]);

  const handleToggleMapFullscreen = async () => {
    const stage = mapStageRef.current;
    if (!isMapExpanded) {
      setIsMapExpanded(true);
      if (stage?.requestFullscreen) {
        try {
          await stage.requestFullscreen();
        } catch {
          // Graceful CSS fullscreen fallback when iframe blocks native Fullscreen API
        }
      }
    } else {
      setIsMapExpanded(false);
      if (document.fullscreenElement === stage && document.exitFullscreen) {
        try {
          await document.exitFullscreen();
        } catch {
          // Ignore fullscreen exit error
        }
      }
    }
  };

  // Sync interactive HTML markers (landmarks, sound sessions, sightings, Taller ANIDA, GPS) onto MapLibre
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    mapMarkersRef.current.forEach((m) => m.remove());
    mapMarkersRef.current = [];

    const nextMarkers: maplibregl.Marker[] = [];
    const isSameSpot = (lat1: number, lng1: number, lat2: number, lng2: number) =>
      haversineKm(lat1, lng1, lat2, lng2) <= 0.08;

    const matchedSightingIds = new Set<string>();
    const matchedSessionIds = new Set<string>();

    // 1. Corridor Landmarks (8) — anchor circular dot at exact [lng, lat], internal ping span, grouped counter
    CORRIDOR_LANDMARKS.forEach((landmark) => {
      const selected =
        !selectedSightingId && !selectedSoundSessionId && landmark.id === activeLandmarkId;

      const colocatedSightings = allSightings.filter((s) =>
        isSameSpot(s.lat, s.lng, landmark.lat, landmark.lng)
      );
      const colocatedSessions = geolocatedSoundSessions.filter((s) =>
        isSameSpot(s.lat, s.lng, landmark.lat, landmark.lng)
      );
      colocatedSightings.forEach((s) => matchedSightingIds.add(s.id));
      colocatedSessions.forEach((s) => matchedSessionIds.add(s.id));

      const sectorSightingCount = allSightings.filter(
        (s) =>
          isSameSpot(s.lat, s.lng, landmark.lat, landmark.lng) ||
          s.locality.toLowerCase().includes(landmark.localityTag.toLowerCase()) ||
          haversineKm(s.lat, s.lng, landmark.lat, landmark.lng) <= 3.5
      ).length;
      const sectorSessionCount = geolocatedSoundSessions.filter(
        (s) =>
          isSameSpot(s.lat, s.lng, landmark.lat, landmark.lng) ||
          s.locality.toLowerCase().includes(landmark.localityTag.toLowerCase()) ||
          haversineKm(s.lat, s.lng, landmark.lat, landmark.lng) <= 3.5
      ).length;

      const colocatedCount = colocatedSightings.length + colocatedSessions.length;
      const hasActivity = sectorSightingCount + sectorSessionCount > 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'relative block h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0';
      btn.title =
        colocatedCount > 0
          ? `${landmark.name} · ${colocatedCount} registro${colocatedCount > 1 ? 's' : ''} en este punto`
          : hasActivity
            ? `${landmark.name} · Sector con escuchas o avistamientos`
            : landmark.name;

      if (hasActivity) {
        const ping = document.createElement('span');
        ping.className =
          'pointer-events-none absolute inset-0 rounded-full bg-[#c8a642]/75 animate-ping';
        btn.appendChild(ping);
      }

      const dot = document.createElement('span');
      dot.className = selected
        ? 'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#fffdf9] bg-[#c8a642] shadow-md'
        : hasActivity
          ? 'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#fffdf9] bg-[#c8a642] shadow-md'
          : 'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#fffdf9] bg-[#1b362d] shadow-md';
      btn.appendChild(dot);

      const label = document.createElement('span');
      const labelPosClass =
        landmark.labelPlacement === 'bottom'
          ? 'absolute top-full left-1/2 mt-1.5'
          : 'absolute bottom-full left-1/2 mb-1.5';
      label.className = selected
        ? `pointer-events-auto ${labelPosClass} max-w-[165px] -translate-x-1/2 truncate whitespace-nowrap rounded-full border border-[#c8a642] bg-[#1b362d] px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#fffdf9] shadow-md`
        : hasActivity
          ? `pointer-events-auto ${labelPosClass} max-w-[165px] -translate-x-1/2 truncate whitespace-nowrap rounded-full border border-[#c8a642] bg-[#fffdf9]/95 px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#1b362d] shadow-md`
          : `pointer-events-auto ${labelPosClass} max-w-[165px] -translate-x-1/2 truncate whitespace-nowrap rounded-full border border-[#e2dac8] bg-[#fffdf9]/95 px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#1b362d] shadow-md`;
      const baseLabel = landmark.mapLabel ?? landmark.localityTag;
      label.textContent = colocatedCount > 0 ? `${baseLabel} · ${colocatedCount}` : baseLabel;
      btn.appendChild(label);

      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setIsTourActive(false);
        setSelectedSightingId(null);
        setSelectedSoundSessionId(null);
        setActiveLandmarkId(landmark.id);
        map.flyTo({
          center: [landmark.lng, landmark.lat],
          zoom: 13.2,
          pitch: viewMode3DRef.current ? 60 : 0,
          bearing: viewMode3DRef.current ? -20 : 0,
          padding: MAP_CAMERA_PADDING,
          essential: true,
        });
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat([landmark.lng, landmark.lat])
        .addTo(map);
      nextMarkers.push(marker);
    });

    // 2. Standalone Geolocated Sound Sessions (grouped if colocated, skipping sector-colocated pins)
    const remainingSessions = geolocatedSoundSessions.filter(
      (sess) => !matchedSessionIds.has(sess.id)
    );
    const groupedSessions: Array<Array<(typeof remainingSessions)[number]>> = [];
    remainingSessions.forEach((sess) => {
      const existingGroup = groupedSessions.find((g) =>
        isSameSpot(g[0].lat, g[0].lng, sess.lat, sess.lng)
      );
      if (existingGroup) existingGroup.push(sess);
      else groupedSessions.push([sess]);
    });

    groupedSessions.forEach((group) => {
      const primary = group[0];
      const selected = group.some((g) => g.id === selectedSoundSessionId);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'relative block h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0';
      btn.title = `Escucha: ${primary.title} (${primary.locality})`;

      const ping = document.createElement('span');
      ping.className =
        'pointer-events-none absolute inset-0 rounded-full bg-[#23495d]/70 animate-ping';
      btn.appendChild(ping);

      const dot = document.createElement('span');
      dot.className = selected
        ? 'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#c8a642] bg-[#1b362d] shadow-md'
        : 'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#fffdf9] bg-[#23495d] shadow-md';
      btn.appendChild(dot);

      const label = document.createElement('span');
      label.className = selected
        ? 'pointer-events-auto absolute bottom-full left-1/2 mb-1.5 max-w-[175px] -translate-x-1/2 truncate whitespace-nowrap rounded-lg border border-[#c8a642] bg-[#1b362d] px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#fffdf9] shadow-md'
        : 'pointer-events-auto absolute bottom-full left-1/2 mb-1.5 max-w-[175px] -translate-x-1/2 truncate whitespace-nowrap rounded-lg border border-[#fffdf9] bg-[#23495d] px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#fffdf9] shadow-md';
      label.textContent =
        group.length > 1 ? `🎙 ${primary.title} · ${group.length}` : `🎙 ${primary.title}`;
      btn.appendChild(label);

      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setIsTourActive(false);
        setSelectedSoundSessionId(primary.id);
        setSelectedSightingId(null);
        map.flyTo({
          center: [primary.lng, primary.lat],
          zoom: 14,
          pitch: viewMode3DRef.current ? 60 : 0,
          bearing: viewMode3DRef.current ? -20 : 0,
          padding: MAP_CAMERA_PADDING,
          essential: true,
        });
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat([primary.lng, primary.lat])
        .addTo(map);
      nextMarkers.push(marker);
    });

    // 3. Standalone Sightings (grouped if colocated, skipping sector-colocated pins to prevent overlaps)
    const remainingSightings = allSightings.filter((s) => !matchedSightingIds.has(s.id));
    const groupedSightings: Array<Array<UserSighting>> = [];
    remainingSightings.forEach((sighting) => {
      const existingGroup = groupedSightings.find((g) =>
        isSameSpot(g[0].lat, g[0].lng, sighting.lat, sighting.lng)
      );
      if (existingGroup) existingGroup.push(sighting);
      else groupedSightings.push([sighting]);
    });

    groupedSightings.forEach((group) => {
      const primary = group[0];
      const selected = group.some((g) => g.id === selectedSightingId);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'relative block h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0';
      btn.title = `${primary.commonName} · ${primary.locality}${primary.albumCode ? ` · ${primary.albumCode}` : ''}`;

      const ping = document.createElement('span');
      ping.className =
        'pointer-events-none absolute inset-0 rounded-full bg-[#c8a642]/70 animate-ping';
      btn.appendChild(ping);

      const dot = document.createElement('span');
      dot.className = selected
        ? 'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#1b362d] bg-[#c8a642] shadow-md'
        : 'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#fffdf9] bg-[#c8a642] shadow-md';
      btn.appendChild(dot);

      const label = document.createElement('span');
      label.className = selected
        ? 'pointer-events-auto absolute bottom-full left-1/2 mb-1.5 max-w-[175px] -translate-x-1/2 truncate whitespace-nowrap rounded-lg border-2 border-[#1b362d] bg-[#f8efd4] px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#1b362d] shadow-md'
        : 'pointer-events-auto absolute bottom-full left-1/2 mb-1.5 max-w-[175px] -translate-x-1/2 truncate whitespace-nowrap rounded-lg border border-[#c8a642] bg-[#fffdf9]/95 px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#1b362d] shadow-md';
      label.textContent =
        group.length > 1 ? `${primary.commonName} · ${group.length}` : primary.commonName;
      btn.appendChild(label);

      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setIsTourActive(false);
        setSelectedSightingId(primary.id);
        setSelectedSoundSessionId(null);
        map.flyTo({
          center: [primary.lng, primary.lat],
          zoom: 14,
          pitch: viewMode3DRef.current ? 60 : 0,
          bearing: viewMode3DRef.current ? -20 : 0,
          padding: MAP_CAMERA_PADDING,
          essential: true,
        });
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat([primary.lng, primary.lat])
        .addTo(map);
      nextMarkers.push(marker);
    });

    // 4. Taller ANIDA marker (positioned cleanly below dot if colocated with a sector like Pañul)
    if (workshopContact) {
      const colocatedWithSector = CORRIDOR_LANDMARKS.some((l) =>
        isSameSpot(l.lat, l.lng, workshopContact.lat, workshopContact.lng)
      );

      const wEl = document.createElement('button');
      wEl.type = 'button';
      wEl.className = 'relative block h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0';
      wEl.title = `Taller ANIDA · ${workshopContact.sector}`;

      const dot = document.createElement('span');
      dot.className =
        'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#c8a642] bg-[#8c5a3c] shadow-md';
      wEl.appendChild(dot);

      const label = document.createElement('span');
      label.className = colocatedWithSector
        ? 'pointer-events-auto absolute top-full left-1/2 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#c8a642] bg-[#8c5a3c] px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#fffdf9] shadow-md'
        : 'pointer-events-auto absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#c8a642] bg-[#8c5a3c] px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#fffdf9] shadow-md';
      label.textContent = 'Taller ANIDA';
      wEl.appendChild(label);

      wEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setIsTourActive(false);
        setStatusMsg(
          `Taller ANIDA · ${workshopContact.sector}${workshopContact.whatsapp ? ` · WhatsApp: ${workshopContact.whatsapp}` : ''}`
        );
        map.flyTo({
          center: [workshopContact.lng, workshopContact.lat],
          zoom: 14,
          pitch: viewMode3DRef.current ? 60 : 0,
          bearing: viewMode3DRef.current ? -20 : 0,
          padding: MAP_CAMERA_PADDING,
          essential: true,
        });
      });
      const wMarker = new maplibregl.Marker({ element: wEl, anchor: 'center' })
        .setLngLat([workshopContact.lng, workshopContact.lat])
        .addTo(map);
      nextMarkers.push(wMarker);
    }

    // 5. Current user GPS dot
    if (currentGps) {
      const gpsEl = document.createElement('div');
      gpsEl.className = 'relative h-3.5 w-3.5';
      gpsEl.title = 'Tu posición GPS';
      const gpsPing = document.createElement('span');
      gpsPing.className =
        'pointer-events-none absolute inset-0 rounded-full bg-[#23495d]/65 animate-ping';
      const gpsDot = document.createElement('span');
      gpsDot.className =
        'relative z-10 block h-3.5 w-3.5 rounded-full border-2 border-[#fffdf9] bg-[#23495d] shadow-md';
      gpsEl.appendChild(gpsPing);
      gpsEl.appendChild(gpsDot);
      const gMarker = new maplibregl.Marker({ element: gpsEl, anchor: 'center' })
        .setLngLat([currentGps.lng, currentGps.lat])
        .addTo(map);
      nextMarkers.push(gMarker);
    }

    mapMarkersRef.current = nextMarkers;
  }, [
    mapReady,
    allSightings,
    geolocatedSoundSessions,
    activeLandmarkId,
    selectedSightingId,
    selectedSoundSessionId,
    workshopContact,
    currentGps,
  ]);

  // Draggable draft marker while choosing exact spot on map
  useEffect(() => {
    const map = mapInstanceRef.current;
    draftMarkerRef.current?.remove();
    draftMarkerRef.current = null;
    if (!map || !loggerOpen) return;

    const dEl = document.createElement('div');
    dEl.className = 'relative h-4 w-4 cursor-grab';
    const dDot = document.createElement('span');
    dDot.className =
      'relative z-10 block h-4 w-4 rounded-full border-2 border-[#fffdf9] bg-[#8c5a3c] shadow-md';
    const dLabel = document.createElement('span');
    dLabel.className =
      'pointer-events-none absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#fffdf9] bg-[#8c5a3c] px-2.5 py-0.5 font-sans-ui text-[10px] font-bold text-[#fffdf9] shadow-md';
    dLabel.textContent = 'Nuevo punto aquí';
    dEl.appendChild(dDot);
    dEl.appendChild(dLabel);

    const marker = new maplibregl.Marker({
      element: dEl,
      anchor: 'center',
      draggable: true,
    })
      .setLngLat([logLng, logLat])
      .addTo(map);

    marker.on('dragend', () => {
      const lngLat = marker.getLngLat();
      setLogLat(Number(lngLat.lat.toFixed(6)));
      setLogLng(Number(lngLat.lng.toFixed(6)));
    });

    draftMarkerRef.current = marker;
    return () => {
      marker.remove();
    };
  }, [mapReady, loggerOpen, logLat, logLng]);

  const handleLocateUser = () => {
    setIsTourActive(false);
    if (!navigator.geolocation) {
      setStatusMsg('Este navegador no soporta geolocalización GPS.');
      return;
    }
    setStatusMsg('Buscando tu ubicación exacta en terreno...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCurrentGps({ lat, lng });

        let nearest =
          CORRIDOR_LANDMARKS.find((l) => l.id === 'cahuil') ?? CORRIDOR_LANDMARKS[0];
        let minD = Number.POSITIVE_INFINITY;
        CORRIDOR_LANDMARKS.forEach((loc) => {
          const d = Math.hypot(loc.lat - lat, loc.lng - lng);
          if (d < minD) {
            minD = d;
            nearest = loc;
          }
        });
        setActiveLandmarkId(nearest.id);
        setSelectedSightingId(null);
        setSelectedSoundSessionId(null);
        focusCameraOnCoords(lat, lng, 14);
        setStatusMsg(`Ubicación detectada cerca de ${nearest.name} (${formatCoords(lat, lng)}).`);
      },
      () => {
        setStatusMsg('No se pudo obtener el GPS; puedes hacer clic directo en el mapa.');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleResetCorridor = () => {
    setIsTourActive(false);
    setSelectedSightingId(null);
    setSelectedSoundSessionId(null);
    setActiveLandmarkId('cahuil');
    mapInstanceRef.current?.fitBounds(CORRIDOR_BOUNDS, {
      padding: MAP_CAMERA_PADDING,
      pitch: viewMode3D ? 60 : 0,
      bearing: viewMode3D ? -20 : 0,
      duration: 700,
      maxZoom: 12,
      essential: true,
    });
    setStatusMsg('Vista completa del corredor vial Secano Costero restaurada.');
  };

  const handleOpenSightingLoggerHere = () => {
    setLoggerOpen(true);
    setStatusMsg('Haz clic en cualquier punto del mapa o usa tu GPS para fijar dónde ocurrió el acontecimiento.');
    setLogLocality(activeLandmark.localityTag);
    setLogLat(currentGps?.lat ?? activeLandmark.lat);
    setLogLng(currentGps?.lng ?? activeLandmark.lng);
    setLogSource(currentGps ? 'gps' : 'manual');

    if (navigator.geolocation) {
      setLocatingForForm(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          setCurrentGps({ lat, lng });
          setLogLat(lat);
          setLogLng(lng);
          setLogSource('gps');

          let nearest =
            CORRIDOR_LANDMARKS.find((l) => l.id === 'cahuil') ?? CORRIDOR_LANDMARKS[0];
          let minD = Number.POSITIVE_INFINITY;
          CORRIDOR_LANDMARKS.forEach((loc) => {
            const d = Math.hypot(loc.lat - lat, loc.lng - lng);
            if (d < minD) {
              minD = d;
              nearest = loc;
            }
          });
          setLogLocality(nearest.localityTag);
          setLocatingForForm(false);
        },
        () => {
          setLocatingForForm(false);
        },
        { enableHighAccuracy: true, timeout: 4500 }
      );
    }
  };

  const handleFieldPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressFieldPhoto(file);
      setLogPhotoDataUrl(compressed);
    } catch {
      setStatusMsg('No se pudo procesar esa fotografía.');
    }
  };

  const handleSaveSighting = async (e: React.FormEvent) => {
    e.preventDefault();
    const sp = speciesList.find((s) => s.id === logSpeciesId) ?? speciesList[0];
    if (!sp) return;

    setSavingEvent(true);
    const id = `AV-${Date.now().toString(36).toUpperCase()}`;
    const newSighting: UserSighting = {
      id,
      speciesId: sp.id,
      commonName: sp.commonName,
      scientificName: sp.scientificName,
      plateNumber: sp.plateNumber,
      locality: logLocality,
      lat: logLat,
      lng: logLng,
      observedAt: new Date().toISOString(),
      notes: logNotes.trim(),
      source: logSource,
      photoDataUrl: logPhotoDataUrl,
      soundSessionId: logSoundSessionId || undefined,
      synced: false,
    };

    // Publish to community sightings store so shared links work across visitors
    try {
      const res = await fetch('/api/sightings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSighting),
      });
      if (res.ok) {
        const data = (await res.json()) as { sighting?: UserSighting };
        if (data.sighting) {
          newSighting.synced = true;
          setPublicSightings((prev) => [data.sighting!, ...prev.filter((p) => p.id !== data.sighting!.id)]);
        }
      }
    } catch {
      // Keep local copy even offline
    } finally {
      setSavingEvent(false);
    }

    onAddSighting(newSighting);
    setSelectedSightingId(newSighting.id);
    setSelectedSoundSessionId(null);
    setLoggerOpen(false);
    setLogNotes('');
    setLogPhotoDataUrl(undefined);
    setLogSoundSessionId('');
    setStatusMsg(`Lugar marcado y compartido en ${logLocality} (${formatCoords(logLat, logLng)}).`);
    focusCameraOnCoords(newSighting.lat, newSighting.lng, 14);
  };

  const handleShareSpotLink = async (params: {
    title: string;
    subtitle: string;
    lat: number;
    lng: number;
    sightingId?: string;
    sessionId?: string;
  }) => {
    const url = new URL(window.location.origin);
    url.searchParams.set('tab', 'territorio');
    if (params.sightingId) url.searchParams.set('sighting', params.sightingId);
    if (params.sessionId) url.searchParams.set('session', params.sessionId);

    const shareUrl = url.toString();
    const mapsUrl = `https://www.google.com/maps?q=${params.lat},${params.lng}`;
    const text = `${params.title} — ${params.subtitle}\nUbicación exacta en ANIDA: ${shareUrl}\nMapa GPS: ${mapsUrl}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: params.title, text, url: shareUrl });
        setStatusMsg('Lugar compartido correctamente.');
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      setStatusMsg('Enlace del lugar y coordenadas copiadas al portapapeles.');
    } catch {
      setStatusMsg(shareUrl);
    }
  };

  const handleExportCsv = () => {
    if (allSightings.length === 0) return;
    const csv = sightingsToCsv(allSightings);
    downloadTextFile(
      `ANIDA-lugares-${new Date().toISOString().slice(0, 10)}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleExportGeoJson = () => {
    if (allSightings.length === 0) return;
    const geo = sightingsToGeoJson(allSightings);
    downloadTextFile(
      `ANIDA-lugares-${new Date().toISOString().slice(0, 10)}.geojson`,
      geo,
      'application/geo+json;charset=utf-8'
    );
  };

  const openPostcardForSighting = (sighting: UserSighting) => {
    const sp = speciesList.find((s) => s.id === sighting.speciesId) ?? null;
    const url = new URL(window.location.origin);
    url.searchParams.set('tab', 'territorio');
    url.searchParams.set('sighting', sighting.id);

    setPostcardDraft({
      species: sp,
      commonName: sp?.commonName || sighting.commonName,
      scientificName: sp?.scientificName || sighting.scientificName,
      plateNumber: sp?.plateNumber || sighting.plateNumber,
      locality: sighting.locality,
      observedAt: sighting.observedAt,
      coordsLabel: formatCoords(sighting.lat, sighting.lng),
      notes: sighting.notes,
      customPhotoDataUrl: sighting.photoDataUrl,
      detectionSource: sighting.soundSessionId ? 'bioacoustic' : 'field',
      shareUrl: url.toString(),
    });
  };

  const openPostcardForSoundSession = (sess: OnlineSoundSessionRecord) => {
    const primarySp = sess.species[0];
    const anidaSp = primarySp?.anidaSpeciesId
      ? speciesList.find((s) => s.id === primarySp.anidaSpeciesId) ?? null
      : null;
    const url = new URL(window.location.origin);
    url.searchParams.set('session', sess.id);

    setPostcardDraft({
      species: anidaSp,
      commonName: primarySp?.commonName || sess.title,
      scientificName: primarySp?.scientificName || `Escucha en ${sess.locality}`,
      plateNumber: anidaSp?.plateNumber || primarySp?.plateNumber || undefined,
      locality: sess.locality,
      observedAt: sess.recordedAt,
      coordsLabel:
        typeof sess.lat === 'number' && typeof sess.lng === 'number'
          ? formatCoords(sess.lat, sess.lng)
          : sess.locality,
      notes: `Escucha registrada en terreno (${Math.round(sess.durationSec)}s)`,
      detectionSource: 'bioacoustic',
      shareUrl: url.toString(),
    });
  };

  return (
    <section className="mx-auto max-w-6xl space-y-5 pb-10" aria-labelledby="territorio-heading">
      {/* Header & Territorial Toolbar */}
      <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-[0_6px_22px_-12px_rgba(27,54,45,0.1)] sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#8c5a3c]">
              Corredor Biológico O’Higgins · Lugares, Escuchas y Fotografías
            </p>
            <h2
              id="territorio-heading"
              className="mt-1 font-serif-editorial text-3xl font-semibold text-[#1b362d]"
            >
              Mapa de Acontecimientos en Terreno
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#1b362d]/70 sm:text-sm">
              Explora los lugares exactos donde se han registrado fotografías o escuchas reales con
              el Bioacústico en el corredor vial entre Ciruelos, Pueblo de Pañul, Hito Pañul, Alto
              Ramírez, Salinas de Barrancas, Cáhuil, Punta de Lobos y Pichilemu.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleLocateUser}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3.5 py-2 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642]"
            >
              <Crosshair className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>Mi GPS</span>
            </button>
            <button
              type="button"
              onClick={handleResetCorridor}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-3.5 py-2 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642]"
            >
              <Compass className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>Ver corredor</span>
            </button>
            <button
              type="button"
              onClick={handleOpenSightingLoggerHere}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] shadow-xs transition-colors hover:bg-[#24473c]"
            >
              <Camera className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
              <span>Marcar lugar con foto o escucha</span>
            </button>
          </div>
        </div>

        {/* Layer Switcher & Export Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e2dac8]/70 pt-3">
          <div className="flex items-center gap-1.5" role="group" aria-label="Tipo de mapa">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-[#1b362d]/70">
              <Layers className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>Vista:</span>
            </span>
            <button
              type="button"
              onClick={() => setBasemap('light')}
              className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                basemap === 'light'
                  ? 'bg-[#1b362d] text-[#fffdf9]'
                  : 'border border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d]/80 hover:text-[#1b362d]'
              }`}
            >
              Mapa Ilustrado
            </button>
            <button
              type="button"
              onClick={() => setBasemap('satellite')}
              className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                basemap === 'satellite'
                  ? 'bg-[#1b362d] text-[#fffdf9]'
                  : 'border border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d]/80 hover:text-[#1b362d]'
              }`}
            >
              Satélite Real
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={allSightings.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] disabled:opacity-45"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportGeoJson}
              disabled={allSightings.length === 0}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] disabled:opacity-45"
            >
              <FileJson className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>GeoJSON</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-[#8c5a3c]">
            <Check className="h-3.5 w-3.5 shrink-0 text-[#1b362d]" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}
      </div>

      {/* Interactive Event Logger Panel */}
      {loggerOpen && (
        <form
          onSubmit={(e) => void handleSaveSighting(e)}
          className="rounded-2xl border border-[#c8a642] bg-[#fffdf9] p-5 shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="font-serif-editorial text-2xl font-semibold text-[#1b362d]">
                Marcar punto exacto de fotografía o escucha
              </h3>
              <p className="mt-0.5 text-xs text-[#1b362d]/70">
                Haz clic directamente en el mapa o arrastra el marcador cobrizo para ubicar el lugar
                exacto ({formatCoords(logLat, logLng)}){locatingForForm ? ' · Buscando GPS...' : ''}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLoggerOpen(false)}
              aria-label="Cerrar formulario"
              className="rounded-lg p-1.5 text-[#1b362d]/60 hover:bg-[#f7f4eb]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className={`mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 ${soundSessions.length > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
            <div>
              <label className="block text-[11px] font-semibold text-[#1b362d]/80">
                Especie vista o escuchada
              </label>
              <select
                value={logSpeciesId}
                onChange={(e) => setLogSpeciesId(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              >
                {speciesList.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.plateNumber} · {sp.commonName} ({sp.scientificName})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#1b362d]/80">
                Sector de referencia
              </label>
              <select
                value={logLocality}
                onChange={(e) => setLogLocality(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              >
                {CORRIDOR_LANDMARKS.map((loc) => (
                  <option key={loc.id} value={loc.localityTag}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#1b362d]/80">
                Fotografía del lugar o acontecimiento
              </label>
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-medium text-[#1b362d] hover:border-[#c8a642]"
                >
                  <Camera className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                  <span>{logPhotoDataUrl ? 'Foto lista' : 'Tomar / subir foto'}</span>
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => void handleFieldPhotoChange(e)}
                  className="hidden"
                />
              </div>
            </div>

            {soundSessions.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-[#1b362d]/80">
                  Vincular escucha del Bioacústico (opcional)
                </label>
                <select
                  value={logSoundSessionId}
                  onChange={(e) => setLogSoundSessionId(e.target.value)}
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                >
                  <option value="">Sin audio grabado adjunto</option>
                  {soundSessions.map((sess) => (
                    <option key={sess.id} value={sess.id}>
                      {sess.title} ({Math.round(sess.durationSec)}s)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="mt-3">
            <label className="block text-[11px] font-semibold text-[#1b362d]/80">
              Qué ocurrió en este punto (entorno, hora, observación)
            </label>
            <input
              type="text"
              value={logNotes}
              onChange={(e) => setLogNotes(e.target.value)}
              placeholder="Ej. Bandada alimentándose en la orilla del estero al atardecer..."
              className="mt-1 min-h-[42px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setLoggerOpen(false)}
              className="min-h-[40px] rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-4 py-2 text-xs font-medium text-[#1b362d]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingEvent}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
              <span>{savingEvent ? 'Publicando punto...' : 'Guardar y publicar punto'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Map + Selected Event / Listening / Place Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Unified Persistent MapLibre GL Map Canvas (2D Plano & 3D Relieve) */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 shadow-[0_6px_22px_-12px_rgba(27,54,45,0.08)] lg:col-span-7">
          <div
            ref={mapStageRef}
            className={
              isMapExpanded
                ? 'fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-[#e9e4d4]'
                : 'relative isolate z-0 h-[360px] w-full overflow-hidden rounded-xl border border-[#e2dac8] bg-[#e9e4d4] sm:h-[440px]'
            }
          >
            <div
              ref={mapContainerRef}
              className={
                basemap === 'light'
                  ? 'h-full w-full [&_.maplibregl-canvas]:[filter:sepia(0.18)_brightness(0.98)]'
                  : 'h-full w-full'
              }
            />

            {/* Top-right ANIDA Guided 3D Flyover, 2D/3D Toggle & Fullscreen Expand Controls */}
            <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isTourActive) {
                    setIsTourActive(false);
                    mapInstanceRef.current?.stop();
                  } else {
                    tourStepRef.current = 0;
                    setViewMode3D(true);
                    setIsTourActive(true);
                  }
                }}
                aria-pressed={isTourActive}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold shadow-md backdrop-blur-xs transition-colors ${
                  isTourActive
                    ? 'border-[#c8a642] bg-[#1b362d]/95 text-[#fffdf9] hover:bg-[#24473c]'
                    : 'border-[#c8a642] bg-[#fffdf9]/95 text-[#1b362d] hover:bg-[#f7f4eb]'
                }`}
              >
                <Navigation
                  className={`h-3.5 w-3.5 ${isTourActive ? 'animate-pulse text-[#c8a642]' : 'text-[#8c5a3c]'}`}
                  aria-hidden="true"
                />
                <span>{isTourActive ? 'Detener Sobrevuelo' : 'Sobrevuelo 3D'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (viewMode3D) {
                    setIsTourActive(false);
                  }
                  setViewMode3D((prev) => !prev);
                }}
                aria-pressed={viewMode3D}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c8a642] bg-[#fffdf9]/95 px-3.5 py-1.5 text-xs font-semibold text-[#1b362d] shadow-md backdrop-blur-xs transition-colors hover:bg-[#f7f4eb]"
              >
                {viewMode3D ? (
                  <>
                    <Layers className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Vista 2D Plano</span>
                  </>
                ) : (
                  <>
                    <Mountain className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Vista 3D Relieve</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleMapFullscreen()}
                aria-pressed={isMapExpanded}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c8a642] bg-[#fffdf9]/95 px-3.5 py-1.5 text-xs font-semibold text-[#1b362d] shadow-md backdrop-blur-xs transition-colors hover:bg-[#f7f4eb]"
              >
                {isMapExpanded ? (
                  <>
                    <Minimize2 className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Reducir Mapa</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Ampliar Mapa</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Legend */}
          <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[#1b362d]/75">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#1b362d]" />
              <span>Puntos del camino (7)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#23495d]" />
              <span>Escuchas grabadas ({geolocatedSoundSessions.length})</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#c8a642]" />
              <span>Fotos y avistamientos ({allSightings.length})</span>
            </span>
            {workshopContact && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full border border-[#c8a642] bg-[#8c5a3c]" />
                <span>Taller ANIDA</span>
              </span>
            )}
          </div>

          {/* Quick Jump Landmarks */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {CORRIDOR_LANDMARKS.map((landmark) => {
              const active =
                !selectedSightingId && !selectedSoundSessionId && landmark.id === activeLandmarkId;
              return (
                <button
                  key={landmark.id}
                  type="button"
                  onClick={() => {
                    setIsTourActive(false);
                    setSelectedSightingId(null);
                    setSelectedSoundSessionId(null);
                    setActiveLandmarkId(landmark.id);
                    focusCameraOnCoords(landmark.lat, landmark.lng, 13.2);
                  }}
                  className={`inline-flex min-h-[36px] items-center rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1b362d] text-[#fffdf9]'
                      : 'border border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d]/85 hover:border-[#c8a642]'
                  }`}
                >
                  {landmark.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Selected Real Listening Session, Photo Sighting, or Landmark */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-[0_6px_22px_-12px_rgba(27,54,45,0.08)] lg:col-span-5">
          {activeSoundSession ? (
            <div className="flex h-full flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#23495d]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Escucha registrada en terreno</span>
                  </span>
                  {typeof activeSoundSession.lat === 'number' &&
                    typeof activeSoundSession.lng === 'number' && (
                      <span className="tabular-nums">
                        {formatCoords(activeSoundSession.lat, activeSoundSession.lng)}
                      </span>
                    )}
                </div>

                <h3 className="mt-2 font-serif-editorial text-3xl font-semibold text-[#1b362d]">
                  {activeSoundSession.title}
                </h3>
                <p className="mt-0.5 text-xs text-[#1b362d]/70">
                  {activeSoundSession.locality} ·{' '}
                  {new Date(activeSoundSession.recordedAt).toLocaleDateString('es-CL', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}{' '}
                  · {Math.round(activeSoundSession.durationSec)}s grabados
                </p>

                {/* Audio Player or External Platform Link */}
                {isDirectPlayableAudioUrl(activeSoundSession.audioUrl) ? (
                  <div className="mt-4 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#1b362d]">
                      <Mic className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                      <span>Audio real grabado en este punto</span>
                    </p>
                    <audio
                      controls
                      preload="metadata"
                      src={activeSoundSession.audioUrl}
                      className="w-full"
                    />
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-[#c8a642]/55 bg-[#f8efd4]/60 p-3.5 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#7a5812]">
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      <span>Grabación externa ({getExternalPlatformLabel(activeSoundSession.audioUrl)})</span>
                    </div>
                    <a
                      href={activeSoundSession.audioUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                    >
                      <ExternalLink className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                      <span>Escuchar grabación externa</span>
                    </a>
                  </div>
                )}

                {/* Interactive BirdNET Moments Timeline */}
                <div className="mt-4 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#1b362d]">
                    Momentos de canto detectados ({activeSoundSession.species.reduce((acc, sp) => acc + sp.moments.length, 0)})
                  </p>
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {activeSoundSession.species.flatMap((sp) =>
                      sp.moments.map((m) => ({ ...m, commonName: sp.commonName, colorHex: sp.colorHex }))
                    ).length > 0 ? (
                      activeSoundSession.species.flatMap((sp) =>
                        sp.moments.map((m) => ({ ...m, commonName: sp.commonName, colorHex: sp.colorHex }))
                      ).map((m) => (
                        <span
                          key={m.id}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-1 text-[11px] font-semibold text-[#1b362d]"
                        >
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.colorHex }} />
                          <span>{m.commonName} · {m.timeLabel} ({m.confidence}%)</span>
                        </span>
                      ))
                    ) : (
                      <p className="text-[11px] text-[#1b362d]/65">Sin momentos detallados de BirdNET en esta sesión.</p>
                    )}
                  </div>
                </div>

                {/* Detected Species in this listening */}
                <div className="mt-4 border-t border-[#e2dac8]/80 pt-3">
                  <p className="text-xs font-semibold text-[#1b362d]">
                    Aves reconocidas en esta escucha ({activeSoundSession.species.length})
                  </p>
                  {activeSoundSession.species.length > 0 ? (
                    <ul className="mt-2 max-h-[170px] divide-y divide-[#e2dac8]/60 overflow-y-auto text-xs">
                      {activeSoundSession.species.map((sp) => (
                        <li key={sp.key} className="flex items-center justify-between py-1.5">
                          <span className="font-medium text-[#1b362d]">{sp.commonName}</span>
                          <span className="tabular-nums text-[11px] text-[#8c5a3c]">
                            {sp.bestConfidence}% · {sp.moments.map((m) => m.timeLabel).slice(0, 2).join(', ')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-xs text-[#1b362d]/60">
                      Paisaje sonoro ambiental sin especies etiquetadas aún.
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2 pt-2">
                {onOpenSoundSession && (
                  <button
                    type="button"
                    onClick={() => onOpenSoundSession(activeSoundSession.id)}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                  >
                    <Mic className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                    <span>Abrir espectrograma en Bioacústico</span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      void handleShareSpotLink({
                        title: activeSoundSession.title,
                        subtitle: `Escucha registrada en ${activeSoundSession.locality}`,
                        lat: activeSoundSession.lat ?? activeLandmark.lat,
                        lng: activeSoundSession.lng ?? activeLandmark.lng,
                        sessionId: activeSoundSession.id,
                      })
                    }
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
                  >
                    <Share2 className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Compartir lugar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPostcardForSoundSession(activeSoundSession)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-[#c8a642]/70 bg-[#fffdf9] px-3 py-2 text-xs font-semibold text-[#1b362d] hover:bg-[#f7f4eb]"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    <span>Postal</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedSoundSessionId(null)}
                  className="w-full text-center text-xs font-medium text-[#8c5a3c] hover:underline"
                >
                  Volver a {activeLandmark.name}
                </button>
              </div>
            </div>
          ) : activeSighting ? (
            <div className="flex h-full flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#8c5a3c]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Acontecimiento en terreno</span>
                  </span>
                  <span className="tabular-nums">
                    {formatCoords(activeSighting.lat, activeSighting.lng)}
                  </span>
                </div>

                <h3 className="mt-2 font-serif-editorial text-3xl font-semibold text-[#1b362d]">
                  {activeSightingSpecies?.commonName || activeSighting.commonName}
                </h3>
                <p className="text-xs italic text-[#1b362d]/65">
                  {activeSightingSpecies?.scientificName || activeSighting.scientificName} ·{' '}
                  {activeSighting.locality} ·{' '}
                  {new Date(activeSighting.observedAt).toLocaleDateString('es-CL')}
                </p>
                {activeSighting.albumCode && (
                  <p className="mt-1 inline-flex items-center rounded-md border border-[#c8a642]/60 bg-[#f8efd4] px-2 py-0.5 font-mono text-[10px] font-bold text-[#7a5812]">
                    Álbum {activeSighting.albumCode}
                  </p>
                )}

                {activeSighting.photoDataUrl ? (
                  <img
                    src={activeSighting.photoDataUrl}
                    alt={`Fotografía en ${activeSighting.locality}`}
                    className="mt-3 h-48 w-full rounded-xl border border-[#e2dac8] object-cover"
                  />
                ) : (
                  <div className="mt-3 flex h-28 items-center justify-center rounded-xl border border-dashed border-[#e2dac8] bg-[#f7f4eb]/60 text-xs text-[#1b362d]/60">
                    Punto georreferenciado sin fotografía adjunta
                  </div>
                )}

                {activeSighting.notes && (
                  <p className="mt-3 text-xs leading-relaxed text-[#1b362d]/85">
                    {activeSighting.notes}
                  </p>
                )}

                {activeSightingSound && (
                  <div className="mt-3 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] p-3">
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#1b362d]">
                      <Mic className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                      <span>Escucha real adjunta: {activeSightingSound.title}</span>
                    </p>
                    <audio
                      controls
                      preload="metadata"
                      src={activeSightingSound.audioUrl}
                      className="w-full"
                    />
                    {onOpenSoundSession && (
                      <button
                        type="button"
                        onClick={() => onOpenSoundSession(activeSightingSound.id)}
                        className="mt-2 inline-flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-[#c8a642] bg-[#fffdf9] px-3 text-[11px] font-semibold text-[#1b362d] hover:bg-[#f8efd4]/50"
                      >
                        <Mic className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                        <span>Abrir espectrograma en Bioacústico</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => openPostcardForSighting(activeSighting)}
                  className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                >
                  <ImageIcon className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  <span>Crear Postal de Campo y Compartir</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void handleShareSpotLink({
                      title: `${activeSighting.commonName} en ${activeSighting.locality}`,
                      subtitle: activeSighting.notes || 'Punto de avistamiento en el Secano Costero',
                      lat: activeSighting.lat,
                      lng: activeSighting.lng,
                      sightingId: activeSighting.id,
                    })
                  }
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-4 py-2 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
                >
                  <Share2 className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                  <span>Compartir ubicación exacta</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedSightingId(null)}
                  className="w-full text-center text-xs font-medium text-[#8c5a3c] hover:underline"
                >
                  Volver a {activeLandmark.name}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#8c5a3c]">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sector de referencia</span>
                  </span>
                  <span className="tabular-nums">
                    {formatCoords(activeLandmark.lat, activeLandmark.lng)}
                  </span>
                </div>

                <h3 className="mt-2 font-serif-editorial text-3xl font-semibold text-[#1b362d]">
                  {activeLandmark.name}
                </h3>
                <p className="mt-1 text-xs font-medium text-[#1b362d]/65">
                  {activeLandmark.biome} · {activeLandmark.elevation}
                </p>

                <p className="mt-3 border-t border-[#e2dac8]/80 pt-3 text-xs leading-relaxed text-[#1b362d]/85 sm:text-sm">
                  {activeLandmark.summary}
                </p>

                {/* Real Field Events (Listenings & Photos) near this landmark */}
                <div className="mt-4 border-t border-[#e2dac8]/80 pt-3">
                  <h4 className="font-serif-editorial text-lg font-semibold text-[#1b362d]">
                    Escuchas y fotografías en este sector (
                    {nearbySoundSessions.length + nearbySightings.length})
                  </h4>

                  {nearbySoundSessions.length === 0 && nearbySightings.length === 0 ? (
                    <p className="mt-2 text-xs leading-relaxed text-[#1b362d]/65">
                      Aún no hay fotografías o grabaciones del Bioacústico marcadas en{' '}
                      {activeLandmark.name}. Sé el primero en registrar un acontecimiento aquí.
                    </p>
                  ) : (
                    <ul className="mt-2 max-h-[220px] divide-y divide-[#e2dac8]/60 overflow-y-auto pr-1">
                      {nearbySoundSessions.map((sess) => (
                        <li key={sess.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSoundSessionId(sess.id);
                              setSelectedSightingId(null);
                              focusCameraOnCoords(sess.lat, sess.lng, 14);
                            }}
                            className="flex w-full items-center justify-between gap-2 py-2 text-left text-xs hover:bg-[#f7f4eb]/70"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#23495d]">
                                {sess.title}
                              </p>
                              <p className="truncate text-[11px] text-[#1b362d]/65">
                                Escucha real ({Math.round(sess.durationSec)}s) ·{' '}
                                {sess.species.length} especies
                              </p>
                            </div>
                            <Radio className="h-4 w-4 shrink-0 text-[#23495d]" aria-hidden="true" />
                          </button>
                        </li>
                      ))}

                      {nearbySightings.map((s) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSightingId(s.id);
                              setSelectedSoundSessionId(null);
                              focusCameraOnCoords(s.lat, s.lng, 14);
                            }}
                            className="flex w-full items-center justify-between gap-2 py-2 text-left text-xs hover:bg-[#f7f4eb]/70"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#1b362d]">
                                {s.commonName}
                              </p>
                              <p className="truncate text-[11px] text-[#1b362d]/65">
                                {s.photoDataUrl ? 'Con fotografía · ' : ''}
                                {new Date(s.observedAt).toLocaleDateString('es-CL')}
                                {s.notes ? ` · ${s.notes}` : ''}
                              </p>
                            </div>
                            {s.photoDataUrl ? (
                              <Camera className="h-4 w-4 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
                            ) : (
                              <MapPin className="h-4 w-4 shrink-0 text-[#c8a642]" aria-hidden="true" />
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={handleOpenSightingLoggerHere}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#24473c]"
              >
                <Camera className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                <span>Marcar fotografía o escucha aquí</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Real Recorded Listenings & Photo Sightings Gallery */}
      {(geolocatedSoundSessions.length > 0 || allSightings.length > 0) && (
        <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5">
          <div>
            <h3 className="font-serif-editorial text-2xl font-semibold text-[#1b362d]">
              Puntos marcados en el territorio ({geolocatedSoundSessions.length + allSightings.length})
            </h3>
            <p className="text-xs text-[#1b362d]/65">
              Toca cualquier registro para ubicar el punto exacto donde ocurrió, ver la fotografía o
              reproducir la escucha real grabada en terreno.
            </p>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {geolocatedSoundSessions.map((sess) => (
              <button
                key={sess.id}
                type="button"
                onClick={() => {
                  setSelectedSoundSessionId(sess.id);
                  setSelectedSightingId(null);
                  focusCameraOnCoords(sess.lat, sess.lng, 14);
                }}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  selectedSoundSessionId === sess.id
                    ? 'border-[#23495d] bg-[#f7f4eb]'
                    : 'border-[#e2dac8] bg-[#f7f4eb]/45 hover:border-[#23495d]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#23495d]">
                    Escucha · {sess.locality} · {new Date(sess.recordedAt).toLocaleDateString('es-CL')}
                  </p>
                  <p className="mt-0.5 truncate font-serif-editorial text-lg font-bold text-[#1b362d]">
                    {sess.title}
                  </p>
                  <p className="truncate text-[11px] text-[#1b362d]/65">
                    {Math.round(sess.durationSec)}s · {sess.species.map((sp) => sp.commonName).slice(0, 2).join(', ') || 'Paisaje sonoro'}
                  </p>
                </div>
                <Radio className="mt-1 h-4 w-4 shrink-0 text-[#23495d]" aria-hidden="true" />
              </button>
            ))}

            {allSightings.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setSelectedSightingId(s.id);
                  setSelectedSoundSessionId(null);
                  focusCameraOnCoords(s.lat, s.lng, 14);
                }}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                  selectedSightingId === s.id
                    ? 'border-[#c8a642] bg-[#f7f4eb]'
                    : 'border-[#e2dac8] bg-[#f7f4eb]/45 hover:border-[#c8a642]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-[#8c5a3c]">
                    {s.locality} · {new Date(s.observedAt).toLocaleDateString('es-CL')}
                  </p>
                  <p className="mt-0.5 truncate font-serif-editorial text-lg font-bold text-[#1b362d]">
                    {s.commonName}
                  </p>
                  <p className="truncate text-[11px] italic text-[#1b362d]/65">
                    {s.scientificName}
                  </p>
                  {s.notes && (
                    <p className="mt-1 line-clamp-1 text-[11px] text-[#1b362d]/75">{s.notes}</p>
                  )}
                </div>
                {s.photoDataUrl ? (
                  <img
                    src={s.photoDataUrl}
                    alt={s.commonName}
                    className="h-14 w-14 shrink-0 rounded-lg border border-[#e2dac8] object-cover"
                  />
                ) : (
                  <MapPin className="mt-1 h-4 w-4 shrink-0 text-[#c8a642]" aria-hidden="true" />
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Viral Field Postcard + Environment Photo Modal */}
      {postcardDraft && (
        <FieldPostcardModal
          species={postcardDraft.species}
          commonName={postcardDraft.commonName}
          scientificName={postcardDraft.scientificName}
          plateNumber={postcardDraft.plateNumber}
          isUnlocked={
            postcardDraft.species ? unlockedIds.has(postcardDraft.species.id) : true
          }
          initialLocality={postcardDraft.locality}
          observedAt={postcardDraft.observedAt}
          coordsLabel={postcardDraft.coordsLabel}
          initialNotes={postcardDraft.notes}
          initialPhotoDataUrl={postcardDraft.customPhotoDataUrl}
          detectionSource={postcardDraft.detectionSource}
          initialShareUrl={postcardDraft.shareUrl}
          onClose={() => setPostcardDraft(null)}
        />
      )}
    </section>
  );
};
