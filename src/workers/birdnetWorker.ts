import * as ort from 'onnxruntime-web/wasm';
import { CHILEAN_BIRD_SCIENTIFIC_SET } from '../data/chileanBirds';
import {
  BIRDNET_ASSET_SPECS,
  BIRDNET_MODEL_URLS,
  clearBirdNetOfflineCache,
  fetchAndCacheBirdNetAsset,
  isBirdNetFullyCached,
  parseBirdNetLabelsText,
  readParsedLabelsJson,
  saveParsedLabelsJson,
  toStandaloneArrayBuffer,
} from '../utils/birdnetOfflineCache';

export { BIRDNET_MODEL_URLS };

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
let ortMjsBlobUrl: string | null = null;

function postMsg(payload: unknown): void {
  self.postMessage(payload);
}

function reportProgress(pct: number, stage: string, fromCache: boolean): void {
  postMsg({ type: 'progress', pct, stage, fromCache });
}

async function ensureInitialized(): Promise<void> {
  if (audioSession && metaSession && parsedLabels.length > 0) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;

      // 1. Load Emscripten JS loader (.mjs) from local cache first and serve via Blob URL
      const { bytes: mjsBytes } = await fetchAndCacheBirdNetAsset(
        BIRDNET_ASSET_SPECS.ortMjs,
        (info) => reportProgress(info.pct, info.stage, info.fromCache)
      );
      if (ortMjsBlobUrl) {
        URL.revokeObjectURL(ortMjsBlobUrl);
      }
      ortMjsBlobUrl = URL.createObjectURL(
        new Blob([toStandaloneArrayBuffer(mjsBytes)], { type: 'text/javascript' })
      );
      ort.env.wasm.wasmPaths = { mjs: ortMjsBlobUrl };

      // 2. Load WebAssembly binary (.wasm) from local cache first and pass in-memory buffer
      const { bytes: wasmBytes } = await fetchAndCacheBirdNetAsset(
        BIRDNET_ASSET_SPECS.ortWasm,
        (info) => reportProgress(info.pct, info.stage, info.fromCache)
      );
      ort.env.wasm.wasmBinary = toStandaloneArrayBuffer(wasmBytes);

      // 3. Load species labels directly from cached JSON first (zero network), else fetch & cache both .txt + JSON
      let labelEntries = await readParsedLabelsJson();
      if (labelEntries && labelEntries.length > 0) {
        reportProgress(24, 'Cargando etiquetas JSON (desde caché offline)', true);
      } else {
        const { bytes: labelsBytes } = await fetchAndCacheBirdNetAsset(
          BIRDNET_ASSET_SPECS.labels,
          (info) => reportProgress(info.pct, info.stage, info.fromCache)
        );
        const labelsText = new TextDecoder('utf-8').decode(labelsBytes);
        labelEntries = parseBirdNetLabelsText(labelsText);
        await saveParsedLabelsJson(labelEntries);
      }
      parsedLabels = labelEntries.map((entry) => ({
        raw: entry.raw,
        scientificName: entry.scientificName,
        commonNameEn: entry.commonNameEn,
        isNonBirdNoise: NON_BIRD_CLASS_SET.has(entry.scientificName.toLowerCase()),
      }));

      // 4. Load MData geographic filter (.onnx) strictly cache-first
      const { bytes: metaBytes } = await fetchAndCacheBirdNetAsset(
        BIRDNET_ASSET_SPECS.meta,
        (info) => reportProgress(info.pct, info.stage, info.fromCache)
      );

      // 5. Load BirdNET V2.4 audio classifier (.onnx) strictly cache-first
      const { bytes: audioBytes } = await fetchAndCacheBirdNetAsset(
        BIRDNET_ASSET_SPECS.audio,
        (info) => reportProgress(info.pct, info.stage, info.fromCache)
      );

      reportProgress(93, 'Compilando grafos neuronales desde caché...', true);

      metaSession = await ort.InferenceSession.create(metaBytes, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });

      audioSession = await ort.InferenceSession.create(audioBytes, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });

      reportProgress(100, 'BirdNET V2.4 operativo offline', true);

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
      const cached = await isBirdNetFullyCached();
      postMsg({ type: 'cache_status', cachedOffline: cached });
      return;
    }

    if (msg.type === 'clear_cache') {
      await clearBirdNetOfflineCache();
      if (ortMjsBlobUrl) {
        URL.revokeObjectURL(ortMjsBlobUrl);
        ortMjsBlobUrl = null;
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
