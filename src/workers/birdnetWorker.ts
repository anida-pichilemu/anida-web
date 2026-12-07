import * as ort from 'onnxruntime-web/wasm';
import { CHILEAN_BIRD_SCIENTIFIC_SET } from '../data/chileanBirds';

export const BIRDNET_MODEL_URLS = {
  audioModel: '/api/birdnet-asset?file=audio',
  audioModelFallback:
    'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/BirdNET_v2.4_int8_arm_foldconv.onnx',
  metaModel: '/api/birdnet-asset?file=meta',
  metaModelFallback:
    'https://huggingface.co/justinchuby/BirdNET-onnx/resolve/main/birdnet_data_model.onnx',
  labels: '/api/birdnet-asset?file=labels',
  labelsFallback: 'https://huggingface.co/tphakala/BirdNET-v2.4/resolve/main/labels.txt',
  ortWasmBinary:
    'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm',
} as const;

const CACHE_NAME = 'anida-birdnet-v24-cache-v1';

// BirdNET-v2.4 non-avian classes filtered from wildlife cards (reported quietly as ambient tag)
const NON_BIRD_CLASS_SET = new Set([
  'dog',
  'engine',
  'environmental',
  'fireworks',
  'gun',
  'human non-vocal',
  'human vocal',
  'human whistle',
  'power tools',
  'siren',
]);

export interface BirdNetParsedLabel {
  raw: string;
  scientificName: string;
  commonNameEn: string;
  isNonBirdNoise: boolean;
}

export interface BirdNetPredictionItem {
  classIndex: number;
  scientificName: string;
  commonNameEn: string;
  confidence: number; // 0..1 calibrated sigmoid confidence
  rawScore: number; // 0..1 raw neural probability before location weighting
  occurrenceProb: number | null; // 0..1 from MData geographic+seasonal model
}

export interface BirdNetInferenceResult {
  requestId: number;
  inferenceMs: number;
  predictions: BirdNetPredictionItem[];
  ambientNoiseLabel: string | null;
}

export interface BirdNetExpectedSpeciesItem {
  classIndex: number;
  scientificName: string;
  commonNameEn: string;
  occurrenceProb: number;
}

type WorkerIncomingMessage =
  | { type: 'check_cache' }
  | { type: 'init' }
  | { type: 'update_location'; lat: number; lon: number; week: number }
  | {
      type: 'infer';
      requestId: number;
      pcm48k: Float32Array;
      useLocationFilter: boolean;
      sensitivity: number;
      minConfidence: number;
      locationThreshold: number;
      topK: number;
    }
  | { type: 'clear_cache' };

let audioSession: ort.InferenceSession | null = null;
let metaSession: ort.InferenceSession | null = null;
let parsedLabels: BirdNetParsedLabel[] = [];
let cachedOccurrenceMask: Float32Array | null = null;
let lastMetaKey = '';
let initPromise: Promise<void> | null = null;

function postMsg(payload: unknown): void {
  self.postMessage(payload);
}

