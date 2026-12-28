import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CloudOff,
  Download,
  HardDriveDownload,
  Loader2,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { SpeciesCardData } from '../types/species';
import {
  BIRDNET_ASSET_SPECS,
  BIRDNET_REQUIRED_ORDER,
  CATALOG_CACHE_NAME,
  MEDIA_CACHE_NAME,
  fetchAndCacheBirdNetAsset,
  isBirdNetFullyCached,
} from '../utils/birdnetOfflineCache';

interface PWAInstallButtonProps {
  speciesList?: SpeciesCardData[];
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ speciesList = [] }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [cachingOffline, setCachingOffline] = useState(false);
  const [cacheProgress, setCacheProgress] = useState<{
    done: number;
    total: number;
    stage: string;
    pct: number;
  } | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);
  const [modelCached, setModelCached] = useState(false);
  const [offlineError, setOfflineError] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    let cancelled = false;
    void isBirdNetFullyCached().then((ok) => {
      if (!cancelled) {
        setModelCached(ok);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [modalOpen]);

  const handlePrepareOfflinePack = async () => {
    if (cachingOffline) return;
    setCachingOffline(true);
    setOfflineReady(false);
    setOfflineError(null);

    try {
      // Request persistent storage so mobile browsers do not evict model or audio caches
      if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
        void navigator.storage.persist().catch(() => false);
      }

      // Resolve species list even if caller prop is still loading
      let resolvedSpecies = speciesList;
      if (resolvedSpecies.length === 0) {
        try {
          const manifestRes = await fetch('/anida-manifest.json');
          if (manifestRes.ok) {
            const manifestData = (await manifestRes.json()) as { species?: SpeciesCardData[] };
            if (Array.isArray(manifestData?.species)) {
              resolvedSpecies = manifestData.species;
            }
          }
        } catch {
          // Will rely on already cached catalog below
        }
      }

      // 1. Cache catalog manifests in the exact Workbox cache name
      const catalogUrls = ['/anida-manifest.json', '/manifest.webmanifest'];
      if ('caches' in window) {
        const catalogCache = await caches.open(CATALOG_CACHE_NAME);
        for (const cUrl of catalogUrls) {
          try {
            const res = await fetch(cUrl);
            if (res.ok) {
              await catalogCache.put(cUrl, res);
            }
          } catch {
            // Skip individual offline error cleanly if already cached
          }
        }
      }

      // 2. Cache all species plates, images, and MP3 audio samples in the exact Workbox media cache
      const mediaUrls = new Set<string>();
      resolvedSpecies.forEach((sp) => {
        if (sp.svgUrl) mediaUrls.add(sp.svgUrl);
        if (sp.acoustic?.audioUrl) mediaUrls.add(sp.acoustic.audioUrl);
        if (sp.imageUrl) mediaUrls.add(sp.imageUrl);
      });

      const mediaList = Array.from(mediaUrls);
      const totalSteps = mediaList.length + BIRDNET_REQUIRED_ORDER.length;
      let done = 0;

      setCacheProgress({
        done: 0,
        total: totalSteps,
        stage: 'Guardando láminas y audios de especies...',
        pct: 0,
      });

      if ('caches' in window && mediaList.length > 0) {
        const mediaCache = await caches.open(MEDIA_CACHE_NAME);
        const batchSize = 6;
        for (let i = 0; i < mediaList.length; i += batchSize) {
          const batch = mediaList.slice(i, i + batchSize);
          await Promise.all(
            batch.map(async (url) => {
              try {
                const existing = await mediaCache.match(url);
                if (!existing) {
                  const isExternal = /^https?:\/\//i.test(url);
                  const req = new Request(url, { mode: isExternal ? 'no-cors' : 'same-origin' });
                  const res = await fetch(req);
                  if (res && (res.ok || res.type === 'opaque')) {
                    await mediaCache.put(url, res);
                  }
                }
              } catch {
                // Skip individual offline error cleanly
              } finally {
                done += 1;
                const pct = Math.round((done / Math.max(1, totalSteps)) * 40);
                setCacheProgress({
                  done,
                  total: totalSteps,
                  stage: `Guardando láminas y audios (${done} / ${mediaList.length})`,
                  pct,
                });
              }
            })
          );
        }
      }

      // 3. Explicitly download & persist ALL BirdNET bioacoustic files (.mjs, .wasm, labels JSON, meta.onnx, audio.onnx)
      let modelError: string | null = null;
      for (const key of BIRDNET_REQUIRED_ORDER) {
        const spec = BIRDNET_ASSET_SPECS[key];
        try {
          await fetchAndCacheBirdNetAsset(spec, (info) => {
            const pct = 40 + Math.round((info.pct / 100) * 60);
            setCacheProgress({
              done,
              total: totalSteps,
              stage: info.stage,
              pct: Math.min(99, pct),
            });
          });
          done += 1;
          setCacheProgress({
            done,
            total: totalSteps,
            stage: `${spec.stageLabel} listo offline`,
            pct: Math.min(100, 40 + Math.round((done - mediaList.length) / BIRDNET_REQUIRED_ORDER.length * 60)),
          });
        } catch (err) {
          modelError =
            err instanceof Error
              ? err.message
              : 'No se pudo completar la descarga del modelo bioacústico.';
          break;
        }
      }

      const cachedNow = await isBirdNetFullyCached();
      setModelCached(cachedNow);
      window.dispatchEvent(new CustomEvent('anida-birdnet-cache-updated'));

      if (cachedNow) {
        setCacheProgress({
          done: totalSteps,
          total: totalSteps,
          stage: 'Álbum, audios y modelo bioacústico listos sin internet',
          pct: 100,
        });
        setOfflineReady(true);
      } else {
        setOfflineError(
          modelError ||
            'Se guardaron las láminas y audios disponibles, pero falta conexión para terminar el modelo bioacústico (.onnx / .wasm).'
        );
      }
    } finally {
      setCachingOffline(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-1.5">
        {!isInstalled && isInstallable ? (
          <button
            type="button"
            onClick={install}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1b362d]/20 bg-[#1b362d] px-3 py-2 text-xs font-medium text-[#fffdf9] transition-colors hover:bg-[#25473c] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a642]"
          >
            <Download className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
            <span className="hidden sm:inline">Agregar a pantalla de inicio</span>
            <span className="sm:hidden">Instalar</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-2 text-xs font-medium text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#f7f4eb] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c8a642]"
          >
            {isIOS ? (
              <Share className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
            ) : (
              <CloudOff className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {isInstalled ? 'Modo sin conexión' : 'App / Offline'}
            </span>
            <span className="sm:hidden">Offline</span>
          </button>
        )}
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b362d]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-offline-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8c5a3c]">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>PWA · Secano Costero sin cobertura</span>
                </p>
                <h3
                  id="pwa-offline-modal-title"
                  className="mt-0.5 font-serif-editorial text-2xl font-semibold text-[#1b362d]"
                >
                  ANIDA Offline en Terreno
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar opciones offline"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#1b362d]/70 hover:bg-[#f7f4eb] hover:text-[#1b362d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!isInstalled && (
              <div className="mt-3 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/80 p-3.5 text-xs leading-relaxed text-[#1b362d]/85">
                {isIOS ? (
                  <ol className="space-y-1.5">
                    <li className="font-semibold text-[#1b362d]">
                      Agregar a pantalla de inicio en iPhone/iPad:
                    </li>
                    <li>1. Toca el botón Compartir en Safari.</li>
                    <li>2. Selecciona «Agregar a inicio» para usar ANIDA como app.</li>
                  </ol>
                ) : (
                  <p>
                    <strong className="text-[#1b362d]">Agregar a pantalla de inicio:</strong> Usa el
                    menú de tu navegador («Instalar aplicación» o «Agregar a pantalla principal»)
                    para abrir el álbum en quebradas sin señal.
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
              <h4 className="font-serif-editorial text-lg font-semibold text-[#1b362d]">
                Paquete completo sin señal
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-[#1b362d]/75">
                Guarda en el dispositivo las {speciesList.length || 34} láminas, muestras de audio
                MP3, etiquetas JSON y el modelo bioacústico BirdNET completo (<code>.onnx</code>,{' '}
                <code>.wasm</code> y módulo JS, ~61 MB) para reconocer aves sin internet.
              </p>

              {modelCached && !cachingOffline && !offlineError && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#1b362d]/8 px-2.5 py-1 text-[11px] font-medium text-[#1b362d]">
                  <Check className="h-3.5 w-3.5 text-[#1b362d]" aria-hidden="true" />
                  <span>Modelo bioacústico ya guardado en caché local</span>
                </p>
              )}

              {offlineError && (
                <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#8c5a3c]/35 bg-[#8c5a3c]/8 p-2.5 text-[11px] leading-relaxed text-[#6f4126]">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{offlineError}</span>
                </div>
              )}

              {cacheProgress && (
                <div className="mt-3 space-y-1">
                  <div className="flex justify-between gap-2 text-[11px] font-medium tabular-nums text-[#1b362d]/75">
                    <span className="truncate">{cacheProgress.stage}</span>
                    <span className="shrink-0">{cacheProgress.pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2dac8]">
                    <div
                      className="h-full rounded-full bg-[#1b362d] transition-[width] duration-150"
                      style={{ width: `${cacheProgress.pct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handlePrepareOfflinePack()}
                disabled={cachingOffline}
                className="mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#24463b] disabled:opacity-60"
              >
                {cachingOffline ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" aria-hidden="true" />
                    <span>Guardando paquete offline...</span>
                  </>
                ) : offlineReady || modelCached ? (
                  <>
                    <Check className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                    <span>Actualizar paquete offline</span>
                  </>
                ) : (
                  <>
                    <HardDriveDownload className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                    <span>Guardar álbum, audios e IA offline</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
