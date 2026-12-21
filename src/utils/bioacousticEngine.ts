import { Mp3Encoder } from '@breezystack/lamejs';
import type { SpeciesCardData } from '../types/species';

export interface AcousticSignature {
  minKhz: number;
  maxKhz: number;
  peakKhz: number;
  tonalityPref: number; // 0..1
  seasonMonths: number[]; // 1..12 active months in O'Higgins coastal dryland
  vocalGroup: 'ave' | 'anfibio' | 'mamifero' | 'reptil';
}

export const CORRIDOR_LOCALITIES: Array<{
  name: string;
  lat: number;
  lon: number;
  biome: string;
}> = [
  { name: 'Pañul', lat: -34.478018, lon: -71.956629, biome: 'Quebradas y alfarería de secano' },
  { name: 'Pueblo de Pañul', lat: -34.495489, lon: -71.96412, biome: 'Centro alfarero tradicional y quebradas de secano' },
  { name: 'Ciruelos', lat: -34.461778, lon: -71.972047, biome: 'Secano interior y espinales' },
  { name: 'Alto Ramírez', lat: -34.481844, lon: -71.904775, biome: 'Bosque esclerófilo relicto' },
  { name: 'Barrancas', lat: -34.501639, lon: -71.986232, biome: 'Salinas de Barrancas y estero Nilahue' },
  { name: 'Cáhuil', lat: -34.486898, lon: -72.009676, biome: 'Laguna salobre y salinas' },
  { name: 'Punta de Lobos', lat: -34.425527, lon: -72.047613, biome: 'Acantilados y litoral rocoso' },
  { name: 'Pichilemu', lat: -34.381661, lon: -72.015759, biome: 'Borde costero y humedales' },
];

const ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const SPRING_SUMMER_MONTHS = [9, 10, 11, 12, 1, 2, 3];

