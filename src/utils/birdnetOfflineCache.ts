export const BIRDNET_CACHE_NAME = 'anida-birdnet-v24-cache-v1';
export const MEDIA_CACHE_NAME = 'anida-r2-media-v2';
export const CATALOG_CACHE_NAME = 'anida-catalog-cache-v2';

export const BIRDNET_LABELS_JSON_KEY = '/__anida_offline__/birdnet-labels-v24.json';

const IDB_NAME = 'anida-birdnet-offline-db';
const IDB_VERSION = 1;
const IDB_STORE = 'assets';

export const ORT_CDN_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

export const BIRDNET_MODEL_URLS = {
  audioModel: '/api/birdnet-asset?file=audio',
  audioModelFallback:
    'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/BirdNET_v2.4_int8_arm_foldconv.onnx',
  metaModel: '/api/birdnet-asset?file=meta',
  metaModelFallback:
    'https://huggingface.co/justinchuby/BirdNET-onnx/resolve/main/birdnet_data_model.onnx',
  labels: '/api/birdnet-asset?file=labels',
  labelsFallback: 'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/labels.txt',
  ortWasmBinary: `${ORT_CDN_BASE}ort-wasm-simd-threaded.wasm`,
  ortWasmMjs: `${ORT_CDN_BASE}ort-wasm-simd-threaded.mjs`,
} as const;

export type BirdNetAssetKey = 'ortMjs' | 'ortWasm' | 'labels' | 'meta' | 'audio';

export interface BirdNetAssetSpec {
  key: BirdNetAssetKey;
  url: string;
  fallbackUrl?: string;
  expectedBytes: number;
  mimeType: string;
  stageLabel: string;
  progressStart: number;
  progressSpan: number;
}

export const BIRDNET_ASSET_SPECS: Record<BirdNetAssetKey, BirdNetAssetSpec> = {
  ortMjs: {
    key: 'ortMjs',
    url: BIRDNET_MODEL_URLS.ortWasmMjs,
    expectedBytes: 25_000,
    mimeType: 'text/javascript; charset=utf-8',
    stageLabel: 'Preparando módulo JavaScript WASM',
    progressStart: 1,
    progressSpan: 3,
  },
  ortWasm: {
    key: 'ortWasm',
    url: BIRDNET_MODEL_URLS.ortWasmBinary,
    expectedBytes: 14_850_000,
    mimeType: 'application/wasm',
    stageLabel: 'Descargando motor WebAssembly (.wasm)',
    progressStart: 4,
    progressSpan: 14,
  },
  labels: {
    key: 'labels',
    url: BIRDNET_MODEL_URLS.labels,
    fallbackUrl: BIRDNET_MODEL_URLS.labelsFallback,
    expectedBytes: 290_000,
    mimeType: 'text/plain; charset=utf-8',
    stageLabel: 'Cargando etiquetas de especies (6.522)',
    progressStart: 18,
    progressSpan: 6,
  },
  meta: {
    key: 'meta',
    url: BIRDNET_MODEL_URLS.metaModel,
    fallbackUrl: BIRDNET_MODEL_URLS.metaModelFallback,
    expectedBytes: 14_100_000,
    mimeType: 'application/octet-stream',
    stageLabel: 'Descargando filtro geográfico MData (.onnx)',
    progressStart: 24,
    progressSpan: 22,
  },
  audio: {
    key: 'audio',
    url: BIRDNET_MODEL_URLS.audioModel,
    fallbackUrl: BIRDNET_MODEL_URLS.audioModelFallback,
    expectedBytes: 32_260_000,
    mimeType: 'application/octet-stream',
    stageLabel: 'Descargando red neuronal BirdNET V2.4 (.onnx)',
    progressStart: 46,
    progressSpan: 44,
  },
};

export const BIRDNET_REQUIRED_ORDER: BirdNetAssetKey[] = [
  'ortMjs',
  'ortWasm',
  'labels',
  'meta',
  'audio',
];

export interface BirdNetCachedLabelEntry {
  raw: string;
  scientificName: string;
  commonNameEn: string;
}

export interface BirdNetAssetProgress {
  key: BirdNetAssetKey;
  pct: number;
  stage: string;
  fromCache: boolean;
  receivedBytes: number;
  totalBytes: number;
}

