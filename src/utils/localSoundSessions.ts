import type { SoundSessionSpeciesEntry } from '../types/species';

export interface LocalSoundSessionRecord {
  id: string;
  title: string;
  locality: string;
  lat: number | null;
  lng: number | null;
  week: number;
  durationSec: number;
  recordedAt: string;
  authorLabel: string;
  audioBlob: Blob;
  audioMimeType: string;
  species: SoundSessionSpeciesEntry[];
}

const DB_NAME = 'anida_local_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'sound_sessions';

const memoryFallback = new Map<string, LocalSoundSessionRecord>();

function openAudioDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('recordedAt', 'recordedAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function normalizeRecord(raw: LocalSoundSessionRecord): LocalSoundSessionRecord {
  const mime = raw.audioMimeType || raw.audioBlob?.type || 'audio/mpeg';
  const blob =
    raw.audioBlob instanceof Blob
      ? raw.audioBlob
      : new Blob([raw.audioBlob as unknown as BlobPart], { type: mime });
  return {
    ...raw,
    audioBlob: blob,
    audioMimeType: mime,
    species: Array.isArray(raw.species) ? raw.species : [],
  };
}

export async function listLocalSoundSessions(): Promise<LocalSoundSessionRecord[]> {
  const db = await openAudioDb();
  if (!db) {
    return Array.from(memoryFallback.values()).sort((a, b) =>
      b.recordedAt.localeCompare(a.recordedAt)
    );
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result)
          ? (req.result as LocalSoundSessionRecord[]).map(normalizeRecord)
          : [];
        rows.sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
        resolve(rows);
      };
      req.onerror = () => {
        resolve(
          Array.from(memoryFallback.values()).sort((a, b) =>
            b.recordedAt.localeCompare(a.recordedAt)
          )
        );
      };
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function getLocalSoundSession(id: string): Promise<LocalSoundSessionRecord | null> {
  if (!id) return null;
  const db = await openAudioDb();
  if (!db) {
    return memoryFallback.get(id) ?? null;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const row = req.result as LocalSoundSessionRecord | undefined;
        resolve(row ? normalizeRecord(row) : null);
      };
      req.onerror = () => resolve(memoryFallback.get(id) ?? null);
      tx.oncomplete = () => db.close();
    } catch {
      db.close();
      resolve(memoryFallback.get(id) ?? null);
    }
  });
}

export async function saveLocalSoundSession(
  record: LocalSoundSessionRecord
): Promise<LocalSoundSessionRecord> {
  const normalized = normalizeRecord(record);
  memoryFallback.set(normalized.id, normalized);

  const db = await openAudioDb();
  if (!db) return normalized;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(normalized);
      tx.oncomplete = () => {
        db.close();
        resolve(normalized);
      };
      tx.onerror = () => {
        db.close();
        resolve(normalized);
      };
    } catch {
      db.close();
      resolve(normalized);
    }
  });
}

export async function deleteLocalSoundSession(id: string): Promise<void> {
  memoryFallback.delete(id);
  const db = await openAudioDb();
  if (!db) return;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function getAudioExtension(mimeOrBlob: string | Blob): 'mp3' | 'wav' {
  const mime = typeof mimeOrBlob === 'string' ? mimeOrBlob : mimeOrBlob.type;
  return mime.toLowerCase().includes('wav') ? 'wav' : 'mp3';
}

export function buildLocalAudioFilename(
  label: string,
  mimeOrBlob: string | Blob
): string {
  const ext = getAudioExtension(mimeOrBlob);
  const slug = (label || 'ANIDA-campo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${slug || 'anida-campo'}.${ext}`;
}

export function triggerLocalBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
