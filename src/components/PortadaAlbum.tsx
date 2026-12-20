import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Compass,
  Feather,
  Layers,
  MessageCircle,
  Mic,
  QrCode,
  Share2,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import type { SpeciesCardData } from '../types/species';

interface PilarItem {
  id: string;
  title: string;
  lead: string;
  detail: string;
  accentBg: string;
  accentBorder: string;
  icon: React.ReactNode;
}

const PILARES: PilarItem[] = [
  {
    id: 'cultura',
    title: 'ANIDA la cultura',
    lead: 'Ideas que plasman memoria:',
    detail:
      'fusionamos el diseño y la creación de taller con la identidad del secano costero, dando forma tangible a nuestra biodiversidad.',
    accentBg: 'bg-[#fffbeb]',
    accentBorder: 'border-[#e6d59e]',
    icon: <Feather className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />,
  },
  {
    id: 'patrimonio',
    title: 'ANIDA el patrimonio',
    lead: 'Voces y alas de nuestra tierra:',
    detail:
      'celebramos las aves y fauna nativa que habitan entre quebradas, humedales y bosques costeros.',
    accentBg: 'bg-[#f4f8f5]',
    accentBorder: 'border-[#c5dccb]',
    icon: <Compass className="h-4 w-4 text-[#1b362d]" aria-hidden="true" />,
  },
  {
    id: 'legado',
    title: 'ANIDA el legado',
    lead: 'De la raíz al futuro:',
    detail:
      'cada pieza física guarda una historia coleccionable que une la creación de nuestro taller con el mundo digital.',
    accentBg: 'bg-[#fcf9ee]',
    accentBorder: 'border-[#e8d99a]',
    icon: <Layers className="h-4 w-4 text-[#9a721a]" aria-hidden="true" />,
  },
  {
    id: 'tierra',
    title: 'Amor por la tierra',
    lead: 'Conocer para proteger:',
    detail:
      'inspiramos el respeto por los ecosistemas de Ciruelos a Punta de Lobos, sembrando conciencia en cada explorador.',
    accentBg: 'bg-[#f3f7f8]',
    accentBorder: 'border-[#c7dce1]',
    icon: <Sparkles className="h-4 w-4 text-[#23495d]" aria-hidden="true" />,
  },
];

interface PortadaAlbumProps {
  speciesList: SpeciesCardData[];
  unlockedIds: Set<string>;
  totalCatalogCount: number;
  savedAlbumCode?: string;
  expeditionCompleted?: boolean;
  reptilesUnlocked?: boolean;
  medalAwarded?: string;
  expeditionTimeLabel?: string;
  onGoToAudio: () => void;
  onScrollToCollection: () => void;
  onOpenUnlockModal?: () => void;
  onOpenRecoverModal?: () => void;
  onOpenCitizenScienceClose?: () => void;
  onViewCelebrationMedal?: () => void;
}

