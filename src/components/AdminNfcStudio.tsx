import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Square,
  Unlock,
  Zap,
} from 'lucide-react';
import type {
  AdminPieceRecord,
  LotDefinition,
  NfcWorkshopSecurityConfig,
  SpeciesCardData,
} from '../types/species';
import { downloadTextFile } from '../utils/fieldExports';

interface WebNdefRecord {
  recordType: string;
  mediaType?: string;
  encoding?: string;
  data?: DataView;
}

interface WebNdefReadingEvent extends Event {
  serialNumber?: string;
  message?: {
    records?: WebNdefRecord[];
  };
}

interface WebNdefReaderInstance extends EventTarget {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  write: (
    message: { records: Array<{ recordType: string; data: string }> },
    options?: { overwrite?: boolean; signal?: AbortSignal }
  ) => Promise<void>;
}

interface ScannedTagSnapshot {
  uid: string;
  scannedAt: string;
  records: Array<{ type: string; value: string }>;
  url: string | null;
  token: string | null;
  matchedPiece: AdminPieceRecord | null;
}

interface AdminNfcStudioProps {
  adminKey: string;
  pieces: AdminPieceRecord[];
  catalog: SpeciesCardData[];
  lots: LotDefinition[];
  nfcSecurity: NfcWorkshopSecurityConfig;
  onNfcSecuritySaved: (cfg: NfcWorkshopSecurityConfig) => void;
  onPieceUpdated: (piece: AdminPieceRecord) => void;
  onAuthExpired: () => void;
}

function asciiToHex4(ascii: string): string {
  const padded = ascii.slice(0, 4).padEnd(4, '0');
  return Array.from(padded)
    .map((ch) => ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0'))
    .join('');
}

function hex4ToAscii(hex: string): string {
  const clean = hex.replace(/[^0-9A-Fa-f]/g, '').slice(0, 8);
  if (clean.length !== 8) return '';
  let out = '';
  for (let i = 0; i < 8; i += 2) {
    const code = Number.parseInt(clean.slice(i, i + 2), 16);
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
    else return '';
  }
  return out;
}

function extractTokenFromUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw, window.location.origin);
    const token = parsed.searchParams.get('token') ?? parsed.searchParams.get('code');
    return token ? token.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

