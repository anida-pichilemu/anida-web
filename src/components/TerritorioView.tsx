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
  labelPlacement?: 'top' | 'bottom' | 'left' | 'right';
  minLabelZoom?: number;
  elevation: string;
  biome: string;
  summary: string;
  lat: number;
  lng: number;
}

const CORRIDOR_LANDMARKS: CorridorLandmark[] = [
  {
    id: 'la-puntilla-pichilemu',
    name: 'La Puntilla Pichilemu',
    localityTag: 'La Puntilla Pichilemu',
    mapLabel: 'La Puntilla',
    labelPlacement: 'left',
    minLabelZoom: 0,
    elevation: '8 m s. n. m.',
    biome: 'Borde litoral, playa y punta rocosa',
    summary:
      'Extremo norte del corredor territorial en la punta rocosa y borde costero de Pichilemu.',
    lat: -34.381592,
    lng: -72.015872,
  },
  {
    id: 'playa-grande-pichilemu',
    name: 'Playa Grande Pichilemu',
    localityTag: 'Playa Grande Pichilemu',
    mapLabel: 'Playa Grande',
    labelPlacement: 'right',
    minLabelZoom: 12.2,
    elevation: '6 m s. n. m.',
    biome: 'Playa arenosa, dunas y borde urbano costero',
    summary:
      'Extensa playa arenosa y sector costero central de Pichilemu con aves marinas y playeras.',
    lat: -34.384490,
    lng: -72.006963,
  },
  {
    id: 'aerodromo',
    name: 'Aeródromo',
    localityTag: 'Aeródromo',
    mapLabel: 'Aeródromo',
    labelPlacement: 'left',
    minLabelZoom: 12.2,
    elevation: '25 m s. n. m.',
    biome: 'Terrazas abiertas costeras y pastizal',
    summary:
      'Sector despejado junto a Avenida Comercio, transición entre el borde urbano y el secano costero.',
    lat: -34.398858,
    lng: -72.022153,
  },
  {
    id: 'supermercado-el-9',
    name: 'Supermercado el 9',
    localityTag: 'Supermercado el 9',
    mapLabel: 'El 9',
    labelPlacement: 'bottom',
    minLabelZoom: 13.0,
    elevation: '32 m s. n. m.',
    biome: 'Borde periurbano y acceso costero',
    summary:
      'Punto de referencia vial en la salida sur de Pichilemu rumbo a Punta de Lobos.',
    lat: -34.405158,
    lng: -72.025394,
  },
  {
    id: 'pueblo-de-viudas',
    name: 'Pueblo de Viudas',
    localityTag: 'Pueblo de Viudas',
    mapLabel: 'Pueblo de Viudas',
    labelPlacement: 'right',
    minLabelZoom: 0,
    elevation: '40 m s. n. m.',
    biome: 'Lomas costeras y matorral marino',
    summary:
      'Caserío costero sobre Avenida Cáhuil conectando Pichilemu con el corredor interior.',
    lat: -34.407210,
    lng: -71.995663,
  },
  {
    id: 'punta-de-lobos',
    name: 'Punta de Lobos',
    localityTag: 'Punta de Lobos',
    mapLabel: 'Punta de Lobos',
    labelPlacement: 'left',
    minLabelZoom: 0,
    elevation: '45 m s. n. m.',
    biome: 'Acantilados graníticos y praderas marinas',
    summary:
      'Farellones expuestos al océano Pacífico donde convergen aves marinas, roqueríos y viento costero.',
    lat: -34.425562,
    lng: -72.047758,
  },
  {
    id: 'salida-a-avenida-comercio',
    name: 'Salida a Avenida Comercio',
    localityTag: 'Salida a Avenida Comercio',
    mapLabel: 'Av. Comercio',
    labelPlacement: 'top',
    minLabelZoom: 13.0,
    elevation: '52 m s. n. m.',
    biome: 'Borde costero alto y matorral',
    summary:
      'Enlace transversal entre el acceso a Punta de Lobos y la Avenida Comercio.',
    lat: -34.427186,
    lng: -72.031291,
  },
  {
    id: 'cruce-camino-punta-de-lobos',
    name: 'Cruce Camino Punta de Lobos',
    localityTag: 'Cruce Camino Punta de Lobos',
    mapLabel: 'Cruce Pta. Lobos',
    labelPlacement: 'right',
    minLabelZoom: 12.2,
    elevation: '95 m s. n. m.',
    biome: 'Matorral costero y lomajes interiores',
    summary:
      'Empalme principal entre el camino interior a Pichilemu y el desvío transversal hacia Punta de Lobos.',
    lat: -34.428317,
    lng: -72.003473,
  },
  {
    id: 'las-comillas',
    name: 'Las Comillas',
    localityTag: 'Las Comillas',
    mapLabel: 'Las Comillas',
    labelPlacement: 'right',
    minLabelZoom: 0,
    elevation: '145 m s. n. m.',
    biome: 'Secano costero y laderas de espinal',
    summary:
      'Sector rural sobre la Ruta I-466 en el corredor interior entre Cruce La Pampa y Pueblo de Viudas.',
    lat: -34.446687,
    lng: -71.994268,
  },
  {
    id: 'api-turismo-las-comillas',
    name: 'Api turismo Las Comillas',
    localityTag: 'Api turismo Las Comillas',
    mapLabel: 'Api Turismo',
    labelPlacement: 'bottom',
    minLabelZoom: 13.0,
    elevation: '140 m s. n. m.',
    biome: 'Secano costero, praderas florales y colmenares',
    summary:
      'Hito apícola y de turismo rural sobre la Ruta I-520 en el acceso sur a Las Comillas.',
    lat: -34.448818,
    lng: -71.993720,
  },
  {
    id: 'laguna-el-perro',
    name: 'Laguna el Perro',
    localityTag: 'Laguna el Perro',
    mapLabel: 'Lag. el Perro',
    labelPlacement: 'left',
    minLabelZoom: 0,
    elevation: '14 m s. n. m.',
    biome: 'Humedal costero, dunas y totorales',
    summary:
      'Cuerpo de agua costero de alto valor para avifauna acuática entre Punta de Lobos y Cáhuil.',
    lat: -34.452393,
    lng: -72.028658,
  },
  {
    id: 'cascada-la-virgen',
    name: 'Cascada la Virgen',
    localityTag: 'Cascada la Virgen',
    mapLabel: 'Cascada Virgen',
    labelPlacement: 'top',
    minLabelZoom: 13.0,
    elevation: '162 m s. n. m.',
    biome: 'Quebrada húmeda y bosque esclerófilo',
    summary:
      'Extremo norte del ramal Parque Ciruelos sobre la Ruta I-490 en zona de quebrada y vertientes.',
    lat: -34.458911,
    lng: -71.973283,
  },
  {
    id: 'parque-ciruelos',
    name: 'Parque Ciruelos',
    localityTag: 'Parque Ciruelos',
    mapLabel: 'Ciruelos',
    labelPlacement: 'right',
    minLabelZoom: 0,
    elevation: '165 m s. n. m.',
    biome: 'Secano interior y espinal antiguo',
    summary:
      'Sector emblemático sobre la Ruta I-490 con lomajes de cultivo tradicional y quebradas estacionales.',
    lat: -34.462017,
    lng: -71.971930,
  },
  {
    id: 'cruce-a-cahuil-y-a-pichilemu',
    name: 'Cruce a Cáhuil y a Pichilemu',
    localityTag: 'Cruce a Cáhuil y a Pichilemu',
    mapLabel: 'Cruce Cáhuil',
    labelPlacement: 'top',
    minLabelZoom: 12.2,
    elevation: '155 m s. n. m.',
    biome: 'Secano costero y lomas interiores',
    summary:
      'Empalme de la Ruta I-490 que conecta el corredor interior con el ramal transversal Calle la Capilla hacia Cáhuil.',
    lat: -34.463798,
    lng: -71.988136,
  },
  {
    id: 'cruce-la-pampa',
    name: 'Cruce La Pampa',
    localityTag: 'Cruce La Pampa',
    mapLabel: 'La Pampa',
    labelPlacement: 'right',
    minLabelZoom: 12.2,
    elevation: '175 m s. n. m.',
    biome: 'Secano costero y praderas abiertas',
    summary:
      'Intersección estratégica de la Ruta I-490 que reúne los ramales de Hito Pañul, Cerro Alto y Las Comillas.',
    lat: -34.467286,
    lng: -71.968591,
  },
  {
    id: 'hito-panul',
    name: 'Hito Pañul',
    localityTag: 'Hito Pañul',
    mapLabel: 'Hito Pañul',
    labelPlacement: 'right',
    minLabelZoom: 0,
    elevation: '195 m s. n. m.',
    biome: 'Lomeríos de arcilla y acceso a Pañul',
    summary:
      'Punto clave en Acceso a Pañul donde se conectan el corredor hacia Alto Ramírez y el ramal a Parque Ciruelos.',
    lat: -34.478199,
    lng: -71.956696,
  },
  {
    id: 'cahuil',
    name: 'Cáhuil',
    localityTag: 'Cáhuil',
    mapLabel: 'Cáhuil',
    labelPlacement: 'left',
    minLabelZoom: 0,
    elevation: '2 m s. n. m.',
    biome: 'Estuario, totorales y salinas artesanales',
    summary:
      'Laguna salobre, totorales y salinas artesanales en el puente sobre el estero Nilahue.',
    lat: -34.478813,
    lng: -72.016907,
  },
  {
    id: 'alto-ramirez',
    name: 'Alto Ramírez',
    localityTag: 'Alto Ramírez',
    mapLabel: 'Alto Ramírez',
    labelPlacement: 'top',
    minLabelZoom: 0,
    elevation: '240 m s. n. m.',
    biome: 'Quebradas húmedas de neblina costera',
    summary:
      'Refugio relicto de helechos, peumos y sotobosque sombrío en el extremo oriental del corredor.',
    lat: -34.481655,
    lng: -71.904335,
  },
  {
    id: 'calle-la-capilla',
    name: 'Calle la Capilla',
    localityTag: 'Calle la Capilla',
    mapLabel: 'La Capilla',
    labelPlacement: 'bottom',
    minLabelZoom: 13.0,
    elevation: '38 m s. n. m.',
    biome: 'Quebrada litoral y accesos rurales',
    summary:
      'Camino transversal que desciende desde el cruce interior hasta el estuario de Cáhuil.',
    lat: -34.482388,
    lng: -72.010378,
  },
  {
    id: 'camino-cerro-alto',
    name: 'Camino Cerro Alto',
    localityTag: 'Camino Cerro Alto',
    mapLabel: 'Cerro Alto',
    labelPlacement: 'left',
    minLabelZoom: 12.2,
    elevation: '215 m s. n. m.',
    biome: 'Laderas secas y espinales interiores',
    summary:
      'Ruta interior que enlaza Camino a Pañul con Cruce La Pampa por el cordón de Cerro Alto.',
    lat: -34.484165,
    lng: -71.976512,
  },
  {
    id: 'camino-a-panul',
    name: 'Camino a Pañul',
    localityTag: 'Camino a Pañul',
    mapLabel: 'Cno. Pañul',
    labelPlacement: 'left',
    minLabelZoom: 12.2,
    elevation: '140 m s. n. m.',
    biome: 'Matorral esclerófilo y transición a valles interiores',
    summary:
      'Empalme vial hacia el centro alfarero de Pañul y nacimiento del corredor interior por Cerro Alto.',
    lat: -34.492368,
    lng: -71.978657,
  },
  {
    id: 'panul',
    name: 'Pañul',
    localityTag: 'Pañul',
    mapLabel: 'Pañul',
    labelPlacement: 'right',
    minLabelZoom: 0,
    elevation: '185 m s. n. m.',
    biome: 'Centro alfarero tradicional y lomeríos de arcilla',
    summary:
      'Corazón artesanal de la greda en Pañul, entre matorrales de arcilla y quebradas del secano.',
    lat: -34.495549,
    lng: -71.964116,
  },
  {
    id: 'barrancas',
    name: 'Barrancas',
    localityTag: 'Barrancas',
    mapLabel: 'Barrancas',
    labelPlacement: 'bottom',
    minLabelZoom: 0,
    elevation: '18 m s. n. m.',
    biome: 'Vegas y terrazas salinas del estero Nilahue',
    summary:
      'Zona de transición entre aguas dulces del estero Nilahue y terrazas salinas sobre la Ruta I-520.',
    lat: -34.499648,
    lng: -71.986750,
  },
];

