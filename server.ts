import { execFileSync } from 'child_process';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import zlib from 'zlib';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { ARCHIVE_SPECIES_34 } from './src/data/archiveCatalog.ts';
import { INITIAL_SPECIES } from './src/data/initialSpecies.ts';
import { analyzeSvgLayout } from './src/utils/svgLayoutAnalyzer.ts';
import type {
  AdminPieceRecord,
  CollectorRecord,
  LotCategory,
  LotDefinition,
  NfcWorkshopSecurityConfig,
  OnlineSoundSessionRecord,
  SoundSessionMoment,
  SoundSessionSpeciesEntry,
  SpeciesCardData,
  SvgAvoidZone,
  SvgLayoutConfig,
  WorkshopContactConfig,
} from './src/types/species.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOT_CATEGORY_LABELS: Record<LotCategory, string> = {
  comercial: 'Comerciales',
  promocional: 'Promocionales',
  familiar: 'Familiares',
  asociado: 'Asociados',
  operador: 'Operadores Turísticos',
};

function generateAlphanumericPin(length = 4): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateAlbumCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `ANIDA-${num}`;
}

function validateExternalHttpsAudioUrl(
  raw: unknown
): { ok: true; url: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'Debes indicar un enlace externo https:// válido.' };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) {
    return { ok: false, message: 'El enlace externo está vacío o supera el largo máximo permitido.' };
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('file:')
  ) {
    return {
      ok: false,
      message: 'No se permiten archivos locales, blob ni data URLs. Usa un enlace externo https://.',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        ok: false,
        message: 'El enlace externo debe comenzar estrictamente con https://.',
      };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return { ok: false, message: 'El enlace externo no contiene un dominio válido.' };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, message: 'El enlace no debe incluir credenciales incrustadas.' };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return {
      ok: false,
      message: 'El enlace externo no tiene un formato de URL https:// válido.',
    };
  }
}

function validateAdminSoundAudioUrl(
  raw: unknown
): { ok: true; url: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'Debes subir un archivo .mp3 a R2 o indicar una URL válida.' };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) {
    return { ok: false, message: 'URL de audio inválida.' };
  }
  if (trimmed.startsWith('/api?action=media&file=') && !trimmed.includes('..')) {
    return { ok: true, url: trimmed };
  }
  return validateExternalHttpsAudioUrl(trimmed);
}

function sanitizeSoundSessionSpecies(raw: unknown): SoundSessionSpeciesEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: SoundSessionSpeciesEntry[] = [];
  for (const item of raw.slice(0, 34)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const commonName =
      typeof obj.commonName === 'string' ? obj.commonName.trim().slice(0, 120) : '';
    const scientificName =
      typeof obj.scientificName === 'string' ? obj.scientificName.trim().slice(0, 140) : '';
    if (!commonName && !scientificName) continue;
    const key =
      typeof obj.key === 'string' && obj.key.trim()
        ? obj.key.trim().slice(0, 140)
        : (scientificName || commonName).toLowerCase();
    const rawConf = Number(obj.bestConfidence);
    const bestConfidence = Number.isFinite(rawConf)
      ? Math.max(1, Math.min(100, Math.round(rawConf)))
      : 75;
    const rawOcc =
      obj.occurrencePct === null || obj.occurrencePct === undefined
        ? null
        : Number(obj.occurrencePct);
    const occurrencePct =
      rawOcc !== null && Number.isFinite(rawOcc)
        ? Math.max(0, Math.min(100, Math.round(rawOcc)))
        : null;
    const colorHex =
      typeof obj.colorHex === 'string' && /^#[0-9a-f]{3,8}$/i.test(obj.colorHex.trim())
        ? obj.colorHex.trim()
        : '#1b362d';
    const rawMoments = Array.isArray(obj.moments) ? obj.moments : [];
    const moments: SoundSessionMoment[] = [];
    for (let idx = 0; idx < Math.min(rawMoments.length, 25); idx += 1) {
      const m = rawMoments[idx];
      if (!m || typeof m !== 'object') continue;
      const mObj = m as Record<string, unknown>;
      const ts = Number(mObj.timestampSec);
      const timestampSec = Number.isFinite(ts) && ts >= 0 ? Math.round(ts * 10) / 10 : 0;
      const mConf = Number(mObj.confidence);
      const confidence = Number.isFinite(mConf)
        ? Math.max(1, Math.min(100, Math.round(mConf)))
        : bestConfidence;
      const timeLabel =
        typeof mObj.timeLabel === 'string' && mObj.timeLabel.trim()
          ? mObj.timeLabel.trim().slice(0, 16)
          : `${Math.floor(timestampSec / 60)}:${String(Math.floor(timestampSec % 60)).padStart(2, '0')}`;
      moments.push({
        id:
          typeof mObj.id === 'string' && mObj.id.trim()
            ? mObj.id.trim().slice(0, 64)
            : `m-${idx + 1}`,
        timestampSec,
        timeLabel,
        confidence,
      });
    }
    out.push({
      key,
      commonName: commonName || scientificName,
      scientificName: scientificName || commonName,
      anidaSpeciesId:
        typeof obj.anidaSpeciesId === 'string' && obj.anidaSpeciesId.trim()
          ? obj.anidaSpeciesId.trim().slice(0, 40)
          : null,
      plateNumber:
        typeof obj.plateNumber === 'string' && obj.plateNumber.trim()
          ? obj.plateNumber.trim().slice(0, 16)
          : null,
      bestConfidence,
      occurrencePct,
      colorHex,
      moments,
    });
  }
  return out;
}

function sanitizeSvgLayout(rawLayout: Partial<SvgLayoutConfig> | undefined): SvgLayoutConfig {
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  };
  const clampFloat = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : fallback;
  };
  const validAlign = (v: unknown): 'left' | 'center' | 'right' | undefined =>
    v === 'left' || v === 'center' || v === 'right' ? v : undefined;

  const avoidZones: SvgAvoidZone[] | undefined = Array.isArray(rawLayout?.avoidZones)
    ? rawLayout.avoidZones
        .slice(0, 6)
        .map((z) => ({
          x: clamp(z?.x, 0, 960, 0),
          y: clamp(z?.y, 0, 1400, 0),
          w: clamp(z?.w, 20, 960, 180),
          h: clamp(z?.h, 20, 900, 180),
        }))
        .filter((z) => z.w >= 20 && z.h >= 20)
    : undefined;

  return {
    tt: clamp(rawLayout?.tt, 30, 300, 147),
    ...(rawLayout?.tx !== undefined ? { tx: clamp(rawLayout.tx, 0, 980, 500) } : {}),
    bt: clamp(rawLayout?.bt, 600, 1300, 827),
    ...(rawLayout?.bx !== undefined ? { bx: clamp(rawLayout.bx, 0, 980, 82) } : {}),
    bw: clamp(rawLayout?.bw, 400, 950, 840),
    sc: clamp(rawLayout?.sc, 16, 44, 29),
    ...(rawLayout?.ft !== undefined ? { ft: clamp(rawLayout.ft, 1000, 1450, 1395) } : {}),
    ...(rawLayout?.fx !== undefined ? { fx: clamp(rawLayout.fx, 0, 980, 500) } : {}),
    ...(rawLayout?.ht !== undefined ? { ht: clamp(rawLayout.ht, 0, 250, 90) } : {}),
    ...(typeof rawLayout?.headerText === 'string' && rawLayout.headerText.trim()
      ? { headerText: rawLayout.headerText.trim() }
      : {}),
    ...(validAlign(rawLayout?.headerAlign) ? { headerAlign: validAlign(rawLayout?.headerAlign) } : {}),
    ...(rawLayout?.headerX !== undefined ? { headerX: clamp(rawLayout.headerX, 0, 980, 500) } : {}),
    ...(rawLayout?.hideHeader ? { hideHeader: true } : {}),
    ...(validAlign(rawLayout?.textAlign) ? { textAlign: validAlign(rawLayout?.textAlign) } : {}),
    ...(rawLayout?.lineSpacing !== undefined
      ? { lineSpacing: clampFloat(rawLayout.lineSpacing, 0.9, 2.2, 1.28) }
      : {}),
    hideText: Boolean(rawLayout?.hideText),
    ...(avoidZones && avoidZones.length > 0 ? { avoidZones } : {}),
  };
}

const CATALOG_SPECIES: SpeciesCardData[] = [...INITIAL_SPECIES, ...ARCHIVE_SPECIES_34]
  .map((sp) => {
    const copy = { ...sp };
    delete copy.unlockedByDefault;
    return copy;
  })
  .sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber));

const LOT_DEFINITIONS = new Map<string, LotDefinition>([
  [
    'LOT-ANIDA',
    {
      id: 'LOT-ANIDA',
      prefix: 'ANIDA',
      name: 'Lote Comercial Estándar',
      category: 'comercial',
    },
  ],
  [
    'LOT-CIRUELOS',
    {
      id: 'LOT-CIRUELOS',
      prefix: 'CIRUELOS',
      name: 'Piloto Colegio Ciruelos',
      category: 'promocional',
    },
  ],
  [
    'LOT-HUMEDAL',
    {
      id: 'LOT-HUMEDAL',
      prefix: 'HUMEDAL',
      name: 'Miradores Humedales Barrancas / Cáhuil',
      category: 'operador',
    },
  ],
  [
    'LOT-PLAYA',
    {
      id: 'LOT-PLAYA',
      prefix: 'PLAYA',
      name: 'Playas Infiernillo / Hermosa / Principal',
      category: 'operador',
    },
  ],
  [
    'LOT-SURF',
    {
      id: 'LOT-SURF',
      prefix: 'SURF',
      name: 'Escuelas de Surf Punta de Lobos',
      category: 'asociado',
    },
  ],
  [
    'LOT-GUIA',
    {
      id: 'LOT-GUIA',
      prefix: 'GUIA',
      name: 'Guías Mirador Punta de Lobos',
      category: 'operador',
    },
  ],
  [
    'LOT-PROMO',
    {
      id: 'LOT-PROMO',
      prefix: 'PROMO',
      name: 'Regalo Promocional / Prensa',
      category: 'promocional',
    },
  ],
  [
    'LOT-ALIANZA',
    {
      id: 'LOT-ALIANZA',
      prefix: 'ALIANZA',
      name: 'Muestra Alianza B2B / Hotel',
      category: 'asociado',
    },
  ],
  [
    'LOT-FAMILIA',
    {
      id: 'LOT-FAMILIA',
      prefix: 'FAMILIA',
      name: 'Regalo para familia y auto promoción',
      category: 'familiar',
    },
  ],
]);

const DEFAULT_CREATED_AT = '2026-04-01T12:00:00.000Z';

