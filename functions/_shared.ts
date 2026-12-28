import { ARCHIVE_SPECIES_34 } from '../src/data/archiveCatalog';
import { INITIAL_SPECIES } from '../src/data/initialSpecies';
import type {
  AdminPieceRecord,
  CollectorRecord,
  ExpeditionMapConfig,
  ExpeditionMedalRule,
  ExpeditionRulesConfig,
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
} from '../src/types/species';

export type { OnlineSoundSessionRecord, SoundSessionMoment, SoundSessionSpeciesEntry };

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success: boolean; meta?: { last_row_id?: number; changes?: number } }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
  exec(query: string): Promise<unknown>;
}

export interface R2ObjectBody {
  body: ReadableStream | null;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
  httpMetadata?: { contentType?: string };
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string | ReadableStream | Blob,
    options?: { httpMetadata?: { contentType?: string; cacheControl?: string } }
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

export interface CloudflareEnv {
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  R2_PUBLIC_URL?: string;
  ANIDA_ADMIN_KEY?: string;
  GEMINI_API_KEY?: string;
}

export interface PagesContext<P extends Record<string, string> = Record<string, string>> {
  request: Request;
  env: CloudflareEnv;
  params: P;
}

export interface SpeciesOverride {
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

export interface SyncedSightingRecord {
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
  albumCode?: string;
}

export const LOT_CATEGORY_LABELS: Record<LotCategory, string> = {
  comercial: 'Comerciales',
  promocional: 'Promocionales',
  familiar: 'Familiares',
  asociado: 'Asociados',
  operador: 'Operadores Turísticos',
};

export const CORRIDOR_LOCALITIES = [
  'Ciruelos',
  'Pañul',
  'Alto Ramírez',
  'Barrancas',
  'Cáhuil',
  'Punta de Lobos',
  'Pichilemu',
];

export const BASE_CATALOG_SPECIES: SpeciesCardData[] = [...INITIAL_SPECIES, ...ARCHIVE_SPECIES_34]
  .map((sp) => {
    const copy = { ...sp };
    delete copy.unlockedByDefault;
    return copy;
  })
  .sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber));

export const DEFAULT_CONTACT: WorkshopContactConfig = {
  whatsapp: '+56984579886',
  email: 'anida.pichilemu@gmail.com',
  instagram: '',
  sector: 'Sector Pañul (Hito y Cruce Pañul)',
  lat: -34.478018,
  lng: -71.956629,
};

export const DEFAULT_NFC_SECURITY: NfcWorkshopSecurityConfig = {
  passwordHex: '',
  packHex: '414E',
  auth0Page: 4,
  readProtected: false,
};

export const DEFAULT_EXPEDITION_RULES: ExpeditionRulesConfig = {
  maxDays: 14,
  silentReptilePlates: ['13', '14'],
  candidateKeyPlates: ['34', '27', '19', '30', '17', '12', '26', '05'],
  medals: [
    {
      id: 'fast',
      maxDays: 3,
      name: 'Medalla Oído de Halcón',
      subtitle: 'Exploración Relámpago',
    },
    {
      id: 'medium',
      maxDays: 7,
      name: 'Medalla Martín Pescador',
      subtitle: 'Naturalista de Ruta',
    },
    {
      id: 'slow',
      maxDays: 14,
      name: 'Medalla Guardián del Secano',
      subtitle: 'Exploración Contemplativa',
    },
  ],
};

const DEFAULT_CREATED_AT = '2026-04-01T12:00:00.000Z';

const DEFAULT_LOTS: LotDefinition[] = [
  { id: 'LOT-ANIDA', prefix: 'ANIDA', name: 'Lote Comercial Estándar', category: 'comercial' },
  { id: 'LOT-CIRUELOS', prefix: 'CIRUELOS', name: 'Piloto Colegio Ciruelos', category: 'promocional' },
  { id: 'LOT-HUMEDAL', prefix: 'HUMEDAL', name: 'Miradores Humedales Barrancas / Cáhuil', category: 'operador' },
  { id: 'LOT-PLAYA', prefix: 'PLAYA', name: 'Playas Infiernillo / Hermosa / Principal', category: 'operador' },
  { id: 'LOT-SURF', prefix: 'SURF', name: 'Escuelas de Surf Punta de Lobos', category: 'asociado' },
  { id: 'LOT-GUIA', prefix: 'GUIA', name: 'Guías Mirador Punta de Lobos', category: 'operador' },
  { id: 'LOT-PROMO', prefix: 'PROMO', name: 'Regalo Promocional / Prensa', category: 'promocional' },
  { id: 'LOT-ALIANZA', prefix: 'ALIANZA', name: 'Muestra Alianza B2B / Hotel', category: 'asociado' },
  { id: 'LOT-FAMILIA', prefix: 'FAMILIA', name: 'Regalo para familia y auto promoción', category: 'familiar' },
];

const DEFAULT_CODES: AdminPieceRecord[] = [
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
  {
    code: 'ANIDA2026',
    pin: 'FULL34',
    label: 'Pase Completo Corredor Secano Costero (34 especies)',
    plates: BASE_CATALOG_SPECIES.map((s) => s.plateNumber),
    status: 'Disponible',
    lotPrefix: 'ANIDA',
    lotCategory: 'comercial',
    lotName: 'Lote Comercial Estándar',
    uses: 23,
    scans: 29,
    commercialReturnCount: 0,
    createdAt: DEFAULT_CREATED_AT,
  },
];