// ---------------------------------------------------------------------------
// IndexedDB fallback store (works in both Window and Web Worker contexts)
// ---------------------------------------------------------------------------
function openAssetIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetBytes(storageKey: string): Promise<Uint8Array | null> {
  const db = await openAssetIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(storageKey);
      req.onsuccess = () => {
        const val = req.result;
        if (val instanceof ArrayBuffer && val.byteLength > 0) {
          resolve(new Uint8Array(val));
        } else if (val instanceof Uint8Array && val.byteLength > 0) {
          resolve(val);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function idbHasKey(storageKey: string): Promise<boolean> {
  const db = await openAssetIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getKey(storageKey);
      req.onsuccess = () => resolve(req.result !== undefined);
      req.onerror = () => resolve(false);
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbPutBytes(storageKey: string, bytes: Uint8Array): Promise<boolean> {
  const db = await openAssetIdb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(copy.buffer, storageKey);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

async function idbClearAll(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase(IDB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    } catch {
      resolve();
    }
  });
}

// ---------------------------------------------------------------------------
// Cache Storage primary store + IndexedDB fallback
// ---------------------------------------------------------------------------
export async function readCachedBirdNetBytes(
  idbKey: string,
  candidateUrls: string[]
): Promise<Uint8Array | null> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(BIRDNET_CACHE_NAME);
      for (const candidate of candidateUrls) {
        const hit = await cache.match(candidate);
        if (hit) {
          const buf = await hit.arrayBuffer();
          if (buf.byteLength > 0) {
            return new Uint8Array(buf);
          }
        }
      }
    } catch {
      // Fall through to IndexedDB backup
    }
  }

  return idbGetBytes(idbKey);
}

export async function writeCachedBirdNetBytes(
  idbKey: string,
  primaryUrl: string,
  bytes: Uint8Array,
  mimeType: string
): Promise<boolean> {
  let savedToCache = false;
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(BIRDNET_CACHE_NAME);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await cache.put(
        primaryUrl,
        new Response(copy.buffer, {
          status: 200,
          headers: { 'Content-Type': mimeType },
        })
      );
      savedToCache = true;
    } catch {
      savedToCache = false;
    }
  }

  if (savedToCache) {
    return true;
  }

  // Fallback to IndexedDB only when Cache Storage is unavailable or rejects
  return idbPutBytes(idbKey, bytes);
}

async function hasCachedBirdNetAsset(spec: BirdNetAssetSpec): Promise<boolean> {
  const candidates = spec.fallbackUrl ? [spec.url, spec.fallbackUrl] : [spec.url];
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(BIRDNET_CACHE_NAME);
      for (const candidate of candidates) {
        const hit = await cache.match(candidate);
        if (hit) return true;
      }
    } catch {
      // Check IndexedDB fallback below
    }
  }
  return idbHasKey(spec.key);
}

export function parseBirdNetLabelsText(labelsText: string): BirdNetCachedLabelEntry[] {
  return labelsText
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((clean) => {
      const sepIdx = clean.indexOf('_');
      return {
        raw: clean,
        scientificName: sepIdx >= 0 ? clean.slice(0, sepIdx).trim() : clean,
        commonNameEn: sepIdx >= 0 ? clean.slice(sepIdx + 1).trim() : clean,
      };
    });
}

export async function saveParsedLabelsJson(
  entries: BirdNetCachedLabelEntry[]
): Promise<boolean> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(entries));
  return writeCachedBirdNetBytes(
    'labelsJson',
    BIRDNET_LABELS_JSON_KEY,
    jsonBytes,
    'application/json; charset=utf-8'
  );
}

export async function readParsedLabelsJson(): Promise<BirdNetCachedLabelEntry[] | null> {
  const bytes = await readCachedBirdNetBytes('labelsJson', [BIRDNET_LABELS_JSON_KEY]);
  if (!bytes || bytes.byteLength === 0) return null;
  try {
    const parsed = JSON.parse(new TextDecoder('utf-8').decode(bytes)) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed as BirdNetCachedLabelEntry[];
  } catch {
    return null;
  }
}

