import React, { useState } from 'react';
import { Award, BookOpen, Compass, Feather, Layers, Mic, Sparkles } from 'lucide-react';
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
  onGoToAudio: () => void;
  onScrollToCollection: () => void;
}

export const PortadaAlbum: React.FC<PortadaAlbumProps> = ({
  speciesList,
  unlockedIds,
  totalCatalogCount,
  onGoToAudio,
  onScrollToCollection,
}) => {
  const [activePilar, setActivePilar] = useState<string | null>(null);

  const unlockedCount = unlockedIds.size;
  const progressPct = Math.min(100, Math.round((unlockedCount / totalCatalogCount) * 100));

  const SERIES_TOTALS: Array<{ name: SpeciesCardData['series']; total: number }> = [
    { name: 'Aves', total: 24 },
    { name: 'Mamíferos', total: 6 },
    { name: 'Reptiles', total: 2 },
    { name: 'Anfibios', total: 2 },
  ];

  return (
    <div className="space-y-4">
      {/* Main Portada Hero Card */}
      <div className="overflow-hidden rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-[0_6px_22px_-12px_rgba(27,54,45,0.1)] sm:p-7">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Brand Manifesto + 4 Pilares */}
          <div className="min-w-0 lg:col-span-6">
            <h2 className="font-serif-editorial text-xl font-semibold leading-snug text-[#1b362d] sm:text-2xl lg:text-[1.85rem] lg:leading-tight [text-wrap:balance]">
              Solo se ama lo que se conoce, y se protege lo que se ama.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#1b362d]/80">
              Cada pieza física creada en nuestro taller enlaza el diseño local con la biodiversidad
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
            {/* Callout: ¿Aún no tienes tu pieza física? */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#c5dccb] bg-[#f4f8f5] p-4 sm:flex-row sm:items-center">
              <p className="text-xs leading-relaxed text-[#1b362d]/90">
                <strong className="font-semibold text-[#1b362d]">
                  ¿Aún no tienes tu pieza física?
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
                que une piezas físicas creadas en taller con el patrimonio natural del corredor{' '}
                <strong>Ciruelos – Pichilemu</strong>.
              </p>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">1. Escanea tu pieza</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Acerca tu teléfono al chip NFC o escanea el QR de tu pieza física ANIDA.
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">2. Desbloquea la lámina</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Regístrala en tu álbum para revelar su ilustración, ficha técnica y canto real.
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">3. Escucha en campo</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Usa el micrófono bioacústico para identificar cantos de aves durante tus
                    recorridos.
                  </p>
                </div>
                <div className="rounded-lg bg-[#f7f4eb] p-2.5 text-xs leading-snug text-[#1b362d]/85">
                  <strong className="font-semibold text-[#1b362d]">4. Mapea y comparte</strong>
                  <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                    Registra tus avistamientos en el mapa del territorio y compártelos.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Explorer Progress Footer inside Portada */}
        <div className="mt-5 border-t border-[#e2dac8] pt-4">
          <div className="flex items-baseline justify-between gap-4 text-xs sm:text-sm">
            <span className="font-semibold text-[#1b362d]">Explorador/a ANIDA</span>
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
        </div>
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