const DEFAULT_SIGHTINGS: SyncedSightingRecord[] = [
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
];

export function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export function getAdminMasterKey(env: CloudflareEnv): string {
  return env.ANIDA_ADMIN_KEY?.trim() || 'ANIDA-CURADOR-2026';
}

export function isValidAdminRequest(request: Request, env: CloudflareEnv): boolean {
  const key = (request.headers.get('x-admin-key') ?? '').trim();
  return key.length > 0 && key === getAdminMasterKey(env);
}

export function getR2PublicBaseUrl(env: CloudflareEnv): string {
  return (env.R2_PUBLIC_URL?.trim() || 'https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev').replace(
    /\/+$/,
    ''
  );
}

export function generateAlphanumericPin(len = 4): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function generateAlbumCode(): string {
  return `ANIDA-${generateAlphanumericPin(4)}`;
}

export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

export function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n * 100) / 100)) : fallback;
}

export function normalizePlateNumber(raw: unknown): string {
  const clean = String(raw ?? '').trim();
  if (!clean) return '';
  if (/^\d+$/.test(clean)) return clean.padStart(2, '0');
  return clean.toUpperCase();
}

export function shuffleFisherYates<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sanitizeExpeditionRules(
  raw: Partial<ExpeditionRulesConfig> | undefined,
  fallback: ExpeditionRulesConfig = DEFAULT_EXPEDITION_RULES
): ExpeditionRulesConfig {
  const maxDays = clampNum(raw?.maxDays, 1, 365, fallback.maxDays);

  const silentRaw = Array.isArray(raw?.silentReptilePlates)
    ? raw.silentReptilePlates.map(normalizePlateNumber).filter(Boolean)
    : fallback.silentReptilePlates;
  const silentReptilePlates = Array.from(
    new Set(silentRaw.length > 0 ? silentRaw : DEFAULT_EXPEDITION_RULES.silentReptilePlates)
  );
  const silentSet = new Set(silentReptilePlates);

  const candRaw = Array.isArray(raw?.candidateKeyPlates)
    ? raw.candidateKeyPlates
        .map(normalizePlateNumber)
        .filter((p) => Boolean(p) && !silentSet.has(p))
    : fallback.candidateKeyPlates.filter((p) => !silentSet.has(p));
  const candidateKeyPlates = Array.from(
    new Set(
      candRaw.length >= 4
        ? candRaw
        : DEFAULT_EXPEDITION_RULES.candidateKeyPlates.filter((p) => !silentSet.has(p))
    )
  );

  const rawMedals = Array.isArray(raw?.medals) ? raw.medals : fallback.medals;
  const sanitizedMedals: ExpeditionMedalRule[] = rawMedals
    .map((m, idx) => {
      const def = fallback.medals[idx] ?? DEFAULT_EXPEDITION_RULES.medals[idx];
      const id =
        typeof m?.id === 'string' && m.id.trim()
          ? m.id.trim().slice(0, 32)
          : def?.id || `tier-${idx + 1}`;
      const name =
        typeof m?.name === 'string' && m.name.trim()
          ? m.name.trim().slice(0, 80)
          : def?.name || `Medalla Nivel ${idx + 1}`;
      const subtitle =
        typeof m?.subtitle === 'string' && m.subtitle.trim()
          ? m.subtitle.trim().slice(0, 80)
          : def?.subtitle || 'Expedición Bioacústica';
      return {
        id,
        maxDays: clampNum(m?.maxDays, 1, 365, def?.maxDays ?? maxDays),
        name,
        subtitle,
      };
    })
    .filter((m) => Boolean(m.name));

  const medals =
    sanitizedMedals.length > 0
      ? sanitizedMedals.sort((a, b) => a.maxDays - b.maxDays)
      : [...DEFAULT_EXPEDITION_RULES.medals];

  return {
    maxDays,
    silentReptilePlates,
    candidateKeyPlates,
    medals,
  };
}

export function generateExpeditionMap(
  catalog: SpeciesCardData[],
  rules: ExpeditionRulesConfig = DEFAULT_EXPEDITION_RULES
): ExpeditionMapConfig {
  const silentSet = new Set(rules.silentReptilePlates.map(normalizePlateNumber));
  const nonSilentPlates = catalog
    .map((sp) => normalizePlateNumber(sp.plateNumber))
    .filter((p) => Boolean(p) && !silentSet.has(p));

  const validCandidates = shuffleFisherYates(
    Array.from(
      new Set(
        rules.candidateKeyPlates
          .map(normalizePlateNumber)
          .filter((p) => nonSilentPlates.includes(p))
      )
    )
  );

  const chosenKeys: string[] = validCandidates.slice(0, 4);
  if (chosenKeys.length < 4) {
    const extraPool = shuffleFisherYates(
      nonSilentPlates.filter((p) => !chosenKeys.includes(p))
    );
    for (const p of extraPool) {
      if (chosenKeys.length >= 4) break;
      chosenKeys.push(p);
    }
  }

  const keySet = new Set(chosenKeys);
  const remaining = shuffleFisherYates(nonSilentPlates.filter((p) => !keySet.has(p)));

  const buckets: [string[], string[], string[], string[]] = [[], [], [], []];
  remaining.forEach((plate, idx) => {
    buckets[idx % 4].push(plate);
  });

  const blocks = buckets.map((bucket, idx) =>
    shuffleFisherYates([...bucket, chosenKeys[idx]].filter(Boolean))
  );

  return {
    block1: blocks[0],
    block2: blocks[1],
    block3: blocks[2],
    block4: blocks[3],
    keyPlates: {
      block1: chosenKeys[0] ?? '',
      block2: chosenKeys[1] ?? '',
      block3: chosenKeys[2] ?? '',
      block4: chosenKeys[3] ?? '',
    },
    allKeyPlates: chosenKeys,
    generatedAt: new Date().toISOString(),
  };
}