export const SPECIES_ACOUSTIC_SIGNATURES: Record<string, AcousticSignature> = {
  'ANIDA-01': { minKhz: 2.1, maxKhz: 4.4, peakKhz: 3.1, tonalityPref: 0.78, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-02': { minKhz: 2.9, maxKhz: 5.8, peakKhz: 4.1, tonalityPref: 0.66, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-03': { minKhz: 2.6, maxKhz: 5.3, peakKhz: 3.8, tonalityPref: 0.7, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-04': { minKhz: 2.8, maxKhz: 6.2, peakKhz: 4.4, tonalityPref: 0.85, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-05': { minKhz: 0.9, maxKhz: 2.6, peakKhz: 1.55, tonalityPref: 0.82, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-06': { minKhz: 0.6, maxKhz: 1.8, peakKhz: 1.05, tonalityPref: 0.84, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-07': { minKhz: 0.4, maxKhz: 1.6, peakKhz: 0.85, tonalityPref: 0.45, seasonMonths: ALL_MONTHS, vocalGroup: 'mamifero' },
  'ANIDA-08': { minKhz: 1.2, maxKhz: 3.4, peakKhz: 2.1, tonalityPref: 0.58, seasonMonths: ALL_MONTHS, vocalGroup: 'mamifero' },
  'ANIDA-09': { minKhz: 2.2, maxKhz: 6.4, peakKhz: 4.6, tonalityPref: 0.72, seasonMonths: ALL_MONTHS, vocalGroup: 'mamifero' },
  'ANIDA-10': { minKhz: 2.5, maxKhz: 5.4, peakKhz: 3.6, tonalityPref: 0.8, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-11': { minKhz: 2.1, maxKhz: 4.3, peakKhz: 3.0, tonalityPref: 0.76, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-12': { minKhz: 3.0, maxKhz: 5.8, peakKhz: 4.3, tonalityPref: 0.88, seasonMonths: SPRING_SUMMER_MONTHS, vocalGroup: 'ave' },
  'ANIDA-13': { minKhz: 1.8, maxKhz: 4.2, peakKhz: 2.8, tonalityPref: 0.5, seasonMonths: SPRING_SUMMER_MONTHS, vocalGroup: 'reptil' },
  'ANIDA-14': { minKhz: 0.5, maxKhz: 1.4, peakKhz: 0.9, tonalityPref: 0.4, seasonMonths: SPRING_SUMMER_MONTHS, vocalGroup: 'reptil' },
  'ANIDA-15': { minKhz: 2.2, maxKhz: 5.1, peakKhz: 3.45, tonalityPref: 0.86, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-16': { minKhz: 1.9, maxKhz: 4.5, peakKhz: 2.95, tonalityPref: 0.62, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-17': { minKhz: 0.5, maxKhz: 1.4, peakKhz: 0.95, tonalityPref: 0.75, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-18': { minKhz: 1.6, maxKhz: 3.5, peakKhz: 2.45, tonalityPref: 0.74, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-19': { minKhz: 1.8, maxKhz: 3.9, peakKhz: 2.65, tonalityPref: 0.82, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-20': { minKhz: 1.9, maxKhz: 4.1, peakKhz: 2.85, tonalityPref: 0.7, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-21': { minKhz: 0.4, maxKhz: 1.3, peakKhz: 0.78, tonalityPref: 0.52, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-22': { minKhz: 2.2, maxKhz: 4.8, peakKhz: 3.25, tonalityPref: 0.74, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-23': { minKhz: 0.8, maxKhz: 2.2, peakKhz: 1.35, tonalityPref: 0.45, seasonMonths: ALL_MONTHS, vocalGroup: 'mamifero' },
  'ANIDA-24': { minKhz: 0.4, maxKhz: 1.2, peakKhz: 0.75, tonalityPref: 0.68, seasonMonths: [7, 8, 9, 10, 11, 12, 1], vocalGroup: 'anfibio' },
  'ANIDA-25': { minKhz: 1.1, maxKhz: 2.7, peakKhz: 1.75, tonalityPref: 0.78, seasonMonths: [6, 7, 8, 9, 10, 11, 12], vocalGroup: 'anfibio' },
  'ANIDA-26': { minKhz: 1.2, maxKhz: 2.8, peakKhz: 1.9, tonalityPref: 0.65, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-27': { minKhz: 0.8, maxKhz: 2.4, peakKhz: 1.4, tonalityPref: 0.8, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-28': { minKhz: 2.0, maxKhz: 5.6, peakKhz: 3.7, tonalityPref: 0.83, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-29': { minKhz: 1.5, maxKhz: 3.9, peakKhz: 2.35, tonalityPref: 0.56, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-30': { minKhz: 0.3, maxKhz: 0.9, peakKhz: 0.55, tonalityPref: 0.88, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-31': { minKhz: 1.2, maxKhz: 3.4, peakKhz: 2.15, tonalityPref: 0.48, seasonMonths: ALL_MONTHS, vocalGroup: 'mamifero' },
  'ANIDA-32': { minKhz: 0.9, maxKhz: 2.8, peakKhz: 1.65, tonalityPref: 0.46, seasonMonths: ALL_MONTHS, vocalGroup: 'mamifero' },
  'ANIDA-33': { minKhz: 2.0, maxKhz: 4.9, peakKhz: 3.3, tonalityPref: 0.87, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
  'ANIDA-34': { minKhz: 1.8, maxKhz: 4.7, peakKhz: 3.05, tonalityPref: 0.6, seasonMonths: ALL_MONTHS, vocalGroup: 'ave' },
};

/**
 * Taxonomic synonyms between ANIDA's 34-species catalog and Cornell BirdNET V2.4 GLOBAL 6K labels.
 * Key = lowercased BirdNET V2.4 scientific name, Value = ANIDA species ID.
 */
export const BIRDNET_SCIENTIFIC_ALIASES: Record<string, string> = {
  'pyrope pyrope': 'ANIDA-11', // Diucón (Xolmis pyrope -> Pyrope pyrope in Clements/BirdNET 2.4)
  'bubo virginianus': 'ANIDA-30', // Tucúquere (grouped with Bubo virginianus in BirdNET 2.4 6K)
  'sturnella loyca': 'ANIDA-15', // Fallback synonym for Leistes loyca
};

/**
 * Re-exported Chilean / Pichilemu common names dictionary for BirdNET V2.4 species.
 */
export { CHILEAN_BIRDNET_COMMON_NAMES, getLocalChileanCommonNameSync } from './birdFieldGuide';

export interface GeoSeasonalContext {
  month: number;
  week: number; // BirdNET 1..48 week index
  lat: number;
  lon: number;
  hasRealGps: boolean;
  seasonLabel: string;
  nearestLocality: string;
  distanceKm: number | null;
  inOHigginsCorridor: boolean;
  coordsLabel: string;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function getSouthernSeason(month: number): string {
  if (month === 12 || month <= 2) return 'Verano austral';
  if (month >= 3 && month <= 5) return 'Otoño';
  if (month >= 6 && month <= 8) return 'Invierno';
  return 'Primavera';
}

export function getBirdNetWeekOfYear(now = new Date()): number {
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const diffMs = now.getTime() - startOfYear.getTime();
  const dayOfYear = Math.max(1, Math.min(366, Math.floor(diffMs / 86400000)));
  // BirdNET-Analyzer divides the year into 48 weeks (4 per month)
  return Math.max(1, Math.min(48, Math.ceil((dayOfYear / 366) * 48)));
}

export function buildGeoSeasonalContext(
  coords: { lat: number; lon: number } | null,
  now = new Date(),
  resolvedCustomLocality?: string | null
): GeoSeasonalContext {
  const month = now.getMonth() + 1;
  const week = getBirdNetWeekOfYear(now);
  const seasonLabel = `${MONTH_NAMES_ES[month - 1]} · ${getSouthernSeason(month)} (Sem. ${week}/48)`;

  if (!coords) {
    // Default fallback reference: Cáhuil coastal lagoon (-34.486898, -72.009676)
    return {
      month,
      week,
      lat: -34.486898,
      lon: -72.009676,
      hasRealGps: false,
      seasonLabel,
      nearestLocality: 'Cáhuil',
      distanceKm: null,
      inOHigginsCorridor: true,
      coordsLabel: 'Corredor Pañul – Ciruelos – Pichilemu (-34.49, -72.01)',
    };
  }

  let nearest = CORRIDOR_LOCALITIES[0];
  let bestDist = Infinity;
  for (const loc of CORRIDOR_LOCALITIES) {
    const d = haversineKm(coords.lat, coords.lon, loc.lat, loc.lon);
    if (d < bestDist) {
      bestDist = d;
      nearest = loc;
    }
  }

  const inOHigginsCorridor = bestDist <= 65;
  const nearestLocality = inOHigginsCorridor
    ? nearest.name
    : resolvedCustomLocality?.trim() ||
      `Lat: ${Math.abs(coords.lat).toFixed(3)}°S, Lon: ${Math.abs(coords.lon).toFixed(3)}°O`;

  return {
    month,
    week,
    lat: coords.lat,
    lon: coords.lon,
    hasRealGps: true,
    seasonLabel,
    nearestLocality,
    distanceKm: Number(bestDist.toFixed(1)),
    inOHigginsCorridor,
    coordsLabel: inOHigginsCorridor
      ? `GPS ${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)} · ${nearest.name}`
      : `GPS ${coords.lat.toFixed(3)}, ${coords.lon.toFixed(3)} (${bestDist.toFixed(0)} km del corredor O’Higgins)`,
  };
}

export interface FrameAcousticTelemetry {
  peakKhz: number;
  tonality: number; // 0..1
  energy: number; // 0..1
}

/**
 * Pure acoustic signal telemetry (peak kHz, tonality, energy) for the live spectrogram HUD.
 * Bird identification itself runs strictly through the BirdNET V2.4 neural network.
 */
export function computeFrameTelemetry(
  frequencyData: Uint8Array,
  sampleRate: number,
  fftSize: number
): FrameAcousticTelemetry {
  const binHz = sampleRate / fftSize;
  const minBin = Math.max(1, Math.floor(300 / binHz));
  const maxBin = Math.min(frequencyData.length - 1, Math.ceil(8500 / binHz));

  let peakVal = 0;
  let peakBin = minBin;
  let magSum = 0;
  let squaredSum = 0;

  for (let i = minBin; i <= maxBin; i++) {
    const mag = frequencyData[i] / 255;
    if (mag > peakVal) {
      peakVal = mag;
      peakBin = i;
    }
    magSum += mag;
    squaredSum += mag * mag;
  }

  const binCount = Math.max(1, maxBin - minBin + 1);
  const peakKhz = (peakBin * binHz) / 1000;
  const meanMag = magSum / binCount;
  const energy = Math.min(1, peakVal * 0.68 + Math.sqrt(squaredSum / binCount) * 0.65);
  const peakToMean = meanMag > 0.005 ? peakVal / meanMag : 0;
  const tonality = Math.max(0, Math.min(1, (peakToMean - 1.4) / 7.5));

  return {
    peakKhz: Number(peakKhz.toFixed(2)),
    tonality: Number(tonality.toFixed(2)),
    energy: Number(energy.toFixed(2)),
  };
}

/**
 * Resample arbitrary mono Float32 PCM array to 48,000 Hz using linear interpolation.
 */
export function resampleMonoPcmTo48kHz(
  input: Float32Array,
  srcSampleRate: number
): Float32Array {
  if (input.length === 0 || srcSampleRate <= 0) return new Float32Array(0);
  if (srcSampleRate === 48000) {
    return input;
  }
  const ratio = srcSampleRate / 48000;
  const targetLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(targetLen);
  const lastIdx = input.length - 1;

  for (let i = 0; i < targetLen; i++) {
    const srcPos = i * ratio;
    const i0 = Math.floor(srcPos);
    const i1 = Math.min(lastIdx, i0 + 1);
    const frac = srcPos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

/**
 * Extracts the latest `windowSec` (default 3.0 s -> 144,000 samples @ 48 kHz) from live PCM chunks.
 * Returns null if fewer than `windowSec` seconds have been recorded so far.
 */
export function extractLatestResampled48kHzWindow(
  chunks: Float32Array[],
  srcSampleRate: number,
  windowSec = 3.0
): Float32Array | null {
  if (chunks.length === 0 || srcSampleRate <= 0) return null;
  const neededSrcSamples = Math.round(srcSampleRate * windowSec);
  let available = 0;
  for (let i = chunks.length - 1; i >= 0; i--) {
    available += chunks[i].length;
    if (available >= neededSrcSamples) break;
  }
  if (available < neededSrcSamples) return null;

  // Gather exact trailing `neededSrcSamples`
  const rawWindow = new Float32Array(neededSrcSamples);
  let writeCursor = neededSrcSamples;
  for (let i = chunks.length - 1; i >= 0 && writeCursor > 0; i--) {
    const chunk = chunks[i];
    if (chunk.length <= writeCursor) {
      writeCursor -= chunk.length;
      rawWindow.set(chunk, writeCursor);
    } else {
      const sliceStart = chunk.length - writeCursor;
      rawWindow.set(chunk.subarray(sliceStart), 0);
      writeCursor = 0;
    }
  }

  const resampled = resampleMonoPcmTo48kHz(rawWindow, srcSampleRate);
  const targetSamples = Math.round(48000 * windowSec); // 144000
  if (resampled.length === targetSamples) return resampled;

  const exact = new Float32Array(targetSamples);
  exact.set(resampled.subarray(0, Math.min(resampled.length, targetSamples)));
  return exact;
}

export function extractPcmSegment(
  chunks: Float32Array[],
  sampleRate: number,
  startSec: number,
  endSec: number
): Float32Array {
  if (chunks.length === 0 || sampleRate <= 0) return new Float32Array(0);
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const endSample = Math.max(startSample, Math.floor(endSec * sampleRate));

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const clampedEnd = Math.min(totalLength, endSample);
  if (clampedEnd <= startSample) return new Float32Array(0);

  const out = new Float32Array(clampedEnd - startSample);
  let cursor = 0;
  let outPos = 0;

  for (const chunk of chunks) {
    const chunkStart = cursor;
    const chunkEnd = cursor + chunk.length;
    if (chunkEnd > startSample && chunkStart < clampedEnd) {
      const localStart = Math.max(0, startSample - chunkStart);
      const localEnd = Math.min(chunk.length, clampedEnd - chunkStart);
      out.set(chunk.subarray(localStart, localEnd), outPos);
      outPos += localEnd - localStart;
    }
    cursor = chunkEnd;
    if (cursor >= clampedEnd) break;
  }

  return out;
}

export function encodeWavBlob(chunks: Float32Array[], sampleRate: number): Blob {
  const totalSamples = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const dataLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const clamped = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export function resolveAnidaSpeciesFromBirdNet(
  scientificName: string,
  speciesList: SpeciesCardData[]
): SpeciesCardData | null {
  const normalized = scientificName.trim().toLowerCase();
  const aliasId = BIRDNET_SCIENTIFIC_ALIASES[normalized];
  if (aliasId) {
    const aliasMatch = speciesList.find((sp) => sp.id === aliasId);
    if (aliasMatch) return aliasMatch;
  }
  return (
    speciesList.find((sp) => sp.scientificName.trim().toLowerCase() === normalized) ?? null
  );
}

/**
 * Downsamples live/recorded chunks to 24 kHz mono 16-bit WAV (~48 KB/s) for lightweight online sharing
 * while keeping bird vocalizations up to 12 kHz crystal clear across iOS Safari, Android & Desktop.
 */
export function encodeCompactSharedWavBlob(
  chunks: Float32Array[],
  srcSampleRate: number,
  targetRate = 24000
): Blob {
  if (chunks.length === 0 || srcSampleRate <= 0) {
    return new Blob([], { type: 'audio/wav' });
  }
  const totalSrcSamples = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalSrcSamples);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  if (srcSampleRate <= targetRate) {
    return encodeWavBlob([merged], srcSampleRate);
  }

  const ratio = srcSampleRate / targetRate;
  const targetLen = Math.max(1, Math.round(merged.length / ratio));
  const resampled = new Float32Array(targetLen);
  const lastIdx = merged.length - 1;
  for (let i = 0; i < targetLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(lastIdx, i0 + 1);
    const frac = pos - i0;
    resampled[i] = merged[i0] * (1 - frac) + merged[i1] * frac;
  }

  return encodeWavBlob([resampled], targetRate);
}

/**
 * Encodes live/recorded mono audio chunks into lightweight MP3 (32 kHz, 96 kbps ~12 KB/s)
 * compatible across iOS Safari, Android Chrome, Windows, and macOS.
 * Preserves bird vocalizations up to 16 kHz while cutting file size ~8x compared to WAV.
 */
export function encodeMp3Blob(
  chunks: Float32Array[],
  srcSampleRate: number,
  targetRate = 32000,
  kbps = 96
): Blob {
  if (chunks.length === 0 || srcSampleRate <= 0) {
    return new Blob([], { type: 'audio/mpeg' });
  }

  try {
    const totalSrcSamples = chunks.reduce((acc, c) => acc + c.length, 0);
    if (totalSrcSamples === 0) {
      return new Blob([], { type: 'audio/mpeg' });
    }

    const merged = new Float32Array(totalSrcSamples);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    // MPEG-1 Layer III standard rates: 32000, 44100, 48000 Hz
    const safeTargetRate =
      targetRate === 48000 || targetRate === 44100 || targetRate === 32000 ? targetRate : 32000;

    let resampled: Float32Array;
    if (srcSampleRate === safeTargetRate) {
      resampled = merged;
    } else {
      const ratio = srcSampleRate / safeTargetRate;
      const targetLen = Math.max(1, Math.round(merged.length / ratio));
      resampled = new Float32Array(targetLen);
      const lastIdx = merged.length - 1;
      for (let i = 0; i < targetLen; i++) {
        const pos = i * ratio;
        const i0 = Math.floor(pos);
        const i1 = Math.min(lastIdx, i0 + 1);
        const frac = pos - i0;
        resampled[i] = merged[i0] * (1 - frac) + merged[i1] * frac;
      }
    }

    const pcm16 = new Int16Array(resampled.length);
    for (let i = 0; i < resampled.length; i++) {
      const clamped = Math.max(-1, Math.min(1, resampled[i]));
      pcm16[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    }

    const encoder = new Mp3Encoder(1, safeTargetRate, kbps);
    const mp3Buffers: ArrayBuffer[] = [];
    const frameBlock = 1152;

    for (let i = 0; i < pcm16.length; i += frameBlock) {
      const chunk = pcm16.subarray(i, Math.min(pcm16.length, i + frameBlock));
      const encoded = encoder.encodeBuffer(chunk);
      if (encoded.length > 0) {
        const copy = new Uint8Array(encoded.length);
        copy.set(encoded);
        mp3Buffers.push(copy.buffer);
      }
    }

    const tail = encoder.flush();
    if (tail.length > 0) {
      const copy = new Uint8Array(tail.length);
      copy.set(tail);
      mp3Buffers.push(copy.buffer);
    }

    return new Blob(mp3Buffers, { type: 'audio/mpeg' });
  } catch {
    // Fallback cleanly to compact WAV only if MP3 encoder encounters an edge case
    return encodeCompactSharedWavBlob(chunks, srcSampleRate, 24000);
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo codificar el audio.'));
    reader.readAsDataURL(blob);
  });
}

import { BIRD_WILDLIFE_PHOTOS, SAFE_BIRD_FALLBACK_SVG } from './birdFieldGuide';

export function getReliableBirdPhotoUrl(scientificName: string, _legacyFallbackUrl?: string): string {
  const norm = (scientificName || '').trim().toLowerCase();
  if (BIRD_WILDLIFE_PHOTOS[norm]) return BIRD_WILDLIFE_PHOTOS[norm];
  for (const [key, url] of Object.entries(BIRD_WILDLIFE_PHOTOS)) {
    if (norm.includes(key) || key.includes(norm)) {
      return url;
    }
  }
  return SAFE_BIRD_FALLBACK_SVG;
}


