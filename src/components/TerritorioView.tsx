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

// Secuencia vehicular real exacta del corredor territorial (Ruta I-410 / Acceso a Pañul / Ruta I-450 / Ruta I-490 / Ruta I-520 / Ruta I-502)
const CORRIDOR_ROUTE_WAYPOINTS: Array<[number, number]> = [
  [-71.9235, -34.482], // 1. Ciruelos
  [-71.96412, -34.495489], // 2a. Pueblo de Pañul · Centro Alfarero
  [-71.956629, -34.478018], // 2b. Hito / Taller ANIDA Pañul
  [-71.976, -34.4765], // 3. Cruce La Pampa
  [-71.9746, -34.4726], // 4. El Copao
  [-72.0065, -34.5085], // 5. Salinas de Barrancas (Ruta I-450 / I-520)
  [-72.0165, -34.4808], // 6. Cáhuil
  [-72.0435, -34.4265], // 7. Punta de Lobos
  [-72.0047, -34.3867], // 8. Pichilemu
];

// Respaldo local detallado derivado de OSRM para garantizar la polilínea vial real con todas sus curvas si la red externa no responde.
const FALLBACK_CORRIDOR_ROUTE_COORDS: Array<[number, number]> = [
  [-71.918891, -34.486093], [-71.917867, -34.487449], [-71.918379, -34.4879], [-71.919546, -34.488174],
  [-71.918961, -34.489082], [-71.920323, -34.489589], [-71.920849, -34.489969], [-71.921804, -34.491021],
  [-71.922576, -34.491539], [-71.923982, -34.492246], [-71.924387, -34.492356], [-71.92483, -34.492328],
  [-71.925775, -34.491994], [-71.926091, -34.491954], [-71.927335, -34.492082], [-71.92818, -34.492363],
  [-71.930583, -34.493511], [-71.930953, -34.493548], [-71.931768, -34.493414], [-71.932541, -34.493435],
  [-71.933187, -34.493256], [-71.934694, -34.492209], [-71.935593, -34.491876], [-71.936453, -34.491319],
  [-71.936675, -34.491334], [-71.93703, -34.491501], [-71.93737, -34.492043], [-71.938201, -34.493018],
  [-71.938509, -34.493572], [-71.938812, -34.493818], [-71.939035, -34.494197], [-71.939388, -34.494329],
  [-71.940237, -34.494434], [-71.940661, -34.494311], [-71.94073, -34.494557], [-71.940604, -34.495167],
  [-71.940813, -34.495558], [-71.940934, -34.496038], [-71.941674, -34.496767], [-71.942795, -34.497621],
  [-71.943267, -34.498262], [-71.944179, -34.498779], [-71.945043, -34.498761], [-71.945601, -34.498633],
  [-71.94641, -34.498089], [-71.947242, -34.497925], [-71.948548, -34.497515], [-71.950649, -34.49666],
  [-71.950914, -34.4963], [-71.952102, -34.496277], [-71.952595, -34.496373], [-71.952961, -34.496348],
  [-71.953091, -34.496367], [-71.953727, -34.496886], [-71.954063, -34.497461], [-71.954635, -34.498169],
  [-71.954722, -34.49822], [-71.95552, -34.498027], [-71.955979, -34.498052], [-71.956313, -34.498161],
  [-71.957315, -34.498888], [-71.957953, -34.499984], [-71.958098, -34.499996], [-71.958313, -34.499149],
  [-71.958684, -34.498797], [-71.958752, -34.498482], [-71.959085, -34.497859], [-71.959147, -34.497273],
  [-71.959383, -34.496997], [-71.960882, -34.496837], [-71.961493, -34.496591], [-71.961934, -34.496564],
  [-71.962437, -34.496351], [-71.962866, -34.496003], [-71.963162, -34.495906], [-71.963517, -34.495874],
  [-71.964086, -34.496187], [-71.964141, -34.495439], [-71.964423, -34.495025], [-71.964466, -34.493624],
  [-71.964206, -34.492944], [-71.963497, -34.492107], [-71.962922, -34.490651], [-71.962913, -34.490396],
  [-71.96318, -34.489092], [-71.963051, -34.488676], [-71.962427, -34.488107], [-71.961592, -34.487541],
  [-71.961098, -34.487342], [-71.960311, -34.487251], [-71.959925, -34.487126], [-71.959543, -34.486859],
  [-71.959286, -34.486503], [-71.958996, -34.48583], [-71.95878, -34.484617], [-71.958338, -34.483859],
  [-71.957676, -34.481926], [-71.956617, -34.477741], [-71.961954, -34.475107], [-71.963405, -34.472204],
  [-71.963795, -34.471793], [-71.96445, -34.471364], [-71.965593, -34.469915], [-71.966082, -34.469612],
  [-71.966927, -34.469285], [-71.96742, -34.468924], [-71.968581, -34.467298], [-71.972072, -34.470756],
  [-71.9729, -34.471022], [-71.973743, -34.471993], [-71.974325, -34.472397], [-71.974534, -34.472648],
  [-71.974659, -34.473235], [-71.97475, -34.474541], [-71.97555, -34.475534], [-71.975676, -34.475857],
  [-71.975609, -34.476478], [-71.975319, -34.477243], [-71.975581, -34.478539], [-71.975374, -34.480297],
  [-71.975464, -34.480604], [-71.976135, -34.481634], [-71.976494, -34.482463], [-71.976541, -34.482865],
  [-71.976383, -34.484154], [-71.977582, -34.484246], [-71.97851, -34.48453], [-71.978354, -34.485343],
  [-71.978347, -34.486557], [-71.978354, -34.485343], [-71.97851, -34.48453], [-71.977582, -34.484246],
  [-71.976383, -34.484154], [-71.976541, -34.482865], [-71.976494, -34.482463], [-71.976135, -34.481634],
  [-71.975464, -34.480604], [-71.975374, -34.480297], [-71.975581, -34.478539], [-71.975319, -34.477243],
  [-71.975609, -34.476478], [-71.975676, -34.475857], [-71.97555, -34.475534], [-71.97475, -34.474541],
  [-71.974659, -34.473235], [-71.974534, -34.472648], [-71.974325, -34.472397], [-71.973743, -34.471993],
  [-71.9729, -34.471022], [-71.972072, -34.470756], [-71.968581, -34.467298], [-71.969138, -34.466407],
  [-71.970169, -34.465179], [-71.970497, -34.463896], [-71.970869, -34.463662], [-71.971249, -34.463686],
  [-71.971417, -34.463622], [-71.971935, -34.462489], [-71.971956, -34.461888], [-71.972218, -34.461558],
  [-71.972283, -34.461234], [-71.97217, -34.460905], [-71.971613, -34.459967], [-71.971167, -34.458781],
  [-71.971212, -34.458688], [-71.971655, -34.458466], [-71.971884, -34.457853], [-71.971996, -34.457816],
  [-71.972501, -34.458601], [-71.972782, -34.458795], [-71.973225, -34.458889], [-71.973402, -34.459336],
  [-71.973766, -34.459793], [-71.974268, -34.460008], [-71.974344, -34.460471], [-71.974445, -34.460578],
  [-71.974761, -34.460511], [-71.975393, -34.459943], [-71.976018, -34.460101], [-71.97724, -34.459914],
  [-71.979496, -34.460484], [-71.980786, -34.460709], [-71.983435, -34.461836], [-71.985302, -34.462271],
  [-71.987062, -34.463285], [-71.989119, -34.464302], [-71.991002, -34.465003], [-71.991514, -34.465299],
  [-71.992614, -34.466395], [-71.993644, -34.467846], [-71.994288, -34.468355], [-71.994697, -34.469],
  [-71.995559, -34.469513], [-71.997635, -34.47168], [-71.998194, -34.472564], [-71.998496, -34.47361],
  [-71.999556, -34.474651], [-72.000269, -34.4756], [-72.000325, -34.475772], [-72.000274, -34.476167],
  [-72.000343, -34.47634], [-72.00122, -34.476562], [-72.001886, -34.477079], [-72.002133, -34.477419],
  [-72.002269, -34.478039], [-72.002361, -34.478142], [-72.002619, -34.478163], [-72.002993, -34.478058],
  [-72.003409, -34.478122], [-72.004407, -34.478785], [-72.004861, -34.479211], [-72.005402, -34.479421],
  [-72.005501, -34.47955], [-72.00566, -34.480214], [-72.006094, -34.480224], [-72.006533, -34.480455],
  [-72.007181, -34.480304], [-72.007584, -34.480468], [-72.008196, -34.481224], [-72.008529, -34.48189],
  [-72.008891, -34.48215], [-72.008977, -34.482296], [-72.00895, -34.484418], [-72.00897, -34.484707],
  [-72.009162, -34.484977], [-72.009458, -34.484982], [-72.009641, -34.484792], [-72.009706, -34.484284],
  [-72.00988, -34.483884], [-72.010006, -34.483235], [-72.010404, -34.482408], [-72.01041, -34.48204],
  [-72.0113, -34.480754], [-72.011464, -34.480227], [-72.011634, -34.479983], [-72.012124, -34.479726],
  [-72.012534, -34.479746], [-72.013474, -34.479619], [-72.016726, -34.478833], [-72.017661, -34.477997],
  [-72.017431, -34.477352], [-72.017276, -34.477241], [-72.01708, -34.477259], [-72.017003, -34.477337],
  [-72.01699, -34.477559], [-72.019215, -34.482656], [-72.019196, -34.483268], [-72.018645, -34.484579],
  [-72.018576, -34.485108], [-72.018682, -34.485519], [-72.019657, -34.487433], [-72.019743, -34.487897],
  [-72.019665, -34.488362], [-72.019383, -34.488851], [-72.018896, -34.489252], [-72.015663, -34.490527],
  [-72.015129, -34.4909], [-72.014821, -34.491344], [-72.013595, -34.494644], [-72.012878, -34.495964],
  [-72.011564, -34.497293], [-72.006901, -34.503184], [-72.003395, -34.505747], [-72.003041, -34.50616],
  [-72.002986, -34.506561], [-72.003108, -34.5069], [-72.004742, -34.509365], [-72.007608, -34.508046],
  [-72.007031, -34.507229], [-72.006943, -34.506926], [-72.006597, -34.506727], [-72.006031, -34.50729],
  [-72.005459, -34.507366], [-72.00521, -34.507702], [-72.003998, -34.508224], [-72.003064, -34.506815],
  [-72.00298, -34.506475], [-72.003041, -34.50616], [-72.003395, -34.505747], [-72.006901, -34.503184],
  [-72.011564, -34.497293], [-72.012878, -34.495964], [-72.013595, -34.494644], [-72.014821, -34.491344],
  [-72.015129, -34.4909], [-72.015663, -34.490527], [-72.018896, -34.489252], [-72.019383, -34.488851],
  [-72.019665, -34.488362], [-72.019743, -34.487897], [-72.019657, -34.487433], [-72.018682, -34.485519],
  [-72.018576, -34.485108], [-72.018645, -34.484579], [-72.019196, -34.483268], [-72.019188, -34.48255],
  [-72.016729, -34.476972], [-72.016469, -34.476966], [-72.016355, -34.477172], [-72.01684, -34.477886],
  [-72.017121, -34.478536], [-72.016631, -34.478875], [-72.015382, -34.479166], [-72.015568, -34.479576],
  [-72.016201, -34.48008], [-72.015568, -34.479576], [-72.015382, -34.479166], [-72.016631, -34.478875],
  [-72.017121, -34.478536], [-72.01684, -34.477886], [-72.01635, -34.477128], [-72.016421, -34.476996],
  [-72.016841, -34.476687], [-72.017043, -34.475746], [-72.017221, -34.475283], [-72.018272, -34.473931],
  [-72.018449, -34.473565], [-72.018408, -34.470162], [-72.018586, -34.468061], [-72.018726, -34.467564],
  [-72.019021, -34.467158], [-72.01942, -34.466871], [-72.022438, -34.465799], [-72.022905, -34.465523],
  [-72.023245, -34.465091], [-72.023488, -34.464233], [-72.023605, -34.463069], [-72.025453, -34.458012],
  [-72.026595, -34.455934], [-72.029471, -34.451712], [-72.031691, -34.447287], [-72.031836, -34.446603],
  [-72.032125, -34.444001], [-72.032285, -34.443413], [-72.032862, -34.442007], [-72.032965, -34.441521],
  [-72.032933, -34.441051], [-72.032496, -34.439125], [-72.032483, -34.438489], [-72.033585, -34.432368],
  [-72.033629, -34.431809], [-72.033562, -34.431179], [-72.032936, -34.42973], [-72.037425, -34.429601],
  [-72.038871, -34.429308], [-72.039839, -34.428958], [-72.041792, -34.428052], [-72.042018, -34.427815],
  [-72.04263, -34.426781], [-72.04285, -34.426616], [-72.045457, -34.425726], [-72.04679, -34.425692],
  [-72.047657, -34.42558], [-72.04679, -34.425692], [-72.045457, -34.425726], [-72.042904, -34.426594],
  [-72.04263, -34.426781], [-72.041973, -34.427882], [-72.041721, -34.428096], [-72.039103, -34.429237],
  [-72.03816, -34.429482], [-72.037264, -34.429612], [-72.032936, -34.42973], [-72.032314, -34.428903],
  [-72.031402, -34.427209], [-72.030932, -34.427276], [-72.030239, -34.426926], [-72.028714, -34.427354],
  [-72.027767, -34.427346], [-72.02714, -34.427452], [-72.025864, -34.42811], [-72.023983, -34.42651],
  [-72.023179, -34.425407], [-72.02184, -34.42312], [-72.021169, -34.422588], [-72.020885, -34.422231],
  [-72.020826, -34.421912], [-72.021153, -34.420808], [-72.019748, -34.420399], [-72.018823, -34.418505],
  [-72.018568, -34.418417], [-72.015414, -34.418616], [-72.015247, -34.417394], [-72.014134, -34.413497],
  [-72.01378, -34.41109], [-72.013518, -34.409924], [-72.013469, -34.408918], [-72.013979, -34.40792],
  [-72.014069, -34.407584], [-72.014065, -34.407167], [-72.013958, -34.406781], [-72.013722, -34.406451],
  [-72.013107, -34.405957], [-72.012637, -34.405451], [-72.011899, -34.404089], [-72.01116, -34.403312],
  [-72.010943, -34.403252], [-72.00977, -34.403653], [-72.009565, -34.403626], [-72.009144, -34.402664],
  [-72.008942, -34.402376], [-72.007885, -34.401469], [-72.006799, -34.400202], [-72.006377, -34.39917],
  [-72.005399, -34.395457], [-72.004701, -34.395048], [-72.007013, -34.39195], [-72.001384, -34.389152],
  [-72.003646, -34.38606], [-72.004755, -34.386627],
];

