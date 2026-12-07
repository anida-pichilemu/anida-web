import React, { useState } from 'react';
import { Check, CloudOff, Download, HardDriveDownload, Loader2, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { SpeciesCardData } from '../types/species';

interface PWAInstallButtonProps {
  speciesList?: SpeciesCardData[];
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ speciesList = [] }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [cachingOffline, setCachingOffline] = useState(false);
  const [cacheProgress, setCacheProgress] = useState<{ done: number; total: number } | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);

  const handlePrepareOfflinePack = async () => {
    if (cachingOffline) return;
    setCachingOffline(true);
    setOfflineReady(false);

    try {
      const urls = new Set<string>(['/anida-manifest.json', '/manifest.webmanifest']);
      speciesList.forEach((sp) => {
        if (sp.svgUrl) urls.add(sp.svgUrl);
        if (sp.acoustic.audioUrl) urls.add(sp.acoustic.audioUrl);
        if (sp.imageUrl) urls.add(sp.imageUrl);
      });

      const list = Array.from(urls);
      let done = 0;
      setCacheProgress({ done: 0, total: list.length });

      if ('caches' in window) {
        const cache = await caches.open('anida-r2-media-cache');
        const batchSize = 6;
        for (let i = 0; i < list.length; i += batchSize) {
          const batch = list.slice(i, i + batchSize);
          await Promise.all(
            batch.map(async (url) => {
              try {
                const isExternal = url.startsWith('http');
                const req = new Request(url, { mode: isExternal ? 'no-cors' : 'same-origin' });
                const res = await fetch(req);
                if (res && (res.ok || res.type === 'opaque')) {
                  await cache.put(url, res);
                }
              } catch {
                // Skip individual offline error cleanly
              } finally {
                done += 1;
                setCacheProgress({ done, total: list.length });
              }
            })
          );
        }
      }
      setOfflineReady(true);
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
                Descarga en caché del navegador las {speciesList.length || 34} láminas y cantos
                MP3 para consultar el álbum, reproducir audios y grabar en sectores sin cobertura.
              </p>

              {cacheProgress && (
                <div className="mt-3 space-y-1">
                  <div className="flex justify-between text-[11px] font-medium tabular-nums text-[#1b362d]/75">
                    <span>Recursos guardados en dispositivo</span>
                    <span>
                      {cacheProgress.done} / {cacheProgress.total}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2dac8]">
                    <div
                      className="h-full rounded-full bg-[#1b362d] transition-[width] duration-150"
                      style={{
                        width: `${Math.round(
                          (cacheProgress.done / Math.max(1, cacheProgress.total)) * 100
                        )}%`,
                      }}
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
                    <span>Guardando láminas y audios...</span>
                  </>
                ) : offlineReady ? (
                  <>
                    <Check className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                    <span>Álbum y audios listos para campo</span>
                  </>
                ) : (
                  <>
                    <HardDriveDownload className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                    <span>Guardar álbum y audios offline</span>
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