async function fetchCachedBytes(
  url: string,
  expectedBytes: number,
  stageLabel: string,
  progressStart: number,
  progressSpan: number,
  mimeType: string,
  fallbackUrl?: string
): Promise<Uint8Array> {
  const hasCacheApi = typeof caches !== 'undefined';
  const candidateUrls = fallbackUrl ? [url, fallbackUrl] : [url];

  if (hasCacheApi) {
    try {
      const cache = await caches.open(CACHE_NAME);
      for (const candidate of candidateUrls) {
        const hit = await cache.match(candidate);
        if (hit) {
          const buf = await hit.arrayBuffer();
          if (buf.byteLength > 0) {
            postMsg({
              type: 'progress',
              pct: Math.round(progressStart + progressSpan),
              stage: `${stageLabel} (desde caché offline)`,
              fromCache: true,
            });
            return new Uint8Array(buf);
          }
        }
      }
    } catch {
      // Cache lookup failed cleanly; fallback to network
    }
  }

  postMsg({
    type: 'progress',
    pct: Math.round(progressStart),
    stage: stageLabel,
    fromCache: false,
  });

  let response: Response | null = null;
  let lastFetchError = '';
  for (const candidate of candidateUrls) {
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
    throw new Error(`No se pudo descargar ${stageLabel} (${lastFetchError || 'red no disponible'})`);
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : expectedBytes;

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
        const now = performance.now();
        if (now - lastReport > 140) {
          lastReport = now;
          const ratio = totalBytes > 0 ? Math.min(1, received / totalBytes) : 0.5;
          const mbRec = (received / (1024 * 1024)).toFixed(1);
          const mbTot = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(1) : '?';
          postMsg({
            type: 'progress',
            pct: Math.round(progressStart + ratio * progressSpan),
            stage: `${stageLabel} (${mbRec} / ${mbTot} MB)`,
            fromCache: false,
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

  if (hasCacheApi) {
    try {
      const cache = await caches.open(CACHE_NAME);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      await cache.put(
        url,
        new Response(copy.buffer, {
          status: 200,
          headers: { 'Content-Type': mimeType },
        })
      );
    } catch {
      // Quota or private-browsing storage guard
    }
  }

  postMsg({
    type: 'progress',
    pct: Math.round(progressStart + progressSpan),
    stage: `${stageLabel} completado`,
    fromCache: false,
  });

  return bytes;
}

async function checkOfflineCache(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(CACHE_NAME);
    const [hasAudio, hasAudioFb, hasMeta, hasMetaFb, hasLabels, hasLabelsFb] = await Promise.all([
      cache.match(BIRDNET_MODEL_URLS.audioModel),
      cache.match(BIRDNET_MODEL_URLS.audioModelFallback),
      cache.match(BIRDNET_MODEL_URLS.metaModel),
      cache.match(BIRDNET_MODEL_URLS.metaModelFallback),
      cache.match(BIRDNET_MODEL_URLS.labels),
      cache.match(BIRDNET_MODEL_URLS.labelsFallback),
    ]);
    return Boolean((hasAudio || hasAudioFb) && (hasMeta || hasMetaFb) && (hasLabels || hasLabelsFb));
  } catch {
    return false;
  }
}

async function ensureInitialized(): Promise<void> {
  if (audioSession && metaSession && parsedLabels.length > 0) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;

      // Warm ORT WASM runtime into Cache Storage cleanly for offline PWA
      const wasmBytes = await fetchCachedBytes(
        BIRDNET_MODEL_URLS.ortWasmBinary,
        2_800_000,
        'Preparando motor WebAssembly SIMD',
        2,
        8,
        'application/wasm'
      );
      if (wasmBytes && wasmBytes.byteLength > 0) {
        ort.env.wasm.wasmBinary = wasmBytes.buffer;
      }

      const labelsBytes = await fetchCachedBytes(
        BIRDNET_MODEL_URLS.labels,
        290_000,
        'Cargando taxonomía global (6.522 especies)',
        12,
        6,
        'text/plain; charset=utf-8',
        BIRDNET_MODEL_URLS.labelsFallback
      );
      const labelsText = new TextDecoder('utf-8').decode(labelsBytes);
      parsedLabels = labelsText
        .trim()
        .split(/\r?\n/)
        .map((line) => {
          const clean = line.trim();
          const sepIdx = clean.indexOf('_');
          const scientificName = sepIdx >= 0 ? clean.slice(0, sepIdx).trim() : clean;
          const commonNameEn = sepIdx >= 0 ? clean.slice(sepIdx + 1).trim() : clean;
          return {
            raw: clean,
            scientificName,
            commonNameEn,
            isNonBirdNoise: NON_BIRD_CLASS_SET.has(scientificName.toLowerCase()),
          };
        });

      const metaBytes = await fetchCachedBytes(
        BIRDNET_MODEL_URLS.metaModel,
        14_100_000,
        'Descargando filtro geográfico MData V2.4',
        18,
        24,
        'application/octet-stream',
        BIRDNET_MODEL_URLS.metaModelFallback
      );

      const audioBytes = await fetchCachedBytes(
        BIRDNET_MODEL_URLS.audioModel,
        32_260_000,
        'Descargando red neuronal BirdNET V2.4 (6K)',
        42,
        48,
        'application/octet-stream',
        BIRDNET_MODEL_URLS.audioModelFallback
      );

      postMsg({
        type: 'progress',
        pct: 93,
        stage: 'Compilando grafos neuronales en memoria...',
        fromCache: false,
      });

      metaSession = await ort.InferenceSession.create(metaBytes, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });

      audioSession = await ort.InferenceSession.create(audioBytes, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });

      postMsg({
        type: 'progress',
        pct: 100,
        stage: 'BirdNET V2.4 operativo',
        fromCache: true,
      });

      postMsg({
        type: 'ready',
        totalClasses: parsedLabels.length,
        cachedOffline: true,
      });
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

async function computeLocationMask(lat: number, lon: number, week: number): Promise<void> {
  if (!metaSession) return;
  const roundedKey = `${lat.toFixed(2)}:${lon.toFixed(2)}:${week}`;
  if (cachedOccurrenceMask && lastMetaKey === roundedKey) return;

  const inputName = metaSession.inputNames[0];
  const outputName = metaSession.outputNames[0];
  const tensor = new ort.Tensor('float32', new Float32Array([lat, lon, week]), [1, 3]);
  const res = await metaSession.run({ [inputName]: tensor });
  const rawData = res[outputName].data as Float32Array;
  const copy = new Float32Array(rawData.length);
  copy.set(rawData);
  cachedOccurrenceMask = copy;
  lastMetaKey = roundedKey;

  const expectedList: BirdNetExpectedSpeciesItem[] = [];
  for (let i = 0; i < parsedLabels.length && i < copy.length; i++) {
    const lbl = parsedLabels[i];
    if (lbl.isNonBirdNoise) continue;
    if (!CHILEAN_BIRD_SCIENTIFIC_SET.has(lbl.scientificName.toLowerCase())) continue;
    if (copy[i] >= 0.03) {
      expectedList.push({
        classIndex: i,
        scientificName: lbl.scientificName,
        commonNameEn: lbl.commonNameEn,
        occurrenceProb: Number(copy[i].toFixed(3)),
      });
    }
  }
  expectedList.sort((a, b) => b.occurrenceProb - a.occurrenceProb);

  postMsg({
    type: 'location_mask',
    lat,
    lon,
    week,
    expectedCount: expectedList.length,
    topExpected: expectedList.slice(0, 18),
  });
}

self.onmessage = async (event: MessageEvent<WorkerIncomingMessage>) => {
  const msg = event.data;

  try {
    if (msg.type === 'check_cache') {
      const cached = await checkOfflineCache();
      postMsg({ type: 'cache_status', cachedOffline: cached });
      return;
    }

    if (msg.type === 'clear_cache') {
      if (typeof caches !== 'undefined') {
        await caches.delete(CACHE_NAME);
      }
      audioSession = null;
      metaSession = null;
      cachedOccurrenceMask = null;
      initPromise = null;
      postMsg({ type: 'cache_status', cachedOffline: false });
      return;
    }

    if (msg.type === 'init') {
      await ensureInitialized();
      return;
    }

    if (msg.type === 'update_location') {
      await ensureInitialized();
      await computeLocationMask(msg.lat, msg.lon, msg.week);
      return;
    }

    if (msg.type === 'infer') {
      await ensureInitialized();
      if (!audioSession) return;

      const t0 = performance.now();
      const inputName = audioSession.inputNames[0];
      const outputName = audioSession.outputNames[0];

      const pcm = msg.pcm48k;
      const tensor = new ort.Tensor('float32', pcm, [1, 144000]);
      const outputs = await audioSession.run({ [inputName]: tensor });
      const logits = outputs[outputName].data as Float32Array;
      const inferenceMs = Math.round(performance.now() - t0);

      const sensitivity = Math.max(0.5, Math.min(1.5, msg.sensitivity || 1.0));
      const minConf = Math.max(0.05, Math.min(0.95, msg.minConfidence || 0.22));
      const locThresh = msg.locationThreshold ?? 0.03;

      let bestNoiseConf = 0;
      let ambientNoiseLabel: string | null = null;
      const candidates: BirdNetPredictionItem[] = [];

      for (let i = 0; i < logits.length && i < parsedLabels.length; i++) {
        // BirdNET calibrated sigmoid with sensitivity slope
        const logit = logits[i];
        const rawScore = 1 / (1 + Math.exp(-sensitivity * logit));
        if (rawScore < 0.08) continue;

        const lbl = parsedLabels[i];
        if (lbl.isNonBirdNoise) {
          if (rawScore > bestNoiseConf && rawScore >= 0.35) {
            bestNoiseConf = rawScore;
            ambientNoiseLabel = lbl.commonNameEn;
          }
          continue;
        }

        const sciLower = lbl.scientificName.toLowerCase();
        const isChileanBird = CHILEAN_BIRD_SCIENTIFIC_SET.has(sciLower);
        if (msg.useLocationFilter && !isChileanBird) {
          // Strict Chile-only gate: reject Eurasian, Australian, North American exotics & non-avian fauna
          continue;
        }

        let occProb: number | null = null;
        let finalScore = rawScore;

        if (msg.useLocationFilter && cachedOccurrenceMask && i < cachedOccurrenceMask.length) {
          occProb = cachedOccurrenceMask[i];
          if (occProb < locThresh) {
            // Keep Chilean resident/migratory birds with modest territorial attenuation rather than dropping them
            finalScore = rawScore * 0.85;
          } else {
            // Smooth BirdNET territorial weighting favoring regional Chilean occurrence
            finalScore = rawScore * (0.86 + 0.14 * Math.min(1, occProb / 0.22));
          }
        }

        if (finalScore >= minConf) {
          candidates.push({
            classIndex: i,
            scientificName: lbl.scientificName,
            commonNameEn: lbl.commonNameEn,
            confidence: Math.min(0.999, finalScore),
            rawScore,
            occurrenceProb: occProb,
          });
        }
      }

      candidates.sort((a, b) => b.confidence - a.confidence);
      const top = candidates.slice(0, msg.topK || 3);

      const result: BirdNetInferenceResult = {
        requestId: msg.requestId,
        inferenceMs,
        predictions: top,
        ambientNoiseLabel,
      };

      postMsg({ type: 'inference_result', result });
    }
  } catch (err) {
    postMsg({
      type: 'error',
      message: err instanceof Error ? err.message : 'Error ejecutando BirdNET V2.4',
    });
  }
};