export const PortadaAlbum: React.FC<PortadaAlbumProps> = ({
  speciesList,
  unlockedIds,
  totalCatalogCount,
  savedAlbumCode,
  expeditionCompleted = false,
  reptilesUnlocked = false,
  medalAwarded = '',
  expeditionTimeLabel = '',
  onGoToAudio,
  onScrollToCollection,
  onOpenUnlockModal,
  onOpenRecoverModal,
  onOpenCitizenScienceClose,
  onViewCelebrationMedal,
}) => {
  const [activePilar, setActivePilar] = useState<string | null>(null);
  const [showAcquisitionGuide, setShowAcquisitionGuide] = useState<boolean>(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return !localStorage.getItem('anida_onboarded');
    } catch {
      return true;
    }
  });

  const handleDismissOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem('anida_onboarded', '1');
    } catch {
      // ignore
    }
  };

  const unlockedCount = unlockedIds.size;
  const progressPct = Math.min(100, Math.round((unlockedCount / totalCatalogCount) * 100));

  const nonSilentSpecies = speciesList.filter(
    (s) => !['13', '14'].includes(s.plateNumber.padStart(2, '0'))
  );
  const silentReptileSpecies = speciesList.filter((s) =>
    ['13', '14'].includes(s.plateNumber.padStart(2, '0'))
  );
  const has32Voices =
    nonSilentSpecies.length >= 32 && nonSilentSpecies.every((s) => unlockedIds.has(s.id));
  const reptilesStillLocked =
    silentReptileSpecies.length > 0
      ? silentReptileSpecies.some((s) => !unlockedIds.has(s.id))
      : !reptilesUnlocked;

  const SERIES_TOTALS: Array<{ name: SpeciesCardData['series']; total: number }> = [
    { name: 'Aves', total: 24 },
    { name: 'Mamíferos', total: 6 },
    { name: 'Reptiles', total: 2 },
    { name: 'Anfibios', total: 2 },
  ];

  const workshopWhatsappNumber = '+56984579886';
  const workshopWhatsappUrl = `https://wa.me/56984579886?text=${encodeURIComponent(
    'Hola Taller ANIDA, vi la colección en la web y me gustaría consultar por fichas impresas con QR/PIN y la colección digital.'
  )}`;

  const handleShareBackupWhatsapp = () => {
    if (!savedAlbumCode) return;
    const text = `Hola, este es mi código de coleccionista ANIDA: ${savedAlbumCode}. Guardo este mensaje para restaurar mis láminas desbloqueadas en cualquier momento desde https://anida-web.anida-pichilemu.workers.dev`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-4">
      {/* Subtle 3-Step First-Time Onboarding Strip */}
      {showOnboarding && (
        <div className="relative rounded-2xl border border-[#1b362d]/15 bg-[#f4f8f5] p-3.5 pr-10 text-xs text-[#1b362d]">
          <button
            type="button"
            onClick={handleDismissOnboarding}
            aria-label="Cerrar bienvenida"
            className="absolute top-2.5 right-2.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#1b362d]/55 hover:bg-[#1b362d]/10 hover:text-[#1b362d]"
          >
            <X className="h-4 w-4" />
          </button>
          <p className="font-bold text-[#1b362d]">
            Bienvenido/a a ANIDA · Tu guía viva del Secano Costero
          </p>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
            <div className="flex items-start gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1b362d] text-[10px] font-bold text-[#fffdf9]">
                1
              </span>
              <span>
                <strong>Colecciona:</strong> Desbloquea láminas con el QR y PIN de nuestras fichas
                impresas o pase digital.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#8c5a3c] text-[10px] font-bold text-[#fffdf9]">
                2
              </span>
              <span>
                <strong>Escucha gratis:</strong> Identifica cantos de aves en tiempo real desde la
                pestaña Escuchar.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#c8a642] text-[10px] font-bold text-[#1b362d]">
                3
              </span>
              <span>
                <strong>Mapea:</strong> Guarda tus avistamientos y descubre rutas desde Ciruelos a
                Punta de Lobos.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Guía de Adquisición & Respaldo Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#c8a642]/60 bg-[#fbf7ee] p-3.5 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#c8a642]/20 text-[#8c5a3c]">
            <QrCode className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#1b362d]">
              ¿Ves láminas bloqueadas? Desbloquéalas escuchando el territorio o con fichas del Taller
            </p>
            <p className="text-[11px] text-[#1b362d]/70">
              Sal a caminar, identifica cantos reales en terreno para abrir tu Álbum de Explorador (gratis) o consigue nuestras fichas físicas con QR + PIN en Taller ANIDA, Pañul.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAcquisitionGuide((prev) => !prev)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#c8a642] bg-[#fffdf9] px-3 py-1.5 text-xs font-semibold text-[#8c5a3c] transition-colors hover:bg-[#f8efd4]"
          >
            <span>{showAcquisitionGuide ? 'Cerrar guía' : '¿Cómo desbloquear?'}</span>
            {showAcquisitionGuide ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          <a
            href={workshopWhatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-3.5 py-1.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#25473c]"
          >
            <MessageCircle className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
            <span>Consultar al Taller</span>
          </a>

          {savedAlbumCode && (
            <button
              type="button"
              onClick={handleShareBackupWhatsapp}
              title="Respaldar mi código ANIDA en mi propio chat de WhatsApp"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1b362d]/25 bg-[#fffdf9] px-3 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642]"
            >
              <Share2 className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>Respaldar {savedAlbumCode} en WhatsApp</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Acquisition Drawer */}
      {showAcquisitionGuide && (
        <div className="rounded-2xl border border-[#c8a642]/60 bg-[#fffdf9] p-5 shadow-md">
          <div className="flex items-start justify-between gap-4 border-b border-[#e2dac8] pb-3">
            <div>
              <p className="text-[11px] font-semibold tracking-wider uppercase text-[#8c5a3c]">
                Guía Oficial de Desbloqueo · Taller ANIDA
              </p>
              <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                Dos vías para completar tu Álbum del Secano Costero
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowAcquisitionGuide(false)}
              className="rounded-lg p-1 text-[#1b362d]/60 hover:bg-[#f7f4eb]"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-4">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#8c5a3c] text-[#fffdf9]">
                <Mic className="h-4 w-4" />
              </span>
              <h4 className="mt-2.5 font-serif-editorial text-base font-bold text-[#1b362d]">
                Vía 1: Expedición Bioacústica Gratuita en Terreno
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-[#1b362d]/80">
                Identifica un ave en la pestaña <strong>Escuchar</strong>, guarda tu hallazgo dentro de los 3 minutos para obtener tu código <code>ANIDA-XXXX</code> y completa las 32 voces en 14 días (con 4 Aves Llave ocultas que abren bloques de 8 láminas) + cierre silencioso por WhatsApp para los 2 lagartos protegidos.
              </p>
            </div>

            <div className="rounded-xl border border-[#c8a642]/40 bg-[#fffbeb] p-4">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#c8a642] text-[#1b362d]">
                <QrCode className="h-4 w-4" />
              </span>
              <h4 className="mt-2.5 font-serif-editorial text-base font-bold text-[#1b362d]">
                Vía 2: Fichas Físicas e Imanes NFC/QR del Taller
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-[#1b362d]/80">
                Obtén fichas impresas con código QR y chip NFC integrado directamente en <strong>Taller ANIDA (Pañul)</strong> o en nuestras caminatas guiadas por el corredor costero de Pichilemu, Cáhuil y Punta de Lobos.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1b362d]/10 bg-[#f4f8f5] p-3 text-xs text-[#1b362d]">
            <p>
              ¿Tienes dudas o quieres encargar tus fichas físicas? Escríbenos directamente al WhatsApp oficial{' '}
              <strong>{workshopWhatsappNumber}</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={workshopWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-1.5 font-semibold text-[#fffdf9] hover:bg-[#25473c]"
              >
                <MessageCircle className="h-3.5 w-3.5 text-[#c8a642]" />
                <span>Escribir por WhatsApp</span>
              </a>
              {onOpenUnlockModal && (
                <button
                  type="button"
                  onClick={onOpenUnlockModal}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-1.5 font-semibold text-[#1b362d] hover:border-[#c8a642]"
                >
                  <span>Ya tengo un PIN</span>
                </button>
              )}
              {onOpenRecoverModal && (
                <button
                  type="button"
                  onClick={onOpenRecoverModal}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-1.5 font-semibold text-[#8c5a3c] hover:border-[#c8a642]"
                >
                  <span>Recuperar mi código ANIDA-XXXX</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Portada Hero Card */}
      <div className="overflow-hidden rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-[0_6px_22px_-12px_rgba(27,54,45,0.1)] sm:p-7">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Brand Manifesto + 4 Pilares */}
          <div className="min-w-0 lg:col-span-6">
            <h2 className="font-serif-editorial text-xl font-semibold leading-snug text-[#1b362d] sm:text-2xl lg:text-[1.85rem] lg:leading-tight [text-wrap:balance]">
              Solo se ama lo que se conoce, y se protege lo que se ama.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
              Cada ficha impresa creada en nuestro taller enlaza el diseño local con la biodiversidad
              viva de Ciruelos, Pañul, Alto Ramírez, Barrancas, Cáhuil, Punta de Lobos y Pichilemu.
            </p>

            {/* 4 Interactive Pilares (2x2 Grid) */}
            <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {PILARES.map((pilar) => {
                const isOpen = activePilar === pilar.id;
                return (
                  <button
                    key={pilar.id}
                    type="button"
                    onClick={() => setActivePilar(isOpen ? null : pilar.id)}
                    aria-expanded={isOpen}
                    className={`group relative flex flex-col rounded-xl border p-3 text-left transition-all ${pilar.accentBg} ${pilar.accentBorder} hover:border-[#c8a642]`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#1b362d]/10 bg-[#fffdf9]">
                        {pilar.icon}
                      </span>
                      <span className="text-xs font-semibold text-[#1b362d]">{pilar.title}</span>
                    </div>
                    {isOpen && (
                      <p className="mt-2.5 border-t border-[#1b362d]/10 pt-2 text-[11px] leading-relaxed text-[#1b362d]/85">
                        <strong className="font-semibold">{pilar.lead}</strong> {pilar.detail}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-[#1b362d]/55">
              Toca cualquiera de los cuatro pilares para leer su manifiesto de taller.
            </p>
          </div>

          {/* Right Column: Callout + ¿Qué es ANIDA? 4 pasos */}
          <div className="space-y-4 lg:col-span-6">
            {/* Callout: ¿Aún no tienes tu ficha impresa? */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#c5dccb] bg-[#f4f8f5] p-4 sm:flex-row sm:items-center">
              <p className="text-xs leading-relaxed text-[#1b362d]/90">
                <strong className="font-semibold text-[#1b362d]">
                  ¿Aún no tienes tu ficha oficial?
                </strong>{' '}
                Puedes usar gratis el identificador bioacústico de aves en vivo y explorar el mapa
                territorial ahora mismo.
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onGoToAudio}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-2 text-xs font-medium text-[#fffdf9] transition-colors hover:bg-[#25473c] whitespace-nowrap"
                >
                  <Mic className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  <span>Escuchar aves</span>
                </button>
                <button
                  type="button"
                  onClick={onScrollToCollection}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#8c5a3c] px-3 py-2 text-xs font-medium text-[#fffdf9] transition-colors hover:bg-[#784b31] whitespace-nowrap"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ver colección</span>
                </button>
              </div>
            </div>

            {/* ¿Qué es ANIDA? 4 Steps */}
            <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
              <p className="text-[11px] font-semibold tracking-[0.12em] uppercase text-[#8c5a3c]">
                ¿Qué es ANIDA?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#1b362d]/80">
                Un proyecto local y de conservación nacido entre <strong>Pañul y Ciruelos</strong>{' '}
                que une fichas físicas impresas creadas en taller con el patrimonio natural del corredor{' '}
                <strong>Ciruelos – Pichilemu</strong>.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">1. Escucha en campo</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Identifica cantos reales al aire libre con el radar bioacústico y abre una vista previa de 3 minutos.
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">2. Crea tu Álbum gratis</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Guarda tu primer hallazgo para recibir tu código ANIDA-XXXX e iniciar tu expedición de 14 días.
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">3. Descubre las Aves Llave</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Encuentra las voces ocultas que desbloquean bloques de 8 láminas o suma fichas físicas NFC/QR.
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">4. Completa y gana tu medalla</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Al reunir las 32 voces, valida tu registro de ciencia ciudadana por WhatsApp y revela los 2 lagartos silenciosos.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

        {/* Explorer Progress Footer inside Portada */}
        <div className="mt-5 border-t border-[#e2dac8] pt-4">
          <div className="flex items-baseline justify-between gap-4 text-xs sm:text-sm">
            <span className="font-semibold text-[#1b362d]">
              Explorador/a ANIDA {savedAlbumCode ? `(${savedAlbumCode})` : ''}
            </span>
            <span className="font-medium tabular-nums text-[#1b362d]/75">
              {unlockedCount} de {totalCatalogCount} descubiertas ({progressPct}%)
            </span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#e2dac8]/70">
            <div
              className="h-full rounded-full bg-[#1b362d] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {has32Voices && reptilesStillLocked && onOpenCitizenScienceClose && (
            <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-[#c8a642] bg-[#fffbeb] p-4 sm:flex-row sm:items-center shadow-xs">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#1b362d] text-[#c8a642]">
                  <Award className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-serif-editorial text-base font-bold text-[#1b362d]">
                    {expeditionCompleted && medalAwarded
                      ? `Cierre registrado · ${medalAwarded}`
                      : '¡32 de 34 voces desbloqueadas!'}
                  </p>
                  <p className="text-xs text-[#1b362d]/80">
                    {expeditionCompleted
                      ? 'Envía tu mensaje de cierre por WhatsApp y toca el enlace mágico de respuesta para liberar al Lagarto Llorón (13) y Lagarto Nítido (14).'
                      : 'Solo faltan las 2 especies silenciosas (Lagarto Llorón y Lagarto Nítido). Completa el breve cierre de Ciencia Ciudadana.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenCitizenScienceClose}
                className="inline-flex min-h-[42px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] shadow-sm transition-colors hover:bg-[#25473c] sm:w-auto"
              >
                <Sparkles className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                <span>
                  {expeditionCompleted
                    ? 'Abrir WhatsApp y reclamar mis 2 reptiles'
                    : '¡Completaste las 32 voces del secano! Reclama tus 2 especies silenciosas y tu medalla'}
                </span>
              </button>
            </div>
          )}

          {!reptilesStillLocked && medalAwarded && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c8a642] bg-[#f4f8f5] px-4 py-3 text-xs">
              <div className="flex items-center gap-2.5">
                <Award className="h-5 w-5 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
                <div>
                  <p className="font-bold text-[#1b362d]">{medalAwarded}</p>
                  <p className="text-[11px] text-[#1b362d]/75">
                    Álbum completo (34/34){expeditionTimeLabel ? ` · Tiempo: ${expeditionTimeLabel}` : ''}
                  </p>
                </div>
              </div>
              {onViewCelebrationMedal && (
                <button
                  type="button"
                  onClick={onViewCelebrationMedal}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#1b362d]/20 bg-[#fffdf9] px-3 py-1 font-semibold text-[#1b362d] hover:border-[#c8a642]"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  <span>Ver medalla</span>
                </button>
              )}
            </div>
          )}
        </div>

      {/* Series Progress Strip (#medallas-anida) */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {SERIES_TOTALS.map((series) => {
          const count = speciesList.filter(
            (s) => s.series === series.name && unlockedIds.has(s.id)
          ).length;
          const completed = count >= series.total;
          return (
            <div
              key={series.name}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                completed
                  ? 'border-[#c8a642] bg-[#fffbeb]'
                  : 'border-[#e2dac8] bg-[#fffdf9]'
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-[#1b362d]">
                  Serie {series.name}
                </p>
                <p className="text-[11px] tabular-nums text-[#8c5a3c]">
                  {count} de {series.total}
                </p>
              </div>
              <Award
                className={`h-4 w-4 shrink-0 ${completed ? 'text-[#8c5a3c]' : 'text-[#c8a642]'}`}
                aria-hidden="true"
              />
            </div>
          );
        })}
      </div>
    </div>
);
};