function buildFlightPathFromCoords(rawCoords: Array<[number, number]>): FlightPathData {
  const coords: Array<[number, number]> = [];
  for (const pt of rawCoords) {
    if (
      !Array.isArray(pt) ||
      pt.length < 2 ||
      !Number.isFinite(pt[0]) ||
      !Number.isFinite(pt[1])
    ) {
      continue;
    }
    const prev = coords[coords.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 1e-6) {
      coords.push([pt[0], pt[1]]);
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

const FALLBACK_CORRIDOR_FLIGHT_PATH = buildFlightPathFromCoords(FALLBACK_CORRIDOR_ROUTE_COORDS);

function interpolateFlightPoint(path: FlightPathData, progress: number): [number, number] {
  const { coords, cumDist, totalDist } = path;
  if (coords.length === 0) return [-71.976, -34.455];
  if (coords.length === 1 || totalDist <= 0) return coords[0];

  const clamped = Math.max(0, Math.min(1, progress));
  const targetDist = clamped * totalDist;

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
  const corridorPathRef = useRef<FlightPathData>(FALLBACK_CORRIDOR_FLIGHT_PATH);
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
          const initialRouteCoords = corridorPathRef.current.coords;
          map.addSource('corridor-roads', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: { name: 'Corredor vial real ANIDA — Secano Costero' },
              geometry: {
                type: 'LineString',
                coordinates: initialRouteCoords,
              },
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

          const startPt = initialRouteCoords[0] ?? [-71.918891, -34.486093];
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
    const LOOP_DURATION_MS = 48000;

    const tick = (now: number) => {
      if (!startTs) startTs = now;
      if (now - lastUpdateTs >= 32) {
        lastUpdateTs = now;
        const src = map.getSource('flight-pulse') as maplibregl.GeoJSONSource | undefined;
        if (src) {
          const rawCycle = ((now - startTs) % LOOP_DURATION_MS) / LOOP_DURATION_MS;
          const progress = rawCycle <= 0.5 ? rawCycle * 2 : (1 - rawCycle) * 2;
          const coord = interpolateFlightPoint(corridorPathRef.current, progress);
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

  // Fetch exact live road geometry from OSRM; seamlessly falls back to embedded real-road polyline
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    const coordsParam = CORRIDOR_ROUTE_WAYPOINTS.map(([lng, lat]) => `${lng},${lat}`).join(';');
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${coordsParam}?overview=full&geometries=geojson`;

    void (async () => {
      try {
        const res = await fetch(osrmUrl, { signal: controller.signal });
        if (!res.ok) return;
        const data = (await res.json()) as {
          code?: string;
          routes?: Array<{ geometry?: { type?: string; coordinates?: Array<[number, number]> } }>;
        };
        const routeCoords = data?.routes?.[0]?.geometry?.coordinates;
        if (
          data?.code !== 'Ok' ||
          !Array.isArray(routeCoords) ||
          routeCoords.length < 20 ||
          controller.signal.aborted
        ) {
          return;
        }
        const livePath = buildFlightPathFromCoords(routeCoords);
        if (livePath.coords.length < 20) return;
        corridorPathRef.current = livePath;

        const corridorSrc = map.getSource('corridor-roads') as maplibregl.GeoJSONSource | undefined;
        corridorSrc?.setData({
          type: 'Feature',
          properties: { name: 'Corredor vial real OSRM — Secano Costero' },
          geometry: {
            type: 'LineString',
            coordinates: livePath.coords,
          },
        });
      } catch {
        // Keep embedded detailed real-road fallback geometry when offline or OSRM times out
      } finally {
        window.clearTimeout(timeoutId);
      }
    })();

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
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