export async function isBirdNetFullyCached(): Promise<boolean> {
  try {
    const checks = await Promise.all(
      BIRDNET_REQUIRED_ORDER.map((key) => hasCachedBirdNetAsset(BIRDNET_ASSET_SPECS[key]))
    );
    return checks.every(Boolean);
  } catch {
    return false;
  }
}

export async function clearBirdNetOfflineCache(): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(BIRDNET_CACHE_NAME);
    } catch {
      // Ignore deletion errors
    }
  }
  await idbClearAll();
}

export async function fetchAndCacheBirdNetAsset(
  spec: BirdNetAssetSpec,
  onProgress?: (info: BirdNetAssetProgress) => void
): Promise<{ bytes: Uint8Array; fromCache: boolean }> {
  const candidates = spec.fallbackUrl ? [spec.url, spec.fallbackUrl] : [spec.url];

  // 1. Always check local Cache Storage (and IndexedDB fallback) FIRST — zero network requests
  const cachedBytes = await readCachedBirdNetBytes(spec.key, candidates);
  if (cachedBytes && cachedBytes.byteLength > 0) {
    onProgress?.({
      key: spec.key,
      pct: Math.round(spec.progressStart + spec.progressSpan),
      stage: `${spec.stageLabel} (desde caché offline)`,
      fromCache: true,
      receivedBytes: cachedBytes.byteLength,
      totalBytes: cachedBytes.byteLength,
    });
    return { bytes: cachedBytes, fromCache: true };
  }

  // 2. If truly offline and not in cache, fail fast with a helpful message
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(
      `Sin conexión para descargar ${spec.stageLabel}. Activa «App / Offline» con señal antes de salir a terreno.`
    );
  }

  onProgress?.({
    key: spec.key,
    pct: Math.round(spec.progressStart),
    stage: spec.stageLabel,
    fromCache: false,
    receivedBytes: 0,
    totalBytes: spec.expectedBytes,
  });

  // 3. Download from network (primary server proxy -> HuggingFace fallback)
  let response: Response | null = null;
  let lastFetchError = '';
  for (const candidate of candidates) {
    try {
      const isCrossOrigin = /^https?:\/\//i.test(candidate);
      const res = await fetch(candidate, isCrossOrigin ? { mode: 'cors' } : undefined);
      if (res.ok) {
        response = res;
        break;
      }
      lastFetchError = `HTTP ${res.status}`;
    } catch (err) {
      lastFetchError = err instanceof Error ? err.message : 'Error de red';
    }
  }

  if (!response) {
    throw new Error(
      `No se pudo descargar ${spec.stageLabel} (${lastFetchError || 'red no disponible'})`
    );
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : spec.expectedBytes;

  let bytes: Uint8Array;
  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    let lastReport = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - lastReport > 140) {
          lastReport = now;
          const ratio = totalBytes > 0 ? Math.min(1, received / totalBytes) : 0.5;
          const mbRec = (received / (1024 * 1024)).toFixed(1);
          const mbTot = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(1) : '?';
          onProgress?.({
            key: spec.key,
            pct: Math.round(spec.progressStart + ratio * spec.progressSpan),
            stage: `${spec.stageLabel} (${mbRec} / ${mbTot} MB)`,
            fromCache: false,
            receivedBytes: received,
            totalBytes,
          });
        }
      }
    }

    bytes = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.byteLength;
    }
  } else {
    const buf = await response.arrayBuffer();
    bytes = new Uint8Array(buf);
  }

  // 4. Persist explicitly into Cache Storage (with IndexedDB fallback)
  await writeCachedBirdNetBytes(spec.key, spec.url, bytes, spec.mimeType);

  // If this is the labels file, also persist a structured JSON copy for offline reloads
  if (spec.key === 'labels') {
    const labelsText = new TextDecoder('utf-8').decode(bytes);
    await saveParsedLabelsJson(parseBirdNetLabelsText(labelsText));
  }

  onProgress?.({
    key: spec.key,
    pct: Math.round(spec.progressStart + spec.progressSpan),
    stage: `${spec.stageLabel} guardado offline`,
    fromCache: false,
    receivedBytes: bytes.byteLength,
    totalBytes: bytes.byteLength,
  });

  return { bytes, fromCache: false };
}

export function toStandaloneArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer as ArrayBuffer;
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}
