import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircle,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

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
  const msg = `Hola equipo ANIDA, quiero saber más sobre el taller "${taller.titulo}" (${taller.fecha} en ${taller.lugar}).`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export const WidgetTalleres: React.FC<WidgetTalleresProps> = ({ talleres, whatsappNumber }) => {
  const [open, setOpen] = useState(false);
  const [activeFormTallerId, setActiveFormTallerId] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [contacto, setContacto] = useState('');
  const [comuna, setComuna] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedByTaller, setConfirmedByTaller] = useState<Record<number, string>>({});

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

  const openRegistrationForm = (tallerId: number) => {
    if (activeFormTallerId === tallerId) {
      setActiveFormTallerId(null);
      setFormError(null);
      return;
    }
    setActiveFormTallerId(tallerId);
    setFormError(null);
  };

  const handleSubmitRegistration = async (ev: React.FormEvent, tallerId: number) => {
    ev.preventDefault();
    if (submitting) return;

    const cleanNombre = nombre.trim();
    const cleanContacto = contacto.trim();
    const cleanComuna = comuna.trim();

    if (cleanNombre.length < 2) {
      setFormError('Por favor ingresa tu nombre completo.');
      return;
    }
    if (cleanContacto.length < 5) {
      setFormError('Ingresa un número de WhatsApp o correo electrónico válido.');
      return;
    }

    setSubmitting(true);
    setFormError(null);

    try {
      const resp = await fetch('/api/talleres/inscribir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          taller_id: tallerId,
          nombre: cleanNombre,
          contacto: cleanContacto,
          comuna: cleanComuna || undefined,
        }),
      });

      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        mensaje?: string;
        message?: string;
      } | null;

      if (!resp.ok || !data?.ok) {
        setFormError(
          data?.message || data?.mensaje || 'No se pudo completar tu inscripción. Intenta nuevamente.'
        );
        return;
      }

      const confirmMsg =
        data.mensaje || '¡Inscripción confirmada! Te esperamos en el taller.';
      setConfirmedByTaller((prev) => ({ ...prev, [tallerId]: confirmMsg }));
      setActiveFormTallerId(null);
      setNombre('');
      setContacto('');
      setComuna('');
      setFormError(null);
    } catch {
      setFormError('Sin conexión. Verifica tu internet e intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed bottom-[84px] left-5 z-[9998] flex flex-col items-start font-sans-ui md:bottom-5"
      aria-live="polite"
    >
      {/* Anchored naturalist card (no modal popup) */}
      {open && (
        <aside
          id="widget-talleres-panel"
          role="dialog"
          aria-modal="false"
          aria-label="Próximos Talleres ANIDA"
          className="mb-3 flex max-h-[min(560px,calc(100vh-160px))] w-[min(368px,calc(100vw-40px))] flex-col overflow-hidden rounded-2xl border border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] shadow-[0_18px_48px_rgba(27,54,45,0.22)] md:max-h-[min(560px,calc(100vh-110px))]"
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
              const isFormOpen = activeFormTallerId === taller.id;
              const confirmedMsg = confirmedByTaller[taller.id];

              return (
                <article
                  key={taller.id}
                  className="space-y-2.5 rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-3.5 shadow-[0_1px_2px_rgba(27,54,45,0.04)]"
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

                  {confirmedMsg && (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-xl border border-[#1b362d]/20 bg-[#e7efe9] px-3 py-2.5 text-xs font-medium text-[#1b362d]"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#1b362d]"
                        aria-hidden="true"
                      />
                      <div className="space-y-1">
                        <p>{confirmedMsg}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmedByTaller((prev) => {
                              const next = { ...prev };
                              delete next[taller.id];
                              return next;
                            });
                            setActiveFormTallerId(taller.id);
                          }}
                          className="text-[11px] font-semibold text-[#8c5a3c] underline hover:text-[#1b362d]"
                        >
                          Inscribir a otra persona
                        </button>
                      </div>
                    </div>
                  )}

                  {!confirmedMsg && isFormOpen && (
                    <form
                      onSubmit={(ev) => void handleSubmitRegistration(ev, taller.id)}
                      className="space-y-2 rounded-xl border border-[#c8a642]/50 bg-[#f7f4eb] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold text-[#1b362d]">
                          Reserva tu cupo
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveFormTallerId(null);
                            setFormError(null);
                          }}
                          className="text-[11px] font-medium text-[#1b362d]/60 hover:text-[#1b362d]"
                        >
                          Cancelar
                        </button>
                      </div>

                      <div>
                        <label
                          htmlFor={`taller-nombre-${taller.id}`}
                          className="mb-0.5 block text-[10px] font-semibold text-[#1b362d]/80"
                        >
                          Nombre completo *
                        </label>
                        <input
                          id={`taller-nombre-${taller.id}`}
                          type="text"
                          required
                          maxLength={120}
                          value={nombre}
                          onChange={(e) => setNombre(e.target.value)}
                          placeholder="Ej: Camila Rojas"
                          className="w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-1.5 text-xs text-[#1b362d] placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`taller-contacto-${taller.id}`}
                          className="mb-0.5 block text-[10px] font-semibold text-[#1b362d]/80"
                        >
                          WhatsApp o Correo *
                        </label>
                        <input
                          id={`taller-contacto-${taller.id}`}
                          type="text"
                          required
                          maxLength={120}
                          value={contacto}
                          onChange={(e) => setContacto(e.target.value)}
                          placeholder="+56 9 ... o correo@ejemplo.cl"
                          className="w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-1.5 text-xs text-[#1b362d] placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:outline-none"
                        />
                        <p className="mt-1 text-[10px] leading-snug text-[#1b362d]/65">
                          Usa el mismo correo o teléfono de tu Álbum ANIDA para vincular tu progreso de explorador/a.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor={`taller-comuna-${taller.id}`}
                          className="mb-0.5 block text-[10px] font-semibold text-[#1b362d]/80"
                        >
                          Comuna (opcional)
                        </label>
                        <input
                          id={`taller-comuna-${taller.id}`}
                          type="text"
                          maxLength={80}
                          value={comuna}
                          onChange={(e) => setComuna(e.target.value)}
                          placeholder="Pichilemu, Pañul, Ciruelos..."
                          className="w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-1.5 text-xs text-[#1b362d] placeholder:text-[#1b362d]/40 focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>

                      {formError && (
                        <p
                          role="alert"
                          className="rounded-lg border border-[#8c5a3c]/40 bg-[#f6e8df] px-2.5 py-1.5 text-[11px] font-medium text-[#8c5a3c]"
                        >
                          {formError}
                        </p>
                      )}

                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-2 text-xs font-semibold text-[#faf8f2] transition-colors hover:bg-[#24473c] disabled:opacity-60"
                      >
                        {submitting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                        )}
                        <span>{submitting ? 'Confirmando...' : 'Confirmar inscripción'}</span>
                      </button>
                    </form>
                  )}

                  {!confirmedMsg && !isFormOpen && (
                    <div className="flex flex-col gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => openRegistrationForm(taller.id)}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#1b362d] px-3 py-2 text-xs font-semibold text-[#faf8f2] transition-colors hover:bg-[#24473c]"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                        <span>Inscribirme</span>
                      </button>

                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target={safeUrl.startsWith('http') ? '_blank' : undefined}
                          rel={safeUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-[11px] font-medium text-[#1b362d]/85 transition-colors hover:border-[#c8a642] hover:bg-[#fffdf9]"
                        >
                          <span>Enlace externo</span>
                          <ExternalLink className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                        </a>
                      ) : (
                        <a
                          href={buildTallerWhatsappUrl(whatsappNumber, taller)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-[11px] font-medium text-[#1b362d]/85 transition-colors hover:border-[#c8a642] hover:bg-[#fffdf9]"
                        >
                          <MessageCircle className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                          <span>Consultar por WhatsApp</span>
                        </a>
                      )}
                    </div>
                  )}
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