function buildKotlinNtagHelper(cfg: NfcWorkshopSecurityConfig): string {
  const pwd = cfg.passwordHex || '414E3236';
  const pack = cfg.packHex || '414E';
  const p0 = pwd.slice(0, 2);
  const p1 = pwd.slice(2, 4);
  const p2 = pwd.slice(4, 6);
  const p3 = pwd.slice(6, 8);
  const k0 = pack.slice(0, 2);
  const k1 = pack.slice(2, 4);
  const accessByte = cfg.readProtected ? '0x80' : '0x00';
  const auth0Hex = `0x${Math.min(255, Math.max(4, cfg.auth0Page)).toString(16).toUpperCase().padStart(2, '0')}`;

  return `package cl.anida.nfc

import android.nfc.Tag
import android.nfc.tech.Ndef
import android.nfc.tech.NfcA
import android.nfc.NdefMessage
import android.nfc.NdefRecord

/**
 * Helper NTAG215 para ANIDA — Escritura de link + clave reversible (solo escritura protegida).
 * NUNCA usa makeReadOnly(); permite desbloquear y reutilizar el chip con PWD_AUTH (0x1B).
 */
object AnidaNtag215Helper {
    private val PWD = byteArrayOf(0x${p0}.toByte(), 0x${p1}.toByte(), 0x${p2}.toByte(), 0x${p3}.toByte())
    private val PACK = byteArrayOf(0x${k0}.toByte(), 0x${k1}.toByte(), 0x00, 0x00)

    fun writeProtectedUrl(tag: Tag, url: String) {
        // 1) Si ya tiene clave ANIDA previa, autenticar antes de sobrescribir
        val nfca = NfcA.get(tag)
        if (nfca != null) {
            nfca.connect()
            try {
                try {
                    nfca.transceive(byteArrayOf(0x1B, PWD[0], PWD[1], PWD[2], PWD[3]))
                } catch (_: Exception) {
                    // Chip virgen o sin clave previa: reconectar para limpiar estado RF
                    nfca.close()
                    nfca.connect()
                }
                // Temporalmente liberar AUTH0 mientras Ndef escribe
                nfca.transceive(byteArrayOf(0xA2.toByte(), 0x83.toByte(), 0x00, 0x00, 0x00, 0xFF.toByte()))
            } finally {
                nfca.close()
            }
        }

        // 2) Grabar URL NDEF con el token ANIDA
        val ndef = Ndef.get(tag) ?: error("Etiqueta sin soporte NDEF")
        ndef.connect()
        try {
            ndef.writeNdefMessage(NdefMessage(arrayOf(NdefRecord.createUri(url))))
        } finally {
            ndef.close()
        }

        // 3) Configurar PWD (pág. 133), PACK (pág. 134), ACCESS (pág. 132) y AUTH0 (pág. 131)
        val lockNfca = NfcA.get(tag) ?: error("Sin acceso NfcA para configurar clave")
        lockNfca.connect()
        try {
            lockNfca.transceive(byteArrayOf(0xA2.toByte(), 0x86.toByte(), PACK[0], PACK[1], 0x00, 0x00))
            lockNfca.transceive(byteArrayOf(0xA2.toByte(), 0x85.toByte(), PWD[0], PWD[1], PWD[2], PWD[3]))
            // ACCESS byte0: ${accessByte} (PROT=${cfg.readProtected ? 1 : 0}: ${cfg.readProtected ? 'lectura+escritura requieren clave' : 'lectura pública libre, escritura bloqueada'})
            lockNfca.transceive(byteArrayOf(0xA2.toByte(), 0x84.toByte(), ${accessByte}.toByte(), 0x00, 0x00, 0x00))
            // AUTH0 byte3: ${auth0Hex} (protege desde página ${cfg.auth0Page})
            lockNfca.transceive(byteArrayOf(0xA2.toByte(), 0x83.toByte(), 0x00, 0x00, 0x00, ${auth0Hex}.toByte()))
        } finally {
            lockNfca.close()
        }
    }

    fun unlockToReuse(tag: Tag) {
        val nfca = NfcA.get(tag) ?: error("Sin acceso NfcA")
        nfca.connect()
        try {
            nfca.transceive(byteArrayOf(0x1B, PWD[0], PWD[1], PWD[2], PWD[3]))
            nfca.transceive(byteArrayOf(0xA2.toByte(), 0x83.toByte(), 0x00, 0x00, 0x00, 0xFF.toByte()))
        } finally {
            nfca.close()
        }
    }
}
`;
}