export function formatExpeditionTimeLabel(elapsedMs: number): {
  elapsedDays: number;
  timeLabel: string;
} {
  const safeMs = Math.max(0, elapsedMs);
  const elapsedDays = Number((safeMs / 86400000).toFixed(2));
  const totalHours = safeMs / 3600000;
  if (totalHours < 1) {
    const mins = Math.max(1, Math.round(safeMs / 60000));
    return {
      elapsedDays,
      timeLabel: `${mins} ${mins === 1 ? 'minuto' : 'minutos'}`,
    };
  }
  if (totalHours < 24) {
    const hours = Math.max(1, Math.round(totalHours));
    return {
      elapsedDays,
      timeLabel: `${hours} ${hours === 1 ? 'hora' : 'horas'}`,
    };
  }
  const days = Math.max(1, Math.round(totalHours / 24));
  return {
    elapsedDays,
    timeLabel: `${days} ${days === 1 ? 'día' : 'días'}`,
  };
}

export function evaluateExpeditionMedal(
  elapsedDays: number,
  rules: ExpeditionRulesConfig,
  timeLabel: string
): { medalRule: ExpeditionMedalRule; medalAwarded: string } {
  const sorted = [...rules.medals].sort((a, b) => a.maxDays - b.maxDays);
  const fallbackMedal: ExpeditionMedalRule = sorted[sorted.length - 1] ?? {
    id: 'guardian',
    maxDays: rules.maxDays,
    name: 'Medalla Guardián del Secano',
    subtitle: 'Exploración Contemplativa',
  };
  const matched = sorted.find((m) => elapsedDays <= m.maxDays) ?? fallbackMedal;
  return {
    medalRule: matched,
    medalAwarded: `${matched.name} · ${timeLabel}`,
  };
}

export function sanitizeSvgLayout(rawLayout: Partial<SvgLayoutConfig> | undefined): SvgLayoutConfig {
  const avoidZones: SvgAvoidZone[] | undefined = Array.isArray(rawLayout?.avoidZones)
    ? rawLayout.avoidZones
        .map((z) => ({
          x: clampNum(z?.x, 0, 960, 0),
          y: clampNum(z?.y, 0, 1400, 0),
          w: clampNum(z?.w, 20, 920, 120),
          h: clampNum(z?.h, 20, 1300, 120),
        }))
        .filter((z) => z.w > 20 && z.h > 20)
        .slice(0, 8)
    : undefined;

  const validAlign = (v: unknown): 'left' | 'center' | 'right' | undefined =>
    v === 'left' || v === 'center' || v === 'right' ? v : undefined;

  return {
    tt: clampNum(rawLayout?.tt, 40, 1400, 147),
    ...(rawLayout?.tx !== undefined ? { tx: clampNum(rawLayout.tx, 80, 920, 500) } : {}),
    bt: clampNum(rawLayout?.bt, 100, 1350, 827),
    ...(rawLayout?.bx !== undefined ? { bx: clampNum(rawLayout.bx, 40, 940, 82) } : {}),
    bw: clampNum(rawLayout?.bw, 220, 940, 840),
    sc: clampNum(rawLayout?.sc, 16, 48, 29),
    ft: clampNum(rawLayout?.ft, 300, 1430, 1395),
    ...(rawLayout?.fx !== undefined ? { fx: clampNum(rawLayout.fx, 80, 920, 500) } : {}),
    ...(rawLayout?.ht !== undefined ? { ht: clampNum(rawLayout.ht, 30, 600, 90) } : {}),
    ...(rawLayout?.headerX !== undefined
      ? { headerX: clampNum(rawLayout.headerX, 40, 940, 500) }
      : {}),
    ...(validAlign(rawLayout?.headerAlign)
      ? { headerAlign: validAlign(rawLayout?.headerAlign) }
      : {}),
    ...(typeof rawLayout?.headerText === 'string'
      ? { headerText: rawLayout.headerText.trim().slice(0, 80) }
      : {}),
    ...(rawLayout?.hideHeader ? { hideHeader: true } : {}),
    ...(validAlign(rawLayout?.textAlign) ? { textAlign: validAlign(rawLayout?.textAlign) } : {}),
    ...(rawLayout?.lineSpacing !== undefined
      ? { lineSpacing: clampFloat(rawLayout.lineSpacing, 0.9, 2.2, 1.28) }
      : {}),
    hideText: Boolean(rawLayout?.hideText),
    ...(avoidZones && avoidZones.length > 0 ? { avoidZones } : {}),
  };
}

