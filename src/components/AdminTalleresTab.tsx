import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Download,
  Loader2,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import type { HuinchaItem } from './HuinchaTalleres';
import type { TallerItem } from './WidgetTalleres';

export interface InscripcionItem {
  id: number;
  taller_id: number;
  nombre: string;
  contacto: string;
  comuna: string | null;
  asistio: number;
  fecha_asistencia: string | null;
  creado_en: string;
  taller_titulo?: string | null;
  taller_fecha?: string | null;
  taller_hora?: string | null;
  taller_lugar?: string | null;
  taller_activo?: number | null;
  tiene_album?: boolean;
  laminas_desbloqueadas?: number;
  album_completo?: boolean;
  nombre_album?: string | null;
}

type AlbumFilterMode = 'all' | 'with_album' | 'without_album';

interface AdminTalleresTabProps {
  adminKey: string;
  onAuthExpired: () => void;
  onUpdated?: () => void;
}

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function formatDateTimeCL(raw: string | null | undefined): string {
  if (!raw) return '—';
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('es-CL', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function sanitizeCsvCell(raw: unknown): string {
  let str = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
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

  // Participantes e Historial de Asistencia
  const [inscripciones, setInscripciones] = useState<InscripcionItem[]>([]);
  const [loadingInscripciones, setLoadingInscripciones] = useState(true);
  const [filterTallerId, setFilterTallerId] = useState<string>('all');
  const [albumFilter, setAlbumFilter] = useState<AlbumFilterMode>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyAsistenciaId, setBusyAsistenciaId] = useState<number | null>(null);

  const loadInscripciones = useCallback(async () => {
    setLoadingInscripciones(true);
    try {
      const resp = await fetch('/api/talleres/inscripciones', {
        cache: 'no-store',
        headers: { 'x-admin-key': adminKey },
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        inscripciones?: InscripcionItem[];
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudieron cargar las inscripciones.');
      }
      setInscripciones(Array.isArray(data.inscripciones) ? data.inscripciones : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando inscripciones.');
    } finally {
      setLoadingInscripciones(false);
    }
  }, [adminKey, onAuthExpired]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/talleres?includeInactive=1', {
        cache: 'no-store',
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
    await loadInscripciones();
  }, [adminKey, loadInscripciones, onAuthExpired]);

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
      await loadInscripciones();
      onUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error eliminando taller.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAsistencia = async (item: InscripcionItem) => {
    setBusyAsistenciaId(item.id);
    setError(null);
    const nextAsistio = item.asistio === 1 ? 0 : 1;
    try {
      const resp = await fetch('/api/talleres/asistencia', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          id: item.id,
          asistio: nextAsistio,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        asistio?: number;
        fecha_asistencia?: string | null;
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo actualizar la asistencia.');
      }
      setInscripciones((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? {
                ...row,
                asistio: typeof data.asistio === 'number' ? data.asistio : nextAsistio,
                fecha_asistencia: data.fecha_asistencia ?? null,
              }
            : row
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error actualizando asistencia.');
    } finally {
      setBusyAsistenciaId(null);
    }
  };

  const tallerFilterOptions = useMemo(() => {
    const map = new Map<number, string>();
    for (const t of talleres) {
      map.set(t.id, `${t.titulo} (${t.fecha})`);
    }
    for (const row of inscripciones) {
      if (!map.has(row.taller_id)) {
        map.set(
          row.taller_id,
          row.taller_titulo
            ? `${row.taller_titulo}${row.taller_fecha ? ` (${row.taller_fecha})` : ''}`
            : `Taller eliminado (#${row.taller_id})`
        );
      }
    }
    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [talleres, inscripciones]);

  const filteredInscripciones = useMemo(() => {
    const q = normalizeSearch(searchTerm);
    return inscripciones.filter((row) => {
      if (filterTallerId !== 'all' && String(row.taller_id) !== filterTallerId) {
        return false;
      }
      if (albumFilter === 'with_album' && !row.tiene_album) {
        return false;
      }
      if (albumFilter === 'without_album' && row.tiene_album) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearch(
        `${row.nombre} ${row.nombre_album ?? ''} ${row.contacto} ${row.comuna ?? ''} ${row.taller_titulo ?? ''} ${row.taller_lugar ?? ''}`
      );
      return haystack.includes(q);
    });
  }, [inscripciones, filterTallerId, albumFilter, searchTerm]);

  const attendanceStats = useMemo(() => {
    const total = filteredInscripciones.length;
    const present = filteredInscripciones.filter((r) => r.asistio === 1).length;
    const withAlbum = filteredInscripciones.filter((r) => Boolean(r.tiene_album)).length;
    return {
      total,
      present,
      pending: total - present,
      withAlbum,
    };
  }, [filteredInscripciones]);

  const getAlbumStatusLabel = (row: InscripcionItem): string => {
    if (row.album_completo) return 'Medalla Explorador (34/34)';
    if (row.tiene_album) return `Álbum Activo (${row.laminas_desbloqueadas ?? 0}/34)`;
    return 'Sin álbum';
  };

  const handleExportCsv = () => {
    if (filteredInscripciones.length === 0) return;

    const headers = [
      'ID',
      'Taller',
      'Fecha Taller',
      'Lugar',
      'Nombre Participante',
      'Nombre en Álbum',
      'WhatsApp o Correo',
      'Comuna',
      'Estado Álbum',
      'Láminas Desbloqueadas',
      'Álbum Completo',
      'Estado Asistencia',
      'Fecha Asistencia',
      'Fecha Inscripción',
    ];

    const lines = [
      headers.map(sanitizeCsvCell).join(','),
      ...filteredInscripciones.map((row) =>
        [
          row.id,
          row.taller_titulo ?? `Taller #${row.taller_id}`,
          row.taller_fecha ?? '',
          row.taller_lugar ?? '',
          row.nombre,
          row.nombre_album ?? '',
          row.contacto,
          row.comuna ?? '',
          getAlbumStatusLabel(row),
          row.tiene_album ? row.laminas_desbloqueadas ?? 0 : 0,
          row.album_completo ? 'Sí' : 'No',
          row.asistio === 1 ? 'Asistió' : 'Inscrito',
          row.asistio === 1 ? formatDateTimeCL(row.fecha_asistencia) : '',
          formatDateTimeCL(row.creado_en),
        ]
          .map(sanitizeCsvCell)
          .join(',')
      ),
    ];

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const suffix =
      filterTallerId === 'all' ? 'todos' : `taller-${filterTallerId}`;
    link.download = `anida-asistencia-${suffix}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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
            Enciende o apaga el cintillo animado superior, gestiona las próximas fechas y pasa
            lista de asistencia desde el celular en terreno.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading || loadingInscripciones}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3.5 py-1.5 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[#8c5a3c] ${
              loading || loadingInscripciones ? 'animate-spin' : ''
            }`}
          />
          <span>Actualizar</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#8c5a3c]/40 bg-[#f6e8df] px-4 py-3 text-xs font-medium text-[#8c5a3c]"
        >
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
              URL externa opcional
            </label>
            <input
              type="text"
              maxLength={500}
              value={urlInscripcion}
              onChange={(e) => setUrlInscripcion(e.target.value)}
              placeholder="Opcional (el widget ya incluye formulario)"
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

      {/* LISTADO DE TALLERES */}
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
              const inscritosTaller = inscripciones.filter((i) => i.taller_id === t.id).length;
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
                      <button
                        type="button"
                        onClick={() => setFilterTallerId(String(t.id))}
                        className="inline-flex items-center gap-1 rounded-full border border-[#e2dac8] bg-[#f7f4eb] px-2 py-0.5 text-[10px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
                      >
                        <Users className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                        <span>{inscritosTaller} inscritos</span>
                      </button>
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

      {/* PARTICIPANTES E HISTORIAL DE ASISTENCIA */}
      <section className="space-y-4 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#1b362d]" aria-hidden="true" />
              <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                Participantes e Historial de Asistencia
              </h3>
            </div>
            <p className="text-xs text-[#1b362d]/70">
              Filtra por taller o busca por nombre/contacto para ver el historial de cada persona y
              pasar lista en terreno.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredInscripciones.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-3.5 py-1.5 text-xs font-semibold text-[#faf8f2] hover:bg-[#24473c] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
            <span>Exportar CSV</span>
          </button>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/70 px-3 py-2.5">
            <p className="text-[10px] font-semibold text-[#1b362d]/65 uppercase">Inscritos</p>
            <p className="font-serif-editorial text-2xl font-bold text-[#1b362d] tabular-nums">
              {attendanceStats.total}
            </p>
          </div>
          <div className="rounded-xl border border-[#1b362d]/20 bg-[#e7efe9]/70 px-3 py-2.5">
            <p className="text-[10px] font-semibold text-[#1b362d]/75 uppercase">Asistieron</p>
            <p className="font-serif-editorial text-2xl font-bold text-[#1b362d] tabular-nums">
              {attendanceStats.present}
            </p>
          </div>
          <div className="rounded-xl border border-[#c8a642]/35 bg-[#f8efd4]/60 px-3 py-2.5">
            <p className="text-[10px] font-semibold text-[#7a5812] uppercase">Pendientes</p>
            <p className="font-serif-editorial text-2xl font-bold text-[#8c5a3c] tabular-nums">
              {attendanceStats.pending}
            </p>
          </div>
          <div className="rounded-xl border border-[#c8a642]/50 bg-[#1b362d]/6 px-3 py-2.5">
            <p className="text-[10px] font-semibold text-[#1b362d]/75 uppercase">Con álbum</p>
            <p className="font-serif-editorial text-2xl font-bold text-[#1b362d] tabular-nums">
              {attendanceStats.withAlbum}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="filtro-taller-asistencia"
                className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80"
              >
                Filtrar por taller
              </label>
              <select
                id="filtro-taller-asistencia"
                value={filterTallerId}
                onChange={(e) => setFilterTallerId(e.target.value)}
                className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 px-3 py-2 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
              >
                <option value="all">Todos los talleres ({inscripciones.length})</option>
                {tallerFilterOptions.map((opt) => (
                  <option key={opt.id} value={String(opt.id)}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="buscar-participante"
                className="mb-1 block text-[11px] font-semibold text-[#1b362d]/80"
              >
                Buscar por nombre o contacto
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#1b362d]/45"
                  aria-hidden="true"
                />
                <input
                  id="buscar-participante"
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Ej: Camila, +569..., correo@..."
                  className="w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 py-2 pr-3 pl-8 text-xs text-[#1b362d] focus:border-[#c8a642] focus:bg-[#fffdf9] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar participantes por estado de Álbum ANIDA"
          >
            <span className="mr-1 text-[11px] font-semibold text-[#1b362d]/70">
              Estado en ANIDA:
            </span>
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'with_album', label: 'Con álbum activo/completo' },
                { id: 'without_album', label: 'Sin álbum' },
              ] as const
            ).map((opt) => {
              const active = albumFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAlbumFilter(opt.id)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#1b362d] bg-[#1b362d] text-[#faf8f2]'
                      : 'border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d]/80 hover:border-[#c8a642] hover:bg-[#fffdf9]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Attendance List */}
        {loadingInscripciones && inscripciones.length === 0 ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/50 py-8 text-xs text-[#1b362d]/70">
            <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" />
            <span>Cargando participantes...</span>
          </div>
        ) : filteredInscripciones.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#e2dac8] bg-[#f7f4eb]/40 px-4 py-8 text-center text-xs text-[#1b362d]/65">
            {inscripciones.length === 0
              ? 'Todavía no hay inscripciones registradas desde el botón de talleres.'
              : 'No hay participantes que coincidan con el filtro o búsqueda actual.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredInscripciones.map((row) => {
              const isPresent = row.asistio === 1;
              const isBusy = busyAsistenciaId === row.id;
              const unlockedCount = row.laminas_desbloqueadas ?? 0;
              return (
                <article
                  key={row.id}
                  className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                    isPresent
                      ? 'border-[#1b362d]/30 bg-[#e7efe9]/45'
                      : 'border-[#e2dac8] bg-[#f7f4eb]/40'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h4 className="text-sm font-bold text-[#1b362d]">{row.nombre}</h4>

                      {row.album_completo ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#c8a642] bg-[#1b362d] px-2.5 py-0.5 text-[10px] font-semibold text-[#f8efd4]">
                          <Award className="h-3 w-3 text-[#c8a642]" aria-hidden="true" />
                          <span>Medalla Explorador (34/34)</span>
                        </span>
                      ) : row.tiene_album ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#1b362d]/25 bg-[#e7efe9] px-2.5 py-0.5 text-[10px] font-semibold text-[#1b362d]">
                          <BookOpen className="h-3 w-3 text-[#1b362d]" aria-hidden="true" />
                          <span>Álbum Activo ({unlockedCount}/34)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-[#d4d1c7] bg-[#ecebe6] px-2.5 py-0.5 text-[10px] font-medium text-[#5c5c56]">
                          Sin álbum
                        </span>
                      )}

                      {row.comuna && (
                        <span className="rounded-full border border-[#e2dac8] bg-[#fffdf9] px-2 py-0.5 text-[10px] font-medium text-[#8c5a3c]">
                          {row.comuna}
                        </span>
                      )}
                    </div>

                    {row.nombre_album && (
                      <p className="text-[11px] font-medium text-[#1b362d]/70">
                        Nombre en álbum: <span className="font-semibold text-[#1b362d]">{row.nombre_album}</span>
                      </p>
                    )}

                    <p className="text-xs font-medium text-[#1b362d]/85 break-all">
                      {row.contacto}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#1b362d]/70">
                      <span className="font-semibold text-[#8c5a3c]">
                        {row.taller_titulo ?? `Taller eliminado (#${row.taller_id})`}
                      </span>
                      {row.taller_fecha && <span>· {row.taller_fecha}</span>}
                      {row.taller_lugar && <span>· {row.taller_lugar}</span>}
                    </div>

                    <p className="text-[10px] text-[#1b362d]/55">
                      Inscrito: {formatDateTimeCL(row.creado_en)}
                      {isPresent && row.fecha_asistencia
                        ? ` · Asistencia: ${formatDateTimeCL(row.fecha_asistencia)}`
                        : ''}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleAsistencia(row)}
                    className={`inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-colors active:scale-[0.98] disabled:opacity-60 sm:min-w-[164px] ${
                      isPresent
                        ? 'bg-[#1b362d] text-[#faf8f2] hover:bg-[#24473c]'
                        : 'border border-[#8c5a3c]/50 bg-[#fffdf9] text-[#1b362d] hover:border-[#1b362d] hover:bg-[#f7f4eb]'
                    }`}
                  >
                    {isBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" aria-hidden="true" />
                    ) : isPresent ? (
                      <CheckCircle2 className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                    ) : (
                      <Check className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                    )}
                    <span>{isPresent ? 'Asistió ✓' : 'Marcar Asistencia'}</span>
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