export const AdminNfcStudio: React.FC<AdminNfcStudioProps> = ({
  adminKey,
  pieces,
  catalog,
  lots,
  nfcSecurity,
  onNfcSecuritySaved,
  onPieceUpdated,
  onAuthExpired,
}) => {
  const hasWebNfc =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { NDEFReader?: unknown }).NDEFReader === 'function';

  // Reader state
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastScanned, setLastScanned] = useState<ScannedTagSnapshot | null>(null);
  const scanAbortRef = useRef<AbortController | null>(null);

  // Writer state
  const [lotFilter, setLotFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCode, setSelectedCode] = useState<string>(() => pieces[0]?.code ?? '');
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [writing, setWriting] = useState(false);
  const [writeFeedback, setWriteFeedback] = useState<{
    ok: boolean;
    msg: string;
  } | null>(null);

  // Security key state
  const [pwdHex, setPwdHex] = useState<string>(nfcSecurity.passwordHex || '');
  const [pwdAscii, setPwdAscii] = useState<string>(() =>
    hex4ToAscii(nfcSecurity.passwordHex || '')
  );
  const [packHex, setPackHex] = useState<string>(nfcSecurity.packHex || '414E');
  const [readProtected, setReadProtected] = useState<boolean>(nfcSecurity.readProtected);
  const [showKey, setShowKey] = useState<boolean>(false);
  const [savingKey, setSavingKey] = useState(false);
  const [keyMsg, setKeyMsg] = useState<{ ok: boolean; msg: string } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    setPwdHex(nfcSecurity.passwordHex || '');
    setPwdAscii(hex4ToAscii(nfcSecurity.passwordHex || ''));
    setPackHex(nfcSecurity.packHex || '414E');
    setReadProtected(Boolean(nfcSecurity.readProtected));
  }, [nfcSecurity]);

  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
    };
  }, []);

  const filteredPieces = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return pieces.filter((p) => {
      if (lotFilter !== 'all' && p.lotPrefix !== lotFilter && p.lotCategory !== lotFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.code.toLowerCase().includes(q) ||
        p.label.toLowerCase().includes(q) ||
        (p.nfcTagUid ?? '').toLowerCase().includes(q)
      );
    });
  }, [pieces, lotFilter, searchTerm]);

  useEffect(() => {
    if (
      filteredPieces.length > 0 &&
      !filteredPieces.some((p) => p.code === selectedCode)
    ) {
      setSelectedCode(filteredPieces[0].code);
    }
  }, [filteredPieces, selectedCode]);

  const selectedPiece = useMemo(
    () => pieces.find((p) => p.code === selectedCode) ?? filteredPieces[0] ?? null,
    [pieces, filteredPieces, selectedCode]
  );

  const selectedUrl = selectedPiece
    ? `${window.location.origin}/?token=${encodeURIComponent(selectedPiece.code)}`
    : '';

  const describePiecePlates = (piece: AdminPieceRecord): string => {
    const names = piece.plates
      .map((pl) => catalog.find((sp) => sp.plateNumber === pl)?.commonName)
      .filter(Boolean) as string[];
    if (names.length === 0) return piece.label;
    if (names.length <= 2) return names.join(', ');
    return `${names[0]}, ${names[1]} (+${names.length - 2})`;
  };

  const handleToggleScan = async () => {
    if (scanning) {
      scanAbortRef.current?.abort();
      scanAbortRef.current = null;
      setScanning(false);
      return;
    }

    const win = window as unknown as {
      NDEFReader?: new () => WebNdefReaderInstance;
    };
    if (typeof win.NDEFReader !== 'function') {
      setScanError(
        'Tu navegador actual no soporta Web NFC. Ábrelo desde Chrome en un celular Android con NFC encendido.'
      );
      return;
    }

    setScanError(null);
    const controller = new AbortController();
    scanAbortRef.current = controller;

    try {
      const ndef = new win.NDEFReader();
      await ndef.scan({ signal: controller.signal });
      setScanning(true);

      ndef.addEventListener('readingerror', () => {
        setScanError('No se pudo leer el chip NTAG215. Acércalo firme al sensor trasero del celular.');
      });

      ndef.addEventListener('reading', (evt) => {
        const reading = evt as WebNdefReadingEvent;
        const uid = (reading.serialNumber || 'SIN-UID').toUpperCase();
        const decodedRecords: Array<{ type: string; value: string }> = [];
        let foundUrl: string | null = null;
        let foundToken: string | null = null;

        for (const rec of reading.message?.records ?? []) {
          let value = '';
          if (rec.data) {
            try {
              const decoder = new TextDecoder(rec.encoding || 'utf-8');
              value = decoder.decode(rec.data);
            } catch {
              value = '(datos binarios)';
            }
          }
          decodedRecords.push({ type: rec.recordType, value });
          if (rec.recordType === 'url' && value) {
            foundUrl = value;
            foundToken = extractTokenFromUrl(value);
          } else if (!foundToken && value.includes('token=')) {
            foundUrl = value;
            foundToken = extractTokenFromUrl(value);
          }
        }

        const matchedPiece =
          (foundToken ? pieces.find((p) => p.code === foundToken) : undefined) ??
          pieces.find((p) => p.nfcTagUid && p.nfcTagUid === uid) ??
          null;

        setLastScanned({
          uid,
          scannedAt: new Date().toLocaleTimeString(),
          records: decodedRecords,
          url: foundUrl,
          token: foundToken,
          matchedPiece,
        });
        setScanError(null);
      });
    } catch (err) {
      setScanning(false);
      scanAbortRef.current = null;
      const msg =
        err instanceof Error ? err.message : 'No se pudo activar el lector NFC.';
      setScanError(msg);
    }
  };

  const handleWriteTag = async () => {
    if (!selectedPiece) return;
    const win = window as unknown as {
      NDEFReader?: new () => WebNdefReaderInstance;
    };
    if (typeof win.NDEFReader !== 'function') {
      setWriteFeedback({
        ok: false,
        msg: 'Web NFC requiere Chrome en Android con NFC activo. En escritorio puedes usar el modo celular abriendo esta misma URL en Android.',
      });
      return;
    }

    setWriting(true);
    setWriteFeedback(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 20000);

    try {
      const ndef = new win.NDEFReader();
      await ndef.write(
        { records: [{ recordType: 'url', data: selectedUrl }] },
        { overwrite: true, signal: controller.signal }
      );

      // Persist write event in ANIDA inventory
      try {
        const res = await fetch('/api?action=admin-record-nfc-write', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-key': adminKey,
          },
          body: JSON.stringify({
            code: selectedPiece.code,
            nfcTagUid: lastScanned?.uid && lastScanned.uid !== 'SIN-UID' ? lastScanned.uid : undefined,
            nfcProtected: Boolean(pwdHex),
          }),
        });
        if (res.status === 403) {
          onAuthExpired();
          return;
        }
        const data = (await res.json()) as { ok?: boolean; piece?: AdminPieceRecord };
        if (res.ok && data.ok && data.piece) {
          onPieceUpdated(data.piece);
        }
      } catch {
        // Non-blocking inventory log
      }

      const wroteCode = selectedPiece.code;
      let nextMsg = `Enlace ${wroteCode} grabado en el NTAG215 (editable/reutilizable).`;

      if (autoAdvance && filteredPieces.length > 1) {
        const currIdx = filteredPieces.findIndex((p) => p.code === wroteCode);
        const nextPiece =
          currIdx >= 0 && currIdx + 1 < filteredPieces.length
            ? filteredPieces[currIdx + 1]
            : null;
        if (nextPiece) {
          setSelectedCode(nextPiece.code);
          nextMsg += ` Siguiente token listo: ${nextPiece.code}.`;
        }
      }

      setWriteFeedback({ ok: true, msg: nextMsg });
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const isLockedErr =
        /notallowed|readonly|write|protected|security/i.test(raw);
      setWriteFeedback({
        ok: false,
        msg: isLockedErr
          ? 'No se pudo escribir: si el chip NTAG215 ya tiene clave de seguridad activa, desbloquéalo primero con la clave ANIDA (PWD) en NFC Tools o app NfcA antes de reutilizarlo.'
          : raw || 'Tiempo agotado o error al acercar el chip NTAG215 al celular.',
      });
    } finally {
      window.clearTimeout(timeoutId);
      setWriting(false);
    }
  };

  const handleSaveSecurityKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingKey(true);
    setKeyMsg(null);
    const cleanPwd = pwdHex.trim().toUpperCase().replace(/[^0-9A-F]/g, '');
    const cleanPack = packHex.trim().toUpperCase().replace(/[^0-9A-F]/g, '') || '414E';
    try {
      const res = await fetch('/api?action=admin-save-nfc-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          passwordHex: cleanPwd,
          packHex: cleanPack,
          auth0Page: 4,
          readProtected,
        }),
      });
      if (res.status === 403) {
        onAuthExpired();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        nfcSecurity?: NfcWorkshopSecurityConfig;
        message?: string;
      };
      if (!res.ok || !data.ok || !data.nfcSecurity) {
        setKeyMsg({ ok: false, msg: data.message || 'No se pudo guardar la clave NTAG215.' });
        return;
      }
      onNfcSecuritySaved(data.nfcSecurity);
      setKeyMsg({
        ok: true,
        msg: cleanPwd
          ? 'Clave de seguridad NTAG215 guardada en el taller.'
          : 'Clave NTAG215 limpiada.',
      });
    } catch {
      setKeyMsg({ ok: false, msg: 'Error de red al guardar la clave.' });
    } finally {
      setSavingKey(false);
    }
  };

  const handleGenerateRandomPwd = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let ascii = '';
    for (let i = 0; i < 4; i++) {
      ascii += chars[Math.floor(Math.random() * chars.length)];
    }
    setPwdAscii(ascii);
    setPwdHex(asciiToHex4(ascii));
  };

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(label);
      window.setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const nfcWrittenCount = pieces.filter((p) => Boolean(p.nfcWrittenAt)).length;

  return (
    <div className="space-y-5">
      {/* CAPABILITY & HARDWARE SECURITY NOTICE */}
      <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1b362d] text-[#c8a642]">
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                Estudio Móvil NTAG215 · Lector, Escritor y Clave de Taller
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#1b362d]/80">
                Lee chips NTAG215 y graba enlaces con token directamente desde <strong>Chrome en Android</strong>.
                No usamos bloqueo permanente (<code>makeReadOnly</code>) para que ANIDA siempre pueda reutilizar los chips.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
              hasWebNfc
                ? 'border-[#1b362d]/25 bg-[#e7efe9] text-[#1b362d]'
                : 'border-[#c8a642]/50 bg-[#f8efd4] text-[#7a5812]'
            }`}
          >
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {hasWebNfc ? 'Web NFC activo en este dispositivo' : 'Abrir en Chrome Android para usar NFC'}
            </span>
          </span>
        </div>

        <div className="mt-3 rounded-xl border border-[#c8a642]/45 bg-[#f7f4eb]/80 p-3 text-[11px] leading-relaxed text-[#1b362d]/85">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#8c5a3c]" aria-hidden="true" />
            <span>
              <strong>Sobre la clave de seguridad reversible (PWD / AUTH0):</strong> Por política de seguridad,
              ningún navegador (Web NFC) puede enviar comandos raw <code>PWD_AUTH / WRITE</code> a las páginas de configuración <code>131–134</code> del NTAG215.
              Por eso aquí: <strong>(1)</strong> lees y grabas los links con token desde Chrome, y{' '}
              <strong>(2)</strong> guardas la clave oficial de ANIDA abajo para aplicarla o desbloquear chips en 1 toque con{' '}
              <strong>NFC Tools / NXP TagWriter</strong> (o nuestra clase Android <code>NfcA</code> descargable).
            </span>
          </p>
        </div>
      </div>

      {/* MAIN 2-COLUMN WORKSPACE (STACKS CLEANLY ON PHONE) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* PANEL 1: LECTOR NTAG215 */}
        <section className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#e2dac8] pb-3">
            <div>
              <h4 className="font-serif-editorial text-lg font-bold text-[#1b362d]">
                1. Lector NTAG215
              </h4>
              <p className="text-[11px] text-[#8c5a3c]">
                Verifica el UID del chip, el link grabado y su estado en ANIDA
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleToggleScan()}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                scanning
                  ? 'bg-[#9f2d2d] text-[#fffdf9] hover:bg-[#842222]'
                  : 'bg-[#1b362d] text-[#fffdf9] hover:bg-[#24473c]'
              }`}
            >
              {scanning ? (
                <>
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Detener Lector</span>
                </>
              ) : (
                <>
                  <Radio className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                  <span>Activar Lector NFC</span>
                </>
              )}
            </button>
          </div>

          {scanning && (
            <div className="rounded-xl border border-[#1b362d]/20 bg-[#e7efe9]/70 px-3.5 py-2.5 text-xs font-semibold text-[#1b362d]">
              Lector escuchando... acerca la etiqueta NTAG215 a la antena NFC trasera de tu celular.
            </div>
          )}

          {scanError && (
            <p className="rounded-xl border border-[#9f2d2d]/30 bg-[#f9ecec] px-3 py-2 text-xs font-medium text-[#9f2d2d]">
              {scanError}
            </p>
          )}

          {lastScanned ? (
            <div className="space-y-3 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8c5a3c]">
                    UID Hardware del Chip
                  </span>
                  <p className="font-mono text-sm font-bold text-[#1b362d]">{lastScanned.uid}</p>
                </div>
                <span className="text-[11px] font-mono text-[#1b362d]/65">
                  Leído {lastScanned.scannedAt}
                </span>
              </div>

              {lastScanned.url && (
                <div className="rounded-lg border border-[#e2dac8] bg-[#fffdf9] p-2.5">
                  <span className="block text-[10px] font-bold uppercase text-[#8c5a3c]">
                    Enlace en memoria NDEF
                  </span>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-[#23495d]">
                    {lastScanned.url}
                  </p>
                </div>
              )}

              {lastScanned.matchedPiece ? (
                <div className="rounded-lg border border-[#1b362d]/25 bg-[#e7efe9]/65 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-[#1b362d]">
                      Token: {lastScanned.matchedPiece.code} · PIN {lastScanned.matchedPiece.pin}
                    </span>
                    <span className="rounded bg-[#1b362d] px-2 py-0.5 text-[10px] font-bold text-[#fffdf9]">
                      {lastScanned.matchedPiece.status}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#1b362d]">
                    {describePiecePlates(lastScanned.matchedPiece)}
                  </p>
                  <p className="text-[11px] text-[#1b362d]/75">
                    Lote: {lastScanned.matchedPiece.lotName}
                    {lastScanned.matchedPiece.albumCode
                      ? ` · Álbum ${lastScanned.matchedPiece.albumCode}`
                      : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedCode(lastScanned.matchedPiece!.code)}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-[#1b362d]/30 bg-[#fffdf9] px-2.5 py-1 text-[11px] font-bold text-[#1b362d] hover:border-[#c8a642]"
                  >
                    <span>Cargar este token en Escritor</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-[#e2dac8] bg-[#fffdf9] p-2.5 text-xs text-[#1b362d]/75">
                  {lastScanned.records.length === 0
                    ? 'Chip virgen o vacío (sin registros NDEF).'
                    : `Registros detectados (${lastScanned.records.length}), sin coincidencia de token ANIDA en este enlace.`}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#e2dac8] bg-[#f7f4eb]/35 p-6 text-center text-xs text-[#1b362d]/60">
              Pulsa <strong>Activar Lector NFC</strong> y acerca cualquier etiqueta NTAG215 para ver su UID, link y estado.
            </div>
          )}
        </section>

        {/* PANEL 2: ESCRITOR NTAG215 */}
        <section className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#e2dac8] pb-3">
            <div>
              <h4 className="font-serif-editorial text-lg font-bold text-[#1b362d]">
                2. Escritor NTAG215 ({nfcWrittenCount}/{pieces.length} grabados)
              </h4>
              <p className="text-[11px] text-[#8c5a3c]">
                Graba el link oficial con token directamente desde Chrome Android
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-[#1b362d]">
                Filtrar por lote
              </label>
              <select
                value={lotFilter}
                onChange={(e) => setLotFilter(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              >
                <option value="all">Todos los lotes ({pieces.length})</option>
                {lots.map((l) => (
                  <option key={l.id} value={l.prefix}>
                    {l.prefix} · {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#1b362d]">
                Buscar token o especie
              </label>
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Ej. ANIDA-04, Chincol..."
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#1b362d]">
              Token / Pieza a grabar ({filteredPieces.length} disponibles en filtro)
            </label>
            <select
              value={selectedPiece?.code ?? ''}
              onChange={(e) => setSelectedCode(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 px-3 font-mono text-xs font-bold text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
            >
              {filteredPieces.map((p) => (
                <option key={p.code} value={p.code}>
                  {p.code} · PIN {p.pin} · {describePiecePlates(p)}
                  {p.nfcWrittenAt ? ' [NFC OK]' : ''}
                </option>
              ))}
            </select>
          </div>

          {selectedPiece && (
            <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1b362d]">
                  {describePiecePlates(selectedPiece)}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#8c5a3c]">
                  PIN {selectedPiece.pin}
                  {selectedPiece.nfcTagUid ? ` · UID ${selectedPiece.nfcTagUid}` : ''}
                </span>
              </div>
              <p className="break-all rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-1.5 font-mono text-[11px] text-[#23495d]">
                {selectedUrl}
              </p>
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1b362d]">
            <input
              type="checkbox"
              checked={autoAdvance}
              onChange={(e) => setAutoAdvance(e.target.checked)}
              className="h-4 w-4 accent-[#1b362d]"
            />
            <Zap className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
            <span>Modo ráfaga: avanzar automáticamente al siguiente token tras grabar</span>
          </label>

          <button
            type="button"
            disabled={writing || !selectedPiece}
            onClick={() => void handleWriteTag()}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-3 text-sm font-bold text-[#fffdf9] transition-colors hover:bg-[#24473c] disabled:opacity-55"
          >
            <Radio className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
            <span>
              {writing
                ? 'Acerca el NTAG215 al celular ahora...'
                : `Grabar ${selectedPiece?.code ?? 'Token'} en NTAG215`}
            </span>
          </button>

          {writeFeedback && (
            <p
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                writeFeedback.ok
                  ? 'border-[#1b362d]/25 bg-[#e7efe9] text-[#1b362d]'
                  : 'border-[#9f2d2d]/30 bg-[#f9ecec] text-[#9f2d2d]'
              }`}
            >
              {writeFeedback.msg}
            </p>
          )}
        </section>
      </div>

      {/* PANEL 3: CLAVE DE SEGURIDAD REVERSIBLE NTAG215 */}
      <section className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2dac8] pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[#8c5a3c]" aria-hidden="true" />
            <div>
              <h4 className="font-serif-editorial text-lg font-bold text-[#1b362d]">
                3. Clave de Seguridad NTAG215 (Reescritura exclusiva ANIDA)
              </h4>
              <p className="text-[11px] text-[#8c5a3c]">
                Protección reversible por contraseña de 32 bits (páginas 131–134) para reutilizar chips cuando sea necesario
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGenerateRandomPwd}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
            <span>Generar clave 4 car.</span>
          </button>
        </div>

        <form onSubmit={handleSaveSecurityKey} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-bold text-[#1b362d]">
                Clave rápida (4 caracteres ASCII)
              </label>
              <div className="mt-1 flex gap-1.5">
                <input
                  type={showKey ? 'text' : 'password'}
                  maxLength={4}
                  value={pwdAscii}
                  onChange={(e) => {
                    const val = e.target.value.slice(0, 4);
                    setPwdAscii(val);
                    if (val.length === 4) {
                      setPwdHex(asciiToHex4(val));
                    } else if (val.length === 0) {
                      setPwdHex('');
                    }
                  }}
                  placeholder="Ej. AN26"
                  className="min-h-[40px] flex-1 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 px-3 font-mono text-sm font-bold text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Ocultar clave' : 'Mostrar clave'}
                  className="inline-flex min-h-[40px] w-10 items-center justify-center rounded-xl border border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d]"
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#1b362d]">
                PWD Hexadecimal (8 dígitos · Pág. 133)
              </label>
              <input
                type={showKey ? 'text' : 'password'}
                maxLength={8}
                value={pwdHex}
                onChange={(e) => {
                  const hex = e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 8);
                  setPwdHex(hex);
                  setPwdAscii(hex4ToAscii(hex));
                }}
                placeholder="414E3236"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 px-3 font-mono text-sm font-bold uppercase text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#1b362d]">
                PACK (4 dígitos HEX · Pág. 134)
              </label>
              <input
                type="text"
                maxLength={4}
                value={packHex}
                onChange={(e) =>
                  setPackHex(e.target.value.toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 4))
                }
                placeholder="414E"
                className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 px-3 font-mono text-sm font-bold uppercase text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#1b362d]">
            <input
              type="checkbox"
              checked={readProtected}
              onChange={(e) => setReadProtected(e.target.checked)}
              className="h-4 w-4 accent-[#1b362d]"
            />
            <span>
              Proteger también lectura (<code>PROT=1</code>).{' '}
              <strong className="text-[#8c5a3c]">
                Déjalo desmarcado (<code>PROT=0</code>)
              </strong>{' '}
              para que cualquier visitante pueda escanear la lámina sin clave y solo el taller necesite clave para reescribir.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {pwdHex.length === 8 && (
                <>
                  <button
                    type="button"
                    onClick={() => void copyText('pwd-hex', pwdHex)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
                  >
                    {copiedField === 'pwd-hex' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedField === 'pwd-hex' ? 'PWD Copiado' : 'Copiar PWD (HEX)'}</span>
                  </button>
                  {pwdAscii && (
                    <button
                      type="button"
                      onClick={() => void copyText('pwd-ascii', pwdAscii)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
                    >
                      {copiedField === 'pwd-ascii' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedField === 'pwd-ascii' ? 'Copiado' : 'Copiar 4 car.'}</span>
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'AnidaNtag215Helper.kt',
                    buildKotlinNtagHelper({
                      passwordHex: pwdHex || '414E3236',
                      packHex: packHex || '414E',
                      auth0Page: 4,
                      readProtected,
                    }),
                    'text/plain;charset=utf-8'
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
              >
                <Download className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                <span>Código Android NfcA (.kt)</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={savingKey}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-bold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
              <span>{savingKey ? 'Guardando...' : 'Guardar Clave de Seguridad'}</span>
            </button>
          </div>

          {keyMsg && (
            <p
              className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                keyMsg.ok
                  ? 'border-[#1b362d]/25 bg-[#e7efe9] text-[#1b362d]'
                  : 'border-[#9f2d2d]/30 bg-[#f9ecec] text-[#9f2d2d]'
              }`}
            >
              {keyMsg.msg}
            </p>
          )}
        </form>

        {/* STEP-BY-STEP REVERSIBLE LOCKING WORKFLOW */}
        <div className="grid grid-cols-1 gap-3 border-t border-[#e2dac8] pt-3 sm:grid-cols-2 text-[11px] text-[#1b362d]/85">
          <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/55 p-3 space-y-1">
            <p className="flex items-center gap-1.5 font-bold text-[#1b362d]">
              <Lock className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>Flujo para bloquear cada NTAG215 (sin perderlo):</span>
            </p>
            <p>1. Graba el enlace arriba desde Chrome Android con <strong>Grabar en NTAG215</strong>.</p>
            <p>2. En <strong>NFC Tools / NXP TagWriter</strong> (Android), elige <em>Set password</em> usando la clave PWD guardada arriba (<code>AUTH0 = 04</code>, lectura pública).</p>
          </div>
          <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/55 p-3 space-y-1">
            <p className="flex items-center gap-1.5 font-bold text-[#1b362d]">
              <Unlock className="h-3.5 w-3.5 text-[#1b362d]" aria-hidden="true" />
              <span>Flujo para reutilizar un NTAG215 ANIDA:</span>
            </p>
            <p>1. En <strong>NFC Tools</strong> usa <em>Remove password</em> ingresando la clave de ANIDA.</p>
            <p>2. Vuelve aquí, elige el nuevo token en el Escritor y vuelve a grabar el enlace en segundos.</p>
          </div>
        </div>
      </section>
    </div>
  );
};
