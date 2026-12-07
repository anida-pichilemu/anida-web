import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Camera,
  Check,
  Compass,
  Crosshair,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  MapPin,
  Mic,
  Radio,
  Share2,
  X,
} from 'lucide-react';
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
    id: 'panul',
    name: 'Hito Pañul y Cruce Pañul',
    localityTag: 'Pañul',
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

function buildDivIcon(
  kind: 'landmark' | 'listening' | 'sighting' | 'draft',
  selected: boolean,
  label?: string
): L.DivIcon {
  const bg =
    kind === 'sighting'
      ? '#c8a642'
      : kind === 'listening'
        ? '#23495d'
        : kind === 'draft'
          ? '#8c5a3c'
          : selected
            ? '#8c5a3c'
            : '#1b362d';
  const size = selected || kind === 'draft' ? 18 : 14;
  const ring = selected
    ? '0 0 0 5px rgba(200,166,66,0.38)'
    : '0 2px 6px rgba(20,37,31,0.35)';

  return L.divIcon({
    className: 'anida-leaflet-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="position:relative;width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #fffdf9;box-shadow:${ring};cursor:pointer;">${
      label
        ? `<span style="position:absolute;left:50%;bottom:${size + 4}px;transform:translateX(-50%);white-space:nowrap;background:rgba(255,253,249,0.94);color:#1b362d;border:1px solid #e2dac8;border-radius:6px;padding:1px 6px;font-size:10px;font-weight:700;font-family:'Plus Jakarta Sans',sans-serif;pointer-events:none;box-shadow:0 1px 4px rgba(0,0,0,0.08);">${label}</span>`
        : ''
    }</div>`,
  });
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

  // Leaflet refs
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const lightLayerRef = useRef<L.TileLayer | null>(null);
  const satLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const gpsMarkerLayerRef = useRef<L.LayerGroup | null>(null);
  const workshopMarkerLayerRef = useRef<L.LayerGroup | null>(null);
  const draftMarkerLayerRef = useRef<L.LayerGroup | null>(null);
  const loggerOpenRef = useRef<boolean>(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    loggerOpenRef.current = loggerOpen;
  }, [loggerOpen]);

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
    () => CORRIDOR_LANDMARKS.find((s) => s.id === activeLandmarkId) ?? CORRIDOR_LANDMARKS[4],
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

  // Sync deep-link selections if provided
  useEffect(() => {
    if (initialSightingId) {
      const found = allSightings.find((s) => s.id === initialSightingId);
      if (found) {
        setSelectedSightingId(found.id);
        setSelectedSoundSessionId(null);
        mapInstanceRef.current?.setView([found.lat, found.lng], 14, { animate: true });
      }
    }
  }, [initialSightingId, allSightings]);

  useEffect(() => {
    if (initialSoundSessionId) {
      const found = geolocatedSoundSessions.find((s) => s.id === initialSoundSessionId);
      if (found) {
        setSelectedSoundSessionId(found.id);
        setSelectedSightingId(null);
        mapInstanceRef.current?.setView([found.lat, found.lng], 14, { animate: true });
      }
    }
  }, [initialSoundSessionId, geolocatedSoundSessions]);

  // Initialize Leaflet Map once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapInstanceRef.current) return;

    const map = L.map(container, {
      center: [-34.455, -71.976],
      zoom: 11,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    const lightLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        maxNativeZoom: 18,
        attribution: 'Map &copy; Esri, HERE, Garmin, OpenStreetMap',
      }
    );

    const satLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 18,
        attribution: 'Imagery &copy; Esri',
      }
    );

    lightLayer.addTo(map);
    lightLayerRef.current = lightLayer;
    satLayerRef.current = satLayer;

    // Real road network following Ruta I-50, Ruta I-520, Camino a Barrancas y Ruta Costera I-502
    const roadGroup = L.layerGroup().addTo(map);
    CORRIDOR_ROAD_SEGMENTS.forEach((segment) => {
      L.polyline(segment.coords, {
        color: '#1b362d',
        weight: 4.5,
        opacity: 0.45,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(roadGroup);

      const roadLine = L.polyline(segment.coords, {
        color: '#c8a642',
        weight: 2.5,
        dashArray: '6 5',
        opacity: 0.92,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(roadGroup);

      roadLine.bindTooltip(segment.name, {
        sticky: true,
        direction: 'top',
        opacity: 0.92,
      });
    });

    const markersGroup = L.layerGroup().addTo(map);
    const gpsGroup = L.layerGroup().addTo(map);
    const workshopGroup = L.layerGroup().addTo(map);
    const draftGroup = L.layerGroup().addTo(map);
    markersLayerRef.current = markersGroup;
    gpsMarkerLayerRef.current = gpsGroup;
    workshopMarkerLayerRef.current = workshopGroup;
    draftMarkerLayerRef.current = draftGroup;
    mapInstanceRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!loggerOpenRef.current) return;
      const lat = Number(e.latlng.lat.toFixed(6));
      const lng = Number(e.latlng.lng.toFixed(6));
      setLogLat(lat);
      setLogLng(lng);
      setLogSource('manual');

      let nearest = CORRIDOR_LANDMARKS[4];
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

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
      lightLayerRef.current = null;
      satLayerRef.current = null;
      markersLayerRef.current = null;
      gpsMarkerLayerRef.current = null;
      workshopMarkerLayerRef.current = null;
      draftMarkerLayerRef.current = null;
    };
  }, []);

  // Switch basemap layers
  useEffect(() => {
    const map = mapInstanceRef.current;
    const light = lightLayerRef.current;
    const sat = satLayerRef.current;
    if (!map || !light || !sat) return;

    if (basemap === 'satellite') {
      if (map.hasLayer(light)) map.removeLayer(light);
      if (!map.hasLayer(sat)) sat.addTo(map);
    } else {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(light)) light.addTo(map);
    }
  }, [basemap]);

  // Sync landmarks, real sound sessions, and photographic sightings onto Leaflet
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    CORRIDOR_LANDMARKS.forEach((landmark) => {
      const selected =
        !selectedSightingId && !selectedSoundSessionId && landmark.id === activeLandmarkId;
      const marker = L.marker([landmark.lat, landmark.lng], {
        icon: buildDivIcon('landmark', selected, landmark.name),
        title: landmark.name,
      });

      marker.on('click', () => {
        setSelectedSightingId(null);
        setSelectedSoundSessionId(null);
        setActiveLandmarkId(landmark.id);
        mapInstanceRef.current?.panTo([landmark.lat, landmark.lng], { animate: true });
      });

      marker.addTo(group);
    });

    geolocatedSoundSessions.forEach((sess) => {
      const selected = sess.id === selectedSoundSessionId;
      const marker = L.marker([sess.lat, sess.lng], {
        icon: buildDivIcon('listening', selected, selected ? sess.title : undefined),
        title: `Escucha: ${sess.title} (${sess.locality})`,
      });

      marker.on('click', () => {
        setSelectedSoundSessionId(sess.id);
        setSelectedSightingId(null);
        mapInstanceRef.current?.panTo([sess.lat, sess.lng], { animate: true });
      });

      marker.addTo(group);
    });

    allSightings.forEach((sighting) => {
      const selected = sighting.id === selectedSightingId;
      const marker = L.marker([sighting.lat, sighting.lng], {
        icon: buildDivIcon('sighting', selected, selected ? sighting.commonName : undefined),
        title: `${sighting.commonName} · ${sighting.locality}`,
      });

      marker.on('click', () => {
        setSelectedSightingId(sighting.id);
        setSelectedSoundSessionId(null);
        mapInstanceRef.current?.panTo([sighting.lat, sighting.lng], { animate: true });
      });

      marker.addTo(group);
    });
  }, [
    activeLandmarkId,
    selectedSightingId,
    selectedSoundSessionId,
    allSightings,
    geolocatedSoundSessions,
  ]);

  // Draft marker preview while choosing exact spot on map
  useEffect(() => {
    const draftGroup = draftMarkerLayerRef.current;
    if (!draftGroup) return;
    draftGroup.clearLayers();
    if (!loggerOpen) return;

    L.marker([logLat, logLng], {
      icon: buildDivIcon('draft', true, 'Nuevo punto aquí'),
      draggable: true,
    })
      .on('dragend', (ev) => {
        const pos = (ev.target as L.Marker).getLatLng();
        setLogLat(Number(pos.lat.toFixed(6)));
        setLogLng(Number(pos.lng.toFixed(6)));
      })
      .addTo(draftGroup);
  }, [loggerOpen, logLat, logLng]);

  // Sync current user GPS position dot
  useEffect(() => {
    const gpsGroup = gpsMarkerLayerRef.current;
    if (!gpsGroup) return;
    gpsGroup.clearLayers();
    if (!currentGps) return;

    L.circleMarker([currentGps.lat, currentGps.lng], {
      radius: 8,
      color: '#fffdf9',
      weight: 2.5,
      fillColor: '#23495d',
      fillOpacity: 0.95,
    })
      .bindTooltip('Tu posición GPS', { direction: 'top' })
      .addTo(gpsGroup);
  }, [currentGps]);

  // Sync Taller ANIDA workshop contact marker
  useEffect(() => {
    const workshopGroup = workshopMarkerLayerRef.current;
    if (!workshopGroup) return;
    workshopGroup.clearLayers();
    if (!workshopContact) return;

    const icon = L.divIcon({
      className: 'anida-workshop-marker',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      html: `<div style="position:relative;width:20px;height:20px;border-radius:9999px;background:#8c5a3c;border:2.5px solid #c8a642;box-shadow:0 2px 8px rgba(27,54,45,0.4);"></div>`,
    });

    const lines = [
      `<strong style="color:#1b362d;font-size:12px;">Taller ANIDA</strong>`,
      `<span style="color:#8c5a3c;font-size:11px;">${workshopContact.sector}</span>`,
      workshopContact.whatsapp ? `<span style="font-size:11px;">WhatsApp: ${workshopContact.whatsapp}</span>` : '',
      workshopContact.instagram ? `<span style="font-size:11px;">IG: ${workshopContact.instagram}</span>` : '',
    ]
      .filter(Boolean)
      .join('<br/>');

    L.marker([workshopContact.lat, workshopContact.lng], { icon, title: 'Taller ANIDA' })
      .bindPopup(lines)
      .addTo(workshopGroup);
  }, [workshopContact]);

  const handleLocateUser = () => {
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

        let nearest = CORRIDOR_LANDMARKS[4];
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
        mapInstanceRef.current?.setView([lat, lng], 14, { animate: true });
        setStatusMsg(`Ubicación detectada cerca de ${nearest.name} (${formatCoords(lat, lng)}).`);
      },
      () => {
        setStatusMsg('No se pudo obtener el GPS; puedes hacer clic directo en el mapa.');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleResetCorridor = () => {
    setSelectedSightingId(null);
    setSelectedSoundSessionId(null);
    setActiveLandmarkId('cahuil');
    mapInstanceRef.current?.setView([-34.455, -71.976], 11, { animate: true });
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

          let nearest = CORRIDOR_LANDMARKS[4];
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
    mapInstanceRef.current?.setView([newSighting.lat, newSighting.lng], 14, { animate: true });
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
              el Bioacústico en el corredor vial entre Ciruelos, Pañul, Alto Ramírez, Salinas de
              Barrancas, Cáhuil, Punta de Lobos y Pichilemu.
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

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
        {/* Leaflet Interactive Map Canvas */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 shadow-[0_6px_22px_-12px_rgba(27,54,45,0.08)] lg:col-span-7">
          <div className="relative isolate z-0 h-[360px] w-full overflow-hidden rounded-xl border border-[#e2dac8] bg-[#e9e4d4] sm:h-[440px]">
            <div ref={mapContainerRef} className="h-full w-full" />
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
                    setSelectedSightingId(null);
                    setSelectedSoundSessionId(null);
                    setActiveLandmarkId(landmark.id);
                    mapInstanceRef.current?.setView([landmark.lat, landmark.lng], 13, {
                      animate: true,
                    });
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

                {/* Real Field Audio Player */}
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
                              mapInstanceRef.current?.setView([sess.lat, sess.lng], 14, {
                                animate: true,
                              });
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
                              mapInstanceRef.current?.setView([s.lat, s.lng], 14, {
                                animate: true,
                              });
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
                  mapInstanceRef.current?.setView([sess.lat, sess.lng], 14, { animate: true });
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
                  mapInstanceRef.current?.setView([s.lat, s.lng], 14, { animate: true });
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
