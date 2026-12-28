import React, { useEffect, useState } from 'react';
import { Calendar, Clock, ExternalLink, MapPin, MessageCircle, Users, X } from 'lucide-react';

export interface TallerItem {
  id: number;
  titulo: string;
  fecha: string;
  hora: string | null;
  lugar: string;
  descripcion: string | null;
  cupos_texto: string | null;
  url_inscripcion: string | null;
  activo: number;
  creado_en?: string;
}

interface WidgetTalleresProps {
  talleres: TallerItem[];
  whatsappNumber?: string;
}

function isSafeHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function buildTallerWhatsappUrl(rawNumber: string | undefined, taller: TallerItem): string {
  const digits = (rawNumber ?? '+56984579886').replace(/\D/g, '');
  const phone = digits.length >= 8 ? digits : '56984579886';
  const msg = `Hola equipo ANIDA, quiero inscribirme o saber más sobre el taller "${taller.titulo}" (${taller.fecha} en ${taller.lugar}).`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export const WidgetTalleres: React.FC<WidgetTalleresProps> = ({ talleres, whatsappNumber }) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!talleres || talleres.length === 0) {
    return null;
  }

  return (
    <div
      className="fixed bottom-5 left-5 z-[9998] flex flex-col items-start font-sans-ui"
      aria-live="polite"
    >
      {/* Anchored naturalist card (no modal popup) */}
      {open && (
        <aside
          id="widget-talleres-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Próximos Talleres ANIDA"
          className="mb-3 flex max-h-[min(520px,calc(100vh-110px))] w-[min(360px,calc(100vw-40px))] flex-col overflow-hidden rounded-2xl border border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] shadow-[0_18px_48px_rgba(27,54,45,0.22)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#c8a642]/30 bg-[#8c5a3c] px-4 py-3 text-[#faf8f2]">
            <div className="min-w-0">
              <h2 className="font-serif-editorial text-xl leading-tight font-semibold text-[#faf8f2]">
                Próximos Talleres
              </h2>
              <p className="text-[11px] text-[#faf8f2]/85">
                {talleres.length === 1
                  ? '1 fecha activa en el corredor'
                  : `${talleres.length} fechas activas en el corredor`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar próximos talleres"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#faf8f2]/85 transition-colors hover:bg-[#faf8f2]/15 hover:text-[#faf8f2]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#f7f4eb]/70 p-3.5">
            {talleres.map((taller) => {
              const safeUrl = isSafeHref(taller.url_inscripcion);
              return (
                <article
                  key={taller.id}
                  className="space-y-2 rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-3.5 shadow-[0_1px_2px_rgba(27,54,45,0.04)]"
                >
                  <h3 className="font-serif-editorial text-lg leading-snug font-bold text-[#1b362d]">
                    {taller.titulo}
                  </h3>

                  <div className="space-y-1 text-[11px] text-[#1b362d]/85">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
                      <span className="font-semibold">{taller.fecha}</span>
                      {taller.hora && (
                        <>
                          <Clock className="ml-1.5 h-3.5 w-3.5 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
                          <span>{taller.hora}</span>
                        </>
                      )}
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
                      <span>{taller.lugar}</span>
                    </p>
                    {taller.cupos_texto && (
                      <p className="flex items-center gap-1.5 text-[#7a5812]">
                        <Users className="h-3.5 w-3.5 shrink-0 text-[#c8a642]" aria-hidden="true" />
                        <span className="font-medium">{taller.cupos_texto}</span>
                      </p>
                    )}
                  </div>

                  {taller.descripcion && (
                    <p className="text-xs leading-relaxed text-[#1b362d]/80">
                      {taller.descripcion}
                    </p>
                  )}

                  <div className="pt-1">
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target={safeUrl.startsWith('http') ? '_blank' : undefined}
                        rel={safeUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-2 text-xs font-semibold text-[#faf8f2] transition-colors hover:bg-[#24473c]"
                      >
                        <span>Inscribirme al taller</span>
                        <ExternalLink className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                      </a>
                    ) : (
                      <a
                        href={buildTallerWhatsappUrl(whatsappNumber, taller)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-2 text-xs font-semibold text-[#faf8f2] transition-colors hover:bg-[#24473c]"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                        <span>Inscribirme por WhatsApp</span>
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </aside>
      )}

      {/* Floating Terracotta Pill Trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="widget-talleres-panel"
        aria-label={
          open
            ? 'Cerrar próximos talleres'
            : `Ver próximos talleres (${talleres.length})`
        }
        className="inline-flex h-11 items-center gap-2 rounded-full border border-[#c8a642]/70 bg-[#8c5a3c] px-4 text-xs font-semibold text-[#faf8f2] shadow-[0_6px_20px_rgba(140,90,60,0.3)] transition-all duration-150 hover:bg-[#774a30] active:scale-95"
      >
        {open ? (
          <>
            <X className="h-4 w-4 text-[#faf8f2]" aria-hidden="true" />
            <span>Cerrar talleres</span>
          </>
        ) : (
          <>
            <Calendar className="h-4 w-4 text-[#f8efd4]" aria-hidden="true" />
            <span className="whitespace-nowrap">Próximos Talleres</span>
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#1b362d] px-1.5 font-mono text-[10px] font-bold text-[#f8efd4] tabular-nums">
              {talleres.length}
            </span>
          </>
        )}
      </button>
    </div>
  );
};
