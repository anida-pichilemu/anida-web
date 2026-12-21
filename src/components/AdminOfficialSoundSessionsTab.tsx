import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ExternalLink,
  Loader2,
  MapPin,
  Mic,
  Search,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { OnlineSoundSessionRecord, SpeciesCardData } from '../types/species';

interface AdminOfficialSoundSessionsTabProps {
  adminKey: string;
  catalog: SpeciesCardData[];
  sessions: OnlineSoundSessionRecord[];
  onSessionsChanged: (sessions: OnlineSoundSessionRecord[]) => void;
  onAuthExpired: () => void;
}

const CORRIDOR_COORDS: Array<{ locality: string; lat: number; lng: number }> = [
  { locality: 'Ciruelos', lat: -34.461778, lng: -71.972047 },
  { locality: 'Pueblo de Pañul', lat: -34.495489, lng: -71.96412 },
  { locality: 'Pañul', lat: -34.478018, lng: -71.956629 },
  { locality: 'Alto Ramírez', lat: -34.481844, lng: -71.904775 },
  { locality: 'Barrancas', lat: -34.484722, lng: -71.964722 },
  { locality: 'Cáhuil', lat: -34.486898, lng: -72.009676 },
  { locality: 'Punta de Lobos', lat: -34.4261, lng: -72.0442 },
  { locality: 'Pichilemu', lat: -34.3879, lng: -72.0048 },
];

