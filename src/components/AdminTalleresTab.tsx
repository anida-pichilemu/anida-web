import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Loader2,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { HuinchaItem } from './HuinchaTalleres';
import type { TallerItem } from './WidgetTalleres';

interface AdminTalleresTabProps {
  adminKey: string;
  onAuthExpired: () => void;
  onUpdated?: () => void;
}

export const AdminTalleresTab: React.FC<AdminTalleresTabProps> = ({
  adminKey,
  onAuthExpired,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [bannerActive, setBannerActive] = useState(false);
  const [savingBanner, setSavingBanner] = useState(false);
  const [bannerFeedback, setBannerFeedback] = useState<string | null>(null);

  const [talleres, setTalleres] = useState<TallerItem[]>([]);
  const [titulo, setTitulo] = useState('');
  const [fecha, setFecha] = useState('');
  const [hora, setHora] = useState('');
  const [lugar, setLugar] = useState('Pañul');
  const [cuposTexto, setCuposTexto] = useState('');
  const [urlInscripcion, setUrlInscripcion] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [creating, setCreating] = useState(false);
  const [tallerFeedback, setTallerFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/talleres?includeInactive=1', {
        headers: { 'x-admin-key': adminKey },
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        huincha?: HuinchaItem | null;
        talleres?: TallerItem[];
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudieron cargar huincha y talleres.');
      }
      setBannerMsg(data.huincha?.mensaje ?? '');
      setBannerUrl(data.huincha?.url_accion ?? '');
      setBannerActive(data.huincha?.activo === 1);
      setTalleres(Array.isArray(data.talleres) ? data.talleres : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando datos.');
    } finally {
      setLoading(false);
    }
  }, [adminKey, onAuthExpired]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveBanner = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setSavingBanner(true);
    setBannerFeedback(null);
    setError(null);
    try {
      const resp = await fetch('/api/talleres', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          accion: 'guardar_huincha',
          mensaje: bannerMsg,
          url_accion: bannerUrl,
          activo: bannerActive ? 1 : 0,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        huincha?: HuinchaItem | null;
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo guardar la huincha.');
      }
      setBannerFeedback(
        bannerActive
          ? 'Huincha encendida y publicada en la parte superior.'
          : 'Huincha guardada y apagada.'
      );
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error guardando la huincha.');
    } finally {
      setSavingBanner(false);
    }
  };

  const handleCreateTaller = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setCreating(true);
    setTallerFeedback(null);
    setError(null);
    try {
      const resp = await fetch('/api/talleres', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          accion: 'crear_taller',
          titulo,
          fecha,
          hora,
          lugar,
          cupos_texto: cuposTexto,
          url_inscripcion: urlInscripcion,
          descripcion,
          activo: 1,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        taller?: TallerItem | null;
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo crear el taller.');
      }
      setTitulo('');
      setFecha('');
      setHora('');
      setCuposTexto('');
      setUrlInscripcion('');
      setDescripcion('');
      setTallerFeedback('Taller creado y visible en el botón flotante.');
      await loadData();
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando taller.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleTaller = async (taller: TallerItem) => {
    setBusyId(taller.id);
    setError(null);
    try {
      const nextActivo = taller.activo === 1 ? 0 : 1;
      const resp = await fetch('/api/talleres', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          accion: 'toggle_taller',
          id: taller.id,
          activo: nextActivo,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo actualizar el estado del taller.');
      }
      setTalleres((prev) =>
        prev.map((t) => (t.id === taller.id ? { ...t, activo: nextActivo } : t))
      );
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando taller.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTaller = async (id: number) => {
    setBusyId(id);
    setError(null);
    try {
      const resp = await fetch('/api/talleres', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          accion: 'eliminar_taller',
          id,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo eliminar el taller.');
      }
      setTalleres((prev) => prev.filter((t) => t.id !== id));
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando taller.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
            <h2 className="font-serif-editorial text-2xl font-bold text-[#1b362d]">
              Talleres y Huincha Superior
            </h2>
          </div>
          <p className="max-w-2xl text-xs leading-relaxed text-[#1b362d]/75">
            Enciende o apaga el cintillo animado superior y gestiona las próximas fechas de
            talleres sin pop-ups. Cuando no hay huincha ni talleres activos, ambos permanecen
            completamente ocultos para los visitantes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3.5 py-1.5 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#8c5a3c] ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#8c5a3c]/40 bg-[#f6e8df] px-4 py-3 text-xs font-medium text-[#8c5a3c]">
          {error}
        </div>
      )}

      {/* HUINCHA SUPERIOR */}
      <form
        onSubmit={handleSaveBanner}
        className="space-y-4 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-[#1b362d]" aria-hidden="true" />
            <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
              Cintillo superior animado
            </h3>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d]">
            <input
              type="checkbox"
              checked={bannerActive}
              onChange={(e) => setBannerActive(e.target.checked)}
              className="h-4 w-4 accent-[#1b362d]"
            />
            <span>{bannerActive ? 'Visible en la web' : 'Apagada'}</span>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              Mensaje de la huincha
            </label>
            <input
              type="text"
              maxLength={280}
              value={bannerMsg}
              onChange={(e) => setBannerMsg(e.target.value)}
              placeholder="Ej: Taller de escucha de aves este sábado en Pañul · Cupos abiertos"
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              Enlace opcional (https://...)
            </label>
            <input
              type="text"
              maxLength={500}
              value={bannerUrl}
              onChange={(e) => setBannerUrl(e.target.value)}
              placeholder="https://wa.me/569..."
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#1b362d]/70">
            {bannerFeedback ?? 'Fondo verde bosque (#1b362d) con texto crema en bucle continuo.'}
          </span>
          <button
            type="submit"
            disabled={savingBanner}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-4 py-1.5 text-xs font-semibold text-[#faf8f2] hover:bg-[#24473c] disabled:opacity-50"
          >
            {savingBanner ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" />
            ) : (
              <Check className="h-3.5 w-3.5 text-[#c8a642]" />
            )}
            <span>Guardar huincha</span>
          </button>
        </div>
      </form>

      {/* CREAR TALLER */}
      <form
        onSubmit={handleCreateTaller}
        className="space-y-4 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-xs"
      >
        <div className="flex items-center gap-2">
          <Plus className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
          <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
            Agregar fecha de taller
          </h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              Título *
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Salida de escucha matinal"
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              Fecha *
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              placeholder="Sábado 18 de mayo"
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              Hora
            </label>
            <input
              type="text"
              maxLength={40}
              value={hora}
              onChange={(e) => setHora(e.target.value)}
              placeholder="09:30 hrs"
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              Lugar *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={lugar}
              onChange={(e) => setLugar(e.target.value)}
              placeholder="Pañul, Ciruelos, Cáhuil, Pichilemu..."
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              Cupos (texto breve)
            </label>
            <input
              type="text"
              maxLength={80}
              value={cuposTexto}
              onChange={(e) => setCuposTexto(e.target.value)}
              placeholder="15 cupos disponibles"
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
              URL inscripción (opcional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={urlInscripcion}
              onChange={(e) => setUrlInscripcion(e.target.value)}
              placeholder="Si queda vacío usa WhatsApp"
              className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80">
            Descripción breve
          </label>
          <textarea
            rows={2}
            maxLength={600}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Actividad familiar guiada para reconocer cantos del secano costero."
            className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[#1b362d]/70">
            {tallerFeedback ?? 'El botón flotante terracota aparece solo si hay al menos 1 taller activo.'}
          </span>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#8c5a3c] px-4 py-1.5 text-xs font-semibold text-[#faf8f2] hover:bg-[#774a30] disabled:opacity-50"
          >
            {creating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="h-3.5 w-3.5" />
            )}
            <span>Publicar taller</span>
          </button>
        </div>
      </form>

      {/* LISTADO */}
      <div className="space-y-3">
        <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
          Fechas registradas ({talleres.length})
        </h3>
        {loading && talleres.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] py-10 text-xs text-[#1b362d]/70">
            <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" />
            <span>Cargando talleres...</span>
          </div>
        ) : talleres.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#e2dac8] bg-[#fffdf9]/70 px-6 py-8 text-center text-xs text-[#1b362d]/65">
            No hay talleres publicados aún. El botón flotante permanece oculto para los visitantes.
          </div>
        ) : (
          <div className="space-y-2.5">
            {talleres.map((t) => {
              const isBusy = busyId === t.id;
              return (
                <article
                  key={t.id}
                  className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border bg-[#fffdf9] p-4 shadow-xs ${
                    t.activo === 1 ? 'border-[#1b362d]/25' : 'border-[#e2dac8] opacity-75'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          t.activo === 1
                            ? 'bg-[#e7efe9] text-[#1b362d]'
                            : 'bg-[#f6e8df] text-[#8c5a3c]'
                        }`}
                      >
                        {t.activo === 1 ? 'Activo' : 'Pausado'}
                      </span>
                      <span className="text-[11px] font-semibold text-[#8c5a3c]">
                        {t.fecha}
                        {t.hora ? ` · ${t.hora}` : ''}
                      </span>
                      <span className="text-[11px] text-[#1b362d]/70">· {t.lugar}</span>
                    </div>
                    <h4 className="font-serif-editorial text-lg font-bold text-[#1b362d]">
                      {t.titulo}
                    </h4>
                    {t.cupos_texto && (
                      <p className="text-[11px] font-medium text-[#7a5812]">{t.cupos_texto}</p>
                    )}
                    {t.descripcion && (
                      <p className="text-xs leading-relaxed text-[#1b362d]/75">{t.descripcion}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleTaller(t)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-[11px] font-semibold text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50"
                    >
                      {t.activo === 1 ? (
                        <>
                          <Pause className="h-3.5 w-3.5 text-[#8c5a3c]" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 text-[#1b362d]" />
                          <span>Activar</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDeleteTaller(t.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2.5 py-1.5 text-[11px] font-medium text-[#8c5a3c] hover:border-[#8c5a3c] hover:bg-[#f6e8df] disabled:opacity-50"
                      aria-label={`Eliminar taller ${t.titulo}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