const MAP_CAMERA_PADDING: maplibregl.PaddingOptions = {
  top: 64,
  bottom: 24,
  left: 24,
  right: 24,
};

const CORRIDOR_BOUNDS: [[number, number], [number, number]] = [
  [-72.058, -34.514],
  [-71.894, -34.371],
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

function getLandmarkCoords(id: string): [number, number] {
  const landmark = CORRIDOR_LANDMARKS.find((item) => item.id === id);
  if (!landmark) throw new Error(`Landmark not found: ${id}`);
  return [landmark.lng, landmark.lat];
}

const TRAMO_1_WAYPOINTS: Array<[number, number]> = [
  'la-puntilla-pichilemu',
  'aerodromo',
  'supermercado-el-9',
  'salida-a-avenida-comercio',
  'punta-de-lobos',
  'laguna-el-perro',
  'cahuil',
  'barrancas',
  'camino-a-panul',
  'panul',
  'hito-panul',
  'alto-ramirez',
].map(getLandmarkCoords);

const TRAMO_2_WAYPOINTS: Array<[number, number]> = [
  'hito-panul',
  'cruce-la-pampa',
  'parque-ciruelos',
  'cascada-la-virgen',
].map(getLandmarkCoords);

const TRAMO_3_WAYPOINTS: Array<[number, number]> = [
  'camino-a-panul',
  'camino-cerro-alto',
  'cruce-la-pampa',
  'cruce-a-cahuil-y-a-pichilemu',
  'api-turismo-las-comillas',
  'las-comillas',
  'cruce-camino-punta-de-lobos',
  'pueblo-de-viudas',
  'playa-grande-pichilemu',
  'la-puntilla-pichilemu',
].map(getLandmarkCoords);

const TRAMO_4_WAYPOINTS: Array<[number, number]> = [
  'cruce-a-cahuil-y-a-pichilemu',
  'calle-la-capilla',
  'cahuil',
].map(getLandmarkCoords);

const TRAMO_5_WAYPOINTS: Array<[number, number]> = [
  'cruce-camino-punta-de-lobos',
  'salida-a-avenida-comercio',
].map(getLandmarkCoords);

// Respaldo local detallado derivado de OSRM (continue_straight=true) para los 5 tramos.
const FALLBACK_TRAMO_1_COORDS: Array<[number, number]> = [
  [-72.01597, -34.382462], [-72.016628, -34.383356], [-72.015978, -34.383667], [-72.017446, -34.385704],
  [-72.017678, -34.386161], [-72.017741, -34.386495], [-72.017626, -34.388222], [-72.017695, -34.388424],
  [-72.017842, -34.388567], [-72.019078, -34.389074], [-72.020356, -34.389329], [-72.020441, -34.389784],
  [-72.02037, -34.389931], [-72.015899, -34.392776], [-72.016793, -34.393907], [-72.02245, -34.399237],
  [-72.023185, -34.400175], [-72.024385, -34.402493], [-72.025502, -34.405001], [-72.025021, -34.405103],
  [-72.025048, -34.405206], [-72.025363, -34.405164], [-72.025439, -34.405456], [-72.025129, -34.405511],
  [-72.025021, -34.405103], [-72.025502, -34.405001], [-72.025659, -34.405643], [-72.025669, -34.406652],
  [-72.025764, -34.407125], [-72.02681, -34.409486], [-72.027584, -34.411698], [-72.028149, -34.412889],
  [-72.028701, -34.415025], [-72.029417, -34.416254], [-72.029726, -34.417006], [-72.030806, -34.420831],
  [-72.030854, -34.421495], [-72.030834, -34.425862], [-72.030979, -34.42642], [-72.031402, -34.427209],
  [-72.031168, -34.427285], [-72.030932, -34.427276], [-72.030386, -34.42696], [-72.03008, -34.426924],
  [-72.029143, -34.427213], [-72.029257, -34.427314], [-72.02936, -34.427549], [-72.029264, -34.427578],
  [-72.029143, -34.427213], [-72.03008, -34.426924], [-72.030386, -34.42696], [-72.030932, -34.427276],
  [-72.031168, -34.427285], [-72.031402, -34.427209], [-72.032335, -34.428818], [-72.032896, -34.429543],
  [-72.033284, -34.429697], [-72.03756, -34.429587], [-72.038399, -34.429431], [-72.039332, -34.429159],
  [-72.041721, -34.428096], [-72.041973, -34.427882], [-72.04263, -34.426781], [-72.042904, -34.426594],
  [-72.045457, -34.425726], [-72.04679, -34.425692], [-72.047657, -34.42558], [-72.04679, -34.425692],
  [-72.045457, -34.425726], [-72.04285, -34.426616], [-72.04263, -34.426781], [-72.042018, -34.427815],
  [-72.041792, -34.428052], [-72.039839, -34.428958], [-72.038871, -34.429308], [-72.037425, -34.429601],
  [-72.033284, -34.429697], [-72.033176, -34.429787], [-72.03312, -34.429871], [-72.033544, -34.431052],
  [-72.033625, -34.431996], [-72.032475, -34.438615], [-72.032523, -34.439294], [-72.032933, -34.441051],
  [-72.032965, -34.441521], [-72.032862, -34.442007], [-72.032285, -34.443413], [-72.032125, -34.444001],
  [-72.03175, -34.44712], [-72.031476, -34.447777], [-72.030563, -34.449472], [-72.029949, -34.450838],
  [-72.029021, -34.45244], [-72.028821, -34.452387], [-72.02805, -34.452621], [-72.027303, -34.452582],
  [-72.027115, -34.452796], [-72.027297, -34.453296], [-72.027115, -34.452796], [-72.027303, -34.452582],
  [-72.02805, -34.452621], [-72.028821, -34.452387], [-72.029021, -34.45244], [-72.026595, -34.455934],
  [-72.025877, -34.457172], [-72.025257, -34.458438], [-72.023605, -34.463069], [-72.023492, -34.463708],
  [-72.023485, -34.464707], [-72.023311, -34.465156], [-72.022892, -34.465625], [-72.02239, -34.465904],
  [-72.019719, -34.46673], [-72.01942, -34.466871], [-72.018964, -34.467216], [-72.018691, -34.467642],
  [-72.018586, -34.468061], [-72.0185, -34.468899], [-72.018382, -34.470782], [-72.018471, -34.473468],
  [-72.018272, -34.473931], [-72.017221, -34.475283], [-72.017043, -34.475746], [-72.016945, -34.476311],
  [-72.0169, -34.476801], [-72.016954, -34.476986], [-72.017431, -34.477352], [-72.017661, -34.477997],
  [-72.016815, -34.478784], [-72.017374, -34.479517], [-72.01694, -34.479783], [-72.016303, -34.478963],
  [-72.013474, -34.479619], [-72.012534, -34.479746], [-72.012124, -34.479726], [-72.011738, -34.479896],
  [-72.011497, -34.480161], [-72.0113, -34.480754], [-72.011674, -34.481663], [-72.011502, -34.482416],
  [-72.010268, -34.485733], [-72.009739, -34.486841], [-72.009618, -34.486983], [-72.009022, -34.487475],
  [-72.008395, -34.487788], [-72.007152, -34.487958], [-72.005946, -34.48785], [-72.005591, -34.488045],
  [-72.0051, -34.488462], [-72.004721, -34.488947], [-72.004283, -34.489248], [-72.003011, -34.489759],
  [-72.002286, -34.489812], [-72.001817, -34.489944], [-72.001629, -34.490062], [-72.001325, -34.49081],
  [-72.000546, -34.491707], [-71.999281, -34.492322], [-71.999116, -34.492484], [-71.99881, -34.493235],
  [-71.998755, -34.493617], [-71.998496, -34.4942], [-71.998382, -34.495068], [-71.998229, -34.495333],
  [-71.997372, -34.496137], [-71.996962, -34.497677], [-71.9965, -34.49824], [-71.996448, -34.498383],
  [-71.99643, -34.498531], [-71.996557, -34.498893], [-71.996485, -34.499192], [-71.996304, -34.499431],
  [-71.996123, -34.499879], [-71.99617, -34.500325], [-71.99606, -34.500927], [-71.995818, -34.501392],
  [-71.99562, -34.501496], [-71.993774, -34.503277], [-71.992965, -34.503885], [-71.992332, -34.504268],
  [-71.992109, -34.504345], [-71.991849, -34.504342], [-71.99163, -34.504254], [-71.990827, -34.503495],
  [-71.990703, -34.503186], [-71.990436, -34.502869], [-71.98998, -34.502636], [-71.989809, -34.502465],
  [-71.989807, -34.501956], [-71.989567, -34.50154], [-71.988075, -34.500393], [-71.987418, -34.499633],
  [-71.98707, -34.499517], [-71.986878, -34.499568], [-71.986121, -34.500132], [-71.986063, -34.500362],
  [-71.986193, -34.500835], [-71.986193, -34.501386], [-71.985925, -34.501904], [-71.985585, -34.502189],
  [-71.984943, -34.502385], [-71.984234, -34.502333], [-71.983803, -34.502368], [-71.98221, -34.502767],
  [-71.981516, -34.502837], [-71.98016, -34.503182], [-71.980027, -34.502715], [-71.979993, -34.502242],
  [-71.980139, -34.501547], [-71.980452, -34.500637], [-71.98056, -34.500466], [-71.981002, -34.500065],
  [-71.981277, -34.499663], [-71.981413, -34.49912], [-71.981097, -34.498227], [-71.981105, -34.496962],
  [-71.980955, -34.496474], [-71.980596, -34.495531], [-71.979972, -34.495055], [-71.980008, -34.494883],
  [-71.980341, -34.494671], [-71.98039, -34.494313], [-71.98032, -34.494151], [-71.978804, -34.492354],
  [-71.977473, -34.492706], [-71.976202, -34.492942], [-71.975754, -34.493239], [-71.974598, -34.494244],
  [-71.974377, -34.494263], [-71.973114, -34.493958], [-71.97288, -34.494019], [-71.972572, -34.494197],
  [-71.971838, -34.494826], [-71.971653, -34.495334], [-71.971469, -34.495446], [-71.97068, -34.495746],
  [-71.969509, -34.495878], [-71.968307, -34.496213], [-71.967833, -34.49666], [-71.966543, -34.497551],
  [-71.96597, -34.496383], [-71.965798, -34.49632], [-71.964086, -34.496187], [-71.964069, -34.495812],
  [-71.964141, -34.495439], [-71.964423, -34.495025], [-71.964401, -34.494321], [-71.964466, -34.493624],
  [-71.964206, -34.492944], [-71.963497, -34.492107], [-71.962922, -34.490651], [-71.962959, -34.490142],
  [-71.963134, -34.489562], [-71.96318, -34.489092], [-71.963105, -34.488796], [-71.962959, -34.488552],
  [-71.962596, -34.488245], [-71.961675, -34.487589], [-71.961098, -34.487342], [-71.960036, -34.487174],
  [-71.959628, -34.486936], [-71.959338, -34.486598], [-71.958996, -34.48583], [-71.95878, -34.484617],
  [-71.958338, -34.483859], [-71.957676, -34.481926], [-71.956617, -34.477741], [-71.954094, -34.478911],
  [-71.951931, -34.479421], [-71.951803, -34.479496], [-71.951448, -34.479991], [-71.951032, -34.480385],
  [-71.94997, -34.480968], [-71.949393, -34.481417], [-71.948631, -34.481601], [-71.946767, -34.48235],
  [-71.94596, -34.48275], [-71.944214, -34.483308], [-71.943608, -34.483619], [-71.942498, -34.484329],
  [-71.94208, -34.484452], [-71.941365, -34.48454], [-71.941086, -34.484649], [-71.939091, -34.486341],
  [-71.937443, -34.488294], [-71.937362, -34.488658], [-71.937539, -34.489413], [-71.937506, -34.489723],
  [-71.936937, -34.490737], [-71.936561, -34.491217], [-71.936215, -34.491506], [-71.935593, -34.491876],
  [-71.934601, -34.492265], [-71.933187, -34.493256], [-71.932541, -34.493435], [-71.931768, -34.493414],
  [-71.930953, -34.493548], [-71.930583, -34.493511], [-71.92818, -34.492363], [-71.927335, -34.492082],
  [-71.926091, -34.491954], [-71.925775, -34.491994], [-71.92483, -34.492328], [-71.924387, -34.492356],
  [-71.923982, -34.492246], [-71.922576, -34.491539], [-71.921804, -34.491021], [-71.921563, -34.490827],
  [-71.920849, -34.489969], [-71.920323, -34.489589], [-71.919267, -34.489164], [-71.917588, -34.488713],
  [-71.915161, -34.487483], [-71.914935, -34.487267], [-71.914594, -34.486681], [-71.913754, -34.486435],
  [-71.913521, -34.486022], [-71.913347, -34.485867], [-71.913026, -34.485757], [-71.912181, -34.485812],
  [-71.910826, -34.485474], [-71.909639, -34.485373], [-71.909214, -34.485225], [-71.908592, -34.484741],
  [-71.90833, -34.48468], [-71.907459, -34.484697], [-71.906714, -34.484441], [-71.906234, -34.484124],
  [-71.90582, -34.483677], [-71.905116, -34.482106], [-71.904797, -34.481844], [-71.904336, -34.481728],
];

const FALLBACK_TRAMO_2_COORDS: Array<[number, number]> = [
  [-71.956739, -34.478191], [-71.956617, -34.477741], [-71.961954, -34.475107], [-71.963287, -34.4724],
  [-71.96352, -34.472069], [-71.963795, -34.471793], [-71.96445, -34.471364], [-71.965135, -34.470415],
  [-71.965593, -34.469915], [-71.966082, -34.469612], [-71.966927, -34.469285], [-71.96742, -34.468924],
  [-71.968268, -34.467657], [-71.968731, -34.467098], [-71.969138, -34.466407], [-71.970169, -34.465179],
  [-71.970497, -34.463896], [-71.970869, -34.463662], [-71.971249, -34.463686], [-71.971417, -34.463622],
  [-71.971935, -34.462489], [-71.971956, -34.461888], [-71.972218, -34.461558], [-71.972283, -34.461234],
  [-71.97217, -34.460905], [-71.971535, -34.459792], [-71.971178, -34.458727], [-71.971655, -34.458466],
  [-71.971789, -34.458249], [-71.971884, -34.457853], [-71.971969, -34.457812], [-71.97205, -34.457863],
  [-71.972289, -34.458358], [-71.972584, -34.458674], [-71.972782, -34.458795], [-71.973258, -34.458924],
];

const FALLBACK_TRAMO_3_COORDS: Array<[number, number]> = [
  [-71.978665, -34.492389], [-71.978804, -34.492354], [-71.978475, -34.491856], [-71.977641, -34.491011],
  [-71.97725, -34.490411], [-71.976452, -34.489108], [-71.976071, -34.488283], [-71.975416, -34.487205],
  [-71.975462, -34.486681], [-71.976281, -34.484685], [-71.976383, -34.484154], [-71.977921, -34.484307],
  [-71.978471, -34.484494], [-71.978522, -34.484564], [-71.978354, -34.485343], [-71.978347, -34.486557],
  [-71.978354, -34.485343], [-71.97851, -34.48453], [-71.977921, -34.484307], [-71.977582, -34.484246],
  [-71.976383, -34.484154], [-71.976541, -34.482865], [-71.976494, -34.482463], [-71.976135, -34.481634],
  [-71.975464, -34.480604], [-71.975374, -34.480297], [-71.975581, -34.478539], [-71.975319, -34.477243],
  [-71.975609, -34.476478], [-71.975676, -34.475857], [-71.97555, -34.475534], [-71.97475, -34.474541],
  [-71.974659, -34.473235], [-71.974567, -34.472724], [-71.974386, -34.472449], [-71.973743, -34.471993],
  [-71.9729, -34.471022], [-71.972286, -34.470877], [-71.972072, -34.470756], [-71.968581, -34.467298],
  [-71.969138, -34.466407], [-71.970169, -34.465179], [-71.970497, -34.463896], [-71.970797, -34.463684],
  [-71.971022, -34.463639], [-71.971329, -34.463674], [-71.971489, -34.463519], [-71.971935, -34.462489],
  [-71.971956, -34.461888], [-71.972262, -34.461447], [-71.972283, -34.461234], [-71.972208, -34.460985],
  [-71.971613, -34.459967], [-71.971168, -34.458753], [-71.971655, -34.458466], [-71.971789, -34.458249],
  [-71.971884, -34.457853], [-71.971996, -34.457816], [-71.972225, -34.458263], [-71.972501, -34.458601],
  [-71.972782, -34.458795], [-71.973225, -34.458889], [-71.973402, -34.459336], [-71.973766, -34.459793],
  [-71.974268, -34.460008], [-71.974344, -34.460471], [-71.974445, -34.460578], [-71.974615, -34.46059],
  [-71.974761, -34.460511], [-71.975393, -34.459943], [-71.976018, -34.460101], [-71.97724, -34.459914],
  [-71.979496, -34.460484], [-71.980786, -34.460709], [-71.981263, -34.46086], [-71.983435, -34.461836],
  [-71.985302, -34.462271], [-71.986407, -34.462854], [-71.987062, -34.463285], [-71.988736, -34.46408],
  [-71.988811, -34.463586], [-71.989341, -34.462829], [-71.989731, -34.462005], [-71.990323, -34.459538],
  [-71.991238, -34.457157], [-71.992451, -34.454913], [-71.992543, -34.454466], [-71.992504, -34.453745],
  [-71.993301, -34.45073], [-71.993738, -34.448368], [-71.994334, -34.446751], [-71.99446, -34.446612],
  [-71.993486, -34.446606], [-71.99258, -34.446233], [-71.992271, -34.446211], [-71.991046, -34.446695],
  [-71.990554, -34.44714], [-71.989574, -34.446202], [-71.989198, -34.446251], [-71.989032, -34.446439],
  [-71.988942, -34.446683], [-71.988983, -34.446826], [-71.989054, -34.446913], [-71.989414, -34.44706],
  [-71.9895, -34.447155], [-71.989477, -34.447452], [-71.989828, -34.447681], [-71.989962, -34.447653],
  [-71.990277, -34.447213], [-71.990468, -34.447241], [-71.990953, -34.446749], [-71.992207, -34.446224],
  [-71.99258, -34.446233], [-71.993368, -34.446574], [-71.9938, -34.446644], [-71.994949, -34.446555],
  [-71.995286, -34.446427], [-71.995651, -34.44616], [-71.995841, -34.445907], [-71.996032, -34.445463],
  [-71.99621, -34.444485], [-71.996388, -34.444021], [-71.996785, -34.44339], [-71.997989, -34.441977],
  [-71.99811, -34.441728], [-71.998283, -34.440923], [-71.998394, -34.440679], [-72.001057, -34.437958],
  [-72.001091, -34.437721], [-72.000929, -34.437164], [-72.000856, -34.43649], [-72.000999, -34.43543],
  [-72.002909, -34.429974], [-72.003397, -34.428275], [-72.006381, -34.428102], [-72.006935, -34.427913],
  [-72.008424, -34.426627], [-72.010136, -34.425534], [-72.011853, -34.424127], [-72.014902, -34.420334],
  [-72.015109, -34.41988], [-72.015414, -34.418616], [-72.016851, -34.418511], [-72.016867, -34.418992],
  [-72.016851, -34.418511], [-72.015414, -34.418616], [-72.015109, -34.41988], [-72.014902, -34.420334],
  [-72.011853, -34.424127], [-72.010136, -34.425534], [-72.008424, -34.426627], [-72.006935, -34.427913],
  [-72.006381, -34.428102], [-72.003397, -34.428275], [-72.003532, -34.427628], [-72.003507, -34.427318],
  [-72.003403, -34.427055], [-72.002753, -34.426151], [-72.002571, -34.425759], [-72.002447, -34.424456],
  [-72.001905, -34.422108], [-72.001679, -34.421342], [-72.001302, -34.420775], [-72.001043, -34.42017],
  [-72.000929, -34.419713], [-72.000851, -34.418907], [-72.000252, -34.417076], [-71.999622, -34.415946],
  [-71.997173, -34.412867], [-71.996618, -34.41102], [-71.995842, -34.409311], [-71.995703, -34.408741],
  [-71.995744, -34.390917], [-71.995846, -34.39051], [-71.997983, -34.385785], [-71.998665, -34.385969],
  [-71.99866, -34.385637], [-71.998894, -34.385565], [-72.001833, -34.386045], [-72.00202, -34.385985],
  [-72.002576, -34.385615], [-72.002715, -34.385595], [-72.005545, -34.38703], [-72.007338, -34.384585],
  [-72.006223, -34.384379], [-72.005744, -34.385031], [-72.00667, -34.385495], [-72.007378, -34.384531],
  [-72.010085, -34.385026], [-72.011648, -34.384806], [-72.012092, -34.384675], [-72.012281, -34.384518],
  [-72.012424, -34.384288], [-72.012726, -34.384066], [-72.014252, -34.383502], [-72.014581, -34.383486],
  [-72.015516, -34.383165], [-72.015627, -34.383179], [-72.015978, -34.383667], [-72.016628, -34.383356],
  [-72.01597, -34.382462],
];

const FALLBACK_TRAMO_4_COORDS: Array<[number, number]> = [
  [-71.98814, -34.463792], [-71.989257, -34.464363], [-71.991137, -34.465067], [-71.991843, -34.465589],
  [-71.992941, -34.466792], [-71.993644, -34.467846], [-71.994358, -34.468433], [-71.994697, -34.469],
  [-71.995559, -34.469513], [-71.997587, -34.47162], [-71.997965, -34.472131], [-71.998194, -34.472564],
  [-71.998496, -34.47361], [-71.999556, -34.474651], [-71.999903, -34.475196], [-72.000269, -34.4756],
  [-72.000325, -34.475772], [-72.000268, -34.476093], [-72.000318, -34.47631], [-72.000455, -34.476398],
  [-72.000835, -34.476429], [-72.00122, -34.476562], [-72.001886, -34.477079], [-72.002133, -34.477419],
  [-72.002326, -34.47812], [-72.002561, -34.478168], [-72.002901, -34.478068], [-72.003169, -34.478063],
  [-72.003662, -34.478263], [-72.004407, -34.478785], [-72.004861, -34.479211], [-72.005443, -34.47946],
  [-72.005516, -34.4796], [-72.005592, -34.480141], [-72.00566, -34.480214], [-72.006094, -34.480224],
  [-72.006533, -34.480455], [-72.007181, -34.480304], [-72.007547, -34.480429], [-72.008196, -34.481224],
  [-72.008529, -34.48189], [-72.008891, -34.48215], [-72.008977, -34.482296], [-72.00895, -34.484418],
  [-72.00897, -34.484707], [-72.009053, -34.484894], [-72.009162, -34.484977], [-72.009458, -34.484982],
  [-72.009641, -34.484792], [-72.009717, -34.484583], [-72.009706, -34.484284], [-72.00988, -34.483884],
  [-72.010006, -34.483235], [-72.010175, -34.482788], [-72.010404, -34.482408], [-72.01041, -34.48204],
  [-72.010819, -34.481369], [-72.011248, -34.48075], [-72.0113, -34.480754], [-72.011464, -34.480227],
  [-72.011684, -34.479938], [-72.012124, -34.479726], [-72.012534, -34.479746], [-72.013474, -34.479619],
  [-72.016475, -34.478924], [-72.016815, -34.478784], [-72.01684, -34.478835],
];

const FALLBACK_TRAMO_5_COORDS: Array<[number, number]> = [
  [-72.003472, -34.428273], [-72.006381, -34.428102], [-72.006935, -34.427913], [-72.008424, -34.426627],
  [-72.010136, -34.425534], [-72.011853, -34.424127], [-72.014902, -34.420334], [-72.015109, -34.41988],
  [-72.015414, -34.418616], [-72.018568, -34.418417], [-72.018759, -34.418461], [-72.018887, -34.418567],
  [-72.019748, -34.420399], [-72.019968, -34.420504], [-72.021028, -34.420722], [-72.021153, -34.420808],
  [-72.021167, -34.420912], [-72.020826, -34.421912], [-72.020839, -34.422123], [-72.020941, -34.422327],
  [-72.021169, -34.422588], [-72.02184, -34.42312], [-72.023179, -34.425407], [-72.02383, -34.42635],
  [-72.025864, -34.42811], [-72.02714, -34.427452], [-72.027767, -34.427346], [-72.028714, -34.427354],
  [-72.03008, -34.426924], [-72.030386, -34.42696], [-72.030877, -34.427262], [-72.031328, -34.427242],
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

const FALLBACK_CORRIDOR_FLIGHT_PATH = buildFlightPathFromCoords(FALLBACK_TRAMO_1_COORDS);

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
  const landmarkLabelsRef = useRef<Array<{ el: HTMLElement; minZoom: number; forceShow: boolean }>>([]);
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
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: { id: 'tramo-1', name: 'Tramo 1 — Corredor Costero y Valle de Pañul' },
                  geometry: { type: 'LineString', coordinates: initialRouteCoords },
                },
                {
                  type: 'Feature',
                  properties: { id: 'tramo-2', name: 'Tramo 2 — Ramal Parque Ciruelos y Cascada la Virgen' },
                  geometry: { type: 'LineString', coordinates: FALLBACK_TRAMO_2_COORDS },
                },
                {
                  type: 'Feature',
                  properties: { id: 'tramo-3', name: 'Tramo 3 — Corredor Interior Las Comillas – Pueblo de Viudas – Playa Grande' },
                  geometry: { type: 'LineString', coordinates: FALLBACK_TRAMO_3_COORDS },
                },
                {
                  type: 'Feature',
                  properties: { id: 'tramo-4', name: 'Tramo 4 — Ramal Transversal Calle la Capilla' },
                  geometry: { type: 'LineString', coordinates: FALLBACK_TRAMO_4_COORDS },
                },
                {
                  type: 'Feature',
                  properties: { id: 'tramo-5', name: 'Tramo 5 — Ramal Transversal Punta de Lobos – Av. Comercio' },
                  geometry: { type: 'LineString', coordinates: FALLBACK_TRAMO_5_COORDS },
                },
              ],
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
              'line-color': '#1c1917',
              'line-width': 6,
              'line-opacity': 0.55,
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
              'line-color': '#f0c95c',
              'line-width': 4,
              'line-opacity': 0.96,
            },
          });

          const startPt = initialRouteCoords[0] ?? TRAMO_1_WAYPOINTS[0];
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
      landmarkLabelsRef.current = [];
      draftMarkerRef.current?.remove();
      draftMarkerRef.current = null;
      if (map) {
        map.remove();
      }
      mapInstanceRef.current = null;
      setMapReady(false);
    };
  }, []);

  // Smooth zoom-adaptive label visibility so all 23 pins stay clean without overlapping
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    const syncLabelVisibility = () => {
      const z = map.getZoom();
      landmarkLabelsRef.current.forEach(({ el, minZoom, forceShow }) => {
        const show = forceShow || z >= minZoom;
        if (show) {
          el.classList.add('opacity-100', 'pointer-events-auto');
          el.classList.remove('opacity-0', 'pointer-events-none');
        } else {
          el.classList.add('opacity-0', 'pointer-events-none');
          el.classList.remove('opacity-100', 'pointer-events-auto');
        }
      });
    };

    syncLabelVisibility();
    map.on('zoom', syncLabelVisibility);
    return () => {
      map.off('zoom', syncLabelVisibility);
    };
  }, [mapReady]);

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
    const LOOP_DURATION_MS = 46000;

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

  // Fetch real vehicular road geometry from OSRM (continue_straight=true) for all 5 segments
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 10000);

    const fetchOsrmRoute = async (
      waypoints: Array<[number, number]>,
      fallback: Array<[number, number]>
    ): Promise<Array<[number, number]>> => {
      try {
        const param = waypoints.map(([lng, lat]) => `${lng},${lat}`).join(';');
        const url = `https://router.project-osrm.org/route/v1/driving/${param}?overview=full&geometries=geojson&continue_straight=true`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return fallback;
        const data = (await res.json()) as {
          code?: string;
          routes?: Array<{ geometry?: { type?: string; coordinates?: Array<[number, number]> } }>;
        };
        const routeCoords = data?.routes?.[0]?.geometry?.coordinates;
        if (
          data?.code !== 'Ok' ||
          !Array.isArray(routeCoords) ||
          routeCoords.length < 2 ||
          controller.signal.aborted
        ) {
          return fallback;
        }
        return routeCoords;
      } catch {
        return fallback;
      }
    };

    void (async () => {
      try {
        const [tramo1Coords, tramo2Coords, tramo3Coords, tramo4Coords, tramo5Coords] =
          await Promise.all([
            fetchOsrmRoute(TRAMO_1_WAYPOINTS, FALLBACK_TRAMO_1_COORDS),
            fetchOsrmRoute(TRAMO_2_WAYPOINTS, FALLBACK_TRAMO_2_COORDS),
            fetchOsrmRoute(TRAMO_3_WAYPOINTS, FALLBACK_TRAMO_3_COORDS),
            fetchOsrmRoute(TRAMO_4_WAYPOINTS, FALLBACK_TRAMO_4_COORDS),
            fetchOsrmRoute(TRAMO_5_WAYPOINTS, FALLBACK_TRAMO_5_COORDS),
          ]);
        if (controller.signal.aborted) return;

        const liveTramo1Path = buildFlightPathFromCoords(tramo1Coords);
        if (liveTramo1Path.coords.length >= 2) {
          corridorPathRef.current = liveTramo1Path;
        }

        const corridorSrc = map.getSource('corridor-roads') as maplibregl.GeoJSONSource | undefined;
        corridorSrc?.setData({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              properties: { id: 'tramo-1', name: 'Tramo 1 — Corredor Costero y Valle de Pañul' },
              geometry: { type: 'LineString', coordinates: liveTramo1Path.coords },
            },
            {
              type: 'Feature',
              properties: { id: 'tramo-2', name: 'Tramo 2 — Ramal Parque Ciruelos y Cascada la Virgen' },
              geometry: { type: 'LineString', coordinates: tramo2Coords },
            },
            {
              type: 'Feature',
              properties: { id: 'tramo-3', name: 'Tramo 3 — Corredor Interior Las Comillas – Pueblo de Viudas – Playa Grande' },
              geometry: { type: 'LineString', coordinates: tramo3Coords },
            },
            {
              type: 'Feature',
              properties: { id: 'tramo-4', name: 'Tramo 4 — Ramal Transversal Calle la Capilla' },
              geometry: { type: 'LineString', coordinates: tramo4Coords },
            },
            {
              type: 'Feature',
              properties: { id: 'tramo-5', name: 'Tramo 5 — Ramal Transversal Punta de Lobos – Av. Comercio' },
              geometry: { type: 'LineString', coordinates: tramo5Coords },
            },
          ],
        });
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
    landmarkLabelsRef.current = [];
    const currentZoom = map.getZoom();

    const nextMarkers: maplibregl.Marker[] = [];
    const isSameSpot = (lat1: number, lng1: number, lat2: number, lng2: number) =>
      haversineKm(lat1, lng1, lat2, lng2) <= 0.08;

    const matchedSightingIds = new Set<string>();
    const matchedSessionIds = new Set<string>();

    // 1. Corridor Landmarks — anchor circular dot at exact [lng, lat] vertex on the golden line
    CORRIDOR_LANDMARKS.forEach((landmark) => {
      const selected =
        !selectedSightingId && !selectedSoundSessionId && landmark.id === activeLandmarkId;

      const colocatedSightings = allSightings.filter((s) =>
        isSameSpot(s.lat, s.lng, landmark.lat, landmark.lng)
      );
      const colocatedSessions = geolocatedSoundSessions.filter((s) =>
        isSameSpot(s.lat, s.lng, landmark.lat, landmark.lng)
      );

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

      colocatedSightings.forEach((s) => matchedSightingIds.add(s.id));
      colocatedSessions.forEach((s) => matchedSessionIds.add(s.id));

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
          ? 'absolute top-full left-1/2 -translate-x-1/2 mt-1'
          : landmark.labelPlacement === 'left'
            ? 'absolute right-full top-1/2 -translate-y-1/2 mr-1.5'
            : landmark.labelPlacement === 'right'
              ? 'absolute left-full top-1/2 -translate-y-1/2 ml-1.5'
              : 'absolute bottom-full left-1/2 -translate-x-1/2 mb-1';
      label.className = selected
        ? `pointer-events-auto ${labelPosClass} max-w-[132px] truncate whitespace-nowrap rounded-full border border-[#c8a642] bg-[#1b362d] px-2 py-0.5 font-sans-ui text-[9.5px] leading-tight font-bold text-[#fffdf9] shadow-md`
        : hasActivity
          ? `pointer-events-auto ${labelPosClass} max-w-[132px] truncate whitespace-nowrap rounded-full border border-[#c8a642] bg-[#fffdf9]/95 px-2 py-0.5 font-sans-ui text-[9.5px] leading-tight font-bold text-[#1b362d] shadow-md`
          : `pointer-events-auto ${labelPosClass} max-w-[132px] truncate whitespace-nowrap rounded-full border border-[#e2dac8] bg-[#fffdf9]/95 px-2 py-0.5 font-sans-ui text-[9.5px] leading-tight font-bold text-[#1b362d] shadow-md`;
      const baseLabel = landmark.mapLabel ?? landmark.localityTag;
      label.textContent = colocatedCount > 0 ? `${baseLabel} · ${colocatedCount}` : baseLabel;
      const minZoom = landmark.minLabelZoom ?? 0;
      const forceShow = selected || hasActivity;
      const initiallyVisible = forceShow || currentZoom >= minZoom;
      label.classList.add('transition-opacity', 'duration-150');
      if (initiallyVisible) {
        label.classList.add('opacity-100');
      } else {
        label.classList.remove('pointer-events-auto');
        label.classList.add('opacity-0', 'pointer-events-none');
      }
      landmarkLabelsRef.current.push({ el: label, minZoom, forceShow });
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
      btn.className = 'relative flex h-6 w-6 cursor-pointer items-center justify-center border-0 bg-transparent p-0';
      const titleSuffix = group.length > 1 ? ` (+${group.length - 1} más)` : '';
      btn.title = `${primary.commonName}${titleSuffix} · ${primary.locality}${primary.albumCode ? ` · ${primary.albumCode}` : ''}`;
      btn.setAttribute('aria-label', btn.title);

      const ping = document.createElement('span');
      ping.className =
        'pointer-events-none absolute inset-0.5 rounded-full bg-[#f0c95c]/60 animate-ping';
      btn.appendChild(ping);

      const iconCircle = document.createElement('span');
      iconCircle.className = selected
        ? 'relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#1b362d] bg-[#f0c95c] text-[#1b362d] shadow-md'
        : 'relative z-10 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#fffdf9] bg-[#c8a642] text-[#fffdf9] shadow-md transition-transform hover:scale-110';
      iconCircle.innerHTML =
        '<svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 7h.01"/><path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20"/><path d="m20 7 2 .5-2 .5"/><path d="M10 18v3"/><path d="M14 17.75V21"/><path d="M7 18a6 6 0 0 0 3.84-10.61"/></svg>';
      btn.appendChild(iconCircle);

      if (group.length > 1) {
        const badge = document.createElement('span');
        badge.className =
          'pointer-events-none absolute -top-1 -right-1 z-20 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#1b362d] px-1 font-sans-ui text-[9px] font-bold text-[#fffdf9] shadow';
        badge.textContent = String(group.length);
        btn.appendChild(badge);
      }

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