export const AdminOfficialSoundSessionsTab: React.FC<AdminOfficialSoundSessionsTabProps> = ({
  adminKey,
  catalog,
  sessions,
  onSessionsChanged,
  onAuthExpired,
}) => {
  const [title, setTitle] = useState('');
  const [locality, setLocality] = useState('Cáhuil');
  const [latText, setLatText] = useState('-34.486898');
  const [lngText, setLngText] = useState('-72.009676');
  const [durationSec, setDurationSec] = useState(30);
  const [audioUrl, setAudioUrl] = useState('');
  const [selectedSpeciesIds, setSelectedSpeciesIds] = useState<string[]>([]);
  const [speciesFilter, setSpeciesFilter] = useState('');

  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredSpecies = useMemo(() => {
    const q = speciesFilter.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (sp) =>
        sp.commonName.toLowerCase().includes(q) ||
        sp.scientificName.toLowerCase().includes(q) ||
        sp.plateNumber.includes(q)
    );
  }, [catalog, speciesFilter]);

  const handleLocalityChange = (nextLoc: string) => {
    setLocality(nextLoc);
    const preset = CORRIDOR_COORDS.find((c) => c.locality === nextLoc);
    if (preset) {
      setLatText(String(preset.lat));
      setLngText(String(preset.lng));
    }
  };

  const toggleSpecies = (id: string) => {
    setSelectedSpeciesIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const detectDurationFromAudio = (url: string) => {
    try {
      const audio = new Audio();
      audio.preload = 'metadata';
      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDurationSec(Math.max(1, Math.round(audio.duration)));
        }
      };
      audio.src = url;
    } catch {
      // Keep manual duration
    }
  };

  const handleUploadMp3ToR2 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (
      !lowerName.endsWith('.mp3') &&
      !file.type.includes('audio')
    ) {
      setStatusMsg({
        ok: false,
        text: 'Selecciona un archivo de audio .mp3 válido para subir a R2.',
      });
      return;
    }

    setUploadingAudio(true);
    setUploadPct(0);
    setStatusMsg(null);
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    const CHUNK_SIZE = 768 * 1024;
    const mimeType = file.type || 'audio/mpeg';

    try {
      let resultUrl = '';
      if (file.size <= CHUNK_SIZE) {
        const res = await fetch(
          `/api?action=admin-upload-media&filename=${encodeURIComponent(file.name)}&mimeType=${encodeURIComponent(mimeType)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
              'x-admin-key': adminKey,
            },
            body: file,
          }
        );
        if (res.status === 403) {
          onAuthExpired();
          return;
        }
        const data = (await res.json()) as { ok?: boolean; url?: string; message?: string };
        if (!res.ok || !data.ok || !data.url) {
          setStatusMsg({
            ok: false,
            text: data.message || `No se pudo subir el audio (HTTP ${res.status}).`,
          });
          return;
        }
        resultUrl = data.url;
      } else {
        const uploadId = `snd-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
        for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
          const start = chunkIndex * CHUNK_SIZE;
          const end = Math.min(file.size, start + CHUNK_SIZE);
          const chunkBlob = file.slice(start, end);
          let chunkResult: { ok?: boolean; url?: string; message?: string } | null = null;
          let lastErr = '';

          for (let attempt = 0; attempt < 3; attempt += 1) {
            try {
              const res = await fetch(
                `/api?action=admin-upload-media-chunk&uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${chunkIndex}&totalChunks=${totalChunks}&filename=${encodeURIComponent(file.name)}&mimeType=${encodeURIComponent(mimeType)}`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/octet-stream',
                    'x-admin-key': adminKey,
                  },
                  body: chunkBlob,
                }
              );
              if (res.status === 403) {
                onAuthExpired();
                return;
              }
              const parsed = (await res.json()) as { ok?: boolean; url?: string; message?: string };
              if (res.ok && parsed.ok) {
                chunkResult = parsed;
                break;
              }
              lastErr = parsed.message || `HTTP ${res.status}`;
            } catch (err) {
              lastErr = err instanceof Error ? err.message : 'Error de red';
            }
          }

          if (!chunkResult) {
            setStatusMsg({
              ok: false,
              text: `Falló la subida de ${file.name} (${lastErr}).`,
            });
            return;
          }
          setUploadPct(Math.round(((chunkIndex + 1) / totalChunks) * 100));
          if (chunkIndex === totalChunks - 1 && chunkResult.url) {
            resultUrl = chunkResult.url;
          }
        }
      }

      if (!resultUrl) {
        setStatusMsg({ ok: false, text: 'No se recibió la URL del audio en R2.' });
        return;
      }
      setAudioUrl(resultUrl);
      detectDurationFromAudio(resultUrl);
      setStatusMsg({
        ok: true,
        text: `Audio ${file.name} (${sizeMb} MB) cargado en R2. Completa los datos y pulsa "Publicar Sesión Oficial".`,
      });
    } catch {
      setStatusMsg({ ok: false, text: `Error de red al subir ${file.name}.` });
    } finally {
      setUploadingAudio(false);
      setUploadPct(null);
    }
  };

  const handlePublishOfficialSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const lat = Number(latText.replace(',', '.'));
    const lng = Number(lngText.replace(',', '.'));

    if (!title.trim()) {
      setStatusMsg({ ok: false, text: 'Ingresa un título para la sesión sonora oficial.' });
      return;
    }
    if (!audioUrl.trim()) {
      setStatusMsg({ ok: false, text: 'Sube un archivo .mp3 a R2 antes de publicar.' });
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setStatusMsg({ ok: false, text: 'Verifica las coordenadas de latitud y longitud.' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api?action=admin-save-sound-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          title: title.trim(),
          locality: locality.trim(),
          lat,
          lng,
          durationSec,
          audioUrl: audioUrl.trim(),
          speciesIds: selectedSpeciesIds,
        }),
      });
      if (res.status === 403) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        soundSessions?: OnlineSoundSessionRecord[];
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setStatusMsg({
          ok: false,
          text: data.message || 'No se pudo guardar la sesión sonora oficial.',
        });
        return;
      }
      if (Array.isArray(data.soundSessions)) {
        onSessionsChanged(data.soundSessions);
      }
      setTitle('');
      setAudioUrl('');
      setSelectedSpeciesIds([]);
      setStatusMsg({
        ok: true,
        text: 'Sesión Sonora Oficial publicada en D1 + R2 y visible en el mapa Territorio.',
      });
    } catch {
      setStatusMsg({ ok: false, text: 'Error de conexión al publicar la sesión.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSession = async (id: string) => {
    setDeletingId(id);
    setStatusMsg(null);
    try {
      const res = await fetch('/api?action=admin-delete-sound-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ id }),
      });
      if (res.status === 403) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        soundSessions?: OnlineSoundSessionRecord[];
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setStatusMsg({ ok: false, text: data.message || 'No se pudo eliminar la sesión.' });
        return;
      }
      if (Array.isArray(data.soundSessions)) {
        onSessionsChanged(data.soundSessions);
      }
      setStatusMsg({ ok: true, text: 'Sesión sonora eliminada del mapa territorial.' });
    } catch {
      setStatusMsg({ ok: false, text: 'Error de conexión al eliminar.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT FORM: PUBLISH OFFICIAL R2 + D1 SOUND SESSION */}
        <form
          onSubmit={(e) => void handlePublishOfficialSession(e)}
          className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-xs space-y-4 lg:col-span-7"
        >
          <div className="border-b border-[#e2dac8] pb-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#8c5a3c]">
              <Mic className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
              <span>Canal Oficial del Taller · R2 + D1</span>
            </div>
            <h3 className="mt-1 font-serif-editorial text-2xl font-bold text-[#1b362d]">
              Publicar Sesión Sonora Oficial
            </h3>
            <p className="mt-1 text-xs text-[#1b362d]/75">
              Solo la curaduría del taller sube archivos <code className="font-mono">.mp3</code>{' '}
              directamente a Cloudflare R2. La sesión quedará publicada en D1 con reproductor
              integrado en el mapa Territorio.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#1b362d]">
                Título de la sesión sonora *
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Amanecer en el Humedal de Cáhuil"
                required
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1b362d]">
                Localidad del corredor *
              </label>
              <select
                value={locality}
                onChange={(e) => handleLocalityChange(e.target.value)}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              >
                {CORRIDOR_COORDS.map((item) => (
                  <option key={item.locality} value={item.locality}>
                    {item.locality}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1b362d]">
                Duración (segundos)
              </label>
              <input
                type="number"
                min={1}
                max={7200}
                value={durationSec}
                onChange={(e) => setDurationSec(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1b362d]">
                Latitud *
              </label>
              <input
                type="text"
                value={latText}
                onChange={(e) => setLatText(e.target.value)}
                required
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1b362d]">
                Longitud *
              </label>
              <input
                type="text"
                value={lngText}
                onChange={(e) => setLngText(e.target.value)}
                required
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>
          </div>

          {/* R2 MP3 UPLOADER */}
          <div className="rounded-xl border border-[#c8a642]/45 bg-[#f7f4eb]/75 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#1b362d]">Archivo .mp3 en Cloudflare R2</p>
                <p className="text-[11px] text-[#1b362d]/70">
                  Se sube mediante <code className="font-mono">admin-upload-media</code> con clave
                  maestra.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".mp3,audio/mpeg,audio/*"
                onChange={(e) => void handleUploadMp3ToR2(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={uploadingAudio}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-3.5 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
              >
                {uploadingAudio ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                )}
                <span>
                  {uploadingAudio
                    ? `Subiendo${uploadPct !== null ? ` ${uploadPct}%` : '...'}`
                    : 'Subir .mp3 a R2'}
                </span>
              </button>
            </div>

            <input
              type="text"
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="/api?action=media&file=..."
              className="min-h-[38px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 font-mono text-[11px] text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
            />

            {audioUrl && (
              <div className="rounded-lg border border-[#e2dac8] bg-[#fffdf9] p-2.5">
                <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#8c5a3c]">
                  <Volume2 className="h-3 w-3 text-[#c8a642]" aria-hidden="true" />
                  <span>Vista previa del audio R2</span>
                </p>
                <audio controls preload="metadata" src={audioUrl} className="w-full" />
              </div>
            )}
          </div>

          {/* SPECIES PRESENT SELECTOR */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#1b362d]">
                Especies presentes en la grabación ({selectedSpeciesIds.length} seleccionadas)
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#1b362d]/50"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={speciesFilter}
                  onChange={(e) => setSpeciesFilter(e.target.value)}
                  placeholder="Filtrar especie..."
                  className="min-h-[32px] rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/40 pl-8 pr-2.5 text-[11px] text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid max-h-48 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/30 p-2.5 sm:grid-cols-2">
              {filteredSpecies.map((sp) => {
                const checked = selectedSpeciesIds.includes(sp.id);
                return (
                  <label
                    key={sp.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                      checked
                        ? 'border-[#1b362d] bg-[#1b362d]/10 font-semibold text-[#1b362d]'
                        : 'border-[#e2dac8] bg-[#fffdf9] text-[#1b362d]/80 hover:border-[#c8a642]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSpecies(sp.id)}
                      className="accent-[#1b362d]"
                    />
                    <span className="font-mono text-[10px] text-[#8c5a3c]">
                      #{sp.plateNumber}
                    </span>
                    <span className="truncate">{sp.commonName}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {statusMsg && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                statusMsg.ok
                  ? 'border-[#2d574a]/30 bg-[#eef5f0] text-[#1b362d]'
                  : 'border-[#9f2d2d]/30 bg-[#f9ecec] text-[#9f2d2d]'
              }`}
            >
              {statusMsg.ok ? (
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2d574a]" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#9f2d2d]" aria-hidden="true" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving || uploadingAudio}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1b362d] px-5 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" aria-hidden="true" />
              ) : (
                <Mic className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
              )}
              <span>{saving ? 'Publicando...' : 'Publicar Sesión Sonora Oficial'}</span>
            </button>
          </div>
        </form>

        {/* RIGHT PANEL: STORED SESSIONS IN D1 */}
        <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-xs space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#e2dac8] pb-3">
            <div>
              <h4 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                Sesiones en Territorio ({sessions.length})
              </h4>
              <p className="text-[11px] text-[#1b362d]/70">
                Oficiales (R2) y comunitarias (enlaces externos https://).
              </p>
            </div>
          </div>

          {sessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#e2dac8] bg-[#f7f4eb]/40 p-6 text-center text-xs text-[#1b362d]/65">
              Aún no hay sesiones sonoras publicadas en el mapa territorial.
            </div>
          ) : (
            <div className="max-h-[560px] space-y-2.5 overflow-y-auto pr-1">
              {sessions.map((sess) => {
                const isOfficial = sess.isOfficial || sess.id.startsWith('OFICIAL-');
                return (
                  <div
                    key={sess.id}
                    className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                              isOfficial
                                ? 'bg-[#1b362d] text-[#e7d598]'
                                : 'bg-[#f8efd4] text-[#7a5812] border border-[#c8a642]/45'
                            }`}
                          >
                            {isOfficial ? 'Oficial R2' : 'Comunitaria'}
                          </span>
                          {sess.albumCode && (
                            <span className="rounded-md border border-[#e2dac8] bg-[#fffdf9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#23495d]">
                              {sess.albumCode}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 truncate text-sm font-bold text-[#1b362d]">
                          {sess.title}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-[#1b362d]/70">
                          <MapPin className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                          <span>
                            {sess.locality} · {sess.durationSec}s · {sess.authorLabel}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={deletingId === sess.id}
                        onClick={() => void handleDeleteSession(sess.id)}
                        aria-label={`Eliminar sesión ${sess.title}`}
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#9f2d2d]/30 bg-[#f9ecec] text-[#9f2d2d] hover:bg-[#9f2d2d] hover:text-[#fffdf9] disabled:opacity-50"
                      >
                        {deletingId === sess.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    {sess.species.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {sess.species.slice(0, 6).map((sp) => (
                          <span
                            key={`${sess.id}-${sp.key}`}
                            className="rounded-md border border-[#e2dac8] bg-[#fffdf9] px-2 py-0.5 text-[10px] font-medium text-[#1b362d]"
                          >
                            {sp.commonName}
                          </span>
                        ))}
                        {sess.species.length > 6 && (
                          <span className="text-[10px] text-[#8c5a3c]">
                            +{sess.species.length - 6} más
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[10px] text-[#1b362d]/65">
                      <span className="truncate font-mono">{sess.audioUrl}</span>
                      {sess.audioUrl.startsWith('https://') && (
                        <a
                          href={sess.audioUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#1b362d] hover:underline"
                        >
                          <ExternalLink className="h-3 w-3" />
                          <span>Abrir</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