let schemaBootstrapped = false;

export async function ensureD1Ready(db: D1Database): Promise<void> {
  if (!schemaBootstrapped) {
    const ddlStatements = [
      `CREATE TABLE IF NOT EXISTS app_config (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS lots (id TEXT PRIMARY KEY, prefix TEXT NOT NULL, name TEXT NOT NULL, category TEXT NOT NULL, is_custom INTEGER NOT NULL DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS field_codes (code TEXT PRIMARY KEY, pin TEXT NOT NULL, label TEXT NOT NULL, plates_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Disponible', lot_prefix TEXT NOT NULL, lot_category TEXT NOT NULL, lot_name TEXT NOT NULL, uses INTEGER NOT NULL DEFAULT 0, scans INTEGER NOT NULL DEFAULT 0, commercial_return_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, validated_at TEXT, album_code TEXT, collector_name TEXT, collector_email TEXT, collector_whatsapp TEXT, nfc_tag_uid TEXT, nfc_written_at TEXT, nfc_protected INTEGER NOT NULL DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS collectors (album_code TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', whatsapp TEXT NOT NULL DEFAULT '', pieces_validated INTEGER NOT NULL DEFAULT 0, species_names_json TEXT NOT NULL DEFAULT '[]', first_origin_category TEXT NOT NULL DEFAULT 'comercial', subsequent_commercial_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, expedition_map_json TEXT, bio_plates_json TEXT NOT NULL DEFAULT '[]', origin_city TEXT NOT NULL DEFAULT '', age_range TEXT NOT NULL DEFAULT '', group_mode TEXT NOT NULL DEFAULT '', testimony TEXT NOT NULL DEFAULT '', completed_at TEXT, elapsed_days REAL, medal_awarded TEXT NOT NULL DEFAULT '', reptiles_unlocked INTEGER NOT NULL DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS species_extra_scans (species_id TEXT PRIMARY KEY, scans INTEGER NOT NULL DEFAULT 0)`,
      `CREATE TABLE IF NOT EXISTS species_overrides (species_id TEXT PRIMARY KEY, data_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS custom_species (species_id TEXT PRIMARY KEY, data_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now')))`,
      `CREATE TABLE IF NOT EXISTS deleted_species (species_id TEXT PRIMARY KEY)`,
      `CREATE TABLE IF NOT EXISTS sightings (id TEXT PRIMARY KEY, species_id TEXT NOT NULL, common_name TEXT NOT NULL, scientific_name TEXT NOT NULL DEFAULT '', plate_number TEXT NOT NULL DEFAULT '00', locality TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, observed_at TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT 'manual', photo_data_url TEXT, sound_session_id TEXT, synced_at TEXT NOT NULL, explorer_label TEXT NOT NULL DEFAULT 'Explorador de Campo', album_code TEXT)`,
      `CREATE TABLE IF NOT EXISTS sound_sessions (id TEXT PRIMARY KEY, title TEXT NOT NULL, locality TEXT NOT NULL, lat REAL, lng REAL, week INTEGER NOT NULL DEFAULT 1, duration_sec REAL NOT NULL DEFAULT 3.0, recorded_at TEXT NOT NULL, author_label TEXT NOT NULL DEFAULT 'Naturalista de campo', audio_url TEXT NOT NULL, species_json TEXT NOT NULL DEFAULT '[]', album_code TEXT, is_official INTEGER NOT NULL DEFAULT 0)`,
    ];
    await db.batch(ddlStatements.map((q) => db.prepare(q)));

    // Idempotent column migrations for pre-existing D1 databases
    const [colInfo, sightInfo, soundInfo] = await Promise.all([
      db.prepare(`PRAGMA table_info(collectors)`).all<{ name: string }>(),
      db.prepare(`PRAGMA table_info(sightings)`).all<{ name: string }>(),
      db.prepare(`PRAGMA table_info(sound_sessions)`).all<{ name: string }>(),
    ]);
    const existingColCols = new Set((colInfo.results ?? []).map((c) => c.name));
    const existingSightCols = new Set((sightInfo.results ?? []).map((c) => c.name));
    const existingSoundCols = new Set((soundInfo.results ?? []).map((c) => c.name));

    const alterStmts: D1PreparedStatement[] = [];
    const collectorCols: Array<[string, string]> = [
      ['expedition_map_json', 'TEXT'],
      ['bio_plates_json', `TEXT NOT NULL DEFAULT '[]'`],
      ['origin_city', `TEXT NOT NULL DEFAULT ''`],
      ['age_range', `TEXT NOT NULL DEFAULT ''`],
      ['group_mode', `TEXT NOT NULL DEFAULT ''`],
      ['testimony', `TEXT NOT NULL DEFAULT ''`],
      ['completed_at', 'TEXT'],
      ['elapsed_days', 'REAL'],
      ['medal_awarded', `TEXT NOT NULL DEFAULT ''`],
      ['reptiles_unlocked', `INTEGER NOT NULL DEFAULT 0`],
    ];
    for (const [colName, colDef] of collectorCols) {
      if (!existingColCols.has(colName)) {
        alterStmts.push(db.prepare(`ALTER TABLE collectors ADD COLUMN ${colName} ${colDef}`));
      }
    }
    if (!existingSightCols.has('album_code')) {
      alterStmts.push(db.prepare(`ALTER TABLE sightings ADD COLUMN album_code TEXT`));
    }
    if (!existingSoundCols.has('album_code')) {
      alterStmts.push(db.prepare(`ALTER TABLE sound_sessions ADD COLUMN album_code TEXT`));
    }
    if (!existingSoundCols.has('is_official')) {
      alterStmts.push(
        db.prepare(`ALTER TABLE sound_sessions ADD COLUMN is_official INTEGER NOT NULL DEFAULT 0`)
      );
    }
    alterStmts.push(
      db
        .prepare(`INSERT OR IGNORE INTO app_config (key, value) VALUES ('expedition_rules', ?)`)
        .bind(JSON.stringify(DEFAULT_EXPEDITION_RULES))
    );
    if (alterStmts.length > 0) {
      await db.batch(alterStmts);
    }

    schemaBootstrapped = true;
  }

  const seededFlag = await db
    .prepare(`SELECT value FROM app_config WHERE key = 'seeded_v1'`)
    .first<{ value: string }>();
  if (seededFlag?.value === '1') return;

  const stmts: D1PreparedStatement[] = [];
  for (const lot of DEFAULT_LOTS) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO lots (id, prefix, name, category, is_custom) VALUES (?, ?, ?, ?, ?)`
        )
        .bind(lot.id, lot.prefix, lot.name, lot.category, lot.isCustom ? 1 : 0)
    );
  }
  for (const p of DEFAULT_CODES) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO field_codes (code, pin, label, plates_json, status, lot_prefix, lot_category, lot_name, uses, scans, commercial_return_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          p.code,
          p.pin,
          p.label,
          JSON.stringify(p.plates),
          p.status,
          p.lotPrefix,
          p.lotCategory,
          p.lotName,
          p.uses,
          p.scans,
          p.commercialReturnCount,
          p.createdAt
        )
    );
  }
  for (const s of DEFAULT_SIGHTINGS) {
    stmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO sightings (id, species_id, common_name, scientific_name, plate_number, locality, lat, lng, observed_at, notes, source, synced_at, explorer_label) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          s.id,
          s.speciesId,
          s.commonName,
          s.scientificName,
          s.plateNumber,
          s.locality,
          s.lat,
          s.lng,
          s.observedAt,
          s.notes,
          s.source,
          s.syncedAt,
          s.explorerLabel ?? 'Explorador (Visitante)'
        )
    );
  }
  stmts.push(
    db
      .prepare(`INSERT OR IGNORE INTO app_config (key, value) VALUES ('workshop_contact', ?)`)
      .bind(JSON.stringify(DEFAULT_CONTACT)),
    db
      .prepare(`INSERT OR IGNORE INTO app_config (key, value) VALUES ('nfc_security', ?)`)
      .bind(JSON.stringify(DEFAULT_NFC_SECURITY)),
    db
      .prepare(`INSERT OR IGNORE INTO app_config (key, value) VALUES ('expedition_rules', ?)`)
      .bind(JSON.stringify(DEFAULT_EXPEDITION_RULES)),
    db
      .prepare(`INSERT OR IGNORE INTO app_config (key, value) VALUES ('last_sync_timestamp', ?)`)
      .bind(new Date().toISOString()),
    db.prepare(`INSERT OR REPLACE INTO app_config (key, value) VALUES ('seeded_v1', '1')`)
  );
  await db.batch(stmts);
}

export function applySpeciesOverride(
  sp: SpeciesCardData,
  ov: SpeciesOverride | undefined
): SpeciesCardData {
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

export async function getEffectiveCatalogD1(db: D1Database): Promise<SpeciesCardData[]> {
  await ensureD1Ready(db);
  const [ovRes, customRes, delRes] = await Promise.all([
    db.prepare(`SELECT species_id, data_json FROM species_overrides`).all<{
      species_id: string;
      data_json: string;
    }>(),
    db.prepare(`SELECT species_id, data_json FROM custom_species`).all<{
      species_id: string;
      data_json: string;
    }>(),
    db.prepare(`SELECT species_id FROM deleted_species`).all<{ species_id: string }>(),
  ]);

  const deletedIds = new Set((delRes.results ?? []).map((r) => r.species_id));
  const overrides = new Map<string, SpeciesOverride>();
  for (const row of ovRes.results ?? []) {
    try {
      overrides.set(row.species_id, JSON.parse(row.data_json) as SpeciesOverride);
    } catch {
      // ignore invalid JSON
    }
  }

  const map = new Map<string, SpeciesCardData>();
  for (const sp of BASE_CATALOG_SPECIES) {
    if (!deletedIds.has(sp.id)) map.set(sp.id, sp);
  }
  for (const row of customRes.results ?? []) {
    if (deletedIds.has(row.species_id)) continue;
    try {
      map.set(row.species_id, JSON.parse(row.data_json) as SpeciesCardData);
    } catch {
      // ignore invalid JSON
    }
  }

  return Array.from(map.values())
    .map((sp) => applySpeciesOverride(sp, overrides.get(sp.id)))
    .sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber));
}

export async function getConfigJsonD1<T>(db: D1Database, key: string, fallback: T): Promise<T> {
  await ensureD1Ready(db);
  const row = await db
    .prepare(`SELECT value FROM app_config WHERE key = ?`)
    .bind(key)
    .first<{ value: string }>();
  if (!row?.value) return fallback;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return fallback;
  }
}

export async function setConfigJsonD1(db: D1Database, key: string, value: unknown): Promise<void> {
  await db
    .prepare(`INSERT OR REPLACE INTO app_config (key, value, updated_at) VALUES (?, ?, datetime('now'))`)
    .bind(key, typeof value === 'string' ? value : JSON.stringify(value))
    .run();
}

export function mapDbRowToPiece(row: Record<string, unknown>): AdminPieceRecord {
  let plates: string[] = [];
  try {
    plates = JSON.parse(String(row.plates_json ?? '[]')) as string[];
  } catch {
    plates = [];
  }
  return {
    code: String(row.code),
    pin: String(row.pin),
    label: String(row.label),
    plates,
    status: (String(row.status) as AdminPieceRecord['status']) || 'Disponible',
    lotPrefix: String(row.lot_prefix),
    lotCategory: (String(row.lot_category) as LotCategory) || 'comercial',
    lotName: String(row.lot_name),
    uses: Number(row.uses ?? 0),
    scans: Number(row.scans ?? 0),
    commercialReturnCount: Number(row.commercial_return_count ?? 0),
    createdAt: String(row.created_at),
    validatedAt: row.validated_at ? String(row.validated_at) : undefined,
    albumCode: row.album_code ? String(row.album_code) : undefined,
    collectorName: row.collector_name ? String(row.collector_name) : undefined,
    collectorEmail: row.collector_email ? String(row.collector_email) : undefined,
    collectorWhatsapp: row.collector_whatsapp ? String(row.collector_whatsapp) : undefined,
    nfcTagUid: row.nfc_tag_uid ? String(row.nfc_tag_uid) : undefined,
    nfcWrittenAt: row.nfc_written_at ? String(row.nfc_written_at) : undefined,
    nfcProtected: Boolean(row.nfc_protected),
  };
}

export async function listFieldCodesD1(db: D1Database): Promise<AdminPieceRecord[]> {
  await ensureD1Ready(db);
  const res = await db.prepare(`SELECT * FROM field_codes`).all();
  return (res.results ?? []).map(mapDbRowToPiece);
}

export async function listLotsD1(db: D1Database): Promise<LotDefinition[]> {
  await ensureD1Ready(db);
  const res = await db.prepare(`SELECT id, prefix, name, category, is_custom FROM lots`).all<{
    id: string;
    prefix: string;
    name: string;
    category: LotCategory;
    is_custom: number;
  }>();
  return (res.results ?? []).map((r) => ({
    id: r.id,
    prefix: r.prefix,
    name: r.name,
    category: r.category,
    ...(r.is_custom ? { isCustom: true } : {}),
  }));
}

export function mapDbRowToCollector(r: Record<string, unknown>): CollectorRecord {
  let speciesNames: string[] = [];
  try {
    speciesNames = JSON.parse(String(r.species_names_json ?? '[]')) as string[];
  } catch {
    speciesNames = [];
  }

  let bioPlates: string[] = [];
  try {
    const parsed = JSON.parse(String(r.bio_plates_json ?? '[]'));
    if (Array.isArray(parsed)) {
      bioPlates = parsed.map(normalizePlateNumber).filter(Boolean);
    }
  } catch {
    bioPlates = [];
  }

  let expeditionMap: ExpeditionMapConfig | null = null;
  if (r.expedition_map_json) {
    try {
      expeditionMap = JSON.parse(String(r.expedition_map_json)) as ExpeditionMapConfig;
    } catch {
      expeditionMap = null;
    }
  }

  return {
    albumCode: String(r.album_code),
    name: String(r.name),
    email: String(r.email ?? ''),
    whatsapp: String(r.whatsapp ?? ''),
    piecesValidated: Number(r.pieces_validated ?? 0),
    speciesNames,
    firstOriginCategory: (String(r.first_origin_category) as LotCategory) || 'comercial',
    subsequentCommercialCount: Number(r.subsequent_commercial_count ?? 0),
    createdAt: String(r.created_at),
    expeditionMap,
    bioPlates,
    originCity: r.origin_city ? String(r.origin_city) : '',
    ageRange: r.age_range ? String(r.age_range) : '',
    groupMode: r.group_mode ? String(r.group_mode) : '',
    testimony: r.testimony ? String(r.testimony) : '',
    completedAt: r.completed_at ? String(r.completed_at) : undefined,
    elapsedDays:
      r.elapsed_days !== null && r.elapsed_days !== undefined
        ? Number(r.elapsed_days)
        : undefined,
    medalAwarded: r.medal_awarded ? String(r.medal_awarded) : '',
    reptilesUnlocked: Boolean(r.reptiles_unlocked),
  };
}

export async function listCollectorsD1(db: D1Database): Promise<CollectorRecord[]> {
  await ensureD1Ready(db);
  const res = await db
    .prepare(`SELECT * FROM collectors ORDER BY created_at DESC`)
    .all<Record<string, unknown>>();
  return (res.results ?? []).map(mapDbRowToCollector);
}

export async function ensureCollectorExpeditionMapD1(
  db: D1Database,
  collector: CollectorRecord,
  catalog?: SpeciesCardData[],
  rules?: ExpeditionRulesConfig
): Promise<ExpeditionMapConfig> {
  if (
    collector.expeditionMap &&
    Array.isArray(collector.expeditionMap.block1) &&
    collector.expeditionMap.block1.length > 0
  ) {
    return collector.expeditionMap;
  }
  const effectiveCatalog = catalog ?? (await getEffectiveCatalogD1(db));
  const effectiveRules =
    rules ??
    sanitizeExpeditionRules(
      await getConfigJsonD1<ExpeditionRulesConfig>(db, 'expedition_rules', DEFAULT_EXPEDITION_RULES)
    );
  const generated = generateExpeditionMap(effectiveCatalog, effectiveRules);
  await db
    .prepare(`UPDATE collectors SET expedition_map_json = ? WHERE album_code = ?`)
    .bind(JSON.stringify(generated), collector.albumCode)
    .run();
  collector.expeditionMap = generated;
  return generated;
}

export function mapDbRowToSighting(r: Record<string, unknown>): SyncedSightingRecord {
  return {
    id: String(r.id),
    speciesId: String(r.species_id),
    commonName: String(r.common_name),
    scientificName: String(r.scientific_name ?? ''),
    plateNumber: String(r.plate_number ?? '00'),
    locality: String(r.locality),
    lat: Number(r.lat),
    lng: Number(r.lng),
    observedAt: String(r.observed_at),
    notes: String(r.notes ?? ''),
    source: r.source === 'gps' ? 'gps' : 'manual',
    photoDataUrl: r.photo_data_url ? String(r.photo_data_url) : undefined,
    soundSessionId: r.sound_session_id ? String(r.sound_session_id) : undefined,
    syncedAt: String(r.synced_at),
    explorerLabel: r.explorer_label ? String(r.explorer_label) : 'Explorador de Campo',
    albumCode: r.album_code ? String(r.album_code) : undefined,
  };
}

export async function listSightingsD1(db: D1Database): Promise<SyncedSightingRecord[]> {
  await ensureD1Ready(db);
  const res = await db
    .prepare(`SELECT * FROM sightings ORDER BY observed_at DESC`)
    .all<Record<string, unknown>>();
  return (res.results ?? []).map(mapDbRowToSighting);
}

export async function buildSightingsSummaryD1(db: D1Database) {
  const list = await listSightingsD1(db);
  const lastRow = await db
    .prepare(`SELECT value FROM app_config WHERE key = 'last_sync_timestamp'`)
    .first<{ value: string }>();
  const byLocality: Record<string, number> = {};
  const bySpecies: Record<string, { commonName: string; plateNumber: string; count: number }> = {};

  for (const s of list) {
    byLocality[s.locality] = (byLocality[s.locality] ?? 0) + 1;
    if (!bySpecies[s.speciesId]) {
      bySpecies[s.speciesId] = {
        commonName: s.commonName,
        plateNumber: s.plateNumber,
        count: 0,
      };
    }
    bySpecies[s.speciesId].count += 1;
  }

  return {
    totalSynced: list.length,
    lastSyncAt: lastRow?.value || new Date().toISOString(),
    byLocality,
    bySpecies: Object.entries(bySpecies)
      .map(([speciesId, info]) => ({ speciesId, ...info }))
      .sort((a, b) => b.count - a.count),
    sightings: list,
  };
}

export async function buildFullMetricsD1(db: D1Database) {
  const [catalog, pieces, collectors, extraRows, sightingsSummary] = await Promise.all([
    getEffectiveCatalogD1(db),
    listFieldCodesD1(db),
    listCollectorsD1(db),
    db.prepare(`SELECT species_id, scans FROM species_extra_scans`).all<{
      species_id: string;
      scans: number;
    }>(),
    buildSightingsSummaryD1(db),
  ]);

  const extraMap = new Map<string, number>(
    (extraRows.results ?? []).map((r) => [r.species_id, Number(r.scans ?? 0)])
  );

  const availableCount = pieces.filter((p) => p.status === 'Disponible').length;
  const pendingCount = pieces.filter((p) => p.status === 'Pendiente').length;
  const validatedCount = pieces.filter((p) => p.status === 'Validado').length;
  const totalPieces = pieces.length;
  const conversionPct = totalPieces > 0 ? Number(((validatedCount / totalPieces) * 100).toFixed(1)) : 0;

  const extraScansSum = Array.from(extraMap.values()).reduce((acc, v) => acc + v, 0);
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

  const categories: LotCategory[] = ['comercial', 'promocional', 'familiar', 'asociado', 'operador'];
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
    const scans = scansFromPieces + (extraMap.get(sp.id) ?? 0);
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

  const bioCollectors = collectors.filter(
    (c) => (c.bioPlates?.length ?? 0) > 0 || Boolean(c.completedAt)
  );
  const completedBioCollectors = collectors.filter((c) => Boolean(c.completedAt));
  const reptilesUnlockedCount = collectors.filter((c) => Boolean(c.reptilesUnlocked)).length;
  const elapsedSamples = completedBioCollectors
    .map((c) => c.elapsedDays)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));
  const avgElapsedDays =
    elapsedSamples.length > 0
      ? Number((elapsedSamples.reduce((a, b) => a + b, 0) / elapsedSamples.length).toFixed(1))
      : 0;

  const medalsBreakdown: Record<string, number> = {};
  const byOriginCity: Record<string, number> = {};
  const byAgeRange: Record<string, number> = {};
  const byGroupMode: Record<string, number> = {};
  const testimonies: Array<{
    albumCode: string;
    name: string;
    originCity: string;
    ageRange: string;
    groupMode: string;
    medalAwarded: string;
    completedAt?: string;
    testimony: string;
  }> = [];

  for (const c of collectors) {
    if (c.medalAwarded) {
      const medalBase = c.medalAwarded.split('·')[0].trim();
      medalsBreakdown[medalBase] = (medalsBreakdown[medalBase] ?? 0) + 1;
    }
    if (c.originCity) {
      byOriginCity[c.originCity] = (byOriginCity[c.originCity] ?? 0) + 1;
    }
    if (c.ageRange) {
      byAgeRange[c.ageRange] = (byAgeRange[c.ageRange] ?? 0) + 1;
    }
    if (c.groupMode) {
      byGroupMode[c.groupMode] = (byGroupMode[c.groupMode] ?? 0) + 1;
    }
    if (c.testimony) {
      testimonies.push({
        albumCode: c.albumCode,
        name: c.name,
        originCity: c.originCity || '',
        ageRange: c.ageRange || '',
        groupMode: c.groupMode || '',
        medalAwarded: c.medalAwarded || '',
        completedAt: c.completedAt,
        testimony: c.testimony,
      });
    }
  }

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
    expeditionStats: {
      totalExpeditions: bioCollectors.length,
      completedExpeditions: completedBioCollectors.length,
      reptilesUnlockedCount,
      avgElapsedDays,
      medalsBreakdown,
      byOriginCity,
      byAgeRange,
      byGroupMode,
      testimonies,
    },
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
    sightings: sightingsSummary,
  };
}

export function validateExternalHttpsAudioUrl(
  raw: unknown
): { ok: true; url: string } | { ok: false; message: string } {
  if (typeof raw !== 'string') {
    return { ok: false, message: 'Debes pegar un enlace externo https:// válido.' };
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) {
    return { ok: false, message: 'El enlace externo es obligatorio (máximo 1000 caracteres).' };
  }
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('data:') ||
    lower.startsWith('blob:') ||
    lower.startsWith('http:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('file:')
  ) {
    return {
      ok: false,
      message:
        'Solo se aceptan enlaces externos seguros con https:// (no se admiten data:, blob:, http: ni archivos binarios).',
    };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return {
        ok: false,
        message: 'El enlace de audio debe comenzar con https://.',
      };
    }
    if (!parsed.hostname || !parsed.hostname.includes('.') || parsed.username || parsed.password) {
      return {
        ok: false,
        message: 'La URL https:// ingresada no es un dominio público válido.',
      };
    }
    return { ok: true, url: parsed.toString() };
  } catch {
    return {
      ok: false,
      message: 'El enlace externo no tiene un formato de URL https:// válido.',
    };
  }
}

export function validateAdminSoundAudioUrl(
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

export function sanitizeSoundSessionSpecies(raw: unknown): SoundSessionSpeciesEntry[] {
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

export async function listSoundSessionsD1(db: D1Database): Promise<OnlineSoundSessionRecord[]> {
  await ensureD1Ready(db);
  const res = await db
    .prepare(`SELECT * FROM sound_sessions ORDER BY recorded_at DESC`)
    .all<Record<string, unknown>>();
  return (res.results ?? []).map((r) => {
    let species: OnlineSoundSessionRecord['species'] = [];
    try {
      species = JSON.parse(String(r.species_json ?? '[]')) as OnlineSoundSessionRecord['species'];
    } catch {
      species = [];
    }
    return {
      id: String(r.id),
      title: String(r.title),
      locality: String(r.locality),
      lat: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
      lng: r.lng !== null && r.lng !== undefined ? Number(r.lng) : null,
      week: Number(r.week ?? 1),
      durationSec: Number(r.duration_sec ?? 3),
      recordedAt: String(r.recorded_at),
      authorLabel: String(r.author_label ?? 'Naturalista de campo'),
      audioUrl: String(r.audio_url),
      species,
      albumCode: r.album_code ? String(r.album_code) : undefined,
      isOfficial: Boolean(r.is_official),
    };
  });
}

export async function saveSoundSessionD1(
  db: D1Database,
  session: OnlineSoundSessionRecord
): Promise<OnlineSoundSessionRecord> {
  await ensureD1Ready(db);
  await db
    .prepare(
      `INSERT OR REPLACE INTO sound_sessions
       (id, title, locality, lat, lng, week, duration_sec, recorded_at, author_label, audio_url, species_json, album_code, is_official)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      session.id,
      session.title,
      session.locality,
      session.lat,
      session.lng,
      session.week,
      session.durationSec,
      session.recordedAt,
      session.authorLabel,
      session.audioUrl,
      JSON.stringify(session.species),
      session.albumCode ?? null,
      session.isOfficial ? 1 : 0
    )
    .run();
  return session;
}