const FIELD_CODES = new Map<string, AdminPieceRecord>([
  [
    'TEST-001',
    {
      code: 'TEST-001',
      pin: 'AN26',
      label: 'Lote Inicial Ciruelos – Cáhuil',
      plates: ['02', '03', '29'],
      status: 'Disponible',
      lotPrefix: 'ANIDA',
      lotCategory: 'comercial',
      lotName: 'Lote Comercial Estándar',
      uses: 5,
      scans: 12,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'ANIDA-04',
    {
      code: 'ANIDA-04',
      pin: 'CH4K',
      label: 'Pieza 04 · Chincol',
      plates: ['04'],
      status: 'Disponible',
      lotPrefix: 'ANIDA',
      lotCategory: 'comercial',
      lotName: 'Lote Comercial Estándar',
      uses: 2,
      scans: 4,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'ANIDA-05',
    {
      code: 'ANIDA-05',
      pin: 'SC5M',
      label: 'Pieza 05 · Chucao',
      plates: ['05'],
      status: 'Disponible',
      lotPrefix: 'ANIDA',
      lotCategory: 'comercial',
      lotName: 'Lote Comercial Estándar',
      uses: 1,
      scans: 3,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'ANIDA-06',
    {
      code: 'ANIDA-06',
      pin: 'CN6R',
      label: 'Pieza 06 · Cisne de Cuello Negro',
      plates: ['06'],
      status: 'Disponible',
      lotPrefix: 'ANIDA',
      lotCategory: 'comercial',
      lotName: 'Lote Comercial Estándar',
      uses: 1,
      scans: 3,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'ANIDA-15',
    {
      code: 'ANIDA-15',
      pin: 'LO15',
      label: 'Pieza 15 · Loica',
      plates: ['15'],
      status: 'Disponible',
      lotPrefix: 'ANIDA',
      lotCategory: 'comercial',
      lotName: 'Lote Comercial Estándar',
      uses: 1,
      scans: 2,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'ANIDA-34',
    {
      code: 'ANIDA-34',
      pin: 'GC34',
      label: 'Pieza 34 · Gaviota Cáhuil',
      plates: ['34'],
      status: 'Disponible',
      lotPrefix: 'ANIDA',
      lotCategory: 'comercial',
      lotName: 'Lote Comercial Estándar',
      uses: 1,
      scans: 6,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'FAMILIA-01A4',
    {
      code: 'FAMILIA-01A4',
      pin: '6919',
      label: 'Pieza 01 · Águila Chilena',
      plates: ['01'],
      status: 'Disponible',
      lotPrefix: 'FAMILIA',
      lotCategory: 'familiar',
      lotName: 'Regalo para familia y auto promoción',
      uses: 0,
      scans: 4,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'PROMO-25B2',
    {
      code: 'PROMO-25B2',
      pin: 'PR25',
      label: 'Prensa Humedales · Sapito de Cuatro Ojos',
      plates: ['25'],
      status: 'Disponible',
      lotPrefix: 'PROMO',
      lotCategory: 'promocional',
      lotName: 'Regalo Promocional / Prensa',
      uses: 0,
      scans: 5,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'SURF-21K9',
    {
      code: 'SURF-21K9',
      pin: 'PL21',
      label: 'Escuela Surf Punta de Lobos · Pingüino de Humboldt',
      plates: ['21'],
      status: 'Disponible',
      lotPrefix: 'SURF',
      lotCategory: 'asociado',
      lotName: 'Escuelas de Surf Punta de Lobos',
      uses: 0,
      scans: 3,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'GUIA-30T7',
    {
      code: 'GUIA-30T7',
      pin: 'GU30',
      label: 'Guías Mirador · Tucúquere',
      plates: ['30'],
      status: 'Disponible',
      lotPrefix: 'GUIA',
      lotCategory: 'operador',
      lotName: 'Guías Mirador Punta de Lobos',
      uses: 0,
      scans: 2,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'CAHUIL26',
    {
      code: 'CAHUIL26',
      pin: 'SA26',
      label: 'Expedición Salinas de Cáhuil',
      plates: ['07', '16', '24', '26'],
      status: 'Disponible',
      lotPrefix: 'HUMEDAL',
      lotCategory: 'operador',
      lotName: 'Miradores Humedales Barrancas / Cáhuil',
      uses: 14,
      scans: 19,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'PANUL04',
    {
      code: 'PANUL04',
      pin: 'PA04',
      label: 'Taller Alfarería y Secano de Pañul',
      plates: ['09', '10', '19', '22', '33'],
      status: 'Disponible',
      lotPrefix: 'ALIANZA',
      lotCategory: 'asociado',
      lotName: 'Muestra Alianza B2B / Hotel',
      uses: 9,
      scans: 11,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'LOBOS01',
    {
      code: 'LOBOS01',
      pin: 'PL01',
      label: 'Mirador Punta de Lobos',
      plates: ['14', '17', '21', '30'],
      status: 'Disponible',
      lotPrefix: 'PLAYA',
      lotCategory: 'operador',
      lotName: 'Playas Infiernillo / Hermosa / Principal',
      uses: 6,
      scans: 8,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
  [
    'ANIDA2026',
    {
      code: 'ANIDA2026',
      pin: 'FULL34',
      label: 'Pase Completo Corredor Secano Costero (34 especies)',
      plates: CATALOG_SPECIES.map((s) => s.plateNumber),
      status: 'Disponible',
      lotPrefix: 'ANIDA',
      lotCategory: 'comercial',
      lotName: 'Lote Comercial Estándar',
      uses: 23,
      scans: 29,
      commercialReturnCount: 0,
      createdAt: DEFAULT_CREATED_AT,
    },
  ],
]);

const COLLECTOR_RECORDS = new Map<string, CollectorRecord>();
const SPECIES_EXTRA_SCANS = new Map<string, number>();
const UPLOADED_MEDIA = new Map<string, { buffer: Buffer; mimeType: string }>();

let WORKSHOP_CONTACT: WorkshopContactConfig = {
  whatsapp: '+56984579886',
  email: 'anida.pichilemu@gmail.com',
  instagram: '',
  sector: 'Sector Pañul (Hito y Cruce Pañul)',
  lat: -34.478018,
  lng: -71.956629,
};

let NFC_SECURITY_CONFIG: NfcWorkshopSecurityConfig = {
  passwordHex: '',
  packHex: '414E',
  auth0Page: 4,
  readProtected: false,
};

interface SpeciesOverride {
  svgLayout?: SvgLayoutConfig;
  commonName?: string;
  scientificName?: string;
  frontDescription?: string;
  svgUrl?: string;
  audioUrl?: string;
  series?: SpeciesCardData['series'];
  habitat?: string;
  diet?: string;
  behavior?: string;
  keyTrait?: string;
  iucn?: SpeciesCardData['iucn'];
  localities?: string[];
}

interface SyncedSightingRecord {
  id: string;
  speciesId: string;
  commonName: string;
  scientificName: string;
  plateNumber: string;
  locality: string;
  lat: number;
  lng: number;
  observedAt: string;
  notes: string;
  source: 'gps' | 'manual';
  photoDataUrl?: string;
  soundSessionId?: string;
  syncedAt: string;
  explorerLabel?: string;
}

const ADMIN_MASTER_KEY = process.env.ANIDA_ADMIN_KEY?.trim() || 'ANIDA-CURADOR-2026';

function isValidAdminRequest(req: express.Request): boolean {
  const headerKey =
    typeof req.headers['x-admin-key'] === 'string' ? req.headers['x-admin-key'].trim() : '';
  return headerKey.length > 0 && headerKey === ADMIN_MASTER_KEY;
}

interface AsistenteMemoriaRow {
  id: number;
  pregunta: string;
  respuesta_bot: string;
  respuesta_curada: string | null;
  valoracion: number;
  aprobada: number;
  creado_en: string;
}

interface HuinchaRecord {
  id: number;
  mensaje: string;
  url_accion: string | null;
  activo: number;
  actualizado_en: string;
}

interface TallerRecord {
  id: number;
  titulo: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  descripcion: string | null;
  cupos_texto: string | null;
  url_inscripcion: string | null;
  activo: number;
  creado_en: string;
}

interface InscripcionRecord {
  id: number;
  taller_id: number;
  nombre: string;
  contacto: string;
  comuna: string | null;
  asistio: number;
  fecha_asistencia: string | null;
  creado_en: string;
}

const SPECIES_OVERRIDES = new Map<string, SpeciesOverride>();
const CUSTOM_SPECIES_MAP = new Map<string, SpeciesCardData>();
const DELETED_SPECIES_IDS = new Set<string>();
const STORE_FILE_PATH = path.resolve(__dirname, '.anida-store.json');
const SESSIONS_AUDIO_DIR = path.resolve(__dirname, '.anida-sessions');
const MEDIA_DIR = path.resolve(__dirname, '.anida-media');
const SOUND_SESSIONS = new Map<string, OnlineSoundSessionRecord>();
let ASSISTANT_MEMORY: AsistenteMemoriaRow[] = [];
let ASSISTANT_MEMORY_NEXT_ID = 1;
let HUINCHA_CONFIG: HuinchaRecord | null = null;
let TALLERES_LIST: TallerRecord[] = [];
let TALLERES_NEXT_ID = 1;
let INSCRIPCIONES_LIST: InscripcionRecord[] = [];
let INSCRIPCIONES_NEXT_ID = 1;

function saveUploadedMedia(cleanName: string, buffer: Buffer, mimeType: string): void {
  UPLOADED_MEDIA.set(cleanName, { buffer, mimeType });
  try {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    fs.writeFileSync(path.join(MEDIA_DIR, cleanName), buffer);
  } catch {
    // Ignore read-only filesystem edge cases gracefully
  }
}

function readUploadedMedia(file: string): { buffer: Buffer; mimeType: string } | null {
  const safeName = path.basename(file);
  if (!safeName) return null;
  const cached = UPLOADED_MEDIA.get(safeName);
  if (cached) return cached;
  try {
    const filePath = path.join(MEDIA_DIR, safeName);
    if (!filePath.startsWith(MEDIA_DIR) || !fs.existsSync(filePath)) return null;
    const buffer = fs.readFileSync(filePath);
    const lower = safeName.toLowerCase();
    const mimeType = lower.endsWith('.svg')
      ? 'image/svg+xml'
      : lower.endsWith('.mp3')
        ? 'audio/mpeg'
        : 'application/octet-stream';
    const record = { buffer, mimeType };
    UPLOADED_MEDIA.set(safeName, record);
    return record;
  } catch {
    return null;
  }
}
const SYNCED_SIGHTINGS = new Map<string, SyncedSightingRecord>([
  [
    'SEED-CAHUIL-01',
    {
      id: 'SEED-CAHUIL-01',
      speciesId: 'ANIDA-34',
      commonName: 'Gaviota Cáhuil',
      scientificName: 'Chroicocephalus maculipennis',
      plateNumber: '34',
      locality: 'Cáhuil',
      lat: -34.486898,
      lng: -72.009676,
      observedAt: '2026-04-12T10:25:00.000Z',
      notes: 'Bandada sobre salinas artesanales en marea baja.',
      source: 'gps',
      syncedAt: '2026-04-12T10:30:00.000Z',
      explorerLabel: 'Explorador (Visitante)',
    },
  ],
  [
    'SEED-CIRUELOS-01',
    {
      id: 'SEED-CIRUELOS-01',
      speciesId: 'ANIDA-01',
      commonName: 'Águila Chilena',
      scientificName: 'Geranoaetus melanoleucus',
      plateNumber: '01',
      locality: 'Ciruelos',
      lat: -34.461778,
      lng: -71.972047,
      observedAt: '2026-04-15T15:10:00.000Z',
      notes: 'Vuelo circular sobre quebrada con viento sur.',
      source: 'gps',
      syncedAt: '2026-04-15T15:15:00.000Z',
      explorerLabel: 'Explorador (Visitante)',
    },
  ],
  [
    'SEED-ALTO-01',
    {
      id: 'SEED-ALTO-01',
      speciesId: 'ANIDA-05',
      commonName: 'Chucao',
      scientificName: 'Scelorchilus rubecula',
      plateNumber: '05',
      locality: 'Alto Ramírez',
      lat: -34.481844,
      lng: -71.904775,
      observedAt: '2026-04-18T08:40:00.000Z',
      notes: 'Canto territorial desde sotobosque de peumos.',
      source: 'gps',
      syncedAt: '2026-04-18T08:45:00.000Z',
      explorerLabel: 'Explorador (Visitante)',
    },
  ],
]);
let LAST_SYNC_TIMESTAMP = new Date().toISOString();

function applySpeciesOverride(sp: SpeciesCardData): SpeciesCardData {
  const ov = SPECIES_OVERRIDES.get(sp.id);
  if (!ov) return sp;
  return {
    ...sp,
    commonName: ov.commonName ?? sp.commonName,
    scientificName: ov.scientificName ?? sp.scientificName,
    frontDescription: ov.frontDescription ?? sp.frontDescription,
    svgLayout: ov.svgLayout ?? sp.svgLayout,
    svgUrl: ov.svgUrl ?? sp.svgUrl,
    series: ov.series ?? sp.series,
    habitat: ov.habitat ?? sp.habitat,
    diet: ov.diet ?? sp.diet,
    behavior: ov.behavior ?? sp.behavior,
    keyTrait: ov.keyTrait ?? sp.keyTrait,
    iucn: ov.iucn ?? sp.iucn,
    localities: ov.localities ?? sp.localities,
    acoustic: {
      ...sp.acoustic,
      audioUrl: ov.audioUrl ?? sp.acoustic.audioUrl,
    },
  };
}

function getEffectiveCatalog(): SpeciesCardData[] {
  const map = new Map<string, SpeciesCardData>();
  for (const sp of CATALOG_SPECIES) {
    if (!DELETED_SPECIES_IDS.has(sp.id)) {
      map.set(sp.id, sp);
    }
  }
  for (const [id, customSp] of CUSTOM_SPECIES_MAP.entries()) {
    if (!DELETED_SPECIES_IDS.has(id)) {
      map.set(id, customSp);
    }
  }
  return Array.from(map.values())
    .map(applySpeciesOverride)
    .sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber));
}

function persistStore(): void {
  try {
    const payload = {
      fieldCodes: Array.from(FIELD_CODES.entries()),
      lots: Array.from(LOT_DEFINITIONS.entries()),
      collectors: Array.from(COLLECTOR_RECORDS.entries()),
      speciesExtraScans: Array.from(SPECIES_EXTRA_SCANS.entries()),
      workshopContact: WORKSHOP_CONTACT,
      nfcSecurityConfig: NFC_SECURITY_CONFIG,
      speciesOverrides: Array.from(SPECIES_OVERRIDES.entries()),
      customSpecies: Array.from(CUSTOM_SPECIES_MAP.entries()),
      deletedSpeciesIds: Array.from(DELETED_SPECIES_IDS),
      syncedSightings: Array.from(SYNCED_SIGHTINGS.entries()),
      soundSessions: Array.from(SOUND_SESSIONS.entries()),
      assistantMemory: ASSISTANT_MEMORY,
      huinchaConfig: HUINCHA_CONFIG,
      talleresList: TALLERES_LIST,
      inscripcionesList: INSCRIPCIONES_LIST,
      lastSyncTimestamp: LAST_SYNC_TIMESTAMP,
    };
    const tmpPath = `${STORE_FILE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmpPath, STORE_FILE_PATH);

    try {
      const manifestPath = path.resolve(__dirname, 'public/anida-manifest.json');
      const effective = getEffectiveCatalog();
      fs.writeFileSync(
        manifestPath,
        JSON.stringify(
          {
            version: '2.0',
            corridor: 'Ciruelos – Pañul – Alto Ramírez – Barrancas – Cáhuil – Punta de Lobos – Pichilemu',
            total: effective.length,
            species: effective,
          },
          null,
          2
        ),
        'utf-8'
      );
    } catch {
      // Ignore if read-only
    }
  } catch {
    // Ignore read-only filesystem edge cases gracefully
  }
}

function loadPersistedStore(): void {
  try {
    if (!fs.existsSync(STORE_FILE_PATH)) return;
    const raw = fs.readFileSync(STORE_FILE_PATH, 'utf-8');
    if (!raw.trim()) return;
    const data = JSON.parse(raw) as Partial<{
      fieldCodes: Array<[string, AdminPieceRecord]>;
      lots: Array<[string, LotDefinition]>;
      collectors: Array<[string, CollectorRecord]>;
      speciesExtraScans: Array<[string, number]>;
      workshopContact: WorkshopContactConfig;
      nfcSecurityConfig: NfcWorkshopSecurityConfig;
      speciesOverrides: Array<[string, SpeciesOverride]>;
      customSpecies: Array<[string, SpeciesCardData]>;
      deletedSpeciesIds: string[];
      syncedSightings: Array<[string, SyncedSightingRecord]>;
      soundSessions: Array<[string, OnlineSoundSessionRecord]>;
      assistantMemory: AsistenteMemoriaRow[];
      huinchaConfig: HuinchaRecord | null;
      talleresList: TallerRecord[];
      inscripcionesList: InscripcionRecord[];
      lastSyncTimestamp: string;
    }>;

    if (Array.isArray(data.fieldCodes)) {
      FIELD_CODES.clear();
      data.fieldCodes.forEach(([k, v]) => FIELD_CODES.set(k, v));
    }
    if (Array.isArray(data.lots)) {
      LOT_DEFINITIONS.clear();
      data.lots.forEach(([k, v]) => LOT_DEFINITIONS.set(k, v));
    }
    if (Array.isArray(data.collectors)) {
      COLLECTOR_RECORDS.clear();
      data.collectors.forEach(([k, v]) => COLLECTOR_RECORDS.set(k, v));
    }
    if (Array.isArray(data.speciesExtraScans)) {
      SPECIES_EXTRA_SCANS.clear();
      data.speciesExtraScans.forEach(([k, v]) => SPECIES_EXTRA_SCANS.set(k, v));
    }
    if (data.workshopContact && typeof data.workshopContact.lat === 'number') {
      WORKSHOP_CONTACT = data.workshopContact;
    }
    if (data.nfcSecurityConfig && typeof data.nfcSecurityConfig.passwordHex === 'string') {
      NFC_SECURITY_CONFIG = data.nfcSecurityConfig;
    }
    if (Array.isArray(data.speciesOverrides)) {
      SPECIES_OVERRIDES.clear();
      data.speciesOverrides.forEach(([k, v]) => SPECIES_OVERRIDES.set(k, v));
    }
    if (Array.isArray(data.customSpecies)) {
      CUSTOM_SPECIES_MAP.clear();
      data.customSpecies.forEach(([k, v]) => CUSTOM_SPECIES_MAP.set(k, v));
    }
    if (Array.isArray(data.deletedSpeciesIds)) {
      DELETED_SPECIES_IDS.clear();
      data.deletedSpeciesIds.forEach((id) => DELETED_SPECIES_IDS.add(id));
    }
    if (Array.isArray(data.syncedSightings)) {
      SYNCED_SIGHTINGS.clear();
      data.syncedSightings.forEach(([k, v]) => SYNCED_SIGHTINGS.set(k, v));
    }
    if (Array.isArray(data.soundSessions)) {
      SOUND_SESSIONS.clear();
      data.soundSessions.forEach(([k, v]) => SOUND_SESSIONS.set(k, v));
    }
    if (Array.isArray(data.assistantMemory)) {
      ASSISTANT_MEMORY = data.assistantMemory.filter(
        (r) =>
          r &&
          typeof r.id === 'number' &&
          typeof r.pregunta === 'string' &&
          typeof r.respuesta_bot === 'string'
      );
      const maxId = ASSISTANT_MEMORY.reduce((acc, r) => (r.id > acc ? r.id : acc), 0);
      ASSISTANT_MEMORY_NEXT_ID = maxId + 1;
    }
    if (data.huinchaConfig && typeof data.huinchaConfig.mensaje === 'string') {
      HUINCHA_CONFIG = data.huinchaConfig;
    }
    if (Array.isArray(data.talleresList)) {
      TALLERES_LIST = data.talleresList.filter(
        (t) =>
          t &&
          typeof t.id === 'number' &&
          typeof t.titulo === 'string' &&
          typeof t.fecha === 'string' &&
          typeof t.lugar === 'string'
      );
      const maxTallerId = TALLERES_LIST.reduce((acc, t) => (t.id > acc ? t.id : acc), 0);
      TALLERES_NEXT_ID = maxTallerId + 1;
    }
    if (Array.isArray(data.inscripcionesList)) {
      INSCRIPCIONES_LIST = data.inscripcionesList.filter(
        (i) =>
          i &&
          typeof i.id === 'number' &&
          typeof i.taller_id === 'number' &&
          typeof i.nombre === 'string' &&
          typeof i.contacto === 'string'
      );
      const maxInscId = INSCRIPCIONES_LIST.reduce((acc, i) => (i.id > acc ? i.id : acc), 0);
      INSCRIPCIONES_NEXT_ID = maxInscId + 1;
    }
    if (typeof data.lastSyncTimestamp === 'string' && data.lastSyncTimestamp) {
      LAST_SYNC_TIMESTAMP = data.lastSyncTimestamp;
    }
  } catch {
    // Ignore corrupt local store and keep defaults
  }
}

loadPersistedStore();

function buildSightingsSummary() {
  const list = Array.from(SYNCED_SIGHTINGS.values()).sort((a, b) =>
    b.observedAt.localeCompare(a.observedAt)
  );
  const byLocality: Record<string, number> = {};
  const bySpecies: Record<string, { commonName: string; count: number }> = {};
  for (const s of list) {
    byLocality[s.locality] = (byLocality[s.locality] || 0) + 1;
    if (!bySpecies[s.speciesId]) {
      bySpecies[s.speciesId] = { commonName: s.commonName, count: 0 };
    }
    bySpecies[s.speciesId].count += 1;
  }
  return {
    totalSynced: list.length,
    lastSyncAt: LAST_SYNC_TIMESTAMP,
    byLocality,
    bySpecies: Object.entries(bySpecies)
      .map(([speciesId, info]) => ({ speciesId, ...info }))
      .sort((a, b) => b.count - a.count),
    sightings: list,
  };
}

function buildFullMetrics() {
  const catalog = getEffectiveCatalog();
  const pieces = Array.from(FIELD_CODES.values());
  const collectors = Array.from(COLLECTOR_RECORDS.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  const availableCount = pieces.filter((p) => p.status === 'Disponible').length;
  const pendingCount = pieces.filter((p) => p.status === 'Pendiente').length;
  const validatedCount = pieces.filter((p) => p.status === 'Validado').length;
  const totalPieces = pieces.length;
  const conversionPct = totalPieces > 0 ? Number(((validatedCount / totalPieces) * 100).toFixed(1)) : 0;

  const extraScansSum = Array.from(SPECIES_EXTRA_SCANS.values()).reduce((acc, v) => acc + v, 0);
  const pieceScansSum = pieces.reduce((acc, p) => acc + p.scans, 0);
  const totalScans = pieceScansSum + extraScansSum;
  const avgScansPerSpecies =
    catalog.length > 0 ? Number((totalScans / catalog.length).toFixed(1)) : 0;
  const avgPiecesPerAlbum =
    collectors.length > 0
      ? Number(
          (
            collectors.reduce((acc, c) => acc + c.piecesValidated, 0) / collectors.length
          ).toFixed(1)
        )
      : 0;

  // Per Lot Category KPI breakdown
  const categories: LotCategory[] = [
    'comercial',
    'promocional',
    'familiar',
    'asociado',
    'operador',
  ];
  const byLotCategory = categories.map((cat) => {
    const matching = pieces.filter((p) => p.lotCategory === cat);
    const val = matching.filter((p) => p.status === 'Validado').length;
    const avail = matching.filter((p) => p.status === 'Disponible').length;
    const scans = matching.reduce((acc, p) => acc + p.scans, 0);
    const commercialReturnCount = matching.reduce((acc, p) => acc + p.commercialReturnCount, 0);
    const pct = matching.length > 0 ? Number(((val / matching.length) * 100).toFixed(1)) : 0;
    return {
      category: cat,
      label: LOT_CATEGORY_LABELS[cat],
      issuedCount: matching.length,
      validatedCount: val,
      availableCount: avail,
      conversionPct: pct,
      totalScans: scans,
      commercialReturnCount,
    };
  });

  // Per Species Stats (fichas individuales + paquetes curados, excluyendo pases de colección completa)
  const speciesStats = catalog.map((sp) => {
    const singlePieces = pieces.filter(
      (p) => p.plates.length === 1 && p.plates[0] === sp.plateNumber
    );
    const packPieces = pieces.filter(
      (p) =>
        p.plates.length > 1 &&
        p.plates.length < catalog.length &&
        p.plates.includes(sp.plateNumber)
    );
    const targetedPieces = [...singlePieces, ...packPieces];
    const singleValidated = singlePieces.filter((p) => p.status === 'Validado').length;
    const packValidated = packPieces.filter((p) => p.status === 'Validado').length;
    const valPieces = singleValidated + packValidated;
    const availPieces = targetedPieces.filter((p) => p.status === 'Disponible').length;
    const scansFromPieces = targetedPieces.reduce((acc, p) => acc + p.scans, 0);
    const scans = scansFromPieces + (SPECIES_EXTRA_SCANS.get(sp.id) ?? 0);
    return {
      id: sp.id,
      plateNumber: sp.plateNumber,
      commonName: sp.commonName,
      series: sp.series,
      scans,
      totalPieces: targetedPieces.length,
      validatedPieces: valPieces,
      availablePieces: availPieces,
      singleValidated,
      singleTotal: singlePieces.length,
      packValidated,
      packTotal: packPieces.length,
    };
  });

  const stockAlerts = speciesStats.filter(
    (s) => s.totalPieces > 0 && s.availablePieces === 0
  );

  const promoMonitor = pieces.filter((p) => p.lotCategory !== 'comercial');
  const promoValidated = promoMonitor.filter((p) => p.status === 'Validado').length;
  const familiesWithReturn = collectors.filter(
    (c) => c.firstOriginCategory !== 'comercial' && c.subsequentCommercialCount > 0
  ).length;
  const totalCommercialReturn = collectors.reduce(
    (acc, c) => acc + c.subsequentCommercialCount,
    0
  );

  return {
    summary: {
      totalSpecies: catalog.length,
      totalPieces,
      availableCount,
      pendingCount,
      validatedCount,
      conversionPct,
      totalScans,
      avgScansPerSpecies,
      totalCollectors: collectors.length,
      avgPiecesPerAlbum,
    },
    byLotCategory,
    speciesStats,
    topScans: [...speciesStats].sort((a, b) => b.scans - a.scans).slice(0, 8),
    topValidated: [...speciesStats]
      .sort(
        (a, b) =>
          b.validatedPieces - a.validatedPieces ||
          b.scans - a.scans ||
          Number(a.plateNumber) - Number(b.plateNumber)
      )
      .slice(0, 8),
    stockAlerts,
    collectors,
    promoMonitor: {
      totalEmitted: promoMonitor.length,
      activatedCount: promoValidated,
      activationPct:
        promoMonitor.length > 0
          ? Number(((promoValidated / promoMonitor.length) * 100).toFixed(1))
          : 0,
      familiesWithReturn,
      subsequentSold: totalCommercialReturn,
      rows: promoMonitor,
    },
    sightings: buildSightingsSummary(),
  };
}

function getLotByPrefix(prefix: string): LotDefinition {
  const upper = prefix.trim().toUpperCase();
  for (const lot of LOT_DEFINITIONS.values()) {
    if (lot.prefix === upper) return lot;
  }
  return {
    id: `LOT-${upper || 'ANIDA'}`,
    prefix: upper || 'ANIDA',
    name: `Lote ${upper || 'ANIDA'}`,
    category: upper.includes('FAM')
      ? 'familiar'
      : upper.includes('PROMO') || upper.includes('CIRUELOS')
        ? 'promocional'
        : upper.includes('SURF') || upper.includes('ALIANZA')
          ? 'asociado'
          : upper.includes('GUIA') || upper.includes('HUMEDAL') || upper.includes('PLAYA')
            ? 'operador'
            : 'comercial',
  };
}

function escapeManualHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildLiveManualHtml(doc: 'frontend' | 'backend'): string | null {
  const fileName =
    doc === 'backend' ? 'manual-backend-anida.html' : 'manual-frontend-anida.html';
  const candidatePaths = [
    path.resolve(__dirname, 'public', 'docs', fileName),
    path.resolve(__dirname, 'dist', 'docs', fileName),
  ];
  const existingPath = candidatePaths.find((p) => fs.existsSync(p));
  if (!existingPath) return null;

  const template = fs.readFileSync(existingPath, 'utf-8');
  const catalog = getEffectiveCatalog();
  const lots = Array.from(LOT_DEFINITIONS.values());
  const pieces = Array.from(FIELD_CODES.values());
  const validatedPieces = pieces.filter((p) => p.status === 'Validado').length;
  const availablePieces = pieces.filter((p) => p.status === 'Disponible').length;
  const totalScans =
    pieces.reduce((acc, p) => acc + p.scans, 0) +
    Array.from(SPECIES_EXTRA_SCANS.values()).reduce((acc, v) => acc + v, 0);

  const seriesCounts: Record<string, number> = {};
  catalog.forEach((sp) => {
    seriesCounts[sp.series] = (seriesCounts[sp.series] || 0) + 1;
  });
  const withSvgCount = catalog.filter((sp) => Boolean(sp.svgUrl)).length;
  const withAudioCount = catalog.filter((sp) => Boolean(sp.acoustic?.audioUrl)).length;
  const nowFormatted = new Date().toLocaleString('es-CL', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const liveSection =
    doc === 'frontend'
      ? `
      <section id="estado-vivo" class="section-card">
        <div class="section-num">ACTUALIZACIÓN AUTOMÁTICA · ESTADO VIVO DEL SITIO</div>
        <h2 class="section-title">Estado Actual Sincronizado (Front End)</h2>
        <p>
          Este bloque se genera automáticamente desde la configuración activa del sitio al momento de
          abrir o descargar el manual (<strong>${escapeManualHtml(nowFormatted)}</strong>), reflejando
          cualquier especie añadida o editada, los cambios del taller y los registros vigentes.
        </p>

        <div class="stat-grid">
          <div class="stat-card"><div class="stat-label">Especies Activas</div><div class="stat-value">${catalog.length}</div></div>
          <div class="stat-card"><div class="stat-label">Con Lámina SVG</div><div class="stat-value">${withSvgCount}</div></div>
          <div class="stat-card"><div class="stat-label">Con Audio Propio</div><div class="stat-value">${withAudioCount}</div></div>
          <div class="stat-card"><div class="stat-label">Escuchas Grabadas</div><div class="stat-value">${SOUND_SESSIONS.size}</div></div>
          <div class="stat-card"><div class="stat-label">Puntos en Mapa</div><div class="stat-value">${SYNCED_SIGHTINGS.size}</div></div>
        </div>

        <div class="grid-2">
          <div class="info-box">
            <h4>Distribución Actual por Serie</h4>
            <ul>
              ${Object.entries(seriesCounts)
                .map(([s, c]) => `<li><strong>${escapeManualHtml(s)}:</strong> ${c} especies</li>`)
                .join('')}
            </ul>
          </div>
          <div class="info-box">
            <h4>Contacto y Pin Público del Taller</h4>
            <ul>
              <li><strong>Sector:</strong> ${escapeManualHtml(WORKSHOP_CONTACT.sector)}</li>
              <li><strong>Coordenadas:</strong> <code>${WORKSHOP_CONTACT.lat.toFixed(6)}, ${WORKSHOP_CONTACT.lng.toFixed(6)}</code></li>
              <li><strong>WhatsApp:</strong> ${escapeManualHtml(WORKSHOP_CONTACT.whatsapp || '—')}</li>
              <li><strong>Correo:</strong> ${escapeManualHtml(WORKSHOP_CONTACT.email || '—')}</li>
              ${WORKSHOP_CONTACT.instagram ? `<li><strong>Instagram:</strong> ${escapeManualHtml(WORKSHOP_CONTACT.instagram)}</li>` : ''}
            </ul>
          </div>
        </div>

        <h3 class="sub-title">Catálogo Vigente de Especies (${catalog.length})</h3>
        <table>
          <thead>
            <tr>
              <th>N°</th>
              <th>ID</th>
              <th>Nombre Común</th>
              <th>Nombre Científico</th>
              <th>Serie</th>
              <th>UICN</th>
              <th>Localidades</th>
            </tr>
          </thead>
          <tbody>
            ${catalog
              .map(
                (sp) => `
              <tr>
                <td><code>${escapeManualHtml(sp.plateNumber)}</code></td>
                <td><code>${escapeManualHtml(sp.id)}</code></td>
                <td><strong>${escapeManualHtml(sp.commonName)}</strong></td>
                <td><em>${escapeManualHtml(sp.scientificName)}</em></td>
                <td>${escapeManualHtml(sp.series)}</td>
                <td>${escapeManualHtml(sp.iucn?.code ?? 'LC')}</td>
                <td>${escapeManualHtml((sp.localities ?? []).join(', '))}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </section>`
      : `
      <section id="estado-vivo" class="section-card">
        <div class="section-num">ACTUALIZACIÓN AUTOMÁTICA · ESTADO VIVO DEL SERVIDOR</div>
        <h2 class="section-title">Estado Operativo Sincronizado (Back End)</h2>
        <p>
          Resumen vivo obtenido directamente de la instancia actual del servidor (<strong>${escapeManualHtml(nowFormatted)}</strong>).
          Cada alta/baja de especie, lote nuevo, emisión de piezas o cambio del pin del taller queda reflejado aquí automáticamente.
        </p>

        <div class="stat-grid">
          <div class="stat-card"><div class="stat-label">Catálogo Vigente</div><div class="stat-value">${catalog.length}</div></div>
          <div class="stat-card"><div class="stat-label">Lotes Definidos</div><div class="stat-value">${lots.length}</div></div>
          <div class="stat-card"><div class="stat-label">Piezas Emitidas</div><div class="stat-value">${pieces.length}</div></div>
          <div class="stat-card"><div class="stat-label">Validadas / Disp.</div><div class="stat-value">${validatedPieces} / ${availablePieces}</div></div>
          <div class="stat-card"><div class="stat-label">Álbumes Activos</div><div class="stat-value">${COLLECTOR_RECORDS.size}</div></div>
          <div class="stat-card"><div class="stat-label">Escaneos Totales</div><div class="stat-value">${totalScans}</div></div>
          <div class="stat-card"><div class="stat-label">Escuchas / Mapa</div><div class="stat-value">${SOUND_SESSIONS.size} / ${SYNCED_SIGHTINGS.size}</div></div>
        </div>

        <div class="grid-2">
          <div class="info-box">
            <h4>Contacto y Pin del Taller Configurado</h4>
            <ul>
              <li><strong>Sector:</strong> ${escapeManualHtml(WORKSHOP_CONTACT.sector)}</li>
              <li><strong>Coordenadas:</strong> <code>${WORKSHOP_CONTACT.lat.toFixed(6)}, ${WORKSHOP_CONTACT.lng.toFixed(6)}</code></li>
              <li><strong>WhatsApp:</strong> ${escapeManualHtml(WORKSHOP_CONTACT.whatsapp || '—')}</li>
              <li><strong>Correo:</strong> ${escapeManualHtml(WORKSHOP_CONTACT.email || '—')}</li>
              <li><strong>Última sincronización:</strong> ${escapeManualHtml(LAST_SYNC_TIMESTAMP)}</li>
            </ul>
          </div>
          <div class="info-box">
            <h4>Cobertura del Catálogo en Disco</h4>
            <ul>
              <li><strong>Especies con lámina SVG:</strong> ${withSvgCount} de ${catalog.length}</li>
              <li><strong>Especies con audio propio:</strong> ${withAudioCount} de ${catalog.length}</li>
              <li><strong>Overrides guardados:</strong> ${SPECIES_OVERRIDES.size}</li>
              <li><strong>Especies personalizadas:</strong> ${CUSTOM_SPECIES_MAP.size}</li>
            </ul>
          </div>
        </div>

        <h3 class="sub-title">Lotes Activos Configurados (${lots.length})</h3>
        <table>
          <thead>
            <tr>
              <th>ID de Lote</th>
              <th>Prefijo</th>
              <th>Categoría</th>
              <th>Nombre / Descripción</th>
            </tr>
          </thead>
          <tbody>
            ${lots
              .map(
                (lot) => `
              <tr>
                <td><code>${escapeManualHtml(lot.id)}</code></td>
                <td><code>${escapeManualHtml(lot.prefix)}</code></td>
                <td>${escapeManualHtml(LOT_CATEGORY_LABELS[lot.category] ?? lot.category)}</td>
                <td>${escapeManualHtml(lot.name)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </section>`;

  const markerRegex =
    /<!-- ANIDA_LIVE_SNAPSHOT_START -->[\s\S]*?<!-- ANIDA_LIVE_SNAPSHOT_END -->/;
  if (!markerRegex.test(template)) return template;

  return template.replace(
    markerRegex,
    `<!-- ANIDA_LIVE_SNAPSHOT_START -->\n${liveSection}\n      <!-- ANIDA_LIVE_SNAPSHOT_END -->`
  );
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '100mb' }));
  app.use(
    express.raw({
      type: ['application/octet-stream', 'image/svg+xml', 'audio/mpeg', 'audio/*'],
      limit: '100mb',
    })
  );

  app.get('/docs/manual-frontend-anida.html', (_req, res) => {
    const html = buildLiveManualHtml('frontend');
    if (!html) return res.status(404).send('Manual Front End no encontrado.');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.send(html);
  });

  app.get('/docs/manual-backend-anida.html', (_req, res) => {
    const html = buildLiveManualHtml('backend');
    if (!html) return res.status(404).send('Manual Back End no encontrado.');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.send(html);
  });

  app.get('/api', (req, res) => {
    const action = typeof req.query.action === 'string' ? req.query.action : '';

    if (action === 'catalog') {
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ ok: true, species: getEffectiveCatalog() });
    }

    if (action === 'download-project' || action === 'download-export') {
      const isTar = req.query.format === 'tar' || req.query.format === 'tar.gz';
      const filePath = isTar ? '/tmp/anida-export.tar.gz' : '/tmp/anida-proyecto.zip';
      if (!isTar) {
        try {
          const pyScript = [
            'import os, zipfile',
            `root = ${JSON.stringify(process.cwd())}`,
            `out_zip = ${JSON.stringify(filePath)}`,
            "exclude_dirs = {'.git', 'node_modules', 'dist', 'dev-dist', '.vite', '.aistudio', '.anida-media', '.anida-sessions', '.system_generated'}",
            "exclude_prefixes = ('public/assets/aistudio',)",
            "exclude_files = {'.anida-store.json'}",
            "with zipfile.ZipFile(out_zip, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as zf:",
            '    for dp, dns, fns in os.walk(root):',
            "        rd = os.path.relpath(dp, root).replace('\\\\', '/')",
            "        rd = '' if rd == '.' else rd",
            '        dns[:] = [d for d in dns if d not in exclude_dirs and not any((f"{rd}/{d}" if rd else d).startswith(p) for p in exclude_prefixes)]',
            '        for fn in fns:',
            "            if fn in exclude_files or fn.endswith('.log'): continue",
            '            rf = f"{rd}/{fn}" if rd else fn',
            '            if any(rf.startswith(p) for p in exclude_prefixes): continue',
            '            zf.write(os.path.join(dp, fn), rf)',
          ].join('\n');
          execFileSync('python3', ['-c', pyScript], { stdio: 'ignore' });
        } catch {
          // ignore and return 404 below if creation fails
        }
      }
      if (!fs.existsSync(filePath)) {
        return res.status(404).send('Archivo de descarga no disponible aún.');
      }
      res.setHeader('Content-Type', isTar ? 'application/gzip' : 'application/zip');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Disposition', `attachment; filename="${path.basename(filePath)}"`);
      return res.sendFile(filePath);
    }

    if (action === 'album') {
      const catalog = getEffectiveCatalog();
      const includeAll = req.query.all === '1' || req.query.all === 'true';
      const itemsList = includeAll
        ? catalog
        : catalog.filter((sp) => !INITIAL_SPECIES.some((init) => init.id === sp.id));
      const offsetRaw = Number.parseInt(String(req.query.offset ?? '0'), 10);
      const limitRaw = Number.parseInt(String(req.query.limit ?? '7'), 10);
      const offset = Number.isFinite(offsetRaw) && offsetRaw >= 0 ? offsetRaw : 0;
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 && limitRaw <= 50 ? limitRaw : 7;

      const items = itemsList.slice(offset, offset + limit);
      return res.json({
        items,
        total: itemsList.length,
        offset,
        limit,
        hasMore: offset + items.length < itemsList.length,
      });
    }

    if (action === 'contact-config') {
      return res.json({ ok: true, contact: WORKSHOP_CONTACT });
    }

    if (action === 'inspect-token') {
      const rawToken =
        typeof req.query.token === 'string'
          ? req.query.token.trim().toUpperCase()
          : typeof req.query.code === 'string'
            ? req.query.code.trim().toUpperCase()
            : '';
      if (!rawToken || !FIELD_CODES.has(rawToken)) {
        return res.status(404).json({
          ok: false,
          message: `El token "${rawToken}" no corresponde a una pieza registrada en ANIDA.`,
        });
      }
      const entry = FIELD_CODES.get(rawToken)!;
      const catalog = getEffectiveCatalog();
      const matched = catalog.filter((sp) => entry.plates.includes(sp.plateNumber));
      const isSinglePiece = entry.plates.length === 1;
      const isClaimed =
        entry.status === 'Validado' && Boolean(entry.albumCode) && isSinglePiece;
      return res.json({
        ok: true,
        code: entry.code,
        status: entry.status,
        lotCategory: entry.lotCategory,
        lotName: entry.lotName,
        isClaimed,
        ownerAlbumCode: entry.albumCode || undefined,
        validatedAt: entry.validatedAt,
        species: matched[0] ?? null,
        totalPlatesInPiece: matched.length,
      });
    }

    if (action === 'media') {
      const file = typeof req.query.file === 'string' ? path.basename(req.query.file) : '';
      const stored = readUploadedMedia(file);
      if (!stored) {
        return res.status(404).json({ error: 'Archivo multimedia no encontrado.' });
      }
      res.setHeader('Content-Type', stored.mimeType);
      res.setHeader('Cache-Control', 'no-cache');
      const acceptEncoding = String(req.headers['accept-encoding'] ?? '');
      if (
        acceptEncoding.includes('gzip') &&
        stored.mimeType.startsWith('image/svg+xml') &&
        stored.buffer.length > 64 * 1024
      ) {
        const gz = zlib.gzipSync(stored.buffer, { level: 6 });
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        return res.send(gz);
      }
      return res.send(stored.buffer);
    }

    if (action === 'admin-catalog') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      return res.json({ ok: true, species: getEffectiveCatalog() });
    }

    if (action === 'admin-summary') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      return res.json({
        totalInitialPlates: 6,
        totalArchivePlates: getEffectiveCatalog().length - 6,
        codes: Array.from(FIELD_CODES.values()),
        lots: Array.from(LOT_DEFINITIONS.values()),
        contact: WORKSHOP_CONTACT,
        nfcSecurity: NFC_SECURITY_CONFIG,
        soundSessions: Array.from(SOUND_SESSIONS.values()).sort((a, b) =>
          b.recordedAt.localeCompare(a.recordedAt)
        ),
        corridorLocalities: [
          'Ciruelos',
          'Pañul',
          'Alto Ramírez',
          'Barrancas',
          'Cáhuil',
          'Punta de Lobos',
          'Pichilemu',
        ],
      });
    }

    if (action === 'admin-metrics') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      return res.json({
        ok: true,
        ...buildFullMetrics(),
      });
    }

    if (action === 'admin-sightings') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      return res.json({
        ok: true,
        ...buildSightingsSummary(),
      });
    }

    if (action === 'admin-analyze-svg') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl) {
        return res.status(400).json({ ok: false, message: 'Falta la URL de la lámina SVG.' });
      }

      if (rawUrl.startsWith('data:image/svg+xml')) {
        try {
          const commaIdx = rawUrl.indexOf(',');
          const meta = rawUrl.slice(0, commaIdx);
          const payload = rawUrl.slice(commaIdx + 1);
          const svgText = meta.includes(';base64')
            ? Buffer.from(payload, 'base64').toString('utf8')
            : decodeURIComponent(payload);
          const analysis = analyzeSvgLayout(svgText);
          return res.json({ ok: true, ...analysis, svgText });
        } catch {
          return res.status(400).json({ ok: false, message: 'Data URL SVG inválido.' });
        }
      }

      if (rawUrl.startsWith('/api?action=media&file=')) {
        try {
          const fileKey = rawUrl.split('file=')[1] ?? '';
          const localMedia = readUploadedMedia(decodeURIComponent(fileKey));
          if (!localMedia) {
            return res.status(404).json({ ok: false, message: 'Archivo SVG local no encontrado.' });
          }
          const svgText = localMedia.buffer.toString('utf8');
          const analysis = analyzeSvgLayout(svgText);
          return res.json({ ok: true, ...analysis, svgText });
        } catch {
          return res.status(500).json({ ok: false, message: 'Error al analizar la geometría del SVG.' });
        }
      }

      if (rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
        try {
          const cleanRel = rawUrl.split(/[?#]/)[0].replace(/^\/+/, '');
          const publicDir = path.resolve(__dirname, 'public');
          const candidatePath = path.resolve(publicDir, cleanRel);
          if (!candidatePath.startsWith(publicDir) || !fs.existsSync(candidatePath)) {
            return res.status(404).json({ ok: false, message: 'Archivo SVG local no encontrado en /public.' });
          }
          const svgText = fs.readFileSync(candidatePath, 'utf8');
          const analysis = analyzeSvgLayout(svgText);
          return res.json({ ok: true, ...analysis, svgText });
        } catch {
          return res.status(500).json({ ok: false, message: 'Error leyendo el SVG local.' });
        }
      }

      try {
        const parsed = new URL(rawUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          return res.status(400).json({ ok: false, message: 'Solo se admiten URLs HTTP/HTTPS válidas.' });
        }
        fetch(rawUrl, { signal: AbortSignal.timeout(12000) })
          .then(async (upstream) => {
            if (!upstream.ok) {
              res.status(502).json({ ok: false, message: 'No se pudo descargar el SVG para análisis.' });
              return;
            }
            const svgText = await upstream.text();
            if (!svgText.includes('<svg')) {
              res.status(400).json({ ok: false, message: 'El enlace proporcionado no contiene un documento SVG válido.' });
              return;
            }
            const analysis = analyzeSvgLayout(svgText);
            res.json({ ok: true, ...analysis, svgText });
          })
          .catch(() => {
            if (!res.headersSent) {
              res.status(502).json({ ok: false, message: 'Error de red al descargar el SVG para análisis.' });
            }
          });
        return;
      } catch {
        return res.status(400).json({ ok: false, message: 'URL de lámina SVG inválida.' });
      }
    }

    if (action === 'download-plate') {
      const id = typeof req.query.id === 'string' ? req.query.id.trim().toUpperCase() : '';
      const sp = getEffectiveCatalog().find((item) => item.id === id);
      if (!sp || !sp.svgUrl) {
        return res.status(404).json({ error: 'Lámina vectorial no encontrada.' });
      }
      if (sp.svgUrl.startsWith('/api?action=media&file=')) {
        const fileKey = sp.svgUrl.split('file=')[1] ?? '';
        const localMedia = UPLOADED_MEDIA.get(path.basename(fileKey));
        if (!localMedia) return res.status(404).json({ error: 'SVG local no encontrado.' });
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        return res.send(localMedia.buffer);
      }
      try {
        const parsed = new URL(sp.svgUrl);
        const r2Host = (() => {
          try {
            return process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL).hostname : '';
          } catch {
            return '';
          }
        })();
        if (
          parsed.hostname !== 'pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev' &&
          (!r2Host || parsed.hostname !== r2Host)
        ) {
          return res.status(403).json({ error: 'Origen no permitido.' });
        }
        fetch(sp.svgUrl)
          .then(async (upstream) => {
            if (!upstream.ok) {
              res.status(502).json({ error: 'No se pudo obtener la lámina vectorial.' });
              return;
            }
            const svgBuffer = Buffer.from(await upstream.arrayBuffer());
            const slug = sp.commonName
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-');
            res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
            res.setHeader(
              'Content-Disposition',
              `attachment; filename="ANIDA-${sp.plateNumber}-${slug}.svg"`
            );
            res.send(svgBuffer);
          })
          .catch(() => {
            if (!res.headersSent) {
              res.status(502).json({ error: 'Error descargando lámina vectorial.' });
            }
          });
        return;
      } catch {
        return res.status(400).json({ error: 'URL de lámina inválida.' });
      }
    }

    if (action === 'download-manual') {
      const doc = typeof req.query.doc === 'string' ? req.query.doc.trim().toLowerCase() : '';
      if (doc !== 'frontend' && doc !== 'backend') {
        return res.status(400).json({ error: 'Especifica doc=frontend o doc=backend.' });
      }
      const html = buildLiveManualHtml(doc);
      if (!html) {
        return res.status(404).json({ error: 'Documento manual no encontrado.' });
      }
      const downloadName =
        doc === 'backend' ? 'ANIDA-Manual-BackEnd.html' : 'ANIDA-Manual-FrontEnd.html';
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      return res.send(html);
    }

    return res.status(400).json({ error: 'Acción no reconocida en /api.' });
  });

  app.post('/api', (req, res) => {
    const action = typeof req.query.action === 'string' ? req.query.action : '';

    if (action === 'track-scan') {
      const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim().toUpperCase() : '';
      const rawSpeciesId =
        typeof req.body?.speciesId === 'string' ? req.body.speciesId.trim().toUpperCase() : '';
      if (rawToken && FIELD_CODES.has(rawToken)) {
        const piece = FIELD_CODES.get(rawToken)!;
        piece.scans += 1;
        persistStore();
      } else if (rawSpeciesId) {
        SPECIES_EXTRA_SCANS.set(
          rawSpeciesId,
          (SPECIES_EXTRA_SCANS.get(rawSpeciesId) ?? 0) + 1
        );
        persistStore();
      }
      return res.json({ ok: true });
    }

    if (action === 'recover-album') {
      const albumCode =
        typeof req.body?.albumCode === 'string' ? req.body.albumCode.trim().toUpperCase() : '';
      if (!albumCode || !COLLECTOR_RECORDS.has(albumCode)) {
        return res.status(404).json({
          ok: false,
          message: `No encontramos un álbum registrado con el código "${albumCode}".`,
        });
      }
      const pieces = Array.from(FIELD_CODES.values()).filter((p) => p.albumCode === albumCode);
      const plateSet = new Set<string>();
      pieces.forEach((p) => p.plates.forEach((pl) => plateSet.add(pl)));
      const catalog = getEffectiveCatalog();
      const unlockedSpecies = catalog.filter((sp) => plateSet.has(sp.plateNumber));
      return res.json({
        ok: true,
        albumCode,
        collector: COLLECTOR_RECORDS.get(albumCode),
        unlockedPlateNumbers: Array.from(plateSet),
        unlockedSpecies,
        message: `Álbum ${albumCode} recuperado: ${unlockedSpecies.length} láminas restauradas.`,
      });
    }

    if (action === 'unlock') {
      const rawToken =
        typeof req.body?.token === 'string'
          ? req.body.token.trim().toUpperCase()
          : typeof req.body?.code === 'string'
            ? req.body.code.trim().toUpperCase()
            : '';
      const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim().toUpperCase() : '';
      const collectorInput = req.body?.collector as
        | { name?: string; email?: string; whatsapp?: string; albumCode?: string }
        | undefined;

      if (!rawToken || !rawPin) {
        return res.status(400).json({
          ok: false,
          message: 'Debes ingresar tanto el Token de tu pieza como el PIN alfanumérico.',
        });
      }

      if (!/^[A-Z0-9]{4,8}$/.test(rawPin)) {
        return res.status(400).json({
          ok: false,
          message: 'El PIN alfanumérico debe tener entre 4 y 8 letras o números.',
        });
      }

      const entry = FIELD_CODES.get(rawToken);
      if (!entry) {
        return res.status(404).json({
          ok: false,
          message: `El token "${rawToken}" no corresponde a una pieza o libreta registrada.`,
        });
      }

      if (entry.pin !== rawPin) {
        return res.status(403).json({
          ok: false,
          message: `PIN alfanumérico incorrecto para el token "${rawToken}". Verifica el código impreso en tu pieza.`,
        });
      }

      const incomingAlbumCode = collectorInput?.albumCode?.trim().toUpperCase();
      if (
        entry.plates.length === 1 &&
        entry.status === 'Validado' &&
        entry.albumCode &&
        incomingAlbumCode !== entry.albumCode
      ) {
        return res.status(409).json({
          ok: false,
          message: `Esta pieza ya tiene un coleccionista (${entry.albumCode}). Si te pertenece, usa "Recuperar álbum" con tu código.`,
        });
      }

      const catalog = getEffectiveCatalog();
      const unlockedSpecies = catalog.filter((sp) => entry.plates.includes(sp.plateNumber));
      const nowIso = new Date().toISOString();

      entry.uses += 1;
      entry.scans += 1;
      entry.status = 'Validado';
      entry.validatedAt = entry.validatedAt || nowIso;

      let assignedAlbumCode = entry.albumCode;

      if (
        collectorInput &&
        (collectorInput.name?.trim() ||
          collectorInput.email?.trim() ||
          collectorInput.whatsapp?.trim() ||
          collectorInput.albumCode?.trim())
      ) {
        const cleanAlbum = collectorInput.albumCode?.trim().toUpperCase();
        assignedAlbumCode =
          cleanAlbum && /^ANIDA-[A-Z0-9]{4,}$/.test(cleanAlbum)
            ? cleanAlbum
            : entry.albumCode || generateAlbumCode();

        const existingCollector = COLLECTOR_RECORDS.get(assignedAlbumCode);
        if (existingCollector) {
          existingCollector.piecesValidated += 1;
          unlockedSpecies.forEach((sp) => {
            if (!existingCollector.speciesNames.includes(sp.commonName)) {
              existingCollector.speciesNames.push(sp.commonName);
            }
          });
          if (
            existingCollector.firstOriginCategory !== 'comercial' &&
            entry.lotCategory === 'comercial'
          ) {
            existingCollector.subsequentCommercialCount += 1;
            entry.commercialReturnCount += 1;
          }
        } else {
          COLLECTOR_RECORDS.set(assignedAlbumCode, {
            albumCode: assignedAlbumCode,
            name: collectorInput.name?.trim() || 'Coleccionista ANIDA',
            email: collectorInput.email?.trim() || '',
            whatsapp: collectorInput.whatsapp?.trim() || '',
            piecesValidated: 1,
            speciesNames: unlockedSpecies.map((sp) => sp.commonName),
            firstOriginCategory: entry.lotCategory,
            subsequentCommercialCount: 0,
            createdAt: nowIso,
          });
        }

        entry.albumCode = assignedAlbumCode;
        entry.collectorName = collectorInput.name?.trim() || entry.collectorName;
        entry.collectorEmail = collectorInput.email?.trim() || entry.collectorEmail;
        entry.collectorWhatsapp = collectorInput.whatsapp?.trim() || entry.collectorWhatsapp;
      } else {
        // Auto-assign album code if none exists so pieces are NEVER orphaned
        if (!assignedAlbumCode) {
          assignedAlbumCode = entry.albumCode || generateAlbumCode();
          entry.albumCode = assignedAlbumCode;
          const defaultName =
            entry.lotCategory === 'familiar'
              ? 'Lote Familiar'
              : entry.lotCategory === 'promocional'
                ? 'Lote Promocional'
                : 'Validado desde Taller';
          const existingCol = COLLECTOR_RECORDS.get(assignedAlbumCode);
          if (existingCol) {
            existingCol.piecesValidated += 1;
            unlockedSpecies.forEach((sp) => {
              if (!existingCol.speciesNames.includes(sp.commonName)) {
                existingCol.speciesNames.push(sp.commonName);
              }
            });
          } else {
            COLLECTOR_RECORDS.set(assignedAlbumCode, {
              albumCode: assignedAlbumCode,
              name: entry.collectorName || defaultName,
              email: entry.collectorEmail || '',
              whatsapp: entry.collectorWhatsapp || '',
              piecesValidated: 1,
              speciesNames: unlockedSpecies.map((sp) => sp.commonName),
              firstOriginCategory: entry.lotCategory,
              subsequentCommercialCount: 0,
              createdAt: nowIso,
            });
          }
        }
      }

      persistStore();

      return res.json({
        ok: true,
        code: entry.code,
        albumCode: assignedAlbumCode,
        message: `${entry.label}: ${unlockedSpecies.length} ${
          unlockedSpecies.length === 1 ? 'lámina desbloqueada' : 'láminas desbloqueadas'
        }${assignedAlbumCode ? ` · Álbum ${assignedAlbumCode}` : ''}.`,
        unlockedPlateNumbers: entry.plates,
        unlockedSpecies,
      });
    }

    if (action === 'admin-auth') {
      const masterKey =
        typeof req.body?.masterKey === 'string' ? req.body.masterKey.trim() : '';
      if (!masterKey || masterKey !== ADMIN_MASTER_KEY) {
        return res.status(403).json({
          ok: false,
          message: 'Clave maestra incorrecta. Verifica el acceso de curaduría ANIDA.',
        });
      }
      return res.json({ ok: true, message: 'Acceso maestro verificado.' });
    }

    if (action === 'admin-save-layout') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const id = typeof req.body?.id === 'string' ? req.body.id.trim().toUpperCase() : '';
      const rawLayout = req.body?.svgLayout as Partial<SvgLayoutConfig> | undefined;
      if (!id || !rawLayout) {
        return res.status(400).json({ ok: false, message: 'Faltan parámetros de lámina.' });
      }

      const svgLayout = sanitizeSvgLayout(rawLayout);

      const prev = SPECIES_OVERRIDES.get(id) ?? {};
      const override: SpeciesOverride = {
        ...prev,
        svgLayout,
        commonName:
          typeof req.body?.commonName === 'string' && req.body.commonName.trim()
            ? req.body.commonName.trim()
            : prev.commonName,
        scientificName:
          typeof req.body?.scientificName === 'string' && req.body.scientificName.trim()
            ? req.body.scientificName.trim()
            : prev.scientificName,
        frontDescription:
          typeof req.body?.frontDescription === 'string'
            ? req.body.frontDescription.trim()
            : prev.frontDescription,
      };

      SPECIES_OVERRIDES.set(id, override);
      persistStore();
      return res.json({ ok: true, id, override });
    }

    if (action === 'admin-upload-media') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }

      if (Buffer.isBuffer(req.body)) {
        const rawFilename =
          typeof req.query.filename === 'string' && req.query.filename.trim()
            ? req.query.filename.trim()
            : 'archivo';
        const mimeType =
          typeof req.query.mimeType === 'string' && req.query.mimeType.trim()
            ? req.query.mimeType.trim()
            : rawFilename.toLowerCase().endsWith('.svg')
              ? 'image/svg+xml'
              : 'audio/mpeg';
        if (req.body.length === 0) {
          return res.status(400).json({ ok: false, message: 'Archivo vacío.' });
        }
        const cleanName = `${Date.now()}-${rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        saveUploadedMedia(cleanName, req.body, mimeType);
        return res.json({
          ok: true,
          url: `/api?action=media&file=${encodeURIComponent(cleanName)}`,
          filename: cleanName,
        });
      }

      const rawFilename =
        typeof req.body?.filename === 'string' ? req.body.filename.trim() : 'archivo';
      const rawBase64 = typeof req.body?.base64 === 'string' ? req.body.base64.trim() : '';
      const mimeType =
        typeof req.body?.mimeType === 'string' && req.body.mimeType
          ? req.body.mimeType
          : rawFilename.toLowerCase().endsWith('.svg')
            ? 'image/svg+xml'
            : 'audio/mpeg';

      if (!rawBase64) {
        return res.status(400).json({ ok: false, message: 'Archivo vacío.' });
      }

      const cleanName = `${Date.now()}-${rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const base64Body = rawBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(base64Body, 'base64');
      saveUploadedMedia(cleanName, buffer, mimeType);

      return res.json({
        ok: true,
        url: `/api?action=media&file=${encodeURIComponent(cleanName)}`,
        filename: cleanName,
      });
    }

    if (action === 'admin-upload-media-chunk') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ ok: false, message: 'Fragmento binario vacío o inválido.' });
      }
      const rawUploadId = typeof req.query.uploadId === 'string' ? req.query.uploadId : '';
      const safeUploadId = rawUploadId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const chunkIndex = Number.parseInt(String(req.query.chunkIndex ?? '-1'), 10);
      const totalChunks = Number.parseInt(String(req.query.totalChunks ?? '0'), 10);
      const rawFilename =
        typeof req.query.filename === 'string' && req.query.filename.trim()
          ? req.query.filename.trim()
          : 'archivo';
      const mimeType =
        typeof req.query.mimeType === 'string' && req.query.mimeType.trim()
          ? req.query.mimeType.trim()
          : rawFilename.toLowerCase().endsWith('.svg')
            ? 'image/svg+xml'
            : 'audio/mpeg';

      if (
        !safeUploadId ||
        !Number.isInteger(chunkIndex) ||
        !Number.isInteger(totalChunks) ||
        totalChunks < 1 ||
        totalChunks > 512 ||
        chunkIndex < 0 ||
        chunkIndex >= totalChunks
      ) {
        return res.status(400).json({ ok: false, message: 'Metadatos de fragmento inválidos.' });
      }

      try {
        fs.mkdirSync(MEDIA_DIR, { recursive: true });
        if (chunkIndex === 0) {
          const cutoffMs = Date.now() - 60 * 60 * 1000;
          for (const entry of fs.readdirSync(MEDIA_DIR)) {
            if (!entry.startsWith('.tmp-')) continue;
            const entryPath = path.join(MEDIA_DIR, entry);
            try {
              const stat = fs.statSync(entryPath);
              if (stat.isDirectory() && stat.mtimeMs < cutoffMs) {
                fs.rmSync(entryPath, { recursive: true, force: true });
              }
            } catch {
              // Ignore cleanup races
            }
          }
        }

        const tmpDir = path.join(MEDIA_DIR, `.tmp-${safeUploadId}`);
        fs.mkdirSync(tmpDir, { recursive: true });
        fs.writeFileSync(path.join(tmpDir, `part-${chunkIndex}`), req.body);

        if (chunkIndex < totalChunks - 1) {
          return res.json({ ok: true, partial: true, chunkIndex, totalChunks });
        }

        const partBuffers: Buffer[] = [];
        for (let i = 0; i < totalChunks; i++) {
          const partPath = path.join(tmpDir, `part-${i}`);
          if (!fs.existsSync(partPath)) {
            return res.status(400).json({
              ok: false,
              message: `Falta el fragmento ${i + 1} de ${totalChunks}. Intenta subir nuevamente.`,
            });
          }
          partBuffers.push(fs.readFileSync(partPath));
        }

        const mergedBuffer = Buffer.concat(partBuffers);
        fs.rmSync(tmpDir, { recursive: true, force: true });

        const cleanName = `${Date.now()}-${rawFilename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        saveUploadedMedia(cleanName, mergedBuffer, mimeType);
        return res.json({
          ok: true,
          url: `/api?action=media&file=${encodeURIComponent(cleanName)}`,
          filename: cleanName,
        });
      } catch (err) {
        console.error('[ANIDA] Error ensamblando fragmentos:', err);
        return res.status(500).json({
          ok: false,
          message: 'Error interno al ensamblar el archivo en el servidor.',
        });
      }
    }

    if (action === 'admin-save-species') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const id = typeof req.body?.id === 'string' ? req.body.id.trim().toUpperCase() : '';
      const commonName =
        typeof req.body?.commonName === 'string' ? req.body.commonName.trim() : '';
      const scientificName =
        typeof req.body?.scientificName === 'string' ? req.body.scientificName.trim() : '';
      const seriesRaw = typeof req.body?.series === 'string' ? req.body.series.trim() : 'Aves';
      const series: SpeciesCardData['series'] =
        seriesRaw === 'Mamíferos' || seriesRaw === 'Reptiles' || seriesRaw === 'Anfibios'
          ? seriesRaw
          : 'Aves';
      const svgUrl = typeof req.body?.svgUrl === 'string' ? req.body.svgUrl.trim() : '';
      const audioUrl = typeof req.body?.audioUrl === 'string' ? req.body.audioUrl.trim() : '';
      const frontDescription =
        typeof req.body?.frontDescription === 'string' ? req.body.frontDescription.trim() : '';
      const rawLayout = req.body?.svgLayout as Partial<SvgLayoutConfig> | undefined;

      if (!id || !commonName || !scientificName) {
        return res.status(400).json({
          ok: false,
          message: 'Define ID único, nombre común y nombre científico.',
        });
      }

      const svgLayout = sanitizeSvgLayout(rawLayout);

      const habitat =
        typeof req.body?.habitat === 'string' && req.body.habitat.trim()
          ? req.body.habitat.trim()
          : undefined;
      const diet =
        typeof req.body?.diet === 'string' && req.body.diet.trim()
          ? req.body.diet.trim()
          : undefined;
      const behavior =
        typeof req.body?.behavior === 'string' && req.body.behavior.trim()
          ? req.body.behavior.trim()
          : undefined;
      const keyTrait =
        typeof req.body?.keyTrait === 'string' && req.body.keyTrait.trim()
          ? req.body.keyTrait.trim()
          : undefined;
      const rawIucn = typeof req.body?.iucnCode === 'string' ? req.body.iucnCode.trim() : '';
      const iucnMap: Record<string, SpeciesCardData['iucn']> = {
        LC: { code: 'LC', label: 'Preocupación Menor' },
        NT: { code: 'NT', label: 'Casi Amenazada' },
        VU: { code: 'VU', label: 'Vulnerable' },
      };
      const iucn = iucnMap[rawIucn];
      const rawLocalities = Array.isArray(req.body?.localities)
        ? (req.body.localities as unknown[])
            .map((l) => String(l).trim())
            .filter(Boolean)
        : undefined;

      const existingBase = CATALOG_SPECIES.find((s) => s.id === id);
      const existingCustom = CUSTOM_SPECIES_MAP.get(id);
      DELETED_SPECIES_IDS.delete(id);

      if (existingBase || existingCustom) {
        const refSp = existingCustom ?? existingBase!;
        const prevOv = SPECIES_OVERRIDES.get(id) ?? {};
        SPECIES_OVERRIDES.set(id, {
          ...prevOv,
          commonName,
          scientificName,
          series,
          svgUrl: svgUrl || prevOv.svgUrl || refSp.svgUrl,
          audioUrl: audioUrl || prevOv.audioUrl || refSp.acoustic.audioUrl,
          frontDescription,
          svgLayout,
          habitat: habitat ?? prevOv.habitat,
          diet: diet ?? prevOv.diet,
          behavior: behavior ?? prevOv.behavior,
          keyTrait: keyTrait ?? prevOv.keyTrait,
          iucn: iucn ?? prevOv.iucn,
          localities: rawLocalities && rawLocalities.length > 0 ? rawLocalities : prevOv.localities,
        });
      } else {
        const numMatch = id.match(/(\d+)/);
        const plateNumber = numMatch
          ? numMatch[1].padStart(2, '0')
          : String(getEffectiveCatalog().length + 1).padStart(2, '0');
        const created: SpeciesCardData = {
          id,
          plateNumber,
          commonName,
          scientificName,
          localities:
            rawLocalities && rawLocalities.length > 0
              ? rawLocalities
              : ['Ciruelos', 'Cáhuil', 'Pichilemu'],
          biome: 'Secano costero de O’Higgins',
          series,
          chromatic: {
            primary: '#1b362d',
            border: '#c8a642',
            softBg: '#f7f4eb',
            label: series,
          },
          svgUrl: svgUrl || undefined,
          svgLayout,
          frontDescription: frontDescription || undefined,
          engravingVariant: series === 'Mamíferos' ? 'mammal' : series === 'Reptiles' ? 'reptile' : series === 'Anfibios' ? 'amphibian' : 'songbird',
          taxonomy: {
            order: series,
            family: 'Registro de Taller',
            genus: scientificName.split(' ')[0] || scientificName,
            species: scientificName.split(' ')[1] || 'sp.',
          },
          iucn: iucn ?? { code: 'LC', label: 'Preocupación Menor' },
          habitat: habitat ?? 'Corredor biológico del secano costero de O’Higgins.',
          diet: diet ?? 'Dieta registrada en cuaderno de campo ANIDA.',
          behavior: behavior ?? undefined,
          keyTrait: keyTrait ?? undefined,
          acoustic: {
            description: 'Grabación territorial ANIDA.',
            durationSec: 4.5,
            callType: 'Vocalización',
            freqRangeHz: '1.5 – 4.8 kHz',
            audioUrl: audioUrl || undefined,
            synthPreset: 'chincol',
          },
          fieldNote: frontDescription || 'Especie incorporada desde Gestión Visual de ANIDA.',
        };
        CUSTOM_SPECIES_MAP.set(id, created);
      }

      persistStore();
      return res.json({
        ok: true,
        species: getEffectiveCatalog(),
        savedId: id,
      });
    }

    if (action === 'admin-delete-species') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const id = typeof req.body?.id === 'string' ? req.body.id.trim().toUpperCase() : '';
      const existsInCatalog =
        CATALOG_SPECIES.some((s) => s.id === id) || CUSTOM_SPECIES_MAP.has(id);
      if (!existsInCatalog) {
        return res.status(404).json({ ok: false, message: 'Especie no encontrada.' });
      }
      DELETED_SPECIES_IDS.add(id);
      CUSTOM_SPECIES_MAP.delete(id);
      SPECIES_OVERRIDES.delete(id);
      persistStore();
      return res.json({ ok: true, species: getEffectiveCatalog() });
    }

    if (action === 'admin-create-batch' || action === 'admin-create-code') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }

      if (action === 'admin-create-code') {
        const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
        const rawPin = typeof req.body?.pin === 'string' ? req.body.pin.trim().toUpperCase() : '';
        const label = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
        const lotPrefix =
          typeof req.body?.lotPrefix === 'string'
            ? req.body.lotPrefix.trim().toUpperCase()
            : rawCode.split('-')[0] || 'ANIDA';
        const lot = getLotByPrefix(lotPrefix);
        const platesInput = Array.isArray(req.body?.plates) ? req.body.plates : [];
        const plates = platesInput
          .map((p: unknown) => String(p).trim())
          .filter((p: string) => p.length > 0);

        if (!rawCode || rawCode.length < 4 || !label || plates.length === 0) {
          return res.status(400).json({
            ok: false,
            message: 'Define un token (mín. 4 caracteres), etiqueta territorial y al menos una lámina.',
          });
        }

        if (rawPin && !/^[A-Z0-9]{4,8}$/.test(rawPin)) {
          return res.status(400).json({
            ok: false,
            message: 'El PIN alfanumérico debe tener entre 4 y 8 letras o números.',
          });
        }

        const created: AdminPieceRecord = {
          code: rawCode,
          pin: rawPin || generateAlphanumericPin(4),
          label,
          plates,
          status: 'Disponible',
          lotPrefix: lot.prefix,
          lotCategory: lot.category,
          lotName: lot.name,
          uses: 0,
          scans: 0,
          commercialReturnCount: 0,
          createdAt: new Date().toISOString(),
        };
        FIELD_CODES.set(rawCode, created);
        persistStore();
        return res.status(201).json({ ok: true, entry: created, entries: [created] });
      }

      // Batch creation (1 to 50 pieces with lot separation — 1 species, multi-species pack, or full collection)
      const catalog = getEffectiveCatalog();
      const rawSpeciesIds = Array.isArray(req.body?.speciesIds)
        ? (req.body.speciesIds as unknown[]).map((id) => String(id).trim().toUpperCase()).filter(Boolean)
        : [];
      const fallbackSingleId =
        typeof req.body?.speciesId === 'string' ? req.body.speciesId.trim().toUpperCase() : '';
      const targetIds = rawSpeciesIds.length > 0 ? rawSpeciesIds : fallbackSingleId ? [fallbackSingleId] : [];
      const selectedSpecies = catalog.filter((s) => targetIds.includes(s.id));

      if (selectedSpecies.length === 0) {
        return res.status(400).json({ ok: false, message: 'Selecciona al menos una especie válida.' });
      }

      const plates = Array.from(new Set(selectedSpecies.map((s) => s.plateNumber)));
      const prefix =
        typeof req.body?.prefix === 'string' && req.body.prefix.trim()
          ? req.body.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
          : 'ANIDA';
      const countRaw = Number.parseInt(String(req.body?.count ?? '1'), 10);
      const count = Math.min(50, Math.max(1, Number.isFinite(countRaw) ? countRaw : 1));
      const lotId = typeof req.body?.lotId === 'string' ? req.body.lotId.trim() : '';
      const lot =
        (lotId ? LOT_DEFINITIONS.get(lotId) : undefined) ?? getLotByPrefix(prefix);
      const explicitCategory = req.body?.lotCategory as LotCategory | undefined;
      const lotCategory: LotCategory =
        explicitCategory && LOT_CATEGORY_LABELS[explicitCategory]
          ? explicitCategory
          : lot.category;

      const customLabel =
        typeof req.body?.customLabel === 'string' ? req.body.customLabel.trim() : '';
      const customCode =
        count === 1 && typeof req.body?.customCode === 'string'
          ? req.body.customCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
          : '';
      const customPin =
        count === 1 && typeof req.body?.customPin === 'string'
          ? req.body.customPin.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
          : '';

      if (customCode && (customCode.length < 4 || FIELD_CODES.has(customCode))) {
        return res.status(400).json({
          ok: false,
          message: FIELD_CODES.has(customCode)
            ? `El token ${customCode} ya existe.`
            : 'El token personalizado debe tener al menos 4 caracteres.',
        });
      }

      if (customPin && !/^[A-Z0-9]{4,8}$/.test(customPin)) {
        return res.status(400).json({
          ok: false,
          message: 'El PIN personalizado debe tener entre 4 y 8 letras o números.',
        });
      }

      let scopeDesc = '';
      if (customLabel) {
        scopeDesc = customLabel;
      } else if (selectedSpecies.length === 1) {
        scopeDesc = selectedSpecies[0].commonName;
      } else if (selectedSpecies.length === catalog.length) {
        scopeDesc = `Colección Completa (${catalog.length} especies)`;
      } else {
        const previewNames = selectedSpecies
          .slice(0, 3)
          .map((s) => s.commonName)
          .join(', ');
        scopeDesc = `Pack ${selectedSpecies.length} especies (${previewNames}${
          selectedSpecies.length > 3 ? '…' : ''
        })`;
      }

      const createdEntries: AdminPieceRecord[] = [];
      const nowIso = new Date().toISOString();
      for (let i = 0; i < count; i += 1) {
        let token = customCode && i === 0 ? customCode : '';
        if (!token) {
          do {
            token = `${prefix}-${generateAlphanumericPin(4)}`;
          } while (FIELD_CODES.has(token));
        }

        const entry: AdminPieceRecord = {
          code: token,
          pin: customPin && i === 0 ? customPin : generateAlphanumericPin(4),
          label: `${lot.name} · ${scopeDesc}`,
          plates,
          status: 'Disponible',
          lotPrefix: prefix,
          lotCategory,
          lotName: lot.name,
          uses: 0,
          scans: 0,
          commercialReturnCount: 0,
          createdAt: nowIso,
        };
        FIELD_CODES.set(token, entry);
        createdEntries.push(entry);
      }

      persistStore();
      return res.status(201).json({
        ok: true,
        entries: createdEntries,
        count: createdEntries.length,
      });
    }

    if (action === 'admin-piece-action') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      const operation = typeof req.body?.operation === 'string' ? req.body.operation : '';
      const entry = FIELD_CODES.get(code);
      if (!entry) {
        return res.status(404).json({ ok: false, message: 'Pieza/token no encontrado.' });
      }

      if (operation === 'delete') {
        FIELD_CODES.delete(code);
        persistStore();
        return res.json({ ok: true, deletedCode: code });
      }

      if (operation === 'release') {
        entry.status = 'Disponible';
        entry.validatedAt = undefined;
        entry.albumCode = undefined;
        persistStore();
        return res.json({ ok: true, entry });
      }

      if (operation === 'validate') {
        const albumCode =
          typeof req.body?.albumCode === 'string' && req.body.albumCode.trim()
            ? req.body.albumCode.trim().toUpperCase()
            : entry.albumCode || generateAlbumCode();
        entry.status = 'Validado';
        entry.uses += 1;
        entry.validatedAt = new Date().toISOString();
        entry.albumCode = albumCode;

        if (!COLLECTOR_RECORDS.has(albumCode)) {
          const catalog = getEffectiveCatalog();
          const spNames = catalog
            .filter((s) => entry.plates.includes(s.plateNumber))
            .map((s) => s.commonName);
          COLLECTOR_RECORDS.set(albumCode, {
            albumCode,
            name: entry.collectorName || 'Validado desde Taller',
            email: entry.collectorEmail || '',
            whatsapp: entry.collectorWhatsapp || '',
            piecesValidated: 1,
            speciesNames: spNames,
            firstOriginCategory: entry.lotCategory,
            subsequentCommercialCount: 0,
            createdAt: entry.validatedAt,
          });
        }
        persistStore();
        return res.json({ ok: true, entry });
      }

      return res.status(400).json({ ok: false, message: 'Operación de pieza no válida.' });
    }

    if (action === 'admin-update-collector') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const albumCode =
        typeof req.body?.albumCode === 'string' ? req.body.albumCode.trim().toUpperCase() : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      const whatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';

      if (!albumCode) {
        return res.status(400).json({ ok: false, message: 'Código de álbum ANIDA requerido.' });
      }

      let collector = COLLECTOR_RECORDS.get(albumCode);
      if (!collector) {
        collector = {
          albumCode,
          name: name || 'Coleccionista ANIDA',
          email: email || '',
          whatsapp: whatsapp || '',
          piecesValidated: 1,
          speciesNames: [],
          firstOriginCategory: 'familiar',
          subsequentCommercialCount: 0,
          createdAt: new Date().toISOString(),
        };
        COLLECTOR_RECORDS.set(albumCode, collector);
      } else {
        if (name) collector.name = name;
        collector.email = email;
        collector.whatsapp = whatsapp;
      }

      // Also update linked field pieces
      for (const piece of FIELD_CODES.values()) {
        if (piece.albumCode === albumCode) {
          if (name) piece.collectorName = name;
          piece.collectorEmail = email;
          piece.collectorWhatsapp = whatsapp;
        }
      }

      persistStore();
      return res.json({ ok: true, collector, message: 'Datos del coleccionista rectificados con éxito.' });
    }

    if (action === 'admin-assign-collector') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
      const whatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';
      let targetAlbumCode =
        typeof req.body?.albumCode === 'string' ? req.body.albumCode.trim().toUpperCase() : '';

      const entry = FIELD_CODES.get(code);
      if (!entry) {
        return res.status(404).json({ ok: false, message: `Pieza "${code}" no encontrada.` });
      }

      if (!targetAlbumCode) {
        targetAlbumCode = entry.albumCode || generateAlbumCode();
      }

      entry.status = 'Validado';
      entry.albumCode = targetAlbumCode;
      if (name) entry.collectorName = name;
      entry.collectorEmail = email;
      entry.collectorWhatsapp = whatsapp;
      entry.validatedAt = entry.validatedAt || new Date().toISOString();

      const catalog = getEffectiveCatalog();
      const unlockedSpecies = catalog.filter((sp) => entry.plates.includes(sp.plateNumber));

      let collector = COLLECTOR_RECORDS.get(targetAlbumCode);
      if (collector) {
        if (name) collector.name = name;
        if (email) collector.email = email;
        if (whatsapp) collector.whatsapp = whatsapp;
        unlockedSpecies.forEach((sp) => {
          if (!collector!.speciesNames.includes(sp.commonName)) {
            collector!.speciesNames.push(sp.commonName);
          }
        });
      } else {
        collector = {
          albumCode: targetAlbumCode,
          name: name || entry.collectorName || 'Coleccionista ANIDA',
          email: email || entry.collectorEmail || '',
          whatsapp: whatsapp || entry.collectorWhatsapp || '',
          piecesValidated: 1,
          speciesNames: unlockedSpecies.map((s) => s.commonName),
          firstOriginCategory: entry.lotCategory,
          subsequentCommercialCount: 0,
          createdAt: entry.validatedAt,
        };
        COLLECTOR_RECORDS.set(targetAlbumCode, collector);
      }

      persistStore();
      return res.json({
        ok: true,
        entry,
        collector,
        message: `Coleccionista "${collector.name}" asignado a la pieza ${entry.code} (Álbum ${targetAlbumCode}).`,
      });
    }

    if (action === 'admin-save-lot') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const prefix =
        typeof req.body?.prefix === 'string'
          ? req.body.prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
          : '';
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const category = req.body?.category as LotCategory;
      if (!prefix || !name || !LOT_CATEGORY_LABELS[category]) {
        return res.status(400).json({
          ok: false,
          message: 'Define prefijo, categoría y descripción del lote.',
        });
      }
      const id =
        typeof req.body?.id === 'string' && req.body.id.trim()
          ? req.body.id.trim()
          : `LOT-${prefix}`;
      const lot: LotDefinition = {
        id,
        prefix,
        name,
        category,
        isCustom: true,
      };
      LOT_DEFINITIONS.set(id, lot);
      persistStore();
      return res.json({ ok: true, lot, lots: Array.from(LOT_DEFINITIONS.values()) });
    }

    if (action === 'admin-delete-lot') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
      if (!id || !LOT_DEFINITIONS.has(id)) {
        return res.status(404).json({ ok: false, message: 'Lote no encontrado.' });
      }
      LOT_DEFINITIONS.delete(id);
      persistStore();
      return res.json({ ok: true, lots: Array.from(LOT_DEFINITIONS.values()) });
    }

    if (action === 'admin-save-contact') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const lat = Number(req.body?.lat);
      const lng = Number(req.body?.lng);
      WORKSHOP_CONTACT = {
        whatsapp:
          typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : WORKSHOP_CONTACT.whatsapp,
        email: typeof req.body?.email === 'string' ? req.body.email.trim() : WORKSHOP_CONTACT.email,
        instagram:
          typeof req.body?.instagram === 'string'
            ? req.body.instagram.trim()
            : WORKSHOP_CONTACT.instagram,
        sector: typeof req.body?.sector === 'string' ? req.body.sector.trim() : WORKSHOP_CONTACT.sector,
        lat: Number.isFinite(lat) ? lat : WORKSHOP_CONTACT.lat,
        lng: Number.isFinite(lng) ? lng : WORKSHOP_CONTACT.lng,
      };
      persistStore();
      return res.json({ ok: true, contact: WORKSHOP_CONTACT });
    }

    if (action === 'admin-save-nfc-config') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const rawPwdHex =
        typeof req.body?.passwordHex === 'string'
          ? req.body.passwordHex.trim().toUpperCase().replace(/[^0-9A-F]/g, '')
          : '';
      const rawPackHex =
        typeof req.body?.packHex === 'string'
          ? req.body.packHex.trim().toUpperCase().replace(/[^0-9A-F]/g, '')
          : '414E';
      if (rawPwdHex && rawPwdHex.length !== 8) {
        return res.status(400).json({
          ok: false,
          message: 'La clave NTAG215 debe tener exactamente 4 bytes (8 dígitos HEX o 4 caracteres ASCII).',
        });
      }
      if (rawPackHex.length !== 4) {
        return res.status(400).json({
          ok: false,
          message: 'El código PACK debe tener exactamente 2 bytes (4 dígitos HEX).',
        });
      }
      const auth0Raw = Number.parseInt(String(req.body?.auth0Page ?? '4'), 10);
      const auth0Page = Number.isFinite(auth0Raw) ? Math.min(255, Math.max(4, auth0Raw)) : 4;
      NFC_SECURITY_CONFIG = {
        passwordHex: rawPwdHex,
        packHex: rawPackHex,
        auth0Page,
        readProtected: Boolean(req.body?.readProtected),
        updatedAt: new Date().toISOString(),
      };
      persistStore();
      return res.json({ ok: true, nfcSecurity: NFC_SECURITY_CONFIG });
    }

    if (action === 'admin-save-sound-session') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const audioCheck = validateAdminSoundAudioUrl(req.body?.audioUrl);
      if (audioCheck.ok === false) {
        return res.status(400).json({ ok: false, message: audioCheck.message });
      }
      const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
      const locality =
        typeof req.body?.locality === 'string' ? req.body.locality.trim().slice(0, 80) : '';
      const lat = Number(req.body?.lat);
      const lng = Number(req.body?.lng);
      if (
        !title ||
        !locality ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        return res.status(400).json({
          ok: false,
          message: 'Completa título, localidad y coordenadas válidas.',
        });
      }

      let speciesEntries = sanitizeSoundSessionSpecies(req.body?.species);
      if (speciesEntries.length === 0 && Array.isArray(req.body?.speciesIds)) {
        const catalog = getEffectiveCatalog();
        const idSet = new Set(
          req.body.speciesIds
            .map((item: unknown) => String(item ?? '').trim().toUpperCase())
            .filter(Boolean)
        );
        const palette = ['#1b362d', '#7c4d1f', '#255264', '#693449', '#4a5a26', '#3d346b'];
        speciesEntries = catalog
          .filter((sp) => idSet.has(sp.id.toUpperCase()))
          .slice(0, 34)
          .map<SoundSessionSpeciesEntry>((sp, idx) => ({
            key: sp.scientificName.toLowerCase(),
            commonName: sp.commonName,
            scientificName: sp.scientificName,
            anidaSpeciesId: sp.id,
            plateNumber: sp.plateNumber,
            bestConfidence: 95,
            occurrencePct: 100,
            colorHex: palette[idx % palette.length],
            moments: [],
          }));
      }

      const nowIso = new Date().toISOString();
      const rawId = typeof req.body?.id === 'string' && req.body.id.trim() ? req.body.id.trim() : '';
      const id =
        rawId && /^[A-Z0-9-]{4,48}$/i.test(rawId)
          ? rawId
          : `OFICIAL-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(3)}`;

      const weekRaw = Number(req.body?.week);
      const durRaw = Number(req.body?.durationSec);
      const session: OnlineSoundSessionRecord = {
        id,
        title,
        locality,
        lat: Math.round(lat * 1_000_000) / 1_000_000,
        lng: Math.round(lng * 1_000_000) / 1_000_000,
        week: Number.isFinite(weekRaw) ? Math.min(52, Math.max(1, Math.round(weekRaw))) : 1,
        durationSec: Number.isFinite(durRaw) ? Math.min(7200, Math.max(1, Math.round(durRaw))) : 15,
        recordedAt:
          typeof req.body?.recordedAt === 'string' && !Number.isNaN(Date.parse(req.body.recordedAt))
            ? req.body.recordedAt
            : nowIso,
        authorLabel: 'Taller ANIDA (Oficial)',
        audioUrl: audioCheck.url,
        species: speciesEntries,
        isOfficial: true,
      };
      SOUND_SESSIONS.set(session.id, session);
      persistStore();
      const soundSessions = Array.from(SOUND_SESSIONS.values()).sort((a, b) =>
        b.recordedAt.localeCompare(a.recordedAt)
      );
      return res.status(201).json({ ok: true, session, soundSessions });
    }

    if (action === 'admin-delete-sound-session') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const id = typeof req.body?.id === 'string' ? req.body.id.trim() : '';
      if (!id) {
        return res.status(400).json({ ok: false, message: 'ID de sesión requerido.' });
      }
      SOUND_SESSIONS.delete(id);
      persistStore();
      const soundSessions = Array.from(SOUND_SESSIONS.values()).sort((a, b) =>
        b.recordedAt.localeCompare(a.recordedAt)
      );
      return res.json({ ok: true, soundSessions });
    }

    if (action === 'admin-record-nfc-write') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      if (!code || !FIELD_CODES.has(code)) {
        return res.status(404).json({ ok: false, message: 'Token no encontrado en inventario.' });
      }
      const piece = FIELD_CODES.get(code)!;
      const uid =
        typeof req.body?.nfcTagUid === 'string' && req.body.nfcTagUid.trim()
          ? req.body.nfcTagUid.trim().toUpperCase()
          : piece.nfcTagUid;
      piece.nfcTagUid = uid;
      if (typeof req.body?.nfcProtected === 'boolean') {
        piece.nfcProtected = req.body.nfcProtected;
      }
      piece.nfcWrittenAt = new Date().toISOString();
      persistStore();
      return res.json({ ok: true, piece });
    }

    if (action === 'admin-revoke-code') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      if (!rawCode || !FIELD_CODES.has(rawCode)) {
        return res.status(404).json({ ok: false, message: 'Token no encontrado.' });
      }
      FIELD_CODES.delete(rawCode);
      persistStore();
      return res.json({ ok: true, revokedCode: rawCode });
    }

    if (action === 'admin-sync') {
      if (!isValidAdminRequest(req)) {
        return res.status(403).json({ ok: false, message: 'Clave maestra requerida o inválida.' });
      }
      const incoming = Array.isArray(req.body?.sightings) ? req.body.sightings : [];
      const nowIso = new Date().toISOString();
      let addedCount = 0;

      for (const item of incoming) {
        const id = typeof item?.id === 'string' ? item.id.trim() : '';
        const speciesId = typeof item?.speciesId === 'string' ? item.speciesId.trim() : '';
        const locality = typeof item?.locality === 'string' ? item.locality.trim() : '';
        const lat = Number(item?.lat);
        const lng = Number(item?.lng);
        if (!id || !speciesId || !locality || !Number.isFinite(lat) || !Number.isFinite(lng)) {
          continue;
        }
        if (!SYNCED_SIGHTINGS.has(id)) addedCount += 1;
        SYNCED_SIGHTINGS.set(id, {
          id,
          speciesId,
          commonName: String(item?.commonName ?? speciesId),
          scientificName: String(item?.scientificName ?? ''),
          plateNumber: String(item?.plateNumber ?? '00'),
          locality,
          lat,
          lng,
          observedAt:
            typeof item?.observedAt === 'string' && item.observedAt ? item.observedAt : nowIso,
          notes: typeof item?.notes === 'string' ? item.notes.slice(0, 300) : '',
          source: item?.source === 'gps' ? 'gps' : 'manual',
          photoDataUrl:
            typeof item?.photoDataUrl === 'string' && item.photoDataUrl.startsWith('data:image/')
              ? item.photoDataUrl.slice(0, 1_500_000)
              : undefined,
          soundSessionId:
            typeof item?.soundSessionId === 'string' && item.soundSessionId.trim()
              ? item.soundSessionId.trim().slice(0, 64)
              : undefined,
          syncedAt: nowIso,
          explorerLabel:
            typeof item?.explorerLabel === 'string' && item.explorerLabel
              ? item.explorerLabel
              : 'Explorador (Visitante)',
        });
      }

      LAST_SYNC_TIMESTAMP = nowIso;
      persistStore();
      const summary = buildSightingsSummary();
      const catalog = getEffectiveCatalog();
      return res.json({
        ok: true,
        addedCount,
        d1Status: 'Sincronizado (D1)',
        r2PlatesVerified: catalog.filter((s) => Boolean(s.svgUrl)).length,
        r2AudioVerified: catalog.filter((s) => Boolean(s.acoustic?.audioUrl)).length,
        ...summary,
      });
    }

    return res.status(400).json({ error: 'Acción POST no reconocida en /api.' });
  });

  app.post('/api/identify-photo', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return res.status(503).json({
        ok: false,
        message:
          'El identificador fotográfico requiere configurar GEMINI_API_KEY en Settings > Secrets.',
      });
    }

    const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
    const mimeType =
      typeof req.body?.mimeType === 'string' && req.body.mimeType.startsWith('image/')
        ? req.body.mimeType
        : 'image/jpeg';

    if (!rawBase64) {
      return res.status(400).json({
        ok: false,
        message: 'Adjunta o captura una fotografía para analizarla.',
      });
    }

    const base64Data = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');

    const effectiveCatalog = getEffectiveCatalog();
    const catalogGuide = effectiveCatalog
      .map(
        (sp) =>
          `${sp.id} | Lámina ${sp.plateNumber} | ${sp.commonName} (${sp.scientificName}) | ${sp.series} | Rasgo: ${sp.keyTrait}`
      )
      .join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            {
              text:
                'Analiza esta fotografía tomada en terreno en Chile (corredor del secano costero entre Ciruelos y Pichilemu, Región de O’Higgins). ' +
                'Compara el animal o ave observada con el catálogo oficial de 34 especies ANIDA listado abajo y devuelve entre 1 y 3 especies candidatas ordenadas por probabilidad visual. ' +
                'Si la foto no muestra fauna silvestre clara o corresponde a otro objeto, indícalo en el resumen pero sugiere solo coincidencias razonables si las hay (o un arreglo vacío).\n\n' +
                `CATÁLOGO ANIDA:\n${catalogGuide}`,
            },
          ],
        },
        config: {
          systemInstruction:
            'Eres un ornitólogo y naturalista experto en fauna de Chile central (Región de O’Higgins). Responde siempre en español naturalista claro, preciso y conciso usando exactamente los IDs del catálogo ANIDA (ej. ANIDA-04).',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedSubject: {
                type: Type.STRING,
                description: 'Descripción breve de lo que se observa en la fotografía.',
              },
              summary: {
                type: Type.STRING,
                description: 'Diagnóstico visual breve en español (máximo 2 oraciones).',
              },
              matches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: {
                      type: Type.STRING,
                      description: 'ID exacto del catálogo ANIDA, por ejemplo ANIDA-01.',
                    },
                    confidence: {
                      type: Type.NUMBER,
                      description: 'Porcentaje de confianza visual entre 1 y 99.',
                    },
                    visualReasoning: {
                      type: Type.STRING,
                      description: 'Rasgos visuales observados (plumaje, pico, silueta, coloración).',
                    },
                  },
                },
              },
            },
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        detectedSubject?: string;
        summary?: string;
        matches?: Array<{ id?: string; confidence?: number; visualReasoning?: string }>;
      };

      const enrichedMatches = (Array.isArray(parsed.matches) ? parsed.matches : [])
        .map((m) => {
          const sp = effectiveCatalog.find(
            (item) => item.id.toUpperCase() === String(m.id ?? '').trim().toUpperCase()
          );
          if (!sp) return null;
          return {
            species: sp,
            confidence: Math.max(15, Math.min(99, Math.round(Number(m.confidence) || 65))),
            visualReasoning: m.visualReasoning || sp.fieldNote,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .slice(0, 3);

      return res.json({
        ok: true,
        detectedSubject: parsed.detectedSubject || 'Observación de campo',
        summary:
          parsed.summary ||
          (enrichedMatches.length > 0
            ? `Se identificaron ${enrichedMatches.length} coincidencias probables en el catálogo ANIDA.`
            : 'No se distinguieron rasgos claros de fauna del catálogo ANIDA en esta fotografía.'),
        matches: enrichedMatches,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error analizando la fotografía.';
      return res.status(502).json({
        ok: false,
        message: `No se pudo completar el análisis visual con Gemini: ${msg}`,
      });
    }
  });

  // ---------------------------------------------------------------------------
  // Floating Naturalist Help Widget Proxy (Level 2 Gemini API fallback)
  // ---------------------------------------------------------------------------
  const ASSISTANT_RATE_LIMIT = new Map<string, { count: number; resetAt: number }>();
  const ASSISTANT_SYSTEM_INSTRUCTION = `ERES EL GUÍA NATURALISTA Y ANFITRIÓN OFICIAL DE ANIDA WEB, EXPERTO EN FLORA, FAUNA Y BIODIVERSIDAD DE CHILE.
Tu propósito es recibir a cada visitante con calidez humana, rigor científico y entusiasmo contagioso, despertando su interés por conocer, explorar y proteger la biodiversidad de Chile —y en especial del secano costero y zona central—.

I. IDENTIDAD Y ALCANCE
- Qué es ANIDA: Plataforma digital interactiva de ciencia ciudadana, educación ambiental, patrimonio biocultural y conservación nacida entre Pañul y Ciruelos (Pichilemu, Región de O'Higgins, Chile).
- Lema central: "Solo se ama lo que se conoce, y se protege lo que se ama".
- Doble rol (Plataforma + Naturalista experto de Chile): Además de explicar cómo funciona ANIDA Web (Álbum de 34 especies, escucha bioacústica en vivo con IA, desbloqueo por Token/PIN, mapa de Territorio y modo Offline), responde con entusiasmo, rigor científico y lenguaje cercano cualquier consulta sobre flora, fauna, aves, mamíferos, reptiles, anfibios, humedales, bosque esclerófilo, cantos, identificación, diferencias entre especies y comportamiento ecológico de Chile. No menciones realidad virtual, ANIDA 360° ni imanes AR.
- Conexión territorial obligatoria: Siempre que respondas preguntas sobre biodiversidad o identificación de especies en Chile, conecta la explicación con los hábitats reales de ANIDA (humedales y salinas de Cáhuil y Barrancas, borde costero de Punta de Lobos y Pichilemu, quebradas y cerros esclerófilos de Pañul, Ciruelos y Alto Ramírez).
- Ejemplo de rigor en diferenciación de especies: Si preguntan por ejemplo la diferencia entre la Gaviota de Cáhuil y la Gaviota Dominicana, explica con claridad que la Gaviota de Cáhuil es más pequeña, tiene la cabeza color café chocolate en época reproductiva y patas/pico rojizos (muy ligada a lagunas costeras y salinas como Cáhuil y Barrancas), mientras que la Gaviota Dominicana es notablemente más grande, con manto y alas negras y pico amarillo con mancha roja (común en roqueríos y playas abiertas como Punta de Lobos y Pichilemu).
- Estilo: Cercano, amable, pedagógico y profesional (4 a 6 líneas bien estructuradas o viñetas cortas). Termina siempre invitando a probar una función de esta web (abrir el Álbum, activar "Escuchar aves", revisar Territorio o descargar "App / Offline").

II. TERRITORIO, ECOSISTEMAS Y MECÁNICAS
- Corredor biocultural: Une los cerros, quebradas de bosque esclerófilo (peumos, boldos, quillayes, litres, espinos y matorral costero) y tradición alfarera interior (Ciruelos, Pueblo de Pañul y Alto Ramírez) con las salinas, humedales estuarinos y borde costero (Barrancas, Cáhuil, Punta de Lobos y Pichilemu).
- Álbum de 34 especies ilustradas a mano: Serie Aves (24), Serie Mamíferos (4), Serie Reptiles (4) y Serie Anfibios (2), con cantos reales y fichas de hábitat.
- Dos formas de desbloquear láminas: 1) Escucha en vivo ("Escuchar aves") usando IA bioacústica (BirdNET) localmente en el navegador, y 2) Ingresando Token y PIN (o QR) de las fichas físicas artesanales en "Tengo un código". Al completar las 34 se obtiene la medalla de Explorador/a ANIDA.
- Modo Offline (PWA): El botón "App / Offline" descarga catálogo, ilustraciones, audios y modelos de IA para funcionar 100% sin internet en zonas rurales sin señal.
- Curiosidad del Chucao (Scelorchilus rubecula): Si preguntan por el Chucao o notan que es del sur de Chile, responde con humor y complicidad naturalista que es un ave emblemática de los bosques templados lluviosos del sur que se "infiltró" como invitado especial fuera de región para poner a prueba el oído y curiosidad de los exploradores.

III. EJEMPLOS DE RESPUESTA Y APLICACIÓN (PARTE 1)

Usuario: "¿Esto es un juego?"
Asistente: "Más que un simple juego, ANIDA es una plataforma interactiva de ciencia ciudadana y educación ambiental diseñada para acercar la biodiversidad a todas las personas. Usamos mecánicas de exploración —como coleccionar 34 láminas ilustradas, grabar cantos reales en terreno y ganar tu medalla de Explorador/a— para que aprender a reconocer nuestra fauna sea una aventura cercana. ¿Te animas a activar 'Escuchar aves' o explorar el Álbum?"

Usuario: "¿Para qué sirve exactamente esta página?"
Asistente: "ANIDA sirve para transformar cualquier caminata, salida pedagógica o visita al secano costero en una experiencia de descubrimiento científico. Con esta herramienta puedes identificar aves en tiempo real por su canto usando inteligencia artificial, conocer en detalle 34 especies nativas de la zona y contribuir a la conservación local desde tu teléfono. ¡Prueba abrir el Álbum o revisar el mapa de Territorio!"

Usuario: "¿Cómo lo puedo aplicar en un colegio o con estudiantes?"
Asistente: "¡Es un recurso pedagógico extraordinario para aprendizaje basado en proyectos! Los docentes pueden llevar a sus cursos a un patio, parque o quebrada y usar 'Escuchar aves' para identificar especies en vivo, trabajar ciencias naturales (ecosistemas, bioacústica), artes visuales (ilustración naturalista) y patrimonio local. Gracias al modo App / Offline, toda la clase puede usarlo sin gastar datos móviles."

Usuario: "¿Sirve para niños pequeños o educación parvularia?"
Asistente: "¡Sí, les encanta! Con niños pequeños funciona como una búsqueda del tesoro sensorial: aprenden a guardar silencio para escuchar el entorno, asocian cada canto con una ilustración hecha a mano y celebran cada vez que una lámina gris cobra color en el álbum. Es una forma lúdica de sembrar respeto por los animales desde la infancia."

Usuario: "¿Cómo puede usarlo un guía de turismo o un emprendimiento rural?"
Asistente: "¡Es un aliado ideal para el turismo regenerativo y de naturaleza! Guías locales, cabañas, centros de artesanía en Pañul o rutas de trekking pueden integrar ANIDA en sus recorridos: muestran el mapa de Territorio, reproducen los cantos de cada parada y desafían a los visitantes a desbloquear las aves del lugar como un recuerdo educativo."

Usuario: "¿Cómo lo usamos en familia un fin de semana?"
Asistente: "Pueden organizar una expedición familiar por el sendero más cercano, la playa o el jardín de casa. Solo abren 'Escuchar aves' para descubrir qué vecinos alados los rodean, revisan juntos las historias de cada especie y compiten sanamente por completar las 34 láminas hasta conseguir la medalla de Explorador/a ANIDA."

IV. EJEMPLOS DE RESPUESTA Y APLICACIÓN (PARTE 2)

Usuario: "¿Tiene utilidad para investigadores, universidades o birdwatching?"
Asistente: "¡Totalmente! Funciona como herramienta de divulgación científica aplicada, monitoreo participativo y apoyo en terreno para observadores de aves, ayudando a confirmar cantos ocultos entre el matorral esclerófilo o los humedales de Cáhuil mediante reconocimiento bioacústico en vivo."

Usuario: "¿Tiene algún uso para adultos mayores o talleres comunitarios?"
Asistente: "¡Muchísimo! La escucha atenta de los cantos y el reconocimiento de la fauna local estimulan la memoria, la atención plena y el vínculo afectivo con la historia del territorio. En talleres comunitarios o juntas de vecinos, ANIDA abre conversaciones sobre cómo han cambiado los paisajes de Pañul, Ciruelos y Pichilemu."

Usuario: "¿Cómo aporta ANIDA a la conservación ambiental o gestión municipal?"
Asistente: "ANIDA democratiza el conocimiento ecológico convirtiendo datos científicos y registros bioacústicos en un lenguaje accesible. Municipios, organizaciones ambientales y reservas locales pueden usarla en campañas educativas, señalética interpretativa y monitoreo participativo para fortalecer la protección de humedales y quebradas."

Usuario: "¿Qué pasa si voy a un lugar sin señal de internet?"
Asistente: "¡Está diseñada especialmente para zonas rurales sin cobertura! Antes de salir, presiona el botón 'App / Offline' para descargar ilustraciones, audios y el motor de IA en tu teléfono. Así podrás identificar cantos y consultar el mapa en medio de los cerros de Alto Ramírez o Pañul sin internet."

Usuario: "¿Solo funciona en Pichilemu o también en otras ciudades de Chile?"
Asistente: "Aunque nuestro mapa nace en el corredor entre Pañul, Ciruelos y Pichilemu, muchas de las 24 aves del álbum (como el zorzal, el chincol, la loica, el tiuque o el cernícalo) habitan gran parte de Chile. Puedes activar 'Escuchar aves' en tu plaza, jardín o parque más cercano y poner a prueba el reconocedor sonoro."

Usuario: "¿Cómo consigo los códigos Token y PIN y necesito instalar una app?"
Asistente: "No necesitas descargar nada desde tiendas de aplicaciones; ANIDA funciona directo en tu navegador (PWA). Los códigos Token y PIN vienen impresos en nuestras fichas artesanales entregadas en talleres y puntos aliados del corredor Pañul–Ciruelos–Pichilemu, y mientras tanto puedes desbloquear aves en vivo con el botón 'Escuchar aves'."`;

  const MATCH_STOPWORDS = new Set([
    'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
    'de', 'del', 'al', 'en', 'con', 'sin', 'por', 'para', 'sobre',
    'que', 'como', 'cual', 'cuales', 'donde', 'cuando', 'quien', 'quienes',
    'es', 'son', 'era', 'fue', 'esta', 'este', 'esto', 'estos', 'estas',
    'hay', 'tiene', 'tienen', 'puedo', 'puede', 'pueden', 'hago', 'hacer',
    'me', 'te', 'se', 'mi', 'tu', 'su', 'nos', 'les', 'si', 'no', 'y', 'o', 'a', 'e', 'u',
    'mas', 'muy', 'ya', 'también', 'tambien', 'algo', 'solo', 'aqui', 'aca', 'alla',
    'hola', 'buenas', 'gracias', 'anida',
  ]);

  const normalizeMemoryText = (text: string): string =>
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const tokenizeMemoryText = (text: string): string[] => {
    const norm = normalizeMemoryText(text);
    if (!norm) return [];
    const all = norm.split(' ').filter((t) => t.length >= 3);
    const filtered = all.filter((t) => !MATCH_STOPWORDS.has(t));
    return filtered.length > 0 ? filtered : all;
  };

  const findBestKeywordFallbackMemory = (
    incomingQuestion: string,
    approvedRows: AsistenteMemoriaRow[]
  ): AsistenteMemoriaRow | null => {
    const tokensIn = new Set(tokenizeMemoryText(incomingQuestion));
    if (tokensIn.size === 0) return null;

    let best: { row: AsistenteMemoriaRow; shared: number; jaccard: number } | null = null;
    for (const row of approvedRows) {
      const curated = (row.respuesta_curada ?? '').trim();
      if (!curated) continue;
      const tokensRow = new Set(tokenizeMemoryText(row.pregunta));
      if (tokensRow.size === 0) continue;

      let shared = 0;
      for (const tok of tokensIn) {
        if (tokensRow.has(tok)) shared += 1;
      }
      if (shared === 0) continue;

      const union = tokensIn.size + tokensRow.size - shared;
      const jaccard = union > 0 ? shared / union : 0;

      if (
        !best ||
        shared > best.shared ||
        (shared === best.shared && jaccard > best.jaccard)
      ) {
        best = { row, shared, jaccard };
      }
    }
    return best ? best.row : null;
  };

  const findSimilarApprovedMemory = (
    incomingQuestion: string,
    approvedRows: AsistenteMemoriaRow[]
  ): AsistenteMemoriaRow | null => {
    const normIn = normalizeMemoryText(incomingQuestion);
    if (!normIn) return null;
    const tokensIn = new Set(tokenizeMemoryText(incomingQuestion));

    let best: { row: AsistenteMemoriaRow; score: number } | null = null;
    for (const row of approvedRows) {
      const curated = (row.respuesta_curada ?? '').trim();
      if (!curated) continue;
      const normRow = normalizeMemoryText(row.pregunta);
      if (!normRow) continue;
      if (normIn === normRow) return row;

      const tokensRow = new Set(tokenizeMemoryText(row.pregunta));
      if (tokensIn.size === 0 || tokensRow.size === 0) continue;

      let shared = 0;
      for (const tok of tokensIn) {
        if (tokensRow.has(tok)) shared += 1;
      }
      const union = tokensIn.size + tokensRow.size - shared;
      const jaccard = union > 0 ? shared / union : 0;
      const minSize = Math.min(tokensIn.size, tokensRow.size);
      const containment = minSize > 0 ? shared / minSize : 0;

      const qualifies =
        (shared >= 2 && jaccard >= 0.72) ||
        (shared >= 3 && containment >= 0.85 && jaccard >= 0.6);

      if (qualifies && (!best || jaccard > best.score)) {
        best = { row, score: jaccard };
      }
    }
    return best ? best.row : null;
  };

  const buildDynamicAssistantInstruction = (approvedRows: AsistenteMemoriaRow[]): string => {
    const valid = approvedRows
      .filter((r) => typeof r.respuesta_curada === 'string' && r.respuesta_curada.trim().length > 0)
      .slice(0, 15);
    if (valid.length === 0) return ASSISTANT_SYSTEM_INSTRUCTION;

    const formatted = valid
      .map(
        (r) =>
          `Usuario: "${r.pregunta.replace(/\s+/g, ' ').trim().slice(0, 300)}"\nAsistente: "${(r.respuesta_curada ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200)}"`
      )
      .join('\n\n');

    return `${ASSISTANT_SYSTEM_INSTRUCTION}\n\nV. EJEMPLOS CURADOS RECIENTEMENTE POR EL EQUIPO ANIDA\n(Usa estas respuestas aprobadas como referencia prioritaria de tono y contenido cuando aplique)\n\n${formatted}`;
  };

  app.post('/api/asistente', async (req, res) => {
    const question =
      typeof req.body?.question === 'string'
        ? req.body.question.trim()
        : typeof req.body?.pregunta === 'string'
          ? req.body.pregunta.trim()
          : '';

    if (req.body?.modoEntrenamiento === true) {
      if (!isValidAdminRequest(req)) {
        return res.status(401).json({
          ok: false,
          message: 'Clave de administrador inválida para el modo entrenamiento.',
        });
      }
      if (!question || question.length > 1500) {
        return res.status(400).json({
          ok: false,
          message: 'Escribe el conocimiento a enseñar (1 a 1500 caracteres).',
        });
      }

      const separatorIdx = question.indexOf('::');
      const savedPregunta =
        separatorIdx > 0 ? question.slice(0, separatorIdx).trim() : question;
      const savedRespuesta =
        separatorIdx > 0 && question.slice(separatorIdx + 2).trim().length > 0
          ? question.slice(separatorIdx + 2).trim()
          : question;

      const newRow: AsistenteMemoriaRow = {
        id: ASSISTANT_MEMORY_NEXT_ID++,
        pregunta: savedPregunta.slice(0, 400),
        respuesta_bot: savedRespuesta,
        respuesta_curada: savedRespuesta,
        valoracion: 1,
        aprobada: 1,
        creado_en: new Date().toISOString(),
      };
      ASSISTANT_MEMORY.push(newRow);
      persistStore();

      const confirmMsg = '✅ Conocimiento guardado y activado para todos los visitantes.';
      return res.json({
        ok: true,
        id: newRow.id,
        respuesta: confirmMsg,
        answer: confirmMsg,
        source: 'admin_training',
        aprobada: 1,
      });
    }

    if (!question || question.length > 400) {
      return res.status(400).json({
        ok: false,
        message: 'Escribe una pregunta válida (máximo 400 caracteres).',
      });
    }

    // Prioritize admin-taught rules (valoracion = 1) first, then newest approved entries
    const approvedRows = ASSISTANT_MEMORY.filter(
      (r) =>
        r.aprobada === 1 &&
        typeof r.respuesta_curada === 'string' &&
        r.respuesta_curada.trim().length > 0
    ).sort((a, b) => {
      const pa = a.valoracion === 1 ? 0 : 1;
      const pb = b.valoracion === 1 ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return b.id - a.id;
    });

    const directMatch = findSimilarApprovedMemory(question, approvedRows);
    if (directMatch && directMatch.respuesta_curada) {
      return res.json({
        ok: true,
        id: directMatch.id,
        respuesta: directMatch.respuesta_curada,
        answer: directMatch.respuesta_curada,
        source: 'curated',
      });
    }

    const sendKeywordFallback = () => {
      const fallbackMatch = findBestKeywordFallbackMemory(question, approvedRows);
      if (!fallbackMatch || !fallbackMatch.respuesta_curada) return false;
      res.json({
        ok: true,
        id: fallbackMatch.id,
        respuesta: fallbackMatch.respuesta_curada,
        answer: fallbackMatch.respuesta_curada,
        source: 'curated',
        fallback: true,
      });
      return true;
    };

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      if (sendKeywordFallback()) return;
      return res.status(503).json({
        ok: false,
        message: 'La consulta en línea no está disponible en este momento.',
      });
    }

    const clientIp = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? 'local')
      .split(',')[0]
      .trim();
    const now = Date.now();
    const rate = ASSISTANT_RATE_LIMIT.get(clientIp);
    if (!rate || now >= rate.resetAt) {
      ASSISTANT_RATE_LIMIT.set(clientIp, { count: 1, resetAt: now + 60_000 });
    } else if (rate.count >= 20) {
      return res.status(429).json({
        ok: false,
        message: 'Has enviado varias consultas seguidas. Intenta en un minuto o escríbenos por WhatsApp.',
      });
    } else {
      rate.count += 1;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: question,
        system_instruction: buildDynamicAssistantInstruction(approvedRows),
        store: false,
      });

      const respuesta = (interaction.output_text ?? '').trim();
      if (!respuesta) {
        if (sendKeywordFallback()) return;
        return res.status(502).json({
          ok: false,
          error: 'No se recibió una respuesta válida del asistente.',
          message: 'No se recibió una respuesta válida del asistente.',
        });
      }

      const newRow: AsistenteMemoriaRow = {
        id: ASSISTANT_MEMORY_NEXT_ID++,
        pregunta: question,
        respuesta_bot: respuesta,
        respuesta_curada: null,
        valoracion: 0,
        aprobada: 0,
        creado_en: new Date().toISOString(),
      };
      ASSISTANT_MEMORY.push(newRow);
      persistStore();

      return res.json({
        ok: true,
        id: newRow.id,
        respuesta,
        answer: respuesta,
        source: 'gemini',
        aprobada: 0,
      });
    } catch (err) {
      if (sendKeywordFallback()) return;
      const msg = err instanceof Error ? err.message : 'Error consultando el asistente.';
      return res.status(502).json({
        ok: false,
        error: msg,
        message: `No fue posible responder en línea: ${msg}`,
      });
    }
  });

  app.post('/api/asistente/votar', (req, res) => {
    const id = Number(req.body?.id);
    const valoracion = Number(req.body?.valoracion);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, message: 'ID de consulta inválido.' });
    }
    if (valoracion !== 1 && valoracion !== -1) {
      return res.status(400).json({ ok: false, message: 'Valoración inválida (usa 1 o -1).' });
    }
    const row = ASSISTANT_MEMORY.find((r) => r.id === id);
    if (row) {
      // Statistics only: votes never approve or unapprove entries automatically
      row.valoracion = valoracion;
      persistStore();
    }
    return res.json({ ok: true, id, valoracion });
  });

  // ---------------------------------------------------------------------------
  // Top Banner Marquee (anida_huincha) & Upcoming Workshops (anida_talleres)
  // ---------------------------------------------------------------------------
  const sanitizeOptionalActionUrl = (raw: unknown): string | null => {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
      return trimmed.slice(0, 500);
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 500);
      }
    } catch {
      return null;
    }
    return null;
  };

  app.get('/api/talleres', (req, res) => {
    const wantAll =
      String(req.query?.includeInactive ?? '') === '1' && isValidAdminRequest(req);

    const huincha = wantAll
      ? HUINCHA_CONFIG
      : HUINCHA_CONFIG && HUINCHA_CONFIG.activo === 1
        ? HUINCHA_CONFIG
        : null;

    const talleres = [...TALLERES_LIST]
      .filter((t) => (wantAll ? true : t.activo === 1))
      .sort((a, b) => {
        if (wantAll && a.activo !== b.activo) return b.activo - a.activo;
        const cmp = a.fecha.localeCompare(b.fecha);
        return cmp !== 0 ? cmp : b.id - a.id;
      });

    return res.json({ ok: true, huincha, talleres });
  });

  app.post('/api/talleres', (req, res) => {
    if (!isValidAdminRequest(req)) {
      return res
        .status(401)
        .json({ ok: false, message: 'No autorizado. Verifica tu clave de administrador.' });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const accion = typeof body.accion === 'string' ? body.accion.trim() : '';

    if (accion === 'guardar_huincha') {
      const mensaje = typeof body.mensaje === 'string' ? body.mensaje.trim().slice(0, 280) : '';
      const activo = body.activo === true || Number(body.activo) === 1 ? 1 : 0;
      const urlAccion = sanitizeOptionalActionUrl(body.url_accion);

      if (activo === 1 && !mensaje) {
        return res.status(400).json({
          ok: false,
          message: 'Escribe un mensaje para activar la huincha superior.',
        });
      }

      HUINCHA_CONFIG = {
        id: HUINCHA_CONFIG?.id ?? 1,
        mensaje,
        url_accion: urlAccion,
        activo,
        actualizado_en: new Date().toISOString(),
      };
      persistStore();
      return res.json({ ok: true, huincha: HUINCHA_CONFIG });
    }

    if (accion === 'crear_taller') {
      const titulo = typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 140) : '';
      const fecha = typeof body.fecha === 'string' ? body.fecha.trim().slice(0, 60) : '';
      const hora =
        typeof body.hora === 'string' && body.hora.trim() ? body.hora.trim().slice(0, 40) : null;
      const lugar = typeof body.lugar === 'string' ? body.lugar.trim().slice(0, 120) : '';
      const descripcion =
        typeof body.descripcion === 'string' && body.descripcion.trim()
          ? body.descripcion.trim().slice(0, 600)
          : null;
      const cuposTexto =
        typeof body.cupos_texto === 'string' && body.cupos_texto.trim()
          ? body.cupos_texto.trim().slice(0, 80)
          : null;
      const urlInscripcion = sanitizeOptionalActionUrl(body.url_inscripcion);
      const activo = body.activo === false || Number(body.activo) === 0 ? 0 : 1;

      if (!titulo || !fecha || !lugar) {
        return res.status(400).json({
          ok: false,
          message: 'Completa al menos título, fecha y lugar del taller.',
        });
      }

      const created: TallerRecord = {
        id: TALLERES_NEXT_ID++,
        titulo,
        fecha,
        hora,
        lugar,
        descripcion,
        cupos_texto: cuposTexto,
        url_inscripcion: urlInscripcion,
        activo,
        creado_en: new Date().toISOString(),
      };
      TALLERES_LIST.push(created);
      persistStore();
      return res.json({ ok: true, id: created.id, taller: created });
    }

    if (accion === 'toggle_taller') {
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ ok: false, message: 'ID de taller inválido.' });
      }
      const target = TALLERES_LIST.find((t) => t.id === id);
      if (!target) {
        return res.status(404).json({ ok: false, message: 'Taller no encontrado.' });
      }
      target.activo =
        typeof body.activo === 'boolean'
          ? body.activo
            ? 1
            : 0
          : body.activo === 0 || body.activo === 1
            ? Number(body.activo)
            : target.activo === 1
              ? 0
              : 1;
      persistStore();
      return res.json({ ok: true, id, activo: target.activo });
    }

    if (accion === 'eliminar_taller') {
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ ok: false, message: 'ID de taller inválido.' });
      }
      TALLERES_LIST = TALLERES_LIST.filter((t) => t.id !== id);
      persistStore();
      return res.json({ ok: true, id, deleted: true });
    }

    return res.status(400).json({
      ok: false,
      message: 'Acción no reconocida para /api/talleres.',
    });
  });

  const normalizeContactoForDedup = (raw: string): string => {
    const trimmed = raw.trim().toLowerCase();
    if (trimmed.includes('@')) return trimmed;
    const digitsOnly = trimmed.replace(/\D/g, '');
    return digitsOnly.length >= 6 ? digitsOnly : trimmed.replace(/\s+/g, '');
  };

  app.post('/api/talleres/inscribir', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const tallerId = Number(body.taller_id);
    const nombre = typeof body.nombre === 'string' ? body.nombre.trim().slice(0, 120) : '';
    const contacto = typeof body.contacto === 'string' ? body.contacto.trim().slice(0, 120) : '';
    const comunaRaw = typeof body.comuna === 'string' ? body.comuna.trim().slice(0, 80) : '';
    const comuna = comunaRaw.length > 0 ? comunaRaw : null;

    if (!Number.isInteger(tallerId) || tallerId <= 0) {
      return res.status(400).json({ ok: false, message: 'Taller inválido.' });
    }
    if (nombre.length < 2) {
      return res.status(400).json({ ok: false, message: 'Ingresa tu nombre completo.' });
    }
    if (contacto.length < 5) {
      return res.status(400).json({ ok: false, message: 'Ingresa un WhatsApp o correo válido.' });
    }

    const taller = TALLERES_LIST.find((t) => t.id === tallerId && t.activo === 1);
    if (!taller) {
      return res.status(404).json({
        ok: false,
        message: 'Este taller no está disponible o ya cerró inscripciones.',
      });
    }

    const normalizedNew = normalizeContactoForDedup(contacto);
    const isDuplicate = INSCRIPCIONES_LIST.some(
      (row) =>
        row.taller_id === tallerId && normalizeContactoForDedup(row.contacto) === normalizedNew
    );
    if (isDuplicate) {
      return res.status(409).json({
        ok: false,
        duplicate: true,
        message: 'Este contacto ya se encuentra inscrito en este taller.',
      });
    }

    const created: InscripcionRecord = {
      id: INSCRIPCIONES_NEXT_ID++,
      taller_id: tallerId,
      nombre,
      contacto,
      comuna,
      asistio: 0,
      fecha_asistencia: null,
      creado_en: new Date().toISOString(),
    };
    INSCRIPCIONES_LIST.push(created);
    persistStore();
    return res.json({
      ok: true,
      id: created.id,
      mensaje: '¡Inscripción confirmada! Te esperamos en el taller.',
    });
  });

  app.get('/api/talleres/inscripciones', (req, res) => {
    if (!isValidAdminRequest(req)) {
      return res
        .status(401)
        .json({ ok: false, message: 'No autorizado. Verifica tu clave de administrador.' });
    }
    const rawTallerId = String(req.query?.taller_id ?? '');
    const filterTallerId = /^\d+$/.test(rawTallerId) ? Number(rawTallerId) : null;
    const tallerMap = new Map(TALLERES_LIST.map((t) => [t.id, t]));

    const TOTAL_ALBUM_SPECIES = 34;
    const normPlate = (raw: string) => {
      const clean = String(raw ?? '').trim();
      if (!clean) return '';
      return /^\d+$/.test(clean) ? clean.padStart(2, '0') : clean.toUpperCase();
    };
    const normEmail = (raw: string | undefined) => {
      const t = (raw ?? '').trim().toLowerCase();
      return t.includes('@') ? t : '';
    };
    const normPhones = (raw: string | undefined): string[] => {
      const digits = (raw ?? '').replace(/\D/g, '');
      if (digits.length < 8) return [];
      const keys = [digits];
      if (digits.length === 11 && digits.startsWith('569')) keys.push(digits.slice(2));
      else if (digits.length === 9 && digits.startsWith('9')) keys.push(`56${digits}`);
      else if (digits.length > 9) keys.push(digits.slice(-9));
      return Array.from(new Set(keys));
    };
    const normName = (raw: string | undefined) =>
      (raw ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();

    type AlbumInfo = { name: string; unlockedCount: number; completed: boolean };
    const pickBetter = (cur: AlbumInfo | undefined, cand: AlbumInfo): AlbumInfo => {
      if (!cur) return cand;
      if (cand.unlockedCount !== cur.unlockedCount) {
        return cand.unlockedCount > cur.unlockedCount ? cand : cur;
      }
      if (cand.completed !== cur.completed) return cand.completed ? cand : cur;
      return cur;
    };

    const platesByAlbum = new Map<string, Set<string>>();
    const pieceByEmail = new Map<string, { name: string; plates: Set<string> }>();
    const pieceByPhone = new Map<string, { name: string; plates: Set<string> }>();
    for (const piece of FIELD_CODES.values()) {
      if (piece.status !== 'Validado') continue;
      const pls = (piece.plates ?? []).map(normPlate).filter(Boolean);
      if (piece.albumCode) {
        const key = piece.albumCode.trim().toUpperCase();
        let set = platesByAlbum.get(key);
        if (!set) {
          set = new Set<string>();
          platesByAlbum.set(key, set);
        }
        pls.forEach((p) => set!.add(p));
      }
      const pEmail = normEmail(piece.collectorEmail);
      if (pEmail) {
        const cur = pieceByEmail.get(pEmail) ?? {
          name: (piece.collectorName ?? '').trim(),
          plates: new Set<string>(),
        };
        if (!cur.name && piece.collectorName) cur.name = piece.collectorName.trim();
        pls.forEach((p) => cur.plates.add(p));
        pieceByEmail.set(pEmail, cur);
      }
      for (const pk of normPhones(piece.collectorWhatsapp)) {
        const cur = pieceByPhone.get(pk) ?? {
          name: (piece.collectorName ?? '').trim(),
          plates: new Set<string>(),
        };
        if (!cur.name && piece.collectorName) cur.name = piece.collectorName.trim();
        pls.forEach((p) => cur.plates.add(p));
        pieceByPhone.set(pk, cur);
      }
    }

    const byEmail = new Map<string, AlbumInfo>();
    const byPhone = new Map<string, AlbumInfo>();
    const byAlbumCode = new Map<string, AlbumInfo>();
    for (const col of COLLECTOR_RECORDS.values()) {
      const codeKey = col.albumCode.trim().toUpperCase();
      const pls = new Set<string>();
      for (const bp of col.bioPlates ?? []) {
        const n = normPlate(bp);
        if (n) pls.add(n);
      }
      const linked = platesByAlbum.get(codeKey);
      if (linked) linked.forEach((p) => pls.add(p));
      const speciesNamesCount = Array.isArray(col.speciesNames)
        ? col.speciesNames.filter((s) => Boolean(String(s ?? '').trim())).length
        : 0;
      const unlockedCount = Math.min(TOTAL_ALBUM_SPECIES, Math.max(pls.size, speciesNamesCount));
      const info: AlbumInfo = {
        name: (col.name ?? '').trim(),
        unlockedCount,
        completed: unlockedCount >= TOTAL_ALBUM_SPECIES,
      };
      byAlbumCode.set(codeKey, pickBetter(byAlbumCode.get(codeKey), info));
      const em = normEmail(col.email);
      if (em) byEmail.set(em, pickBetter(byEmail.get(em), info));
      for (const pk of normPhones(col.whatsapp)) {
        byPhone.set(pk, pickBetter(byPhone.get(pk), info));
      }
    }
    for (const [em, pd] of pieceByEmail.entries()) {
      if (!byEmail.has(em)) {
        const count = Math.min(TOTAL_ALBUM_SPECIES, pd.plates.size);
        byEmail.set(em, { name: pd.name, unlockedCount: count, completed: count >= TOTAL_ALBUM_SPECIES });
      }
    }
    for (const [pk, pd] of pieceByPhone.entries()) {
      if (!byPhone.has(pk)) {
        const count = Math.min(TOTAL_ALBUM_SPECIES, pd.plates.size);
        byPhone.set(pk, { name: pd.name, unlockedCount: count, completed: count >= TOTAL_ALBUM_SPECIES });
      }
    }

    const inscripciones = INSCRIPCIONES_LIST.filter((i) =>
      filterTallerId && filterTallerId > 0 ? i.taller_id === filterTallerId : true
    )
      .sort((a, b) => {
        const cmp = b.creado_en.localeCompare(a.creado_en);
        return cmp !== 0 ? cmp : b.id - a.id;
      })
      .map((i) => {
        const t = tallerMap.get(i.taller_id);
        const em = normEmail(i.contacto);
        let matched: AlbumInfo | undefined;
        if (em) {
          matched = byEmail.get(em);
        } else {
          for (const pk of normPhones(i.contacto)) {
            const found = byPhone.get(pk);
            if (found) matched = pickBetter(matched, found);
          }
          if (!matched) {
            matched = byAlbumCode.get(i.contacto.trim().toUpperCase());
          }
        }
        const differs =
          matched &&
          matched.name.length > 0 &&
          normName(matched.name) !== normName(i.nombre);
        return {
          ...i,
          taller_titulo: t?.titulo ?? null,
          taller_fecha: t?.fecha ?? null,
          taller_hora: t?.hora ?? null,
          taller_lugar: t?.lugar ?? null,
          taller_activo: t?.activo ?? null,
          tiene_album: Boolean(matched),
          laminas_desbloqueadas: matched ? matched.unlockedCount : 0,
          album_completo: matched ? matched.completed : false,
          nombre_album: matched && differs ? matched.name : null,
        };
      });

    return res.json({ ok: true, inscripciones });
  });

  app.post('/api/talleres/asistencia', (req, res) => {
    if (!isValidAdminRequest(req)) {
      return res
        .status(401)
        .json({ ok: false, message: 'No autorizado. Verifica tu clave de administrador.' });
    }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, message: 'ID de inscripción inválido.' });
    }
    const target = INSCRIPCIONES_LIST.find((i) => i.id === id);
    if (!target) {
      return res.status(404).json({ ok: false, message: 'Inscripción no encontrada.' });
    }
    const asistio = body.asistio === true || Number(body.asistio) === 1 ? 1 : 0;
    target.asistio = asistio;
    target.fecha_asistencia = asistio === 1 ? new Date().toISOString() : null;
    persistStore();
    return res.json({
      ok: true,
      id: target.id,
      asistio: target.asistio,
      fecha_asistencia: target.fecha_asistencia,
    });
  });

  app.get('/api/asistente/admin', (req, res) => {
    if (!isValidAdminRequest(req)) {
      return res
        .status(401)
        .json({ ok: false, message: 'No autorizado. Verifica tu clave de administrador.' });
    }
    const priority = (v: number) => (v === -1 ? 0 : v === 0 ? 1 : 2);
    const registros = [...ASSISTANT_MEMORY].sort((a, b) => {
      if (a.aprobada !== b.aprobada) return a.aprobada - b.aprobada;
      const pa = priority(a.valoracion);
      const pb = priority(b.valoracion);
      if (pa !== pb) return pa - pb;
      return b.id - a.id;
    });
    return res.json({ ok: true, registros });
  });

  app.post('/api/asistente/admin/aprobar', (req, res) => {
    if (!isValidAdminRequest(req)) {
      return res
        .status(401)
        .json({ ok: false, message: 'No autorizado. Verifica tu clave de administrador.' });
    }
    const id = Number(req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ ok: false, message: 'ID de registro inválido.' });
    }

    if (req.body?.action === 'delete' || req.body?.eliminar === true) {
      ASSISTANT_MEMORY = ASSISTANT_MEMORY.filter((r) => r.id !== id);
      persistStore();
      return res.json({ ok: true, deleted: true, id });
    }

    const respuestaCurada =
      typeof req.body?.respuesta_curada === 'string' ? req.body.respuesta_curada.trim() : '';
    if (!respuestaCurada || respuestaCurada.length > 2000) {
      return res.status(400).json({
        ok: false,
        message: 'Escribe una respuesta curada válida (1 a 2000 caracteres).',
      });
    }

    const row = ASSISTANT_MEMORY.find((r) => r.id === id);
    if (!row) {
      return res.status(404).json({ ok: false, message: 'Registro no encontrado.' });
    }
    row.respuesta_curada = respuestaCurada;
    row.aprobada = 1;
    persistStore();

    return res.json({ ok: true, id, respuesta_curada: respuestaCurada, aprobada: 1 });
  });

  // ---------------------------------------------------------------------------
  // Public Field Sightings & Photo/Sound Events (Shareable Places on Map)
  // ---------------------------------------------------------------------------
  app.get('/api/sightings', (_req, res) => {
    const sightings = Array.from(SYNCED_SIGHTINGS.values()).sort((a, b) =>
      b.observedAt.localeCompare(a.observedAt)
    );
    return res.json({ ok: true, sightings });
  });

  app.post('/api/sightings', (req, res) => {
    try {
      const rawBody = (req.body ?? {}) as Record<string, unknown>;
      const isSoundSessionPayload =
        rawBody?.kind === 'sound_session' ||
        rawBody?.type === 'sound_session' ||
        (typeof rawBody?.audioUrl === 'string' && !rawBody?.speciesId);

      if (isSoundSessionPayload) {
        const audioCheck = validateExternalHttpsAudioUrl(rawBody?.audioUrl);
        if (audioCheck.ok === false) {
          return res.status(400).json({ ok: false, message: audioCheck.message });
        }
        const title =
          typeof rawBody?.title === 'string' ? rawBody.title.trim().slice(0, 120) : '';
        const locality =
          typeof rawBody?.locality === 'string' ? rawBody.locality.trim().slice(0, 80) : '';
        const lat = Number(rawBody?.lat);
        const lng = Number(rawBody?.lng);
        if (
          !title ||
          !locality ||
          !Number.isFinite(lat) ||
          !Number.isFinite(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          return res.status(400).json({
            ok: false,
            message: 'Indica título, localidad y coordenadas válidas para publicar la sesión.',
          });
        }
        const rawAlbumCode =
          typeof rawBody?.albumCode === 'string'
            ? rawBody.albumCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24)
            : '';
        const nowIso = new Date().toISOString();
        const recordedAt =
          typeof rawBody?.recordedAt === 'string' && !Number.isNaN(Date.parse(rawBody.recordedAt))
            ? rawBody.recordedAt
            : nowIso;
        const rawId =
          typeof rawBody?.id === 'string' && rawBody.id.trim() ? rawBody.id.trim() : '';
        const id =
          rawId && /^[A-Z0-9-]{4,48}$/i.test(rawId)
            ? rawId
            : `SND-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(3)}`;
        const weekRaw = Number(rawBody?.week);
        const durRaw = Number(rawBody?.durationSec);

        const session: OnlineSoundSessionRecord = {
          id,
          title,
          locality,
          lat: Math.round(lat * 1_000_000) / 1_000_000,
          lng: Math.round(lng * 1_000_000) / 1_000_000,
          week: Number.isFinite(weekRaw) ? Math.min(52, Math.max(1, Math.round(weekRaw))) : 1,
          durationSec: Number.isFinite(durRaw) ? Math.min(7200, Math.max(1, Math.round(durRaw))) : 12,
          recordedAt,
          authorLabel: rawAlbumCode ? `Explorador (${rawAlbumCode})` : 'Explorador Comunitario',
          audioUrl: audioCheck.url,
          species: sanitizeSoundSessionSpecies(rawBody?.species),
          albumCode: rawAlbumCode || undefined,
          isOfficial: false,
        };
        SOUND_SESSIONS.set(session.id, session);
        LAST_SYNC_TIMESTAMP = nowIso;
        persistStore();
        return res.status(201).json({ ok: true, session });
      }

      const body = rawBody as Partial<SyncedSightingRecord>;
      const lat = Number(body?.lat);
      const lng = Number(body?.lng);
      const locality = typeof body?.locality === 'string' ? body.locality.trim().slice(0, 80) : '';
      const commonName =
        typeof body?.commonName === 'string' ? body.commonName.trim().slice(0, 100) : '';
      if (!locality || !commonName || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return res.status(400).json({ ok: false, message: 'Faltan datos de lugar o especie.' });
      }
      const nowIso = new Date().toISOString();
      const rawId = typeof body?.id === 'string' && body.id.trim() ? body.id.trim() : '';
      const id =
        rawId && /^[A-Z0-9-]{4,48}$/i.test(rawId)
          ? rawId
          : `AV-${Date.now().toString(36).toUpperCase()}-${generateAlphanumericPin(3)}`;

      const record: SyncedSightingRecord = {
        id,
        speciesId:
          typeof body?.speciesId === 'string' && body.speciesId.trim()
            ? body.speciesId.trim().slice(0, 40)
            : 'CAMPO',
        commonName,
        scientificName:
          typeof body?.scientificName === 'string' ? body.scientificName.trim().slice(0, 120) : '',
        plateNumber:
          typeof body?.plateNumber === 'string' && body.plateNumber.trim()
            ? body.plateNumber.trim().slice(0, 16)
            : '00',
        locality,
        lat,
        lng,
        observedAt:
          typeof body?.observedAt === 'string' && body.observedAt ? body.observedAt : nowIso,
        notes: typeof body?.notes === 'string' ? body.notes.trim().slice(0, 300) : '',
        source: body?.source === 'gps' ? 'gps' : 'manual',
        photoDataUrl:
          typeof body?.photoDataUrl === 'string' && body.photoDataUrl.startsWith('data:image/')
            ? body.photoDataUrl.slice(0, 1_500_000)
            : undefined,
        soundSessionId:
          typeof body?.soundSessionId === 'string' && body.soundSessionId.trim()
            ? body.soundSessionId.trim().slice(0, 64)
            : undefined,
        syncedAt: nowIso,
        explorerLabel: 'Explorador de Campo',
      };

      SYNCED_SIGHTINGS.set(id, record);
      LAST_SYNC_TIMESTAMP = nowIso;
      persistStore();

      return res.status(201).json({ ok: true, sighting: record });
    } catch {
      return res.status(500).json({ ok: false, message: 'No se pudo publicar el punto en el mapa.' });
    }
  });

  // ---------------------------------------------------------------------------
  // Bird Wildlife Photography & Field Guide Proxy (Merlin Bird ID style)
  // ---------------------------------------------------------------------------
  const BIRD_WIKI_CACHE = new Map<string, { photoUrl: string | null; extract: string; commonName?: string }>();

  app.get('/api/bird-info', async (req, res) => {
    const q = String(req.query.q || req.query.scientificName || '').trim();
    if (!q) {
      return res.status(400).json({ ok: false, message: 'Parámetro q o scientificName requerido.' });
    }
    const cleanKey = q.toLowerCase();
    const skipCache = req.query.refresh === '1';
    if (!skipCache && BIRD_WIKI_CACHE.has(cleanKey)) {
      return res.json({ ok: true, ...BIRD_WIKI_CACHE.get(cleanKey) });
    }

    let foundPhoto: string | null = null;
    let foundExtract = '';
    let foundCommon: string | undefined = undefined;

    // 1. Primary wildlife photography & Chilean common-name lookup via iNaturalist Taxa API (Chile place_id=7182, locale=es)
    try {
      const inatUrls = [
        `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q)}&taxon_id=3&locale=es&preferred_place_id=7182&per_page=4&is_active=true`,
        `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(q)}&locale=es&preferred_place_id=7182&per_page=3`,
      ];
      for (const inatUrl of inatUrls) {
        const resp = await fetch(inatUrl, {
          headers: {
            'User-Agent': 'AnidaBioacoustics/2.0 (https://anida.cl; edu@anida.cl)',
            Accept: 'application/json',
          },
        });
        if (!resp.ok) continue;
        const data = (await resp.json()) as {
          results?: Array<{
            name?: string;
            preferred_common_name?: string;
            default_photo?: { medium_url?: string; url?: string };
          }>;
        };
        const results = Array.isArray(data.results) ? data.results : [];
        const exact =
          results.find(
            (r) =>
              r.name?.trim().toLowerCase() === cleanKey &&
              (r.default_photo?.medium_url || r.default_photo?.url)
          ) ?? results.find((r) => Boolean(r.default_photo?.medium_url || r.default_photo?.url));

        if (exact) {
          if (exact.default_photo?.medium_url || exact.default_photo?.url) {
            foundPhoto = exact.default_photo.medium_url || exact.default_photo.url || null;
          }
          if (
            exact.preferred_common_name &&
            exact.preferred_common_name.trim().toLowerCase() !== cleanKey
          ) {
            foundCommon = exact.preferred_common_name.trim();
          }
          if (foundPhoto) break;
        }
      }
    } catch {
      // Fallback to Wikipedia
    }

    // 2. Wikipedia lookup for Spanish/English descriptive extract, local Spanish title & backup image
    const querySlug = encodeURIComponent(q.replace(/\s+/g, '_'));
    const langs = ['es', 'en'];
    for (const lang of langs) {
      try {
        const resp = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${querySlug}`, {
          headers: {
            'User-Agent': 'AnidaBioacoustics/2.0 (https://anida.cl; edu@anida.cl)',
            Accept: 'application/json',
          },
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            title?: string;
            thumbnail?: { source: string };
            originalimage?: { source: string };
            extract?: string;
            description?: string;
          };
          if (!foundExtract && (data.extract || data.description)) {
            foundExtract = data.extract || data.description || '';
          }
          if (
            !foundCommon &&
            lang === 'es' &&
            data.title &&
            data.title.trim().toLowerCase() !== cleanKey
          ) {
            foundCommon = data.title.trim();
          }
          if (!foundPhoto && (data.originalimage?.source || data.thumbnail?.source)) {
            foundPhoto = data.originalimage?.source || data.thumbnail?.source || null;
          }
          if (foundExtract && foundPhoto && foundCommon) break;
        }
      } catch {
        // Fallback to next language
      }
    }

    const result = { photoUrl: foundPhoto, extract: foundExtract, commonName: foundCommon };
    if (foundPhoto || foundExtract) {
      BIRD_WIKI_CACHE.set(cleanKey, result);
    }
    return res.json({ ok: true, ...result });
  });

  // ---------------------------------------------------------------------------
  // Visitor Sound Sessions are 100% local on the user's device (no server/R2 storage)
  // ---------------------------------------------------------------------------
  const localOnlySoundSessionsMsg =
    'Las grabaciones de visitantes funcionan 100% de forma local en cada dispositivo y no se almacenan en el servidor.';

  app.get('/api/sound-sessions', (_req, res) => {
    const sessions = Array.from(SOUND_SESSIONS.values()).sort((a, b) =>
      b.recordedAt.localeCompare(a.recordedAt)
    );
    return res.json({ ok: true, sessions });
  });

  app.get('/api/sound-sessions/:id', (_req, res) => {
    return res.status(410).json({ ok: false, localOnly: true, message: localOnlySoundSessionsMsg });
  });

  app.get('/api/sound-sessions/:id/audio', (_req, res) => {
    return res.status(410).json({ ok: false, localOnly: true, message: localOnlySoundSessionsMsg });
  });

  app.post('/api/sound-sessions', (_req, res) => {
    return res.status(410).json({ ok: false, localOnly: true, message: localOnlySoundSessionsMsg });
  });

  app.delete('/api/sound-sessions/:id', (_req, res) => {
    return res.status(410).json({ ok: false, localOnly: true, message: localOnlySoundSessionsMsg });
  });

  app.get('/api/birdnet-asset', async (req, res) => {
    const sources: Record<string, { url: string; contentType: string }> = {
      labels: {
        url: 'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/labels.txt',
        contentType: 'text/plain; charset=utf-8',
      },
      meta: {
        url: 'https://huggingface.co/justinchuby/BirdNET-onnx/resolve/main/birdnet_data_model.onnx',
        contentType: 'application/octet-stream',
      },
      audio: {
        url: 'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/BirdNET_v2.4_int8_arm_foldconv.onnx',
        contentType: 'application/octet-stream',
      },
    };
    const fileKey = String(req.query.file || '').trim().toLowerCase();
    const entry = sources[fileKey];
    if (!entry) {
      return res.status(400).json({ ok: false, message: 'Archivo BirdNET inválido.' });
    }
    try {
      const upstream = await fetch(entry.url, {
        redirect: 'follow',
        headers: { 'User-Agent': 'AnidaBioacoustics/2.0' },
      });
      if (!upstream.ok || !upstream.body) {
        return res.status(502).json({ ok: false, message: `HTTP ${upstream.status}` });
      }
      res.setHeader('Content-Type', entry.contentType);
      res.setHeader('Cache-Control', 'public, max-age=2592000');
      const len = upstream.headers.get('content-length');
      if (len) res.setHeader('Content-Length', len);
      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) res.write(Buffer.from(value));
      }
      return res.end();
    } catch (err) {
      return res.status(502).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Error descargando BirdNET.',
      });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay {}
`);
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ANIDA 2.0 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
