import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react';

export interface AsistenteMemoriaRecord {
  id: number;
  pregunta: string;
  respuesta_bot: string;
  respuesta_curada: string | null;
  valoracion: number;
  aprobada: number;
  creado_en: string;
}

type FilterMode = 'all' | 'pending' | 'negative' | 'approved';

interface AdminAsistenteTabProps {
  adminKey: string;
  onAuthExpired: () => void;
}

function formatDate(raw: string): string {
  if (!raw) return '';
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T') + 'Z';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AdminAsistenteTab: React.FC<AdminAsistenteTabProps> = ({
  adminKey,
  onAuthExpired,
}) => {
  const [records, setRecords] = useState<AsistenteMemoriaRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterMode>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ id: number; msg: string; ok: boolean } | null>(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const resp = await fetch('/api/asistente/admin', {
        headers: {
          'x-admin-key': adminKey,
        },
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        registros?: AsistenteMemoriaRecord[];
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo cargar la memoria del asistente.');
      }
      const list = Array.isArray(data.registros) ? data.registros : [];
      setRecords(list);
      setDrafts((prev) => {
        const next: Record<number, string> = { ...prev };
        for (const r of list) {
          if (typeof next[r.id] !== 'string') {
            next[r.id] = r.respuesta_curada ?? r.respuesta_bot;
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error consultando registros.');
    } finally {
      setLoading(false);
    }
  }, [adminKey, onAuthExpired]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const counts = useMemo(() => {
    const pending = records.filter((r) => r.aprobada === 0).length;
    const negative = records.filter((r) => r.valoracion === -1).length;
    const approved = records.filter((r) => r.aprobada === 1).length;
    return { total: records.length, pending, negative, approved };
  }, [records]);

  const visibleRecords = useMemo(() => {
    if (filter === 'pending') return records.filter((r) => r.aprobada === 0);
    if (filter === 'negative') return records.filter((r) => r.valoracion === -1);
    if (filter === 'approved') return records.filter((r) => r.aprobada === 1);
    return records;
  }, [records, filter]);

  const handleApprove = async (record: AsistenteMemoriaRecord) => {
    const curatedText = (drafts[record.id] ?? record.respuesta_curada ?? record.respuesta_bot).trim();
    if (!curatedText) {
      setFeedback({
        id: record.id,
        ok: false,
        msg: 'Escribe la respuesta ideal antes de aprobar.',
      });
      return;
    }

    setBusyId(record.id);
    setFeedback(null);
    try {
      const resp = await fetch('/api/asistente/admin/aprobar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          id: record.id,
          respuesta_curada: curatedText,
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo aprobar la respuesta.');
      }
      setRecords((prev) =>
        prev.map((r) =>
          r.id === record.id
            ? { ...r, respuesta_curada: curatedText, aprobada: 1 }
            : r
        )
      );
      setFeedback({
        id: record.id,
        ok: true,
        msg: 'Aprobada. El asistente usará esta respuesta para aprender.',
      });
    } catch (err) {
      setFeedback({
        id: record.id,
        ok: false,
        msg: err instanceof Error ? err.message : 'Error al guardar.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: number) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const resp = await fetch('/api/asistente/admin/aprobar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          id,
          action: 'delete',
        }),
      });
      if (resp.status === 401) {
        onAuthExpired();
        return;
      }
      const data = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!resp.ok || !data?.ok) {
        throw new Error(data?.message || 'No se pudo eliminar el registro.');
      }
      setRecords((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setFeedback({
        id,
        ok: false,
        msg: err instanceof Error ? err.message : 'Error al eliminar.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
            <h2 className="font-serif-editorial text-2xl font-bold text-[#1b362d]">
              Entrenar Asistente Naturalista
            </h2>
          </div>
          <p className="max-w-2xl text-xs leading-relaxed text-[#1b362d]/75">
            Revisa las preguntas reales de los visitantes, corrige las respuestas que necesiten
            ajustes y presiona <strong>Aprobar y entrenar</strong>. El asistente responderá
            directamente las consultas similares y usará las últimas 15 respuestas aprobadas como
            guía dinámica.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRecords()}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3.5 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:border-[#c8a642] hover:bg-[#fffdf9] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[#8c5a3c] ${loading ? 'animate-spin' : ''}`} />
          <span>Actualizar lista</span>
        </button>
      </div>

      {/* KPI Strip + Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `Todas (${counts.total})` },
              { id: 'pending', label: `Pendientes (${counts.pending})` },
              { id: 'negative', label: `Con 👎 Mejorar (${counts.negative})` },
              { id: 'approved', label: `Aprobadas (${counts.approved})` },
            ] as const
          ).map((chip) => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilter(chip.id)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                    : 'border-[#e2dac8] bg-[#fffdf9] text-[#1b362d]/80 hover:border-[#c8a642]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-[#8c5a3c]/40 bg-[#f6e8df] px-4 py-3 text-xs font-medium text-[#8c5a3c]">
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && records.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] py-12 text-xs text-[#1b362d]/70">
          <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" />
          <span>Cargando memoria de conversaciones...</span>
        </div>
      ) : visibleRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#e2dac8] bg-[#fffdf9]/70 px-6 py-10 text-center text-xs text-[#1b362d]/65">
          {filter === 'all'
            ? 'Aún no hay preguntas registradas por el asistente en línea. Aparecerán aquí automáticamente cuando los visitantes escriban dudas.'
            : 'No hay registros en este filtro.'}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRecords.map((rec) => {
            const isBusy = busyId === rec.id;
            const draftVal = drafts[rec.id] ?? rec.respuesta_curada ?? rec.respuesta_bot;
            const rowMsg = feedback?.id === rec.id ? feedback : null;
            return (
              <article
                key={rec.id}
                className={`rounded-2xl border bg-[#fffdf9] p-4 shadow-xs ${
                  rec.aprobada === 1
                    ? 'border-[#1b362d]/30'
                    : rec.valoracion === -1
                      ? 'border-[#8c5a3c]/50'
                      : 'border-[#e2dac8]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-semibold text-[#1b362d]/50">
                        #{rec.id}
                      </span>
                      {rec.aprobada === 1 ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#1b362d]/25 bg-[#e7efe9] px-2 py-0.5 text-[10px] font-semibold text-[#1b362d]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Aprobada y activa
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#c8a642]/50 bg-[#f8efd4] px-2 py-0.5 text-[10px] font-semibold text-[#7a5812]">
                          Pendiente de revisión
                        </span>
                      )}
                      {rec.valoracion === -1 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#8c5a3c]/40 bg-[#f6e8df] px-2 py-0.5 text-[10px] font-semibold text-[#8c5a3c]">
                          <ThumbsDown className="h-2.5 w-2.5" aria-hidden="true" />
                          Mejorar
                        </span>
                      )}
                      {rec.valoracion === 1 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#1b362d]/25 bg-[#e7efe9] px-2 py-0.5 text-[10px] font-semibold text-[#1b362d]">
                          <ThumbsUp className="h-2.5 w-2.5" aria-hidden="true" />
                          Útil
                        </span>
                      )}
                      <span className="text-[10px] text-[#1b362d]/50">
                        {formatDate(rec.creado_en)}
                      </span>
                    </div>
                    <h3 className="font-serif-editorial text-lg font-bold text-[#1b362d]">
                      “{rec.pregunta}”
                    </h3>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(rec.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2.5 py-1.5 text-[11px] font-medium text-[#8c5a3c] transition-colors hover:border-[#8c5a3c] hover:bg-[#f6e8df] disabled:opacity-50"
                    aria-label={`Eliminar consulta ${rec.id}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Eliminar</span>
                  </button>
                </div>

                {/* Original bot reply reference */}
                <div className="mt-3 rounded-xl border border-[#e2dac8]/80 bg-[#f7f4eb]/70 px-3.5 py-2.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1b362d]/55">
                    Respuesta original del bot
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-[#1b362d]/80">
                    {rec.respuesta_bot}
                  </p>
                </div>

                {/* Curated response editor */}
                <div className="mt-3 space-y-1.5">
                  <label
                    htmlFor={`curada-${rec.id}`}
                    className="block text-[10px] font-semibold uppercase tracking-wider text-[#8c5a3c]"
                  >
                    Respuesta curada (editable · se guarda como conocimiento aprobado)
                  </label>
                  <textarea
                    id={`curada-${rec.id}`}
                    rows={4}
                    maxLength={2000}
                    value={draftVal}
                    onChange={(e) =>
                      setDrafts((prev) => ({ ...prev, [rec.id]: e.target.value }))
                    }
                    className="w-full rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-3 py-2 text-xs leading-relaxed text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                    placeholder="Escribe la respuesta ideal en tono naturalista ANIDA..."
                  />
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] text-[#1b362d]/50">
                    {draftVal.length} / 2000 caracteres
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {rowMsg && (
                      <span
                        className={`text-[11px] font-medium ${
                          rowMsg.ok ? 'text-[#1b362d]' : 'text-[#8c5a3c]'
                        }`}
                      >
                        {rowMsg.msg}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={isBusy || !draftVal.trim()}
                      onClick={() => void handleApprove(rec)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-4 py-1.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#24473c] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" />
                      ) : (
                        <Check className="h-3.5 w-3.5 text-[#c8a642]" />
                      )}
                      <span>
                        {rec.aprobada === 1 ? 'Actualizar respuesta' : 'Aprobar y entrenar'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
