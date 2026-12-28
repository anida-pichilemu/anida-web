import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckSquare,
  Clock,
  Compass,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Gift,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Maximize2,
  MessageCircle,
  Mic,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminPieceRecord,
  CollectorRecord,
  ExpeditionRulesConfig,
  LotCategory,
  LotDefinition,
  NfcWorkshopSecurityConfig,
  OnlineSoundSessionRecord,
  SpeciesCardData,
  SvgAvoidZone,
  SvgLayoutConfig,
  WorkshopContactConfig,
} from '../types/species';
import { downloadTextFile, type UserSighting } from '../utils/fieldExports';
import { analyzeSvgInBrowser } from '../utils/svgLayoutAnalyzer';
import { AnidaIsotipo } from './AnidaBrand';
import { AdminContactMapTab } from './AdminContactMapTab';
import { AdminAsistenteTab } from './AdminAsistenteTab';
import { AdminTalleresTab } from './AdminTalleresTab';
import { AdminNfcStudio } from './AdminNfcStudio';
import { AdminOfficialSoundSessionsTab } from './AdminOfficialSoundSessionsTab';
import {
  buildFrontPlateText,
  DEFAULT_SVG_LAYOUT,
  getDefaultHeaderText,
  SvgPlateCompositor,
} from './SvgPlateCompositor';

export interface SpeciesLayoutPatch {
  id: string;
  commonName: string;
  scientificName: string;
  frontDescription: string;
  svgLayout: SvgLayoutConfig;
  svgUrl?: string;
  audioUrl?: string;
}

interface AdminSummaryResponse {
  totalInitialPlates: number;
  totalArchivePlates: number;
  codes: AdminPieceRecord[];
  lots: LotDefinition[];
  contact: WorkshopContactConfig;
  nfcSecurity?: NfcWorkshopSecurityConfig;
  expeditionRules?: ExpeditionRulesConfig;
  soundSessions?: OnlineSoundSessionRecord[];
}

interface LotCategoryKpi {
  category: LotCategory;
  label: string;
  issuedCount: number;
  validatedCount: number;
  availableCount: number;
  conversionPct: number;
  totalScans: number;
  commercialReturnCount: number;
}

interface SpeciesKpiRow {
  id: string;
  plateNumber: string;
  commonName: string;
  series: string;
  scans: number;
  totalPieces: number;
  validatedPieces: number;
  availablePieces: number;
  singleValidated?: number;
  singleTotal?: number;
  packValidated?: number;
  packTotal?: number;
}

interface AdminMetricsResponse {
  ok: boolean;
  summary: {
    totalSpecies: number;
    totalPieces: number;
    availableCount: number;
    pendingCount: number;
    validatedCount: number;
    conversionPct: number;
    totalScans: number;
    avgScansPerSpecies: number;
    totalCollectors: number;
    avgPiecesPerAlbum: number;
  };
  byLotCategory: LotCategoryKpi[];
  speciesStats: SpeciesKpiRow[];
  topScans: SpeciesKpiRow[];
  topValidated: SpeciesKpiRow[];
  stockAlerts: SpeciesKpiRow[];
  collectors: CollectorRecord[];
  expeditionStats?: {
    totalExpeditions: number;
    completedExpeditions: number;
    reptilesUnlockedCount: number;
    avgElapsedDays: number;
    medalsBreakdown: Record<string, number>;
    byOriginCity: Record<string, number>;
    byAgeRange: Record<string, number>;
    byGroupMode: Record<string, number>;
    testimonies: Array<{
      albumCode: string;
      name: string;
      originCity: string;
      ageRange: string;
      groupMode: string;
      medalAwarded: string;
      completedAt?: string;
      testimony: string;
    }>;
  };
  promoMonitor: {
    totalEmitted: number;
    activatedCount: number;
    activationPct: number;
    familiesWithReturn: number;
    subsequentSold: number;
    rows: AdminPieceRecord[];
  };
  sightings: {
    totalSynced: number;
    lastSyncAt: string;
    byLocality: Record<string, number>;
    sightings: Array<{
      id: string;
      speciesId: string;
      commonName: string;
      plateNumber: string;
      locality: string;
      lat: number;
      lng: number;
      observedAt: string;
      explorerLabel?: string;
      albumCode?: string;
    }>;
  };
}

const DEFAULT_ADMIN_EXPEDITION_RULES: ExpeditionRulesConfig = {
  maxDays: 14,
  silentReptilePlates: ['13', '14'],
  candidateKeyPlates: ['34', '27', '19', '30', '17', '12', '26', '05'],
  medals: [
    {
      id: 'fast',
      maxDays: 3,
      name: 'Medalla Oído de Halcón',
      subtitle: 'Exploración Relámpago',
    },
    {
      id: 'medium',
      maxDays: 7,
      name: 'Medalla Martín Pescador',
      subtitle: 'Naturalista de Ruta',
    },
    {
      id: 'slow',
      maxDays: 14,
      name: 'Medalla Guardián del Secano',
      subtitle: 'Exploración Contemplativa',
    },
  ],
};

interface AdminModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: AdminTab;
  onApplySpeciesLayout: (patch: SpeciesLayoutPatch) => void;
  onCatalogUpdated?: (species: SpeciesCardData[]) => void;
  onContactUpdated?: (contact: WorkshopContactConfig) => void;
  onTalleresUpdated?: () => void;
  userSightings?: UserSighting[];
  onMarkSightingsSynced?: () => void;
}

export type AdminTab =
  | 'validar'
  | 'especie'
  | 'qr'
  | 'nfc'
  | 'sesiones'
  | 'metricas'
  | 'asistente'
  | 'talleres'
  | 'contacto';
type PieceStatusFilter = 'all' | 'Disponible' | 'Pendiente' | 'Validado';

const SESSION_ADMIN_KEY = 'anida2_admin_key_v1';

const LOT_CATEGORY_META: Record<
  LotCategory,
  { label: string; badgeClass: string }
> = {
  comercial: {
    label: 'Comercial',
    badgeClass: 'bg-[#1b362d]/10 text-[#1b362d] border-[#1b362d]/25',
  },
  promocional: {
    label: 'Promocional',
    badgeClass: 'bg-[#f8efd4] text-[#7a5812] border-[#c8a642]/50',
  },
  familiar: {
    label: 'Familiar',
    badgeClass: 'bg-[#f6e8df] text-[#8c5a3c] border-[#8c5a3c]/35',
  },
  asociado: {
    label: 'Asociado',
    badgeClass: 'bg-[#e5eff4] text-[#23495d] border-[#23495d]/30',
  },
  operador: {
    label: 'Operador Turístico',
    badgeClass: 'bg-[#e7efe9] text-[#1b362d] border-[#1b362d]/30',
  },
};

function escapeCsv(val: string | number): string {
  const str = String(val ?? '');
  if (/[",\r\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

interface NdefWriterLike {
  write: (msg: { records: Array<{ recordType: string; data: string }> }) => Promise<void>;
}

async function writeUrlToNfcTag(url: string): Promise<{ ok: boolean; message: string }> {
  const win = window as unknown as { NDEFReader?: new () => NdefWriterLike };
  if (typeof win.NDEFReader !== 'function') {
    return {
      ok: false,
      message: 'Web NFC requiere Chrome en Android con NFC activado. En escritorio usa "Copiar URL" o el QR.',
    };
  }
  try {
    const ndef = new win.NDEFReader();
    await ndef.write({
      records: [{ recordType: 'url', data: url }],
    });
    return { ok: true, message: 'Enlace grabado correctamente en la etiqueta NTAG215.' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'No se pudo completar la escritura NFC.';
    return { ok: false, message: `Error NFC: ${msg}` };
  }
}

async function downloadCompositeQrPng(
  piece: AdminPieceRecord,
  speciesLabel: string,
  qrDataUrl: string
): Promise<void> {
  const img = new Image();
  img.src = qrDataUrl;
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('QR image load error'));
  });

  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Editorial cream card background
  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Inner botanical border
  ctx.strokeStyle = '#c8a642';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

  // Header band
  ctx.fillStyle = '#1b362d';
  ctx.fillRect(16, 16, canvas.width - 32, 66);

  ctx.fillStyle = '#fffdf9';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('ANIDA · PATRIMONIO NATURAL', canvas.width / 2, 48);

  ctx.fillStyle = '#e7d598';
  ctx.font = '600 12px sans-serif';
  ctx.fillText(LOT_CATEGORY_META[piece.lotCategory]?.label.toUpperCase() ?? 'TALLER', canvas.width / 2, 70);

  // QR Frame
  ctx.drawImage(img, 70, 102, 300, 300);

  // Species & Token metadata
  ctx.fillStyle = '#1b362d';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText(speciesLabel.slice(0, 34), canvas.width / 2, 434);

  ctx.fillStyle = '#8c5a3c';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`TOKEN: ${piece.code}`, canvas.width / 2, 466);

  // PIN box
  ctx.fillStyle = '#f7f4eb';
  ctx.fillRect(88, 482, 264, 42);
  ctx.strokeStyle = '#e2dac8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(88, 482, 264, 42);

  ctx.fillStyle = '#23495d';
  ctx.font = 'bold 19px monospace';
  ctx.fillText(`PIN ALFANUMÉRICO: ${piece.pin}`, canvas.width / 2, 509);

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `ANIDA-QR-${piece.code}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export const AdminModal: React.FC<AdminModalProps> = ({
  open,
  onClose,
  initialTab,
  onApplySpeciesLayout,
  onCatalogUpdated,
  onContactUpdated,
  onTalleresUpdated,
  userSightings = [],
  onMarkSightingsSynced,
}) => {
  const [adminKey, setAdminKey] = useState<string>(() => {
    try {
      return sessionStorage.getItem(SESSION_ADMIN_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [masterInput, setMasterInput] = useState<string>('');
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab ?? 'validar');

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);
  const [activeManualDoc, setActiveManualDoc] = useState<'frontend' | 'backend' | null>(null);
  const [manualRefreshNonce, setManualRefreshNonce] = useState<number>(() => Date.now());
  const [copiedManual, setCopiedManual] = useState(false);
  const manualIframeRef = useRef<HTMLIFrameElement | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [catalog, setCatalog] = useState<SpeciesCardData[]>([]);
  const [pieces, setPieces] = useState<AdminPieceRecord[]>([]);
  const [lots, setLots] = useState<LotDefinition[]>([]);
  const [metrics, setMetrics] = useState<AdminMetricsResponse | null>(null);
  const [workshopContact, setWorkshopContact] = useState<WorkshopContactConfig>({
    whatsapp: '+56984579886',
    email: 'anida.pichilemu@gmail.com',
    instagram: '',
    sector: 'Sector Pañul (Hito y Cruce Pañul)',
    lat: -34.478018,
    lng: -71.956629,
  });
  const [nfcSecurity, setNfcSecurity] = useState<NfcWorkshopSecurityConfig>({
    passwordHex: '',
    packHex: '414E',
    auth0Page: 4,
    readProtected: false,
  });
  const [soundSessions, setSoundSessions] = useState<OnlineSoundSessionRecord[]>([]);

  // TAB 1: Validar Piezas state
  const [pieceStatusFilter, setPieceStatusFilter] = useState<PieceStatusFilter>('all');
  const [pieceSearch, setPieceSearch] = useState('');
  const [pieceLotFilter, setPieceLotFilter] = useState<'all' | LotCategory>('all');
  const [copiedPieceUrl, setCopiedPieceUrl] = useState<string | null>(null);
  const [nfcFeedback, setNfcFeedback] = useState<{ code: string; msg: string; ok: boolean } | null>(null);
  const [nfcBusyCode, setNfcBusyCode] = useState<string | null>(null);
  const [quickGenSpeciesId, setQuickGenSpeciesId] = useState<string | null>(null);
  const [quickGenLotId, setQuickGenLotId] = useState<string>('LOT-ANIDA');
  const [quickGenBusy, setQuickGenBusy] = useState<boolean>(false);
  const [activeQrModalPiece, setActiveQrModalPiece] = useState<{
    piece: AdminPieceRecord;
    speciesTitle: string;
    qrDataUrl: string;
  } | null>(null);
  const [downloadingProjectZip, setDownloadingProjectZip] = useState(false);
  const [piecesViewMode, setPiecesViewMode] = useState<'comfortable' | 'compact'>('comfortable');
  const [expandedSpeciesId, setExpandedSpeciesId] = useState<string | null>(null);
  const [editingCollector, setEditingCollector] = useState<{
    albumCode: string;
    name: string;
    email: string;
    whatsapp: string;
  } | null>(null);
  const [assigningPiece, setAssigningPiece] = useState<{
    code: string;
    albumCode: string;
    name: string;
    email: string;
    whatsapp: string;
  } | null>(null);
  const [collectorSaveBusy, setCollectorSaveBusy] = useState<boolean>(false);
  const [collectorSaveMsg, setCollectorSaveMsg] = useState<string | null>(null);
  const [expandedSpeciesCollectorCode, setExpandedSpeciesCollectorCode] = useState<string | null>(
    null
  );
  const [speciesTopOrder, setSpeciesTopOrder] = useState<'most' | 'least'>('most');
  const [showSpeciesMovementTable, setShowSpeciesMovementTable] = useState<boolean>(false);
  const [speciesMovementSearch, setSpeciesMovementSearch] = useState<string>('');

  // TAB 2: Agregar / Editar Especie & Compositor SVG + Ficha Científica del Reverso
  const [spId, setSpId] = useState('ANIDA-01');
  const [spCommon, setSpCommon] = useState('');
  const [spScientific, setSpScientific] = useState('');
  const [spSeries, setSpSeries] = useState<SpeciesCardData['series']>('Aves');
  const [spSvgUrl, setSpSvgUrl] = useState('');
  const [spAudioUrl, setSpAudioUrl] = useState('');
  const [spFrontDesc, setSpFrontDesc] = useState('');
  const [spLayout, setSpLayout] = useState<SvgLayoutConfig>(DEFAULT_SVG_LAYOUT);
  const [spHeaderText, setSpHeaderText] = useState('');
  const [spHabitat, setSpHabitat] = useState('');
  const [spDiet, setSpDiet] = useState('');
  const [spBehavior, setSpBehavior] = useState('');
  const [spKeyTrait, setSpKeyTrait] = useState('');
  const [spIucnCode, setSpIucnCode] = useState<'LC' | 'NT' | 'VU'>('LC');
  const [spLocalitiesText, setSpLocalitiesText] = useState('');
  const [previewLocked, setPreviewLocked] = useState(false);
  const [speciesCatalogFilter, setSpeciesCatalogFilter] = useState('');
  const [savingSpecies, setSavingSpecies] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<'svg' | 'mp3' | null>(null);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [mediaUploadStatus, setMediaUploadStatus] = useState<{
    kind: 'svg' | 'mp3';
    ok: boolean;
    msg: string;
  } | null>(null);
  const [speciesStatusMsg, setSpeciesStatusMsg] = useState<string | null>(null);
  const [showZoneGuides, setShowZoneGuides] = useState(false);
  const [analyzingSvg, setAnalyzingSvg] = useState(false);
  const [layoutHintMsg, setLayoutHintMsg] = useState<string | null>(null);
  const [copiedPos, setCopiedPos] = useState(false);
  const svgUploadRef = useRef<HTMLInputElement | null>(null);
  const mp3UploadRef = useRef<HTMLInputElement | null>(null);
  const uploadedSvgCacheRef = useRef<Map<string, string>>(new Map());
  const scrollWorkspaceRef = useRef<HTMLDivElement | null>(null);

  // TAB 3: Crear Códigos QR & Lotes (1 Especie, Pack Multi-especie o Colección Completa)
  const [batchScopeMode, setBatchScopeMode] = useState<'single' | 'multi' | 'full'>('single');
  const [batchSpeciesId, setBatchSpeciesId] = useState('ANIDA-01');
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>(['ANIDA-01', 'ANIDA-02', 'ANIDA-03']);
  const [batchPackLabel, setBatchPackLabel] = useState('');
  const [batchCustomCode, setBatchCustomCode] = useState('');
  const [batchCustomPin, setBatchCustomPin] = useState('');
  const [batchLotId, setBatchLotId] = useState('LOT-ANIDA');
  const [batchPrefix, setBatchPrefix] = useState('ANIDA');
  const [batchCount, setBatchCount] = useState<number>(1);
  const [generatedBatch, setGeneratedBatch] = useState<AdminPieceRecord[]>([]);
  const [qrDataUrls, setQrDataUrls] = useState<Record<string, string>>({});
  const [generatingBatch, setGeneratingBatch] = useState(false);
  const [customLotPrefix, setCustomLotPrefix] = useState('');
  const [customLotCategory, setCustomLotCategory] = useState<LotCategory>('familiar');
  const [customLotName, setCustomLotName] = useState('');
  const [qrStatusMsg, setQrStatusMsg] = useState<string | null>(null);

  // TAB 4: Métricas & Sync & Reglas de Expedición Bioacústica
  const [monitorCategoryFilter, setMonitorCategoryFilter] = useState<'all' | LotCategory>('all');
  const [collectorSearch, setCollectorSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [expeditionRules, setExpeditionRules] = useState<ExpeditionRulesConfig>(
    DEFAULT_ADMIN_EXPEDITION_RULES
  );
  const [savingExpeditionRules, setSavingExpeditionRules] = useState(false);
  const [expeditionRulesBanner, setExpeditionRulesBanner] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const clearAdminSession = useCallback(() => {
    setAdminKey('');
    setMetrics(null);
    try {
      sessionStorage.removeItem(SESSION_ADMIN_KEY);
      localStorage.removeItem(SESSION_ADMIN_KEY);
    } catch {
      // Ignore storage errors
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('anida-admin-session-changed', { detail: { active: false } })
      );
    }
  }, []);

  const loadSpeciesIntoEditor = useCallback((sp: SpeciesCardData) => {
    setSpId(sp.id);
    setSpCommon(sp.commonName);
    setSpScientific(sp.scientificName);
    setSpSeries(sp.series);
    setSpSvgUrl(sp.svgUrl ?? '');
    setSpAudioUrl(sp.acoustic.audioUrl ?? '');
    setSpFrontDesc(buildFrontPlateText(sp));
    setSpLayout(sp.svgLayout ?? DEFAULT_SVG_LAYOUT);
    setSpHeaderText(sp.svgLayout?.headerText ?? '');
    setSpHabitat(sp.habitat ?? '');
    setSpDiet(sp.diet ?? '');
    setSpBehavior(sp.behavior ?? '');
    setSpKeyTrait(sp.keyTrait ?? '');
    setSpIucnCode(sp.iucn?.code === 'NT' || sp.iucn?.code === 'VU' ? sp.iucn.code : 'LC');
    setSpLocalitiesText((sp.localities ?? []).join(', '));
    setSpeciesStatusMsg(null);
    setMediaUploadStatus(null);
    setLayoutHintMsg(null);
  }, []);

  const loadAdminWorkspace = useCallback(
    async (keyToUse: string) => {
      if (!keyToUse) return;
      setRefreshing(true);
      const headers = { 'x-admin-key': keyToUse };
      try {
        const [sumRes, catRes, metRes] = await Promise.all([
          fetch('/api?action=admin-summary', { headers, cache: 'no-store' }),
          fetch('/api?action=admin-catalog', { headers, cache: 'no-store' }),
          fetch('/api?action=admin-metrics', { headers, cache: 'no-store' }),
        ]);

        if (sumRes.status === 403 || catRes.status === 403) {
          clearAdminSession();
          setAuthError('Sesión de curaduría expirada o clave inválida.');
          return;
        }

        if (sumRes.ok) {
          const sum = (await sumRes.json()) as AdminSummaryResponse;
          setPieces(sum.codes ?? []);
          setLots(sum.lots ?? []);
          if (sum.contact) setWorkshopContact(sum.contact);
          if (sum.nfcSecurity) setNfcSecurity(sum.nfcSecurity);
          if (sum.expeditionRules) setExpeditionRules(sum.expeditionRules);
          if (Array.isArray(sum.soundSessions)) setSoundSessions(sum.soundSessions);
        }

        if (catRes.ok) {
          const catData = (await catRes.json()) as { ok?: boolean; species?: SpeciesCardData[] };
          if (catData.ok && Array.isArray(catData.species)) {
            setCatalog(catData.species);
            const currentMatch = catData.species.find((s) => s.id === spId) ?? catData.species[0];
            if (currentMatch && !spCommon) {
              loadSpeciesIntoEditor(currentMatch);
            }
          }
        }

        if (metRes.ok) {
          setMetrics((await metRes.json()) as AdminMetricsResponse);
        }
      } catch {
        setAuthError('No fue posible conectar con /api.');
      } finally {
        setRefreshing(false);
      }
    },
    [clearAdminSession, spId, spCommon, loadSpeciesIntoEditor]
  );

  useEffect(() => {
    if (!open || !adminKey) return;
    void loadAdminWorkspace(adminKey);
  }, [open, adminKey, loadAdminWorkspace]);

  // Generate QR DataURLs whenever generatedBatch updates
  useEffect(() => {
    if (generatedBatch.length === 0) {
      setQrDataUrls({});
      return;
    }
    let cancelled = false;
    const origin = window.location.origin;

    void (async () => {
      const next: Record<string, string> = {};
      for (const item of generatedBatch) {
        const url = `${origin}/?token=${encodeURIComponent(item.code)}`;
        try {
          next[item.code] = await QRCode.toDataURL(url, {
            width: 320,
            margin: 1,
            errorCorrectionLevel: 'M',
            color: {
              dark: '#1b362d',
              light: '#fffdf9',
            },
          });
        } catch {
          // Ignore individual QR rendering failures
        }
      }
      if (!cancelled) setQrDataUrls(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [generatedBatch]);

  const activeEditorSpecies = useMemo(() => {
    const matched = catalog.find((s) => s.id === spId);
    if (matched) {
      return {
        ...matched,
        series: spSeries,
      };
    }
    const base = catalog[0] ?? null;
    if (!base) return null;
    const numMatch = spId.match(/(\d+)/);
    const derivedPlate = numMatch ? numMatch[1].padStart(2, '0') : base.plateNumber;
    return {
      ...base,
      id: spId || base.id,
      plateNumber: derivedPlate,
      series: spSeries,
    };
  }, [catalog, spId, spSeries]);

  const pendingOrAvailableTotal = useMemo(
    () => pieces.filter((p) => p.status !== 'Validado').length,
    [pieces]
  );

  const filteredSpeciesForPieces = useMemo(() => {
    const q = pieceSearch.trim().toLowerCase();
    return catalog.filter((sp) => {
      const spPieces = pieces.filter((p) => p.plates.includes(sp.plateNumber));
      const catPieces = spPieces.filter((p) => {
        if (pieceLotFilter !== 'all' && p.lotCategory !== pieceLotFilter) return false;
        if (pieceStatusFilter !== 'all' && p.status !== pieceStatusFilter) return false;
        return true;
      });

      if ((pieceLotFilter !== 'all' || pieceStatusFilter !== 'all') && catPieces.length === 0) {
        return false;
      }
      if (!q) return true;
      return (
        sp.commonName.toLowerCase().includes(q) ||
        sp.id.toLowerCase().includes(q) ||
        sp.series.toLowerCase().includes(q) ||
        catPieces.some(
          (p) =>
            p.code.toLowerCase().includes(q) ||
            p.lotName.toLowerCase().includes(q) ||
            (p.albumCode ?? '').toLowerCase().includes(q)
        )
      );
    });
  }, [catalog, pieces, pieceLotFilter, pieceStatusFilter, pieceSearch]);

  const filteredCatalogInEditor = useMemo(() => {
    const q = speciesCatalogFilter.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (sp) =>
        sp.commonName.toLowerCase().includes(q) ||
        sp.scientificName.toLowerCase().includes(q) ||
        sp.id.toLowerCase().includes(q) ||
        sp.series.toLowerCase().includes(q)
    );
  }, [catalog, speciesCatalogFilter]);

  const filteredCollectors = useMemo(() => {
    const list = metrics?.collectors ?? [];
    const q = collectorSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (c) =>
        c.albumCode.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        (c.whatsapp ?? '').toLowerCase().includes(q) ||
        (c.originCity ?? '').toLowerCase().includes(q) ||
        (c.ageRange ?? '').toLowerCase().includes(q) ||
        (c.groupMode ?? '').toLowerCase().includes(q) ||
        (c.medalAwarded ?? '').toLowerCase().includes(q) ||
        (c.testimony ?? '').toLowerCase().includes(q) ||
        c.speciesNames.some((s) => s.toLowerCase().includes(q))
    );
  }, [metrics, collectorSearch]);

  if (!open) return null;

  const handleMasterAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = masterInput.trim();
    if (!trimmed) {
      setAuthError('Ingresa la clave maestra.');
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api?action=admin-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ masterKey: trimmed }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setAuthError(data.message || 'Clave maestra incorrecta.');
        return;
      }
      setAdminKey(trimmed);
      setMasterInput('');
      try {
        sessionStorage.setItem(SESSION_ADMIN_KEY, trimmed);
      } catch {
        // Ignore storage errors
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('anida-admin-session-changed', { detail: { active: true } })
        );
      }
    } catch {
      setAuthError('Error de red al validar clave maestra.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePieceAction = async (
    code: string,
    operation: 'validate' | 'release' | 'delete'
  ) => {
    try {
      const res = await fetch('/api?action=admin-piece-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ code, operation }),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      if (res.ok) {
        if (operation === 'delete') {
          setGeneratedBatch((prev) => prev.filter((item) => item.code !== code));
          setActiveQrModalPiece((prev) => (prev?.piece.code === code ? null : prev));
          setQrStatusMsg(`Código ${code} eliminado.`);
        }
        await loadAdminWorkspace(adminKey);
      }
    } catch {
      // Ignore network errors
    }
  };

  const handleSaveCollectorEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCollector) return;
    setCollectorSaveBusy(true);
    setCollectorSaveMsg(null);
    try {
      const res = await fetch('/api?action=admin-update-collector', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify(editingCollector),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (res.ok && data.ok) {
        setCollectorSaveMsg(data.message || 'Coleccionista actualizado.');
        setEditingCollector(null);
        await loadAdminWorkspace(adminKey);
      } else {
        setCollectorSaveMsg(data.message || 'No se pudo actualizar el coleccionista.');
      }
    } catch {
      setCollectorSaveMsg('Error de red al rectificar coleccionista.');
    } finally {
      setCollectorSaveBusy(false);
    }
  };

  const handleAssignPieceCollector = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningPiece) return;
    setCollectorSaveBusy(true);
    setCollectorSaveMsg(null);
    try {
      const res = await fetch('/api?action=admin-assign-collector', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify(assigningPiece),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (res.ok && data.ok) {
        setCollectorSaveMsg(data.message || 'Coleccionista asignado a la pieza.');
        setAssigningPiece(null);
        await loadAdminWorkspace(adminKey);
      } else {
        setCollectorSaveMsg(data.message || 'No se pudo asignar la pieza.');
      }
    } catch {
      setCollectorSaveMsg('Error de red al asignar coleccionista.');
    } finally {
      setCollectorSaveBusy(false);
    }
  };

  const handleDeleteGeneratedBatch = async () => {
    if (generatedBatch.length === 0) return;
    const codesToDelete = generatedBatch.map((g) => g.code);
    for (const code of codesToDelete) {
      try {
        const res = await fetch('/api?action=admin-piece-action', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-key': adminKey,
          },
          body: JSON.stringify({ code, operation: 'delete' }),
        });
        if (res.status === 403) {
          clearAdminSession();
          return;
        }
      } catch {
        // Ignore individual network failures
      }
    }
    setGeneratedBatch([]);
    setQrStatusMsg(`${codesToDelete.length} códigos generados eliminados.`);
    await loadAdminWorkspace(adminKey);
  };

  const handleCopyPieceUrl = async (piece: AdminPieceRecord, scopeKey: string = piece.code) => {
    const url = `${window.location.origin}/?token=${encodeURIComponent(piece.code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedPieceUrl(scopeKey);
      window.setTimeout(
        () => setCopiedPieceUrl((curr) => (curr === scopeKey ? null : curr)),
        1800
      );
    } catch {
      // Fallback
    }
  };

  const handleProgramNfcPiece = async (piece: AdminPieceRecord, scopeKey: string = piece.code) => {
    const url = `${window.location.origin}/?token=${encodeURIComponent(piece.code)}`;
    setNfcBusyCode(scopeKey);
    setNfcFeedback(null);
    const result = await writeUrlToNfcTag(url);
    setNfcBusyCode(null);
    setNfcFeedback({ code: piece.code, msg: result.message, ok: result.ok });
  };

  const handleOpenPieceQr = async (piece: AdminPieceRecord, speciesTitle: string) => {
    const url = `${window.location.origin}/?token=${encodeURIComponent(piece.code)}`;
    try {
      const qrDataUrl = await QRCode.toDataURL(url, {
        width: 320,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: {
          dark: '#1b362d',
          light: '#fffdf9',
        },
      });
      setActiveQrModalPiece({ piece, speciesTitle, qrDataUrl });
    } catch {
      // Ignore QR error
    }
  };

  const handleQuickGenerateOneQr = async (sp: SpeciesCardData) => {
    setQuickGenBusy(true);
    const selectedLot = lots.find((l) => l.id === quickGenLotId) ?? lots[0];
    try {
      const res = await fetch('/api?action=admin-create-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          speciesId: sp.id,
          prefix: selectedLot?.prefix || 'ANIDA',
          count: 1,
          lotId: selectedLot?.id || 'LOT-ANIDA',
          lotCategory: selectedLot?.category || 'comercial',
        }),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        entries?: AdminPieceRecord[];
      };
      if (res.ok && data.ok && data.entries && data.entries[0]) {
        const created = data.entries[0];
        setQuickGenSpeciesId(null);
        await loadAdminWorkspace(adminKey);
        await handleOpenPieceQr(created, sp.commonName);
      }
    } catch {
      // Ignore network errors
    } finally {
      setQuickGenBusy(false);
    }
  };

  const handleUploadMedia = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'svg' | 'mp3'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingMedia(kind);
    setUploadProgressPct(0);
    setSpeciesStatusMsg(null);
    setMediaUploadStatus(null);
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    const CHUNK_SIZE = 768 * 1024;
    try {
      const localSvgText = kind === 'svg' ? await file.text() : '';
      const mimeType = file.type || (kind === 'svg' ? 'image/svg+xml' : 'audio/mpeg');
      let data: { ok?: boolean; url?: string; message?: string; error?: string } = {};

      if (file.size <= CHUNK_SIZE) {
        const res = await fetch(
          `/api?action=admin-upload-media&filename=${encodeURIComponent(file.name)}&mimeType=${encodeURIComponent(mimeType)}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/octet-stream',
              'x-admin-key': adminKey,
            },
            body: file,
          }
        );
        if (res.status === 403) {
          clearAdminSession();
          return;
        }
        if (res.status === 413) {
          const msg = `El archivo (${sizeMb} MB) supera el límite máximo permitido por el servidor.`;
          setMediaUploadStatus({ kind, ok: false, msg });
          setSpeciesStatusMsg(msg);
          return;
        }
        const rawText = await res.text();
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = {};
        }
        if (!res.ok || !data.ok || !data.url) {
          const msg =
            data.message ||
            data.error ||
            `No se pudo subir el archivo (HTTP ${res.status}, ${sizeMb} MB).`;
          setMediaUploadStatus({ kind, ok: false, msg });
          setSpeciesStatusMsg(msg);
          return;
        }
      } else {
        const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

        for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
          const start = chunkIndex * CHUNK_SIZE;
          const end = Math.min(file.size, start + CHUNK_SIZE);
          const chunkBlob = file.slice(start, end);
          let chunkResult: typeof data | null = null;
          let lastError = '';

          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              const res = await fetch(
                `/api?action=admin-upload-media-chunk&uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${chunkIndex}&totalChunks=${totalChunks}&filename=${encodeURIComponent(file.name)}&mimeType=${encodeURIComponent(mimeType)}`,
                {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/octet-stream',
                    'x-admin-key': adminKey,
                  },
                  body: chunkBlob,
                }
              );
              if (res.status === 403) {
                clearAdminSession();
                return;
              }
              const rawText = await res.text();
              let parsed: typeof data = {};
              try {
                parsed = JSON.parse(rawText) as typeof data;
              } catch {
                parsed = {};
              }
              if (res.ok && parsed.ok) {
                chunkResult = parsed;
                break;
              }
              lastError =
                parsed.message ||
                parsed.error ||
                `HTTP ${res.status} en fragmento ${chunkIndex + 1}/${totalChunks}`;
            } catch (err) {
              lastError = err instanceof Error ? err.message : 'Fallo de conexión en fragmento';
            }
            if (attempt < 2) {
              await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
            }
          }

          if (!chunkResult) {
            const msg = `Error al subir ${file.name} (${sizeMb} MB): ${lastError || `bloque ${chunkIndex + 1}/${totalChunks}`}.`;
            setMediaUploadStatus({ kind, ok: false, msg });
            setSpeciesStatusMsg(msg);
            return;
          }

          const pct = Math.round(((chunkIndex + 1) / totalChunks) * 100);
          setUploadProgressPct(pct);
          setMediaUploadStatus({
            kind,
            ok: true,
            msg: `Subiendo ${file.name} (${sizeMb} MB)... ${pct}%`,
          });

          if (chunkIndex === totalChunks - 1) {
            data = chunkResult;
          }
        }

        if (!data.ok || !data.url) {
          const msg = `No se recibió la URL final tras subir ${file.name} (${sizeMb} MB).`;
          setMediaUploadStatus({ kind, ok: false, msg });
          setSpeciesStatusMsg(msg);
          return;
        }
      }

      if (kind === 'svg') {
        setSpSvgUrl(data.url);
        if (localSvgText.trim()) {
          uploadedSvgCacheRef.current.set(data.url, localSvgText);
          const analysis = await analyzeSvgInBrowser(localSvgText, spLayout);
          setSpLayout((prev) => ({
            ...prev,
            ...analysis.layout,
            headerText: prev.headerText,
            hideHeader: prev.hideHeader,
          }));
          setShowZoneGuides(true);
          setLayoutHintMsg(analysis.summary);
        }
      } else {
        setSpAudioUrl(data.url);
      }
      const okMsg = `Archivo ${file.name} (${sizeMb} MB) subido. Pulsa "Guardar Especie" para publicarlo.`;
      setMediaUploadStatus({ kind, ok: true, msg: okMsg });
      setSpeciesStatusMsg(okMsg);
    } catch {
      const errMsg = `Error de red al subir ${file.name} (${sizeMb} MB).`;
      setMediaUploadStatus({ kind, ok: false, msg: errMsg });
      setSpeciesStatusMsg(errMsg);
    } finally {
      setUploadingMedia(null);
      setUploadProgressPct(null);
    }
  };

  const handleAutoArrangeByDrawings = async (explicitUrl?: string) => {
    const targetUrl = (explicitUrl ?? spSvgUrl ?? activeEditorSpecies?.svgUrl ?? '').trim();
    if (!targetUrl) {
      setLayoutHintMsg('Primero indica o sube una lámina .svg para analizar los dibujos.');
      return;
    }
    setAnalyzingSvg(true);
    setLayoutHintMsg(null);
    try {
      const cachedSvgText = uploadedSvgCacheRef.current.get(targetUrl);
      if (cachedSvgText) {
        const analysis = await analyzeSvgInBrowser(cachedSvgText, spLayout);
        setSpLayout((prev) => ({
          ...prev,
          ...analysis.layout,
          headerText: prev.headerText,
          hideHeader: prev.hideHeader,
        }));
        setShowZoneGuides(true);
        setLayoutHintMsg(analysis.summary);
        return;
      }

      const res = await fetch(
        `/api?action=admin-analyze-svg&url=${encodeURIComponent(targetUrl)}`,
        {
          headers: { 'x-admin-key': adminKey },
        }
      );
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        layout?: SvgLayoutConfig;
        svgText?: string;
        summary?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || (!data.layout && !data.svgText)) {
        setLayoutHintMsg(
          data.message || data.error || 'No se pudo analizar la geometría de esta lámina SVG.'
        );
        return;
      }

      if (data.svgText) {
        uploadedSvgCacheRef.current.set(targetUrl, data.svgText);
        const visualAnalysis = await analyzeSvgInBrowser(data.svgText, spLayout);
        setSpLayout((prev) => ({
          ...prev,
          ...visualAnalysis.layout,
          headerText: prev.headerText,
          hideHeader: prev.hideHeader,
        }));
        setShowZoneGuides(true);
        setLayoutHintMsg(
          visualAnalysis.summary ||
            data.summary ||
            'Texto acomodado alrededor de los dibujos detectados.'
        );
      } else if (data.layout) {
        setSpLayout((prev) => ({
          ...prev,
          ...data.layout,
          headerText: prev.headerText,
          hideHeader: prev.hideHeader,
        }));
        setShowZoneGuides(true);
        setLayoutHintMsg(
          data.summary || 'Texto acomodado alrededor de los dibujos detectados.'
        );
      }
    } catch {
      setLayoutHintMsg('Error de red al analizar el archivo SVG.');
    } finally {
      setAnalyzingSvg(false);
    }
  };

  const handleAddAvoidZonePreset = (side: 'right' | 'left') => {
    const btBase = Math.max(760, Math.min(1140, spLayout.bt + 85));
    const preset: SvgAvoidZone =
      side === 'right'
        ? { x: 660, y: btBase, w: 260, h: 220 }
        : { x: 80, y: btBase, w: 260, h: 220 };
    setSpLayout((prev) => ({
      ...prev,
      hideText: false,
      avoidZones: [...(prev.avoidZones ?? []).slice(0, 5), preset],
    }));
    setShowZoneGuides(true);
    setLayoutHintMsg(
      side === 'right'
        ? 'Zona de dibujo agregada a la derecha; el texto bordeará la viñeta.'
        : 'Zona de dibujo agregada a la izquierda; el texto bordeará la viñeta.'
    );
  };

  const handleUpdateAvoidZone = (
    idx: number,
    field: keyof SvgAvoidZone,
    value: number
  ) => {
    setSpLayout((prev) => {
      const zones = [...(prev.avoidZones ?? [])];
      if (!zones[idx]) return prev;
      zones[idx] = {
        ...zones[idx],
        [field]: Number.isFinite(value) ? Math.round(value) : zones[idx][field],
      };
      return { ...prev, avoidZones: zones };
    });
    setShowZoneGuides(true);
  };

  const handleRemoveAvoidZone = (idx: number) => {
    setSpLayout((prev) => ({
      ...prev,
      avoidZones: (prev.avoidZones ?? []).filter((_, i) => i !== idx),
    }));
  };

  const handleSaveSpecies = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSpecies(true);
    setSpeciesStatusMsg(null);
    const localitiesArray = spLocalitiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      const res = await fetch('/api?action=admin-save-species', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          id: spId.trim().toUpperCase(),
          commonName: spCommon.trim(),
          scientificName: spScientific.trim(),
          series: spSeries,
          svgUrl: spSvgUrl.trim(),
          audioUrl: spAudioUrl.trim(),
          frontDescription: spFrontDesc.trim(),
          svgLayout: { ...spLayout, headerText: spHeaderText.trim() },
          habitat: spHabitat.trim(),
          diet: spDiet.trim(),
          behavior: spBehavior.trim(),
          keyTrait: spKeyTrait.trim(),
          iucnCode: spIucnCode,
          localities: localitiesArray,
        }),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        species?: SpeciesCardData[];
        savedId?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) {
        setSpeciesStatusMsg(data.message || 'No se pudo guardar la especie.');
        return;
      }
      if (data.species) {
        setCatalog(data.species);
        onCatalogUpdated?.(data.species);
      }
      onApplySpeciesLayout({
        id: spId.trim().toUpperCase(),
        commonName: spCommon.trim(),
        scientificName: spScientific.trim(),
        frontDescription: spFrontDesc.trim(),
        svgLayout: { ...spLayout, headerText: spHeaderText.trim() },
        svgUrl: spSvgUrl.trim() || undefined,
        audioUrl: spAudioUrl.trim() || undefined,
      });
      setSpeciesStatusMsg(`Especie ${spCommon} (${spId}) y su ficha científica guardadas.`);
    } catch {
      setSpeciesStatusMsg('Error de red al guardar la especie.');
    } finally {
      setSavingSpecies(false);
    }
  };

  const handleDeleteSpecies = async (id: string) => {
    try {
      const res = await fetch('/api?action=admin-delete-species', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ id }),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as { ok?: boolean; species?: SpeciesCardData[] };
      if (res.ok && data.ok && data.species) {
        setCatalog(data.species);
        onCatalogUpdated?.(data.species);
        setSpeciesStatusMsg(`Especie ${id} eliminada del catálogo.`);
      }
    } catch {
      // Ignore
    }
  };

  const handlePrepareNewSpecies = () => {
    const maxNum = catalog.reduce((max, sp) => {
      const n = Number.parseInt(sp.plateNumber, 10);
      return Number.isFinite(n) && n > max ? n : max;
    }, 34);
    const nextId = `ANIDA-${String(maxNum + 1).padStart(2, '0')}`;
    setSpId(nextId);
    setSpCommon('');
    setSpScientific('');
    setSpSeries('Aves');
    setSpSvgUrl('');
    setSpAudioUrl('');
    setSpFrontDesc('');
    setSpHeaderText('');
    setSpLayout(DEFAULT_SVG_LAYOUT);
    setSpHabitat('Corredor biológico del secano costero de O’Higgins.');
    setSpDiet('');
    setSpBehavior('');
    setSpKeyTrait('');
    setSpIucnCode('LC');
    setSpLocalitiesText('Ciruelos, Pañul, Cáhuil, Pichilemu');
    setLayoutHintMsg(null);
    setSpeciesStatusMsg(`Listo para registrar ${nextId}.`);
  };

  const handleClearSpeciesParams = () => {
    setSpCommon('');
    setSpScientific('');
    setSpSvgUrl('');
    setSpAudioUrl('');
    setSpFrontDesc('');
    setSpHeaderText('');
    setSpLayout(DEFAULT_SVG_LAYOUT);
    setSpHabitat('');
    setSpDiet('');
    setSpBehavior('');
    setSpKeyTrait('');
    setSpIucnCode('LC');
    setSpLocalitiesText('');
    setLayoutHintMsg(null);
  };

  const handleGenerateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSpeciesIds =
      batchScopeMode === 'full'
        ? catalog.map((s) => s.id)
        : batchScopeMode === 'multi'
          ? batchSelectedIds
          : [batchSpeciesId];

    if (targetSpeciesIds.length === 0) {
      setQrStatusMsg('Selecciona al menos una especie para generar el código.');
      return;
    }

    setGeneratingBatch(true);
    setQrStatusMsg(null);
    const selectedLot = lots.find((l) => l.id === batchLotId);
    try {
      const res = await fetch('/api?action=admin-create-batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          speciesId: targetSpeciesIds[0],
          speciesIds: targetSpeciesIds,
          customLabel: batchScopeMode !== 'single' ? batchPackLabel.trim() : '',
          customCode: batchCount === 1 ? batchCustomCode.trim().toUpperCase() : '',
          customPin: batchCount === 1 ? batchCustomPin.trim().toUpperCase() : '',
          prefix: batchPrefix.trim().toUpperCase() || 'ANIDA',
          count: batchCount,
          lotId: batchLotId,
          lotCategory: selectedLot?.category ?? 'comercial',
        }),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        entries?: AdminPieceRecord[];
        message?: string;
      };
      if (!res.ok || !data.ok || !data.entries) {
        setQrStatusMsg(data.message || 'No se pudieron generar los códigos.');
        return;
      }
      setGeneratedBatch(data.entries);
      setBatchCustomCode('');
      setBatchCustomPin('');
      setQrStatusMsg(
        `${data.entries.length} ${data.entries.length === 1 ? 'código generado' : 'códigos generados'} (${targetSpeciesIds.length} ${
          targetSpeciesIds.length === 1 ? 'especie' : 'especies'
        } por token) en lote ${selectedLot?.name ?? batchPrefix}.`
      );
      await loadAdminWorkspace(adminKey);
    } catch {
      setQrStatusMsg('Error de red al generar códigos.');
    } finally {
      setGeneratingBatch(false);
    }
  };

  const handleSaveCustomLot = async () => {
    const prefix = customLotPrefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    const name = customLotName.trim();
    if (!prefix || !name) {
      setQrStatusMsg('Completa el prefijo y la descripción del lote.');
      return;
    }
    try {
      const res = await fetch('/api?action=admin-save-lot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          prefix,
          name,
          category: customLotCategory,
        }),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        lot?: LotDefinition;
        lots?: LotDefinition[];
      };
      if (res.ok && data.ok && data.lots && data.lot) {
        setLots(data.lots);
        setBatchLotId(data.lot.id);
        setBatchPrefix(data.lot.prefix);
        setCustomLotPrefix('');
        setCustomLotName('');
        setQrStatusMsg(`Lote ${data.lot.prefix} (${LOT_CATEGORY_META[data.lot.category].label}) guardado.`);
      }
    } catch {
      setQrStatusMsg('Error guardando lote.');
    }
  };

  const handleDeleteLot = async (lotId: string) => {
    try {
      const res = await fetch('/api?action=admin-delete-lot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({ id: lotId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { lots?: LotDefinition[] };
        if (data.lots) setLots(data.lots);
      }
    } catch {
      // Ignore
    }
  };

  const handleExportSpeciesCsv = () => {
    if (!metrics) return;
    const header = ['id', 'lamina', 'nombre', 'categoria', 'escaneos', 'piezas_totales', 'validadas', 'disponibles'];
    const rows = metrics.speciesStats.map((s) =>
      [s.id, s.plateNumber, s.commonName, s.series, s.scans, s.totalPieces, s.validatedPieces, s.availablePieces]
        .map(escapeCsv)
        .join(',')
    );
    downloadTextFile('ANIDA-especies-kpi.csv', `\uFEFF${[header.join(','), ...rows].join('\r\n')}`, 'text/csv;charset=utf-8');
  };

  const handleExportCollectorsCsv = () => {
    if (!metrics) return;
    const header = [
      'codigo_album',
      'nombre',
      'correo',
      'whatsapp',
      'piezas_validadas',
      'lote_origen',
      'retorno_comercial',
      'comuna_procedencia',
      'rango_etario',
      'modalidad',
      'dias_demorados',
      'medalla_obtenida',
      'reptiles_desbloqueados',
      'testimonio',
      'laminas_bioacusticas',
      'especies',
    ];
    const rows = metrics.collectors.map((c) =>
      [
        c.albumCode,
        c.name,
        c.email,
        c.whatsapp,
        c.piecesValidated,
        LOT_CATEGORY_META[c.firstOriginCategory]?.label ?? c.firstOriginCategory,
        c.subsequentCommercialCount,
        c.originCity ?? '',
        c.ageRange ?? '',
        c.groupMode ?? '',
        typeof c.elapsedDays === 'number' ? String(c.elapsedDays) : '',
        c.medalAwarded ?? '',
        c.reptilesUnlocked ? 'Desbloqueados (34/34)' : 'Pendientes',
        c.testimony ?? '',
        (c.bioPlates ?? []).join(' | '),
        c.speciesNames.join(' | '),
      ]
        .map(escapeCsv)
        .join(',')
    );
    downloadTextFile('ANIDA-coleccionistas.csv', `\uFEFF${[header.join(','), ...rows].join('\r\n')}`, 'text/csv;charset=utf-8');
  };

  const handleToggleCandidateKeyPlate = (plateNumber: string) => {
    const normalized = plateNumber.padStart(2, '0');
    setExpeditionRulesBanner(null);
    setExpeditionRules((prev) => {
      const exists = prev.candidateKeyPlates.includes(normalized);
      const nextPlates = exists
        ? prev.candidateKeyPlates.filter((p) => p !== normalized)
        : [...prev.candidateKeyPlates, normalized];
      return { ...prev, candidateKeyPlates: nextPlates };
    });
  };

  const handleUpdateMedalRule = (
    index: number,
    patch: Partial<{ maxDays: number; name: string; subtitle: string }>
  ) => {
    setExpeditionRulesBanner(null);
    setExpeditionRules((prev) => ({
      ...prev,
      medals: prev.medals.map((m, idx) => (idx === index ? { ...m, ...patch } : m)),
    }));
  };

  const handleSaveExpeditionRules = async () => {
    setSavingExpeditionRules(true);
    setExpeditionRulesBanner(null);
    try {
      const res = await fetch('/api?action=admin-save-expedition-rules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify(expeditionRules),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        expeditionRules?: ExpeditionRulesConfig;
      };
      if (!res.ok || !data.ok) {
        setExpeditionRulesBanner({
          ok: false,
          text: data.message || 'No se pudieron guardar las reglas de expedición.',
        });
        return;
      }
      if (data.expeditionRules) {
        setExpeditionRules(data.expeditionRules);
      }
      setExpeditionRulesBanner({
        ok: true,
        text: 'Reglas de expedición, aves llave y medallas guardadas en D1.',
      });
    } catch {
      setExpeditionRulesBanner({
        ok: false,
        text: 'Error de red al guardar reglas de expedición.',
      });
    } finally {
      setSavingExpeditionRules(false);
    }
  };

  const handleExportLotTokensCsv = () => {
    const header = ['token', 'pin', 'categoria_lote', 'lote', 'estado', 'escaneos', 'usos', 'album', 'retorno_comercial'];
    const rows = pieces.map((p) =>
      [
        p.code,
        p.pin,
        LOT_CATEGORY_META[p.lotCategory]?.label ?? p.lotCategory,
        p.lotName,
        p.status,
        p.scans,
        p.uses,
        p.albumCode ?? '',
        p.commercialReturnCount,
      ]
        .map(escapeCsv)
        .join(',')
    );
    downloadTextFile('ANIDA-trazabilidad-lotes.csv', `\uFEFF${[header.join(','), ...rows].join('\r\n')}`, 'text/csv;charset=utf-8');
  };

  const handleSyncWithApi = async () => {
    setSyncing(true);
    setSyncBanner(null);
    try {
      const res = await fetch('/api?action=admin-sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-key': adminKey,
        },
        body: JSON.stringify({
          sightings: userSightings,
        }),
      });
      if (res.status === 403) {
        clearAdminSession();
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        r2PlatesVerified?: number;
        r2AudioVerified?: number;
        totalSynced?: number;
      };
      if (res.ok && data.ok) {
        onMarkSightingsSynced?.();
        setSyncBanner(
          `Sincronización completada (${data.r2PlatesVerified ?? 34} láminas SVG, ${
            data.r2AudioVerified ?? 34
          } audios MP3, ${data.totalSynced ?? 0} avistamientos).`
        );
        await loadAdminWorkspace(adminKey);
      }
    } catch {
      setSyncBanner('Sin conexión: registros guardados localmente.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadProjectZip = async () => {
    if (downloadingProjectZip) return;
    setDownloadingProjectZip(true);
    try {
      const res = await fetch('/api?action=download-project', { cache: 'no-store' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = 'anida-proyecto.zip';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
      setSyncBanner('Paquete anida-proyecto.zip descargado correctamente.');
    } catch {
      setSyncBanner('No se pudo descargar el ZIP en este entorno.');
    } finally {
      setDownloadingProjectZip(false);
    }
  };

  const posTag = spLayout.hideText
    ? '[POS:ninguno]'
    : `[POS:${spLayout.tt},${spLayout.bt},${spLayout.bw},${spLayout.sc}]`;

  const maxTopScan = Math.max(1, ...(metrics?.topScans.map((t) => t.scans) ?? [1]));

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#f7f4eb] print:static print:bg-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-modal-title"
    >
      {/* PINNED FULL-WORKSPACE TOP HEADER */}
      <header className="shrink-0 border-b border-[#c8a642]/35 bg-[#1b362d] px-4 py-3 text-[#fffdf9] sm:px-6 lg:px-8 print:hidden">
        <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AnidaIsotipo
              size={38}
              variant="inverse"
              interactive
            />
            <div>
              <h2
                id="admin-modal-title"
                className="font-serif-editorial text-xl font-bold leading-tight text-[#fffdf9] sm:text-2xl"
              >
                Gestión Visual de taller
              </h2>
              <p className="text-[11px] text-[#e7d598]/90">
                Conocer · Amar · Proteger · Curaduría y trazabilidad NFC/QR
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {adminKey && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setManualRefreshNonce(Date.now());
                    setActiveManualDoc('frontend');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c8a642]/35 bg-[#24473c]/80 px-3 py-1.5 text-xs font-semibold text-[#e7d598] transition-colors hover:bg-[#2d574a] hover:text-[#fffdf9]"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  <span className="hidden md:inline">Manual Front End</span>
                  <span className="md:hidden">Front End</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setManualRefreshNonce(Date.now());
                    setActiveManualDoc('backend');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c8a642]/35 bg-[#24473c]/80 px-3 py-1.5 text-xs font-semibold text-[#e7d598] transition-colors hover:bg-[#2d574a] hover:text-[#fffdf9]"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  <span className="hidden md:inline">Manual Back End</span>
                  <span className="md:hidden">Back End</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadProjectZip()}
                  disabled={downloadingProjectZip}
                  title="Descargar código limpio para GitHub y Cloudflare Pages"
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c8a642] bg-[#c8a642] px-3 py-1.5 text-xs font-bold text-[#1b362d] transition-colors hover:bg-[#e7d598] disabled:opacity-60"
                >
                  {downloadingProjectZip ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{downloadingProjectZip ? 'Empaquetando...' : 'Descargar ZIP'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void loadAdminWorkspace(adminKey)}
                  disabled={refreshing}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#c8a642]/40 bg-[#24473c] px-3.5 py-1.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#2d574a] disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 text-[#c8a642] ${refreshing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Actualizar</span>
                </button>
                <button
                  type="button"
                  onClick={clearAdminSession}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#fffdf9]/20 bg-transparent px-3 py-1.5 text-xs font-medium text-[#fffdf9]/90 transition-colors hover:border-[#c8a642] hover:text-[#fffdf9]"
                >
                  <LogOut className="h-3.5 w-3.5 text-[#e7d598]" aria-hidden="true" />
                  <span className="hidden sm:inline">Bloquear</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver al álbum"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e7d598]/40 bg-[#fffdf9] px-3.5 py-1.5 text-xs font-semibold text-[#1b362d] transition-colors hover:bg-[#f7f4eb]"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
              <span>Volver al Álbum</span>
            </button>
          </div>
        </div>
      </header>

      {/* PINNED 5-TAB NAVIGATION (WHEN AUTHENTICATED) */}
      {adminKey && (
        <nav
          aria-label="Secciones de administración"
          className="shrink-0 border-b border-[#e2dac8] bg-[#fffdf9] px-4 py-2.5 sm:px-6 lg:px-8 print:hidden"
        >
          <div className="mx-auto flex max-w-[1380px] items-center gap-2 overflow-x-auto pb-0.5">
            {[
              {
                id: 'validar' as AdminTab,
                label: 'Validar Piezas',
                icon: CheckSquare,
                count: pendingOrAvailableTotal,
              },
              { id: 'especie' as AdminTab, label: 'Agregar / Editar Especie', icon: Edit3 },
              { id: 'qr' as AdminTab, label: 'Crear Códigos QR', icon: QrCode },
              { id: 'nfc' as AdminTab, label: 'NFC / NTAG215', icon: Radio },
              {
                id: 'sesiones' as AdminTab,
                label: 'Sesiones Sonoras',
                icon: Mic,
                count: soundSessions.length,
              },
              { id: 'metricas' as AdminTab, label: 'Métricas', icon: BarChart3 },
              { id: 'asistente' as AdminTab, label: 'Entrenar Asistente', icon: Sparkles },
              { id: 'talleres' as AdminTab, label: 'Talleres y Huincha', icon: Calendar },
              { id: 'contacto' as AdminTab, label: 'Contacto y Mapa', icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id === 'metricas' || tab.id === 'validar' || tab.id === 'sesiones') {
                      void loadAdminWorkspace(adminKey);
                    }
                  }}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                      : 'border-[#e2dac8] bg-[#f7f4eb]/60 text-[#1b362d] hover:border-[#c8a642] hover:bg-[#fffdf9]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${active ? 'text-[#c8a642]' : 'text-[#8c5a3c]'}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && tab.count > 0 && (
                    <span
                      className={`ml-0.5 font-mono text-[10px] tabular-nums ${
                        active ? 'text-[#e7d598]' : 'text-[#8c5a3c]'
                      }`}
                    >
                      ({tab.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* MAIN SCROLLABLE WORKSPACE */}
      <div
        ref={scrollWorkspaceRef}
        className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8 print:overflow-visible print:p-0"
      >
        <div className="mx-auto max-w-[1380px]">
          {/* MASTER KEY GATE */}
          {!adminKey ? (
            <form onSubmit={handleMasterAuthSubmit} className="mx-auto my-10 max-w-md space-y-4">
              <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-6 shadow-xs">
                <div className="flex items-center gap-2 text-[#8c5a3c]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  <h3 className="font-serif-editorial text-2xl font-semibold text-[#1b362d]">
                    Autenticación Maestra
                  </h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#1b362d]/75">
                  Ingresa tu clave maestra para acceder al tablero de validación de piezas, gestión de
                  especies, lotes QR/NFC, KPIs y ubicación del taller.
                </p>

                <div className="mt-4">
                  <label
                    htmlFor="admin-master-key"
                    className="block text-[11px] font-semibold uppercase tracking-wide text-[#1b362d]/80"
                  >
                    Clave maestra
                  </label>
                  <input
                    id="admin-master-key"
                    type="password"
                    autoFocus
                    autoComplete="current-password"
                    value={masterInput}
                    onChange={(e) => setMasterInput(e.target.value)}
                    placeholder="Ingresa tu clave maestra..."
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 px-3.5 text-sm text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>

                {authError && (
                  <p className="mt-2.5 text-xs font-medium text-[#9f2d2d]" role="alert">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2.5 text-xs font-semibold text-[#fffdf9] transition-colors hover:bg-[#24473c] disabled:opacity-60"
                >
                  {authLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#c8a642]" aria-hidden="true" />
                  ) : (
                    <Lock className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                  )}
                  <span>{authLoading ? 'Verificando...' : 'Desbloquear Gestión Visual'}</span>
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* ================= TAB 1: VALIDAR PIEZAS (INVENTARIO) ================= */}
              {activeTab === 'validar' && (
                <div className="space-y-4">
                  {/* Filters Header */}
                  <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {/* Status segmented selector */}
                      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por estado">
                        {(['all', 'Disponible', 'Pendiente', 'Validado'] as PieceStatusFilter[]).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setPieceStatusFilter(st)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                pieceStatusFilter === st
                                  ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                                  : 'border-[#e2dac8] bg-[#f7f4eb]/70 text-[#1b362d]/80 hover:border-[#c8a642]'
                              }`}
                            >
                              {st === 'all' ? 'Todos los estados' : st}
                            </button>
                          )
                        )}
                      </div>

                      {/* Lot category selector */}
                      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por categoría de lote">
                        {(['all', 'comercial', 'promocional', 'familiar', 'asociado', 'operador'] as const).map(
                          (cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setPieceLotFilter(cat)}
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                pieceLotFilter === cat
                                  ? 'border-[#8c5a3c] bg-[#8c5a3c] text-[#fffdf9]'
                                  : 'border-[#e2dac8] bg-[#f7f4eb]/70 text-[#1b362d]/80 hover:border-[#c8a642]'
                              }`}
                            >
                              {cat === 'all' ? 'Todos los lotes' : LOT_CATEGORY_META[cat].label}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <div className="relative flex-1 min-w-[240px]">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#1b362d]/45"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={pieceSearch}
                          onChange={(e) => setPieceSearch(e.target.value)}
                          placeholder="Buscar especie por nombre, ID (ANIDA-05), token, lote o álbum ANIDA-XXXX..."
                          className="min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 py-2 pr-4 pl-10 text-xs text-[#1b362d] placeholder:text-[#1b362d]/45 focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          className="inline-flex rounded-xl border border-[#e2dac8] bg-[#f7f4eb] p-0.5 text-[11px]"
                          role="group"
                          aria-label="Modo de visualización de fichas"
                        >
                          <button
                            type="button"
                            onClick={() => setPiecesViewMode('comfortable')}
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 font-semibold transition-colors ${
                              piecesViewMode === 'comfortable'
                                ? 'bg-[#1b362d] text-[#fffdf9]'
                                : 'text-[#1b362d]/75 hover:text-[#1b362d]'
                            }`}
                          >
                            <List className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Cómoda (1-2 col)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPiecesViewMode('compact')}
                            className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 font-semibold transition-colors ${
                              piecesViewMode === 'compact'
                                ? 'bg-[#1b362d] text-[#fffdf9]'
                                : 'text-[#1b362d]/75 hover:text-[#1b362d]'
                            }`}
                          >
                            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Compacta (4 col)</span>
                          </button>
                        </div>

                        <p className="text-xs font-medium tabular-nums text-[#1b362d]/70">
                          {filteredSpeciesForPieces.length} especies · {pieces.length} tokens
                        </p>
                      </div>
                    </div>

                    {collectorSaveMsg && (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-[#1b362d]/30 bg-[#e7efe9] px-3 py-2 text-xs font-medium text-[#1b362d]">
                        <span>{collectorSaveMsg}</span>
                        <button
                          type="button"
                          onClick={() => setCollectorSaveMsg(null)}
                          className="text-current/70 hover:text-current"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {nfcFeedback && (
                      <div
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                          nfcFeedback.ok
                            ? 'border-[#1b362d]/30 bg-[#e7efe9] text-[#1b362d]'
                            : 'border-[#c8a642]/50 bg-[#f8efd4] text-[#7a5812]'
                        }`}
                      >
                        <span>
                          <strong>{nfcFeedback.code}:</strong> {nfcFeedback.msg}
                        </span>
                        <button
                          type="button"
                          onClick={() => setNfcFeedback(null)}
                          className="text-current/70 hover:text-current"
                          aria-label="Cerrar aviso NFC"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Species & Pieces Grid */}
                  <div
                    className={
                      piecesViewMode === 'comfortable'
                        ? 'grid grid-cols-1 gap-4 lg:grid-cols-2'
                        : 'grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                    }
                  >
                    {filteredSpeciesForPieces.map((sp) => {
                      const spPieces = pieces.filter((p) => {
                        const plateMatch = p.plates.includes(sp.plateNumber);
                        if (!plateMatch) return false;
                        if (pieceLotFilter !== 'all' && p.lotCategory !== pieceLotFilter) return false;
                        if (pieceStatusFilter !== 'all' && p.status !== pieceStatusFilter) return false;
                        return true;
                      });
                      const valCount = spPieces.filter((p) => p.status === 'Validado').length;
                      const dispCount = spPieces.filter((p) => p.status === 'Disponible').length;

                      return (
                        <div
                          key={sp.id}
                          className="flex flex-col rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-3.5"
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/60">
                              {sp.svgUrl ? (
                                <img
                                  src={sp.svgUrl}
                                  alt={sp.commonName}
                                  className="h-full w-full object-contain"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-[10px] text-[#1b362d]/40">
                                  SVG
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-semibold text-[#8c5a3c]">
                                {sp.id} · {sp.series}
                              </p>
                              <h4 className="truncate font-serif-editorial text-lg font-bold leading-tight text-[#1b362d]">
                                {sp.commonName}
                              </h4>
                              <p className="text-[11px] tabular-nums text-[#1b362d]/70">
                                {spPieces.length} {spPieces.length === 1 ? 'pieza' : 'piezas'} ({valCount}{' '}
                                val. · {dispCount} disp.)
                              </p>
                              <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px]">
                                <span className="font-semibold text-[#1b362d]/70">
                                  {sp.svgUrl ? '• SVG' : '○ Sin SVG'} ·{' '}
                                  {sp.acoustic.audioUrl ? '• MP3' : '○ Sin MP3'}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQuickGenSpeciesId((curr) => (curr === sp.id ? null : sp.id))
                                    }
                                    className="font-semibold text-[#8c5a3c] hover:text-[#1b362d] hover:underline"
                                  >
                                    {quickGenSpeciesId === sp.id ? 'Cerrar QR' : '+ QR'}
                                  </button>
                                  <span className="text-[#1b362d]/25">|</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      loadSpeciesIntoEditor(sp);
                                      setActiveTab('especie');
                                    }}
                                    className="font-semibold text-[#23495d] hover:text-[#1b362d] hover:underline"
                                  >
                                    Editar
                                  </button>
                                  <span className="text-[#1b362d]/25">|</span>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedSpeciesId(sp.id)}
                                    title={`Agrandar ficha de ${sp.commonName}`}
                                    className="inline-flex items-center gap-0.5 font-semibold text-[#1b362d] hover:text-[#8c5a3c]"
                                  >
                                    <Maximize2 className="h-3 w-3" aria-hidden="true" />
                                    <span>Agrandar</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>

                          {quickGenSpeciesId === sp.id && (
                            <div className="mt-3 rounded-lg border border-[#c8a642]/60 bg-[#f8efd4]/45 p-2.5 text-[11px] space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#7a5812]">
                                  Generar QR para {sp.commonName}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBatchSpeciesId(sp.id);
                                    setActiveTab('qr');
                                  }}
                                  className="text-[10px] font-semibold text-[#23495d] underline"
                                >
                                  Por lote (2-50)
                                </button>
                              </div>
                              <div className="flex gap-1.5">
                                <select
                                  value={quickGenLotId}
                                  onChange={(e) => setQuickGenLotId(e.target.value)}
                                  aria-label={`Tipo de lote para ${sp.commonName}`}
                                  className="min-h-[36px] min-w-0 flex-1 rounded-md border border-[#c8a642]/50 bg-[#fffdf9] px-2 text-[11px] font-medium text-[#1b362d]"
                                >
                                  {lots.map((lot) => (
                                    <option key={lot.id} value={lot.id}>
                                      {LOT_CATEGORY_META[lot.category].label} · {lot.prefix}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={quickGenBusy}
                                  onClick={() => void handleQuickGenerateOneQr(sp)}
                                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-md bg-[#1b362d] px-3 text-[11px] font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
                                >
                                  <QrCode className="h-3 w-3 text-[#c8a642]" aria-hidden="true" />
                                  <span>{quickGenBusy ? '...' : 'Crear QR'}</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {spPieces.length > 0 && (
                            <div
                              className={`mt-3 space-y-2 overflow-y-auto border-t border-[#e2dac8] pt-2.5 pr-0.5 ${
                                piecesViewMode === 'comfortable' ? 'max-h-72' : 'max-h-48'
                              }`}
                            >
                              {spPieces.map((piece) => {
                                const catMeta = LOT_CATEGORY_META[piece.lotCategory];
                                const rowScopeKey = `${sp.id}::${piece.code}`;
                                const isOrphanValidated =
                                  piece.status === 'Validado' && !piece.albumCode;
                                return (
                                  <div
                                    key={piece.code}
                                    className="rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/45 p-2.5 text-[11px]"
                                  >
                                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                                      <div className="min-w-0">
                                        <p className="truncate font-mono text-xs font-bold text-[#1b362d]">
                                          {piece.code}
                                          {piece.plates.length > 1 && (
                                            <span className="ml-1.5 font-sans text-[10px] font-semibold text-[#8c5a3c]">
                                              (Pase {piece.plates.length} láminas)
                                            </span>
                                          )}
                                        </p>
                                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                          <span
                                            className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${catMeta.badgeClass}`}
                                          >
                                            {catMeta.label}
                                          </span>
                                          <span className="text-[11px] text-[#1b362d]/80">
                                            {piece.status} · PIN{' '}
                                            <strong className="font-mono text-[#23495d]">
                                              {piece.pin}
                                            </strong>
                                          </span>
                                        </div>
                                        <p className="mt-1 text-[10px] tabular-nums text-[#1b362d]/70">
                                          Escaneos: {piece.scans}
                                          {piece.albumCode
                                            ? ` · Álbum ${piece.albumCode}${
                                                piece.collectorName ? ` (${piece.collectorName})` : ''
                                              }`
                                            : isOrphanValidated
                                              ? ' · Sin coleccionista asignado'
                                              : ''}
                                        </p>
                                        {piece.status === 'Validado' && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setAssigningPiece({
                                                code: piece.code,
                                                albumCode: piece.albumCode || '',
                                                name: piece.collectorName || '',
                                                email: piece.collectorEmail || '',
                                                whatsapp: piece.collectorWhatsapp || '',
                                              })
                                            }
                                            className={`mt-1.5 inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                              isOrphanValidated
                                                ? 'border-[#c8a642] bg-[#fff3cd] text-[#856404] hover:bg-[#ffe8a1]'
                                                : 'border-[#e2dac8] bg-[#fffdf9] text-[#23495d] hover:border-[#c8a642]'
                                            }`}
                                          >
                                            <UserPlus className="h-3 w-3" aria-hidden="true" />
                                            <span>
                                              {isOrphanValidated
                                                ? 'Asignar Coleccionista'
                                                : 'Editar / Asignar Dueño'}
                                            </span>
                                          </button>
                                        )}
                                      </div>

                                      <div
                                        className={`grid shrink-0 gap-1.5 ${
                                          piecesViewMode === 'comfortable'
                                            ? 'grid-cols-3 sm:grid-cols-2'
                                            : 'grid-cols-2'
                                        }`}
                                      >
                                        <button
                                          type="button"
                                          onClick={() => void handleOpenPieceQr(piece, sp.commonName)}
                                          className={`inline-flex items-center justify-center gap-1 rounded-lg border border-[#c8a642]/60 bg-[#f8efd4] px-2.5 font-bold text-[#7a5812] hover:bg-[#f2e2b3] ${
                                            piecesViewMode === 'comfortable'
                                              ? 'min-h-[38px] text-[11px]'
                                              : 'py-1 text-[10px]'
                                          }`}
                                        >
                                          <QrCode className="h-3 w-3" aria-hidden="true" />
                                          <span>QR</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handleCopyPieceUrl(piece, rowScopeKey)}
                                          className={`rounded-lg bg-[#1b362d] px-2.5 font-semibold text-[#fffdf9] hover:bg-[#24473c] ${
                                            piecesViewMode === 'comfortable'
                                              ? 'min-h-[38px] text-[11px]'
                                              : 'py-1 text-[10px]'
                                          }`}
                                        >
                                          {copiedPieceUrl === rowScopeKey ? 'Copiada' : 'URL'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handleProgramNfcPiece(piece, rowScopeKey)}
                                          disabled={nfcBusyCode === rowScopeKey}
                                          title="Grabar URL del token en etiqueta NTAG215 vía Chrome Android"
                                          className={`inline-flex items-center justify-center gap-1 rounded-lg border border-[#23495d]/35 bg-[#e5eff4] px-2.5 font-semibold text-[#23495d] hover:bg-[#d7e7f0] ${
                                            piecesViewMode === 'comfortable'
                                              ? 'min-h-[38px] text-[11px]'
                                              : 'py-1 text-[10px]'
                                          }`}
                                        >
                                          <Radio className="h-3 w-3" aria-hidden="true" />
                                          <span>{nfcBusyCode === rowScopeKey ? '...' : 'NFC'}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handlePieceAction(piece.code, 'validate')}
                                          className={`rounded-lg bg-[#2d574a] px-2.5 font-semibold text-[#fffdf9] hover:bg-[#1b362d] ${
                                            piecesViewMode === 'comfortable'
                                              ? 'min-h-[38px] text-[11px]'
                                              : 'py-1 text-[10px]'
                                          }`}
                                        >
                                          Validar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handlePieceAction(piece.code, 'release')}
                                          className={`rounded-lg bg-[#c8a642] px-2.5 font-semibold text-[#1b362d] hover:bg-[#b59436] ${
                                            piecesViewMode === 'comfortable'
                                              ? 'min-h-[38px] text-[11px]'
                                              : 'py-1 text-[10px]'
                                          }`}
                                        >
                                          Liberar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handlePieceAction(piece.code, 'delete')}
                                          className={`rounded-lg border border-[#9f2d2d]/30 bg-[#f9ecec] px-2.5 font-semibold text-[#9f2d2d] hover:bg-[#9f2d2d] hover:text-[#fffdf9] ${
                                            piecesViewMode === 'comfortable'
                                              ? 'min-h-[38px] text-[11px]'
                                              : 'py-1 text-[10px]'
                                          }`}
                                        >
                                          Borrar
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* ================= TAB 2: AGREGAR / EDITAR ESPECIE + COMPOSITOR SVG 2 COLUMNAS ================= */}
              {activeTab === 'especie' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-[360px_1fr] lg:items-start">
                    {/* LEFT STICKY PREVIEW COLUMN */}
                    <aside className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4 lg:sticky lg:top-2">
                      <div className="flex items-center justify-between gap-2 border-b border-[#e2dac8] pb-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1b362d]">
                          <Sliders className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                          <span>Vista Previa SVG</span>
                        </span>

                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setShowZoneGuides((p) => !p)}
                            title="Mostrar/ocultar guías de área de texto y dibujos"
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                              showZoneGuides
                                ? 'border-[#b45309]/50 bg-[#fef3c7] text-[#92400e]'
                                : 'border-[#e2dac8] bg-[#f7f4eb] text-[#1b362d] hover:border-[#c8a642]'
                            }`}
                          >
                            <span>Zonas</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setPreviewLocked((p) => !p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2 py-1 text-[11px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
                          >
                            {previewLocked ? (
                              <EyeOff className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3 w-3 text-[#1b362d]" aria-hidden="true" />
                            )}
                            <span>{previewLocked ? 'Bloqueada' : 'Color'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(posTag);
                                setCopiedPos(true);
                                window.setTimeout(() => setCopiedPos(false), 1800);
                              } catch {
                                // Ignore
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2 py-1 font-mono text-[10px] font-semibold tabular-nums text-[#8c5a3c] hover:border-[#c8a642]"
                          >
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            <span>{copiedPos ? 'Copiado' : posTag}</span>
                          </button>
                        </div>
                      </div>

                      <div className="mx-auto mt-4 aspect-[1000/1450] max-w-[300px] overflow-hidden rounded-xl border border-[#e2dac8] bg-[#efe9d5] shadow-xs">
                        {activeEditorSpecies && (spSvgUrl || activeEditorSpecies.svgUrl) ? (
                          <SvgPlateCompositor
                            species={activeEditorSpecies}
                            svgUrl={spSvgUrl || activeEditorSpecies.svgUrl!}
                            isLocked={previewLocked}
                            overrideLayout={{ ...spLayout, headerText: spHeaderText }}
                            overrideCommonName={spCommon}
                            overrideScientificName={spScientific}
                            overrideDescription={spFrontDesc}
                            showDebugZones={showZoneGuides}
                            onImageError={() => {}}
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center p-4 text-center text-xs text-[#1b362d]/60">
                            Sube o pega una lámina .svg para previsualizar.
                          </div>
                        )}
                      </div>

                      <div className="mt-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => void handleAutoArrangeByDrawings()}
                          disabled={analyzingSvg || !(spSvgUrl || activeEditorSpecies?.svgUrl)}
                          className="inline-flex w-full min-h-[38px] items-center justify-center gap-2 rounded-xl border border-[#c8a642]/70 bg-[#f7f4eb] px-3 py-2 text-xs font-bold text-[#1b362d] transition-colors hover:bg-[#efe9d5] disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          {analyzingSvg ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8c5a3c]" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                          )}
                          <span>
                            {analyzingSvg
                              ? 'Analizando dibujos del SVG...'
                              : 'Auto-acomodar según dibujos'}
                          </span>
                        </button>

                        {layoutHintMsg && (
                          <p className="rounded-lg border border-[#c8a642]/40 bg-[#f7f4eb] px-2.5 py-1.5 text-[11px] leading-snug text-[#1b362d]">
                            {layoutHintMsg}
                          </p>
                        )}
                      </div>

                      <p className="mt-2.5 text-center text-[11px] text-[#1b362d]/65">
                        Los ajustes tipográficos y textos frontales se reflejan directamente en las
                        tarjetas 3D del álbum.
                      </p>
                    </aside>

                    {/* RIGHT FORM COLUMN */}
                    <form
                      onSubmit={handleSaveSpecies}
                      className="space-y-5 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2dac8] pb-3">
                        <div>
                          <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                            Editor de Especie y Lámina
                          </h3>
                          <p className="text-[11px] text-[#8c5a3c]">
                            Configura tipografía SVG frontal, media en R2 y ficha científica del reverso
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleClearSpeciesParams}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d] hover:border-[#8c5a3c]"
                          >
                            <span>Limpiar</span>
                          </button>
                          <button
                            type="button"
                            onClick={handlePrepareNewSpecies}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#8c5a3c] px-3.5 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#774b31]"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Nueva Especie</span>
                          </button>
                        </div>
                      </div>

                      {/* Identity */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]">
                            ID Único de Especie (ej. ANIDA-01)
                          </label>
                          <input
                            type="text"
                            value={spId}
                            onChange={(e) => setSpId(e.target.value.toUpperCase())}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs font-semibold text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]">
                            Categoría
                          </label>
                          <select
                            value={spSeries}
                            onChange={(e) => setSpSeries(e.target.value as SpeciesCardData['series'])}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                          >
                            <option value="Aves">Aves</option>
                            <option value="Mamíferos">Mamíferos</option>
                            <option value="Reptiles">Reptiles</option>
                            <option value="Anfibios">Anfibios</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]">
                            Nombre Común
                          </label>
                          <input
                            type="text"
                            value={spCommon}
                            onChange={(e) => setSpCommon(e.target.value)}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]">
                            Nombre Científico
                          </label>
                          <input
                            type="text"
                            value={spScientific}
                            onChange={(e) => setSpScientific(e.target.value)}
                            className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs italic text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                          />
                        </div>
                      </div>

                      {/* Custom Header Text */}
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="block text-[11px] font-bold text-[#1b362d]">
                            Texto de Cabecera (Automático si queda vacío: « {getDefaultHeaderText(activeEditorSpecies ?? { plateNumber: '01', series: spSeries } as any)} »)
                          </label>
                        </div>
                        <input
                          type="text"
                          value={spHeaderText}
                          onChange={(e) => setSpHeaderText(e.target.value)}
                          placeholder={getDefaultHeaderText(activeEditorSpecies ?? { plateNumber: '01', series: spSeries } as any)}
                          className="mt-1 min-h-[40px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-semibold text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>

                      {/* R2 Illustration & Audio Uploads */}
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]">
                            Archivo Ilustración (.svg)
                          </label>
                          <div className="mt-1 flex gap-2">
                            <input
                              type="text"
                              value={spSvgUrl}
                              onChange={(e) => setSpSvgUrl(e.target.value)}
                              placeholder="URL .svg en R2"
                              className="min-h-[40px] flex-1 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => svgUploadRef.current?.click()}
                              disabled={uploadingMedia === 'svg'}
                              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1b362d] px-3 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                            >
                              <Upload className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                              <span>
                                {uploadingMedia === 'svg'
                                  ? uploadProgressPct !== null
                                    ? `${uploadProgressPct}%`
                                    : '...'
                                  : 'Subir SVG'}
                              </span>
                            </button>
                            <input
                              ref={svgUploadRef}
                              type="file"
                              accept=".svg,image/svg+xml"
                              onChange={(e) => void handleUploadMedia(e, 'svg')}
                              className="hidden"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]">
                            Archivo Audio (.mp3)
                          </label>
                          <div className="mt-1 flex gap-2">
                            <input
                              type="text"
                              value={spAudioUrl}
                              onChange={(e) => setSpAudioUrl(e.target.value)}
                              placeholder="URL .mp3 en R2"
                              className="min-h-[40px] flex-1 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => mp3UploadRef.current?.click()}
                              disabled={uploadingMedia === 'mp3'}
                              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-[#1b362d] px-3 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                            >
                              <Upload className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                              <span>
                                {uploadingMedia === 'mp3'
                                  ? uploadProgressPct !== null
                                    ? `${uploadProgressPct}%`
                                    : '...'
                                  : 'Subir MP3'}
                              </span>
                            </button>
                            <input
                              ref={mp3UploadRef}
                              type="file"
                              accept=".mp3,audio/mpeg,audio/*"
                              onChange={(e) => void handleUploadMedia(e, 'mp3')}
                              className="hidden"
                            />
                          </div>
                        </div>

                        {mediaUploadStatus && (
                          <p
                            className={`sm:col-span-2 rounded-lg border px-3 py-1.5 text-[11px] font-semibold ${
                              mediaUploadStatus.ok
                                ? 'border-[#1b362d]/20 bg-[#e7efe9] text-[#1b362d]'
                                : 'border-[#9f2d2d]/30 bg-[#f9ecec] text-[#9f2d2d]'
                            }`}
                          >
                            {mediaUploadStatus.msg}
                          </p>
                        )}
                      </div>

                      {/* Sliders and Numeric Inputs for live SVG overlay */}
                      <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-4 space-y-4">
                        <div className="flex items-center justify-between border-b border-[#e2dac8] pb-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-[#1b362d]">
                            Coordenadas X / Y y Ajustes Tipográficos
                          </span>
                          <span className="text-[11px] text-[#8c5a3c]">
                            Usa la barra o escribe directamente en la casilla
                          </span>
                        </div>

                        {/* SECCIÓN 1: CABECERA */}
                        <div className="rounded-lg border border-[#e2dac8]/80 bg-[#fffdf9]/70 p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1b362d]">1. Cabecera</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-medium text-[#1b362d]/70">Alineación:</span>
                              {(['left', 'center', 'right'] as const).map((align) => (
                                <button
                                  key={align}
                                  type="button"
                                  onClick={() => setSpLayout((p) => ({ ...p, headerAlign: align }))}
                                  className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                    (spLayout.headerAlign ?? 'center') === align
                                      ? 'bg-[#1b362d] text-[#fffdf9]'
                                      : 'bg-[#f7f4eb] text-[#1b362d] border border-[#e2dac8]'
                                  }`}
                                >
                                  {align === 'left' ? 'Izq' : align === 'center' ? 'Centro' : 'Der'}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Cabecera X</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={980}
                                  value={spLayout.headerX ?? (spLayout.headerAlign === 'left' ? 82 : spLayout.headerAlign === 'right' ? 918 : 500)}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, headerX: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={980}
                                value={spLayout.headerX ?? (spLayout.headerAlign === 'left' ? 82 : spLayout.headerAlign === 'right' ? 918 : 500)}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, headerX: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Cabecera Y</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={250}
                                  value={spLayout.ht ?? 90}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, ht: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={200}
                                value={spLayout.ht ?? 90}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, ht: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>
                          </div>
                          <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[11px] font-medium text-[#1b362d]/80">
                            <input
                              type="checkbox"
                              checked={Boolean(spLayout.hideHeader)}
                              disabled={Boolean(spLayout.hideText)}
                              onChange={(e) =>
                                setSpLayout((p) => ({ ...p, hideHeader: e.target.checked }))
                              }
                              className="h-3.5 w-3.5 accent-[#1b362d]"
                            />
                            <span>Ocultar cabecera (usar solo si la lámina SVG ya la incluye)</span>
                          </label>
                        </div>

                        {/* SECCIÓN 2: TÍTULO */}
                        <div className="rounded-lg border border-[#e2dac8]/80 bg-[#fffdf9]/70 p-3 space-y-2.5">
                          <span className="text-xs font-bold text-[#1b362d]">2. Título y Nombre Científico</span>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Título X</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={980}
                                  value={spLayout.tx ?? 500}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, tx: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={980}
                                value={spLayout.tx ?? 500}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, tx: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Título Y</label>
                                <input
                                  type="number"
                                  min={30}
                                  max={300}
                                  value={spLayout.tt}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, tt: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={40}
                                max={250}
                                value={spLayout.tt}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, tt: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>
                          </div>
                        </div>

                        {/* SECCIÓN 3: FICHA DE TEXTO / HISTORIA NATURAL */}
                        <div className="rounded-lg border border-[#e2dac8]/80 bg-[#fffdf9]/70 p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#1b362d]">3. Ficha e Historia Natural</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11px] font-medium text-[#1b362d]/70">Alineación:</span>
                              {(['left', 'center', 'right'] as const).map((align) => (
                                <button
                                  key={align}
                                  type="button"
                                  onClick={() => setSpLayout((p) => ({ ...p, textAlign: align }))}
                                  className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                                    (spLayout.textAlign ?? 'left') === align
                                      ? 'bg-[#1b362d] text-[#fffdf9]'
                                      : 'bg-[#f7f4eb] text-[#1b362d] border border-[#e2dac8]'
                                  }`}
                                >
                                  {align === 'left' ? 'Izquierda' : align === 'center' ? 'Centro' : 'Derecha'}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Ficha X</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={980}
                                  value={spLayout.bx ?? (spLayout.textAlign === 'center' ? 500 : spLayout.textAlign === 'right' ? 918 : 82)}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, bx: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={980}
                                value={spLayout.bx ?? (spLayout.textAlign === 'center' ? 500 : spLayout.textAlign === 'right' ? 918 : 82)}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, bx: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Ficha Y</label>
                                <input
                                  type="number"
                                  min={600}
                                  max={1300}
                                  value={spLayout.bt}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, bt: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={700}
                                max={1200}
                                value={spLayout.bt}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, bt: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Ancho Texto</label>
                                <input
                                  type="number"
                                  min={400}
                                  max={950}
                                  value={spLayout.bw}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, bw: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={500}
                                max={900}
                                value={spLayout.bw}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, bw: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Tamaño Letra</label>
                                <input
                                  type="number"
                                  min={16}
                                  max={44}
                                  value={spLayout.sc}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, sc: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={18}
                                max={40}
                                value={spLayout.sc}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, sc: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Interlineado</label>
                                <input
                                  type="number"
                                  min={0.9}
                                  max={2.2}
                                  step={0.05}
                                  value={spLayout.lineSpacing ?? 1.28}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, lineSpacing: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={1.0}
                                max={1.8}
                                step={0.05}
                                value={spLayout.lineSpacing ?? 1.28}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, lineSpacing: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>
                          </div>

                          {/* Contorno alrededor de dibujos / viñetas secundarias */}
                          <div className="mt-2 border-t border-[#e2dac8]/80 pt-3 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <span className="block text-[11px] font-bold text-[#1b362d]">
                                  Contorno alrededor de dibujos y viñetas
                                </span>
                                <span className="text-[10px] text-[#1b362d]/65">
                                  El texto se ajusta automáticamente para no tapar garras, nidos ni detalles laterales.
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleAutoArrangeByDrawings()}
                                  disabled={
                                    Boolean(spLayout.hideText) ||
                                    analyzingSvg ||
                                    !(spSvgUrl || activeEditorSpecies?.svgUrl)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#c8a642]/70 bg-[#f7f4eb] px-2.5 py-1 text-[10px] font-bold text-[#1b362d] hover:bg-[#efe9d5] disabled:opacity-50"
                                >
                                  <Sparkles className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                                  <span>{analyzingSvg ? 'Analizando...' : 'Detectar del SVG'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(spLayout.hideText)}
                                  onClick={() => handleAddAvoidZonePreset('right')}
                                  className="rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2 py-1 text-[10px] font-semibold text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50"
                                >
                                  + Viñeta Der.
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(spLayout.hideText)}
                                  onClick={() => handleAddAvoidZonePreset('left')}
                                  className="rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2 py-1 text-[10px] font-semibold text-[#1b362d] hover:border-[#c8a642] disabled:opacity-50"
                                >
                                  + Viñeta Izq.
                                </button>
                                {(spLayout.avoidZones?.length ?? 0) > 0 && (
                                  <button
                                    type="button"
                                    disabled={Boolean(spLayout.hideText)}
                                    onClick={() =>
                                      setSpLayout((p) => ({ ...p, avoidZones: [] }))
                                    }
                                    className="rounded-lg border border-[#8c5a3c]/30 bg-[#f6e8df]/60 px-2 py-1 text-[10px] font-semibold text-[#8c5a3c] hover:bg-[#f6e8df] disabled:opacity-50"
                                  >
                                    Limpiar zonas
                                  </button>
                                )}
                              </div>
                            </div>

                            {spLayout.avoidZones && spLayout.avoidZones.length > 0 && (
                              <div className="space-y-2">
                                {spLayout.avoidZones.map((zone, idx) => (
                                  <div
                                    key={idx}
                                    className="grid grid-cols-[auto_repeat(4,minmax(0,1fr))_auto] items-center gap-2 rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/70 px-2.5 py-2"
                                  >
                                    <span className="text-[10px] font-bold text-[#92400e]">
                                      Dibujo #{idx + 1}
                                    </span>
                                    <label className="flex items-center gap-1 text-[10px] font-semibold text-[#1b362d]">
                                      <span>X</span>
                                      <input
                                        type="number"
                                        min={0}
                                        max={960}
                                        value={zone.x}
                                        disabled={Boolean(spLayout.hideText)}
                                        onChange={(e) =>
                                          handleUpdateAvoidZone(idx, 'x', Number(e.target.value))
                                        }
                                        className="h-6 w-full rounded border border-[#e2dac8] bg-[#fffdf9] px-1 text-right font-mono text-[11px] tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1 text-[10px] font-semibold text-[#1b362d]">
                                      <span>Y</span>
                                      <input
                                        type="number"
                                        min={400}
                                        max={1380}
                                        value={zone.y}
                                        disabled={Boolean(spLayout.hideText)}
                                        onChange={(e) =>
                                          handleUpdateAvoidZone(idx, 'y', Number(e.target.value))
                                        }
                                        className="h-6 w-full rounded border border-[#e2dac8] bg-[#fffdf9] px-1 text-right font-mono text-[11px] tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1 text-[10px] font-semibold text-[#1b362d]">
                                      <span>An</span>
                                      <input
                                        type="number"
                                        min={40}
                                        max={900}
                                        value={zone.w}
                                        disabled={Boolean(spLayout.hideText)}
                                        onChange={(e) =>
                                          handleUpdateAvoidZone(idx, 'w', Number(e.target.value))
                                        }
                                        className="h-6 w-full rounded border border-[#e2dac8] bg-[#fffdf9] px-1 text-right font-mono text-[11px] tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                      />
                                    </label>
                                    <label className="flex items-center gap-1 text-[10px] font-semibold text-[#1b362d]">
                                      <span>Al</span>
                                      <input
                                        type="number"
                                        min={40}
                                        max={600}
                                        value={zone.h}
                                        disabled={Boolean(spLayout.hideText)}
                                        onChange={(e) =>
                                          handleUpdateAvoidZone(idx, 'h', Number(e.target.value))
                                        }
                                        className="h-6 w-full rounded border border-[#e2dac8] bg-[#fffdf9] px-1 text-right font-mono text-[11px] tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                      />
                                    </label>
                                    <button
                                      type="button"
                                      disabled={Boolean(spLayout.hideText)}
                                      onClick={() => handleRemoveAvoidZone(idx)}
                                      title="Quitar zona de dibujo"
                                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#e2dac8] bg-[#fffdf9] text-[#8c5a3c] hover:border-[#8c5a3c] disabled:opacity-50"
                                    >
                                      <X className="h-3 w-3" aria-hidden="true" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* SECCIÓN 4: PIE DE LÁMINA */}
                        <div className="rounded-lg border border-[#e2dac8]/80 bg-[#fffdf9]/70 p-3 space-y-2.5">
                          <span className="text-xs font-bold text-[#1b362d]">4. Pie de Lámina (Colección ANIDA)</span>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Pie X</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={980}
                                  value={spLayout.fx ?? 500}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, fx: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={980}
                                value={spLayout.fx ?? 500}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, fx: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between">
                                <label className="text-xs font-semibold text-[#1b362d]">Pie Y</label>
                                <input
                                  type="number"
                                  min={1000}
                                  max={1450}
                                  value={spLayout.ft ?? 1395}
                                  disabled={Boolean(spLayout.hideText)}
                                  onChange={(e) =>
                                    setSpLayout((p) => ({ ...p, ft: Number(e.target.value) }))
                                  }
                                  className="h-6 w-20 rounded border border-[#e2dac8] bg-[#fffdf9] px-1.5 text-right font-mono text-xs tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <input
                                type="range"
                                min={1100}
                                max={1440}
                                value={spLayout.ft ?? 1395}
                                disabled={Boolean(spLayout.hideText)}
                                onChange={(e) =>
                                  setSpLayout((p) => ({ ...p, ft: Number(e.target.value) }))
                                }
                                className="mt-1 w-full accent-[#1b362d]"
                              />
                            </div>
                          </div>
                        </div>

                        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#1b362d] pt-1">
                          <input
                            type="checkbox"
                            checked={Boolean(spLayout.hideText)}
                            onChange={(e) =>
                              setSpLayout((p) => ({ ...p, hideText: e.target.checked }))
                            }
                            className="h-4 w-4 accent-[#1b362d]"
                          />
                          <span>Lámina antigua (sin texto superpuesto)</span>
                        </label>
                      </div>

                      {/* Front / Reverse notes (`|` and `||`) */}
                      <div>
                        <label className="block text-[11px] font-bold text-[#1b362d]">
                          Texto frontal e historia natural (usa « | » para viñetas frontales y « || » para nota exclusiva del reverso)
                        </label>
                        <textarea
                          rows={3}
                          value={spFrontDesc}
                          onChange={(e) => setSpFrontDesc(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 p-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>

                      {/* Hairline-separated Reverse Scientific Dossier Fields */}
                      <div className="border-t border-[#e2dac8] pt-4 space-y-3">
                        <p className="text-xs font-bold uppercase tracking-wider text-[#8c5a3c]">
                          Ficha científica del reverso 3D
                        </p>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-bold text-[#1b362d]">
                              Hábitat
                            </label>
                            <input
                              type="text"
                              value={spHabitat}
                              onChange={(e) => setSpHabitat(e.target.value)}
                              placeholder="Quebradas húmedas, salinas costeras..."
                              className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#1b362d]">
                              Alimentación
                            </label>
                            <input
                              type="text"
                              value={spDiet}
                              onChange={(e) => setSpDiet(e.target.value)}
                              placeholder="Insectos, crustáceos, frutos nativos..."
                              className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#1b362d]">
                              Comportamiento
                            </label>
                            <input
                              type="text"
                              value={spBehavior}
                              onChange={(e) => setSpBehavior(e.target.value)}
                              placeholder="Vuelo territorial, bandadas costeras..."
                              className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#1b362d]">
                              Rasgo clave de identificación
                            </label>
                            <input
                              type="text"
                              value={spKeyTrait}
                              onChange={(e) => setSpKeyTrait(e.target.value)}
                              placeholder="Pecho rojo escarlata, capucha parda..."
                              className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#1b362d]">
                              Estado de conservación (UICN)
                            </label>
                            <select
                              value={spIucnCode}
                              onChange={(e) =>
                                setSpIucnCode(e.target.value as 'LC' | 'NT' | 'VU')
                              }
                              className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            >
                              <option value="LC">LC · Preocupación Menor</option>
                              <option value="NT">NT · Casi Amenazada</option>
                              <option value="VU">VU · Vulnerable</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-[#1b362d]">
                              Localidades (separadas por coma)
                            </label>
                            <input
                              type="text"
                              value={spLocalitiesText}
                              onChange={(e) => setSpLocalitiesText(e.target.value)}
                              placeholder="Ciruelos, Pañul, Cáhuil, Pichilemu"
                              className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>

                      {speciesStatusMsg && (
                        <p className="rounded-lg border border-[#1b362d]/20 bg-[#e7efe9] px-3 py-2 text-center text-xs font-semibold text-[#1b362d]">
                          {speciesStatusMsg}
                        </p>
                      )}

                      <div className="flex justify-end">
                        <button
                          type="submit"
                          disabled={savingSpecies}
                          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1b362d] px-6 py-2.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
                        >
                          <Save className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                          <span>
                            {savingSpecies ? 'Guardando...' : 'Guardar Especie y Ficha Científica'}
                          </span>
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* All Species Quick Edit List with instant filter */}
                  <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                        Catálogo de Especies ({filteredCatalogInEditor.length}/{catalog.length})
                      </h3>
                      <div className="relative w-full max-w-xs">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#1b362d]/45"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={speciesCatalogFilter}
                          onChange={(e) => setSpeciesCatalogFilter(e.target.value)}
                          placeholder="Filtrar especie o ID..."
                          className="min-h-[36px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/45 py-1.5 pr-3 pl-8 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
                      {filteredCatalogInEditor.map((sp) => {
                        const stat = metrics?.speciesStats.find((s) => s.id === sp.id);
                        const isSelected = sp.id === spId;
                        return (
                          <div
                            key={sp.id}
                            className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-colors ${
                              isSelected
                                ? 'border-[#c8a642] bg-[#f8efd4]/45'
                                : 'border-[#e2dac8] bg-[#f7f4eb]/40'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold text-[#1b362d]">{sp.commonName}</p>
                              <p className="text-[11px] tabular-nums text-[#1b362d]/70">
                                {sp.id} ·{' '}
                                <span className="font-semibold text-[#23495d]">
                                  {stat?.scans ?? 0} escaneos
                                </span>
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  loadSpeciesIntoEditor(sp);
                                  scrollWorkspaceRef.current?.scrollTo({
                                    top: 0,
                                    behavior: 'smooth',
                                  });
                                }}
                                className="rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 py-1 text-[11px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteSpecies(sp.id)}
                                className="rounded-lg border border-[#9f2d2d]/30 bg-[#f9ecec] px-2.5 py-1 text-[11px] font-semibold text-[#9f2d2d] hover:bg-[#9f2d2d] hover:text-[#fffdf9]"
                              >
                                Borrar
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ================= TAB 3: CREAR CÓDIGOS QR Y LOTES ================= */}
              {activeTab === 'qr' && (
                <div className="mx-auto max-w-4xl space-y-5">
                  <form
                    onSubmit={handleGenerateBatch}
                    className="space-y-4 rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 print:hidden"
                  >
                    {/* Scope Mode: 1 Species vs Multi-species Pack vs Full Collection */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-[#1b362d]">
                          Alcance de cada Token / QR / PIN:
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Alcance del código">
                          {(
                            [
                              { id: 'single', label: '1 Especie individual' },
                              { id: 'multi', label: `Pack Multi-especie (${batchSelectedIds.length})` },
                              { id: 'full', label: `Colección Completa (${catalog.length})` },
                            ] as const
                          ).map((mode) => (
                            <button
                              key={mode.id}
                              type="button"
                              onClick={() => setBatchScopeMode(mode.id)}
                              className={`rounded-lg border px-3 py-1 text-[11px] font-semibold transition-colors ${
                                batchScopeMode === mode.id
                                  ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                                  : 'border-[#e2dac8] bg-[#f7f4eb]/70 text-[#1b362d] hover:border-[#c8a642]'
                              }`}
                            >
                              {mode.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {batchScopeMode === 'single' && (
                        <select
                          value={batchSpeciesId}
                          onChange={(e) => setBatchSpeciesId(e.target.value)}
                          aria-label="Selecciona la especie"
                          className="min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-medium text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        >
                          {catalog.map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.commonName} ({sp.id})
                            </option>
                          ))}
                        </select>
                      )}

                      {batchScopeMode === 'multi' && (
                        <div className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/55 p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#1b362d]">
                              Marca las especies que desbloqueará este token ({batchSelectedIds.length}{' '}
                              seleccionadas):
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(['Aves', 'Mamíferos', 'Reptiles', 'Anfibios'] as const).map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() =>
                                    setBatchSelectedIds(
                                      catalog.filter((s) => s.series === cat).map((s) => s.id)
                                    )
                                  }
                                  className="rounded border border-[#e2dac8] bg-[#fffdf9] px-2 py-0.5 text-[10px] font-semibold text-[#23495d] hover:border-[#c8a642]"
                                >
                                  Todas las {cat}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setBatchSelectedIds([])}
                                className="rounded border border-[#9f2d2d]/30 bg-[#f9ecec] px-2 py-0.5 text-[10px] font-semibold text-[#9f2d2d]"
                              >
                                Limpiar
                              </button>
                            </div>
                          </div>

                          <div className="grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                            {catalog.map((sp) => {
                              const checked = batchSelectedIds.includes(sp.id);
                              return (
                                <label
                                  key={sp.id}
                                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors ${
                                    checked
                                      ? 'border-[#1b362d] bg-[#1b362d] text-[#fffdf9]'
                                      : 'border-[#e2dac8] bg-[#fffdf9] text-[#1b362d] hover:border-[#c8a642]'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setBatchSelectedIds((prev) =>
                                        prev.includes(sp.id)
                                          ? prev.filter((id) => id !== sp.id)
                                          : [...prev, sp.id]
                                      )
                                    }
                                    className="sr-only"
                                  />
                                  <span className="font-mono text-[10px] opacity-75">
                                    {sp.plateNumber}
                                  </span>
                                  <span className="truncate font-medium">{sp.commonName}</span>
                                </label>
                              );
                            })}
                          </div>

                          <input
                            type="text"
                            value={batchPackLabel}
                            onChange={(e) => setBatchPackLabel(e.target.value)}
                            placeholder="Nombre opcional del pack (ej. Caja Salinas de Cáhuil, Pack 4 Aves...)"
                            className="min-h-[38px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                          />
                        </div>
                      )}

                      {batchScopeMode === 'full' && (
                        <div className="rounded-xl border border-[#1b362d]/25 bg-[#e7efe9]/70 px-4 py-3 text-xs text-[#1b362d]">
                          Cada token generado en este modo funcionará como{' '}
                          <strong>Pase Completo ({catalog.length} especies)</strong>, similar a{' '}
                          <span className="font-mono font-bold">ANIDA2026</span>.
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-[#1b362d]">
                          Prefijo de las piezas (ej. ANIDA, CIRUELOS, FAMILIA):
                        </label>
                        <input
                          type="text"
                          value={batchPrefix}
                          onChange={(e) =>
                            setBatchPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                          }
                          className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs font-semibold text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#1b362d]">
                          Cantidad de piezas a fabricar (1 a 50):
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={batchCount}
                          onChange={(e) =>
                            setBatchCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))
                          }
                          className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs font-semibold tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>
                    </div>

                    {batchCount === 1 && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]/80">
                            Token personalizado (opcional, ej. CAHUIL-PACK):
                          </label>
                          <input
                            type="text"
                            value={batchCustomCode}
                            onChange={(e) =>
                              setBatchCustomCode(
                                e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '')
                              )
                            }
                            placeholder="Dejar vacío para generar automático"
                            className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#1b362d]/80">
                            PIN alfanumérico personalizado (opcional, 4-8 caracteres):
                          </label>
                          <input
                            type="text"
                            maxLength={8}
                            value={batchCustomPin}
                            onChange={(e) =>
                              setBatchCustomPin(
                                e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                              )
                            }
                            placeholder="Dejar vacío para generar automático"
                            className="mt-1 min-h-[38px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                          />
                        </div>
                      </div>
                    )}

                    {/* Lot Selector Card */}
                    <div className="rounded-xl border border-[#c8a642]/70 bg-[#f8efd4]/45 p-4 space-y-3">
                      <div>
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7a5812]">
                          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Tipo de Lote Activo (Comercial · Promocional · Familiar · Asociado · Operador Turístico):
                          </span>
                        </label>
                        <select
                          value={batchLotId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setBatchLotId(id);
                            const found = lots.find((l) => l.id === id);
                            if (found) setBatchPrefix(found.prefix);
                          }}
                          className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[#c8a642]/60 bg-[#fffdf9] px-3 text-xs font-semibold text-[#1b362d] focus:outline-none"
                        >
                          {lots.map((lot) => (
                            <option key={lot.id} value={lot.id}>
                              [{LOT_CATEGORY_META[lot.category].label}] {lot.name} (Prefijo: {lot.prefix})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="border-t border-[#c8a642]/40 pt-3">
                        <p className="text-[11px] font-bold text-[#7a5812]">
                          + Crear o Editar Tipo de Lote Personalizado:
                        </p>
                        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[130px_170px_1fr_auto]">
                          <input
                            type="text"
                            value={customLotPrefix}
                            onChange={(e) =>
                              setCustomLotPrefix(
                                e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                              )
                            }
                            placeholder="Prefijo (FAMILIA)"
                            className="min-h-[38px] rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 font-mono text-xs font-semibold text-[#1b362d]"
                          />
                          <select
                            value={customLotCategory}
                            onChange={(e) => setCustomLotCategory(e.target.value as LotCategory)}
                            aria-label="Categoría del lote"
                            className="min-h-[38px] rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 text-xs font-medium text-[#1b362d]"
                          >
                            <option value="comercial">Comercial</option>
                            <option value="promocional">Promocional</option>
                            <option value="familiar">Familiar</option>
                            <option value="asociado">Asociado / Alianza</option>
                            <option value="operador">Operador Turístico</option>
                          </select>
                          <input
                            type="text"
                            value={customLotName}
                            onChange={(e) => setCustomLotName(e.target.value)}
                            placeholder="Descripción del lote..."
                            className="min-h-[38px] rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 text-xs text-[#1b362d]"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSaveCustomLot()}
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg bg-[#1b362d] px-3 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                          >
                            <Save className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                            <span>Guardar Lote</span>
                          </button>
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {lots
                            .filter((l) => l.isCustom)
                            .map((l) => (
                              <span
                                key={l.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#c8a642]/60 bg-[#fffdf9] px-2.5 py-1 text-[11px] font-medium text-[#1b362d]"
                              >
                                <span>
                                  {l.prefix}: {l.name} ({LOT_CATEGORY_META[l.category].label})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCustomLotPrefix(l.prefix);
                                    setCustomLotCategory(l.category);
                                    setCustomLotName(l.name);
                                  }}
                                  aria-label={`Editar lote ${l.prefix}`}
                                  className="text-[#8c5a3c] hover:text-[#1b362d]"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLot(l.id)}
                                  aria-label={`Eliminar lote ${l.prefix}`}
                                  className="text-[#9f2d2d]"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </span>
                            ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-center">
                      <button
                        type="submit"
                        disabled={generatingBatch}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1b362d] px-6 py-2.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
                      >
                        <QrCode className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                        <span>
                          {generatingBatch
                            ? 'Generando lote...'
                            : 'Generar Códigos QR y PINs'}
                        </span>
                      </button>
                    </div>
                  </form>

                  {qrStatusMsg && (
                    <p className="rounded-xl border border-[#1b362d]/20 bg-[#e7efe9] px-3 py-2 text-center text-xs font-semibold text-[#1b362d] print:hidden">
                      {qrStatusMsg}
                    </p>
                  )}

                  {nfcFeedback && (
                    <div
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium print:hidden ${
                        nfcFeedback.ok
                          ? 'border-[#1b362d]/30 bg-[#e7efe9] text-[#1b362d]'
                          : 'border-[#c8a642]/50 bg-[#f8efd4] text-[#7a5812]'
                      }`}
                    >
                      <span>
                        <strong>{nfcFeedback.code}:</strong> {nfcFeedback.msg}
                      </span>
                      <button
                        type="button"
                        onClick={() => setNfcFeedback(null)}
                        aria-label="Cerrar aviso NFC"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {generatedBatch.length > 0 && (
                    <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-5 print:border-none print:p-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2dac8] pb-3 print:hidden">
                        <span className="text-xs font-bold text-[#1b362d]">
                          {generatedBatch.length}{' '}
                          {generatedBatch.length === 1 ? 'tarjeta generada' : 'tarjetas generadas'}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const text = generatedBatch
                                .map(
                                  (g) =>
                                    `${window.location.origin}/?token=${g.code} | PIN: ${g.pin} | Lote: ${g.lotCategory.toUpperCase()}`
                                )
                                .join('\n');
                              try {
                                await navigator.clipboard.writeText(text);
                                setQrStatusMsg('Lista de enlaces NFC/QR y PINs copiada al portapapeles.');
                              } catch {
                                // Ignore
                              }
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-[11px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
                          >
                            <Copy className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                            <span>Copiar lista</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1b362d] px-3.5 py-1.5 text-[11px] font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                          >
                            <Printer className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                            <span>Imprimir Tarjetas (QR + PIN)</span>
                          </button>

                          {generatedBatch.length > 1 && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteGeneratedBatch()}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#9f2d2d]/35 bg-[#f9ecec] px-3 py-1.5 text-[11px] font-semibold text-[#9f2d2d] hover:bg-[#9f2d2d] hover:text-[#fffdf9]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Borrar lote</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Scannable QR + PIN Cards Grid (Screen & Print ready) */}
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-4">
                        {generatedBatch.map((piece) => {
                          const qrSrc = qrDataUrls[piece.code];
                          const spMatch = catalog.find((s) => piece.plates.includes(s.plateNumber));
                          const spTitle =
                            piece.plates.length > 1
                              ? `${piece.plates.length} láminas · ${piece.label}`
                              : spMatch?.commonName ?? piece.label;
                          return (
                            <div
                              key={piece.code}
                              className="flex flex-col items-center rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 p-4 text-center print:break-inside-avoid print:border-[#1b362d]/40 print:bg-white"
                            >
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8c5a3c]">
                                {LOT_CATEGORY_META[piece.lotCategory]?.label ?? piece.lotCategory}
                              </span>
                              <p className="mt-0.5 line-clamp-2 font-serif-editorial text-base font-bold leading-snug text-[#1b362d]">
                                {spTitle}
                              </p>

                              <div className="my-3 h-40 w-40 overflow-hidden rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-1.5">
                                {qrSrc ? (
                                  <img
                                    src={qrSrc}
                                    alt={`Código QR para ${piece.code}`}
                                    className="h-full w-full object-contain"
                                  />
                                ) : (
                                  <div className="flex h-full items-center justify-center text-[10px] text-[#1b362d]/50">
                                    Generando QR...
                                  </div>
                                )}
                              </div>

                              <p className="font-mono text-xs font-bold text-[#1b362d]">
                                {piece.code}
                              </p>
                              <p className="mt-0.5 rounded-md border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-0.5 font-mono text-xs font-bold text-[#23495d]">
                                PIN: {piece.pin}
                              </p>

                              <div className="mt-3 flex flex-wrap justify-center gap-1.5 print:hidden">
                                <button
                                  type="button"
                                  disabled={!qrSrc}
                                  onClick={() =>
                                    qrSrc && void downloadCompositeQrPng(piece, spTitle, qrSrc)
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#1b362d] px-2.5 py-1 text-[10px] font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-50"
                                >
                                  <Download className="h-3 w-3 text-[#c8a642]" aria-hidden="true" />
                                  <span>Descargar PNG</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyPieceUrl(piece, `qr::${piece.code}`)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 py-1 text-[10px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
                                >
                                  <Copy className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                                  <span>
                                    {copiedPieceUrl === `qr::${piece.code}` ? 'Copiada' : 'URL'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleProgramNfcPiece(piece, `qr::${piece.code}`)}
                                  disabled={nfcBusyCode === `qr::${piece.code}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#23495d]/30 bg-[#e5eff4] px-2.5 py-1 text-[10px] font-semibold text-[#23495d]"
                                >
                                  <Radio className="h-3 w-3" aria-hidden="true" />
                                  <span>NFC</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handlePieceAction(piece.code, 'delete')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#9f2d2d]/30 bg-[#f9ecec] px-2.5 py-1 text-[10px] font-semibold text-[#9f2d2d] hover:bg-[#9f2d2d] hover:text-[#fffdf9]"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>Borrar</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ================= TAB 4: MÉTRICAS Y TRAZABILIDAD POR LOTES ================= */}
              {activeTab === 'metricas' && metrics && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2dac8] bg-[#fffdf9] px-4 py-3">
                    <p className="text-xs font-medium tabular-nums text-[#1b362d]/75">
                      Analítica en tiempo real · {metrics.summary.totalSpecies} especies ·{' '}
                      {metrics.summary.totalPieces} piezas trazables
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportSpeciesCsv}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-3 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                        <span>Especies (.csv)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportCollectorsCsv}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                        <span>Contactos (.csv)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportLotTokensCsv}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#8c5a3c] px-3 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#774b31]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Lotes y Tokens (.csv)</span>
                      </button>
                    </div>
                  </div>

                  {/* Top 4 Global KPI Cards */}
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                      <p className="text-[11px] font-bold tracking-wider uppercase text-[#8c5a3c]">
                        Piezas fabricadas
                      </p>
                      <p className="mt-1 font-serif-editorial text-3xl font-bold tabular-nums text-[#1b362d]">
                        {metrics.summary.totalPieces}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#1b362d]/65">
                        {metrics.summary.availableCount} disp. · {metrics.summary.pendingCount} pend. ·{' '}
                        {metrics.summary.validatedCount} val.
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                      <p className="text-[11px] font-bold tracking-wider uppercase text-[#1b362d]">
                        Conversión real
                      </p>
                      <p className="mt-1 font-serif-editorial text-3xl font-bold tabular-nums text-[#1b362d]">
                        {metrics.summary.conversionPct}%
                      </p>
                      <p className="text-[11px] tabular-nums text-[#1b362d]/65">
                        {metrics.summary.validatedCount} piezas activadas en campo
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                      <p className="text-[11px] font-bold tracking-wider uppercase text-[#23495d]">
                        Escaneos NFC/QR
                      </p>
                      <p className="mt-1 font-serif-editorial text-3xl font-bold tabular-nums text-[#23495d]">
                        {metrics.summary.totalScans}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#1b362d]/65">
                        Prom. {metrics.summary.avgScansPerSpecies} por especie
                      </p>
                    </div>

                    <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                      <p className="text-[11px] font-bold tracking-wider uppercase text-[#8c5a3c]">
                        Coleccionistas
                      </p>
                      <p className="mt-1 font-serif-editorial text-3xl font-bold tabular-nums text-[#1b362d]">
                        {metrics.summary.totalCollectors}
                      </p>
                      <p className="text-[11px] tabular-nums text-[#1b362d]/65">
                        {metrics.summary.avgPiecesPerAlbum} piezas prom. por álbum
                      </p>
                    </div>
                  </div>

                  {/* KPIs by 5 Lot Categories */}
                  <div className="rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                    <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                      Trazabilidad y KPIs por Categoría de Lote
                    </h3>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      {metrics.byLotCategory.map((cat) => {
                        const meta = LOT_CATEGORY_META[cat.category];
                        return (
                          <div
                            key={cat.category}
                            className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/45 p-3.5 text-xs"
                          >
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase ${meta.badgeClass}`}
                            >
                              {cat.label}
                            </span>
                            <div className="mt-2.5 flex items-baseline justify-between">
                              <span className="font-serif-editorial text-2xl font-bold tabular-nums text-[#1b362d]">
                                {cat.issuedCount}
                              </span>
                              <span className="font-bold tabular-nums text-[#8c5a3c]">
                                {cat.conversionPct}% conv.
                              </span>
                            </div>
                            <div className="mt-1.5 space-y-0.5 text-[11px] tabular-nums text-[#1b362d]/70">
                              <p>
                                Validadas: {cat.validatedCount} · Disp: {cat.availableCount}
                              </p>
                              <p>Escaneos NFC/QR: {cat.totalScans}</p>
                              <p>Retorno comercial: {cat.commercialReturnCount}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Top Scans & Top Validated Bar Charts */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                      <h4 className="text-xs font-bold text-[#1b362d]">Top Escaneos NFC/QR</h4>
                      <div className="mt-3 space-y-2.5">
                        {metrics.topScans.map((row) => (
                          <div key={row.id} className="text-xs">
                            <div className="flex justify-between font-semibold text-[#1b362d]">
                              <span>
                                {row.id} · {row.commonName}
                              </span>
                              <span className="tabular-nums text-[#23495d]">{row.scans}</span>
                            </div>
                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#e2dac8]/70">
                              <div
                                className="h-full rounded-full bg-[#23495d]"
                                style={{
                                  width: `${Math.max(4, Math.round((row.scans / maxTopScan) * 100))}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs font-bold text-[#1b362d]">
                            {speciesTopOrder === 'most'
                              ? 'Animales con Mayor Movimiento'
                              : 'Animales con Menor Movimiento'}
                          </h4>
                          <p className="text-[10px] text-[#1b362d]/65">
                            Cuenta fichas individuales + paquetes (excluye pases de 34 especies)
                          </p>
                        </div>
                        <div className="inline-flex rounded-lg border border-[#e2dac8] bg-[#f7f4eb] p-0.5">
                          <button
                            type="button"
                            onClick={() => setSpeciesTopOrder('most')}
                            className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                              speciesTopOrder === 'most'
                                ? 'bg-[#1b362d] text-[#fffdf9]'
                                : 'text-[#1b362d]/70 hover:text-[#1b362d]'
                            }`}
                          >
                            Más movidos
                          </button>
                          <button
                            type="button"
                            onClick={() => setSpeciesTopOrder('least')}
                            className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                              speciesTopOrder === 'least'
                                ? 'bg-[#1b362d] text-[#fffdf9]'
                                : 'text-[#1b362d]/70 hover:text-[#1b362d]'
                            }`}
                          >
                            Menos movidos
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 space-y-2.5">
                        {(speciesTopOrder === 'most'
                          ? metrics.topValidated
                          : [...metrics.speciesStats]
                              .sort(
                                (a, b) =>
                                  a.validatedPieces - b.validatedPieces ||
                                  a.scans - b.scans ||
                                  Number(a.plateNumber) - Number(b.plateNumber)
                              )
                              .slice(0, 8)
                        ).map((row) => {
                          const pct =
                            row.totalPieces > 0
                              ? Math.round((row.validatedPieces / row.totalPieces) * 100)
                              : 0;
                          const sVal = row.singleValidated ?? 0;
                          const pVal = row.packValidated ?? 0;
                          return (
                            <div key={row.id} className="text-xs">
                              <div className="flex items-center justify-between gap-2 font-semibold text-[#1b362d]">
                                <span className="truncate">
                                  {row.id} · {row.commonName}
                                </span>
                                <span className="shrink-0 tabular-nums text-[#1b362d]">
                                  {row.validatedPieces}/{row.totalPieces}
                                  {(sVal > 0 || pVal > 0) && (
                                    <span className="ml-1 font-normal text-[10px] text-[#8c5a3c]">
                                      ({sVal} ind · {pVal} paq)
                                    </span>
                                  )}
                                </span>
                              </div>
                              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#e2dac8]/70">
                                <div
                                  className="h-full rounded-full bg-[#1b362d]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Full 34-Species Movement Breakdown (Individual + Packages) */}
                  <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-xs font-bold text-[#1b362d]">
                          Control Completo de Movimiento por Animal (Fichas + Paquetes)
                        </h4>
                        <p className="text-[11px] text-[#1b362d]/70">
                          Compara qué especies rotan más o menos entre piezas individuales y paquetes armados.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowSpeciesMovementTable((prev) => !prev)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
                      >
                        {showSpeciesMovementTable ? 'Ocultar tabla completa' : `Ver las ${metrics.speciesStats.length} especies`}
                      </button>
                    </div>

                    {showSpeciesMovementTable && (
                      <div className="mt-3 space-y-3">
                        <input
                          type="search"
                          value={speciesMovementSearch}
                          onChange={(e) => setSpeciesMovementSearch(e.target.value)}
                          placeholder="Filtrar especie (ej. Águila, Loica, Cisne...)"
                          className="min-h-[36px] w-full max-w-sm rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        />
                        <div className="max-h-80 overflow-auto rounded-lg border border-[#e2dac8]/70">
                          <table className="w-full text-left text-xs">
                            <thead className="sticky top-0 bg-[#f7f4eb] text-[10px] font-bold text-[#1b362d]/80 uppercase">
                              <tr>
                                <th className="px-3 py-2">Especie</th>
                                <th className="px-3 py-2 text-right">Individuales</th>
                                <th className="px-3 py-2 text-right">En Paquetes</th>
                                <th className="px-3 py-2 text-right">Total Validado</th>
                                <th className="px-3 py-2 text-right">Disponibles</th>
                                <th className="px-3 py-2 text-right">Escaneos</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#e2dac8]/60">
                              {[...metrics.speciesStats]
                                .filter((sp) => {
                                  const q = speciesMovementSearch.trim().toLowerCase();
                                  if (!q) return true;
                                  return (
                                    sp.commonName.toLowerCase().includes(q) ||
                                    sp.id.toLowerCase().includes(q) ||
                                    sp.series.toLowerCase().includes(q)
                                  );
                                })
                                .sort((a, b) =>
                                  speciesTopOrder === 'most'
                                    ? b.validatedPieces - a.validatedPieces ||
                                      b.scans - a.scans ||
                                      Number(a.plateNumber) - Number(b.plateNumber)
                                    : a.validatedPieces - b.validatedPieces ||
                                      a.scans - b.scans ||
                                      Number(a.plateNumber) - Number(b.plateNumber)
                                )
                                .map((sp) => (
                                  <tr key={sp.id} className="hover:bg-[#f7f4eb]/40">
                                    <td className="px-3 py-2 font-semibold text-[#1b362d]">
                                      <span className="font-mono text-[10px] text-[#8c5a3c]">{sp.id}</span>{' '}
                                      {sp.commonName}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums text-[#1b362d]/80">
                                      {sp.singleValidated ?? 0}/{sp.singleTotal ?? 0}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums text-[#1b362d]/80">
                                      {sp.packValidated ?? 0}/{sp.packTotal ?? 0}
                                    </td>
                                    <td className="px-3 py-2 text-right font-bold tabular-nums text-[#1b362d]">
                                      {sp.validatedPieces}/{sp.totalPieces}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums text-[#155724]">
                                      {sp.availablePieces}
                                    </td>
                                    <td className="px-3 py-2 text-right tabular-nums text-[#23495d]">
                                      {sp.scans}
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Workshop Restock Alerts */}
                  <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#1b362d]">
                      <AlertTriangle className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                      <span>Alerta de Reposición de Taller ({metrics.stockAlerts.length} sin stock)</span>
                    </h4>
                    {metrics.stockAlerts.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {metrics.stockAlerts.map((sp) => (
                          <span
                            key={sp.id}
                            className="rounded-lg border border-[#9f2d2d]/30 bg-[#f9ecec] px-2.5 py-1 text-[11px] font-semibold text-[#9f2d2d]"
                          >
                            {sp.id} · {sp.commonName}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-[#1b362d]/75">
                        Todas las especies cuentan con stock disponible en taller.
                      </p>
                    )}
                  </div>

                  {/* Bioacoustic Expedition Rules, Key Birds & Medals Config */}
                  <div className="rounded-2xl border border-[#c8a642]/70 bg-[#fffdf9] p-4 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="flex items-center gap-1.5 font-serif-editorial text-lg font-bold text-[#1b362d]">
                          <Compass className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
                          <span>Reglas de Expedición, Aves Llave y Medallas</span>
                        </h4>
                        <p className="text-[11px] text-[#1b362d]/70">
                          Configura el plazo máximo de expedición, qué especies integran la bolsa de Aves Llave (abren bloques de 8 láminas) y las 3 medallas de cierre de Ciencia Ciudadana.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveExpeditionRules()}
                        disabled={savingExpeditionRules}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
                      >
                        {savingExpeditionRules ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c8a642]" aria-hidden="true" />
                        ) : (
                          <Save className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                        )}
                        <span>{savingExpeditionRules ? 'Guardando...' : 'Guardar Reglas'}</span>
                      </button>
                    </div>

                    {expeditionRulesBanner && (
                      <div
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                          expeditionRulesBanner.ok
                            ? 'border-[#155724]/30 bg-[#dcfce7]/60 text-[#155724]'
                            : 'border-[#9f2d2d]/30 bg-[#f9ecec] text-[#9f2d2d]'
                        }`}
                      >
                        {expeditionRulesBanner.text}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                      {/* Max Days + Medals */}
                      <div className="space-y-3 lg:col-span-6">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-3">
                          <label
                            htmlFor="expedition-max-days"
                            className="flex items-center gap-1.5 text-xs font-bold text-[#1b362d]"
                          >
                            <Clock className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                            <span>Plazo máximo de expedición (días)</span>
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              id="expedition-max-days"
                              type="number"
                              min={1}
                              max={365}
                              value={expeditionRules.maxDays}
                              onChange={(e) => {
                                const val = Math.max(1, Math.min(365, Number(e.target.value) || 14));
                                setExpeditionRulesBanner(null);
                                setExpeditionRules((prev) => ({ ...prev, maxDays: val }));
                              }}
                              className="min-h-[34px] w-20 rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 text-center text-xs font-bold tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                            />
                            <span className="text-[11px] text-[#1b362d]/65">
                              Reptiles silenciosos: {expeditionRules.silentReptilePlates.join(', ')}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-[#8c5a3c]">
                            <Award className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>3 Medallas por Tiempo de Exploración</span>
                          </p>
                          {expeditionRules.medals.map((medal, idx) => (
                            <div
                              key={medal.id || idx}
                              className="grid grid-cols-1 gap-2 rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 p-2.5 sm:grid-cols-12"
                            >
                              <div className="sm:col-span-5">
                                <label className="block text-[10px] font-semibold text-[#1b362d]/65">
                                  Nombre Medalla {idx + 1}
                                </label>
                                <input
                                  type="text"
                                  value={medal.name}
                                  onChange={(e) =>
                                    handleUpdateMedalRule(idx, { name: e.target.value })
                                  }
                                  className="mt-0.5 min-h-[32px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 text-xs font-semibold text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <div className="sm:col-span-4">
                                <label className="block text-[10px] font-semibold text-[#1b362d]/65">
                                  Subtítulo
                                </label>
                                <input
                                  type="text"
                                  value={medal.subtitle}
                                  onChange={(e) =>
                                    handleUpdateMedalRule(idx, { subtitle: e.target.value })
                                  }
                                  className="mt-0.5 min-h-[32px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2.5 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label className="block text-[10px] font-semibold text-[#1b362d]/65">
                                  Límite (días)
                                </label>
                                <input
                                  type="number"
                                  min={1}
                                  max={365}
                                  value={medal.maxDays}
                                  onChange={(e) =>
                                    handleUpdateMedalRule(idx, {
                                      maxDays: Math.max(1, Math.min(365, Number(e.target.value) || 1)),
                                    })
                                  }
                                  className="mt-0.5 min-h-[32px] w-full rounded-lg border border-[#e2dac8] bg-[#fffdf9] px-2 text-center text-xs font-bold tabular-nums text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Candidate Key Birds Grid */}
                      <div className="space-y-2 lg:col-span-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[11px] font-bold tracking-wider uppercase text-[#1b362d]">
                            Aves Llave Candidatas ({expeditionRules.candidateKeyPlates.length} seleccionadas)
                          </p>
                          <span className="text-[10px] text-[#8c5a3c]">
                            Mínimo recomendado: 4 especies (1 por bloque de 8)
                          </span>
                        </div>
                        <div className="grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/35 p-2.5 sm:grid-cols-2">
                          {[...catalog]
                            .sort((a, b) => Number(a.plateNumber) - Number(b.plateNumber))
                            .map((sp) => {
                              const plate = sp.plateNumber.padStart(2, '0');
                              const isSilent = expeditionRules.silentReptilePlates.includes(plate);
                              const isSelected = expeditionRules.candidateKeyPlates.includes(plate);
                              return (
                                <label
                                  key={sp.id}
                                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition-colors ${
                                    isSilent
                                      ? 'cursor-not-allowed border-[#e2dac8]/60 bg-[#e2dac8]/25 text-[#1b362d]/45'
                                      : isSelected
                                        ? 'cursor-pointer border-[#c8a642] bg-[#f8efd4]/70 font-semibold text-[#1b362d]'
                                        : 'cursor-pointer border-[#e2dac8] bg-[#fffdf9] text-[#1b362d]/80 hover:border-[#c8a642]/60'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={isSilent}
                                    checked={!isSilent && isSelected}
                                    onChange={() => handleToggleCandidateKeyPlate(plate)}
                                    className="h-3.5 w-3.5 accent-[#1b362d]"
                                  />
                                  <span className="font-mono text-[10px] text-[#8c5a3c]">{plate}</span>
                                  <span className="truncate">{sp.commonName}</span>
                                  {isSilent && (
                                    <span className="ml-auto shrink-0 text-[9px] font-bold uppercase text-[#8c5a3c]">
                                      Silenciosa
                                    </span>
                                  )}
                                </label>
                              );
                            })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Collector Directory & Citizen Science Results */}
                  <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#1b362d]">
                          <Users className="h-4 w-4 text-[#8c5a3c]" aria-hidden="true" />
                          <span>
                            Directorio de Coleccionistas Activos y Ciencia Ciudadana ({filteredCollectors.length}/
                            {metrics.collectors.length})
                          </span>
                        </h4>
                        {metrics.expeditionStats && (
                          <p className="mt-1 text-[11px] tabular-nums text-[#1b362d]/70">
                            Expediciones bioacústicas: <strong>{metrics.expeditionStats.totalExpeditions}</strong> ·{' '}
                            Cierres completados (32/34): <strong>{metrics.expeditionStats.completedExpeditions}</strong> ·{' '}
                            Reptiles desbloqueados (34/34): <strong>{metrics.expeditionStats.reptilesUnlockedCount}</strong> ·{' '}
                            Tiempo prom.: <strong>{metrics.expeditionStats.avgElapsedDays} días</strong>
                          </p>
                        )}
                      </div>
                      <div className="relative w-full max-w-xs">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#1b362d]/45"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={collectorSearch}
                          onChange={(e) => setCollectorSearch(e.target.value)}
                          placeholder="Buscar nombre, ANIDA-XXXX, comuna, medalla..."
                          className="min-h-[34px] w-full rounded-lg border border-[#e2dac8] bg-[#f7f4eb]/45 py-1 pr-3 pl-8 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                        />
                      </div>
                    </div>

                    {filteredCollectors.length > 0 ? (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#e2dac8] text-[11px] text-[#1b362d]/60">
                            <tr>
                              <th className="py-2 pr-3">Código</th>
                              <th className="py-2 pr-3">Nombre</th>
                              <th className="py-2 pr-3">Correo / WhatsApp</th>
                              <th className="py-2 pr-3">Comuna / Perfil</th>
                              <th className="py-2 pr-3">Medalla y Días</th>
                              <th className="py-2 pr-3">Reptiles (13-14)</th>
                              <th className="py-2 pr-3">Testimonio</th>
                              <th className="py-2 pr-3">Piezas / Bio</th>
                              <th className="py-2 pr-3">Especies</th>
                              <th className="py-2 text-right">Acciones</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e2dac8]/60">
                            {filteredCollectors.map((c) => {
                              const isExpandedList = expandedSpeciesCollectorCode === c.albumCode;
                              const isFullPass = c.speciesNames.length >= 10;
                              const cleanPhone = (c.whatsapp || '').replace(/[^0-9]/g, '');
                              const bioCount = c.bioPlates?.length ?? 0;
                              return (
                                <tr key={c.albumCode} className="align-top">
                                  <td className="py-2.5 pr-3 font-mono font-bold text-[#8c5a3c] whitespace-nowrap">
                                    {c.albumCode}
                                  </td>
                                  <td className="py-2.5 pr-3 font-semibold text-[#1b362d]">
                                    {c.name}
                                  </td>
                                  <td className="py-2.5 pr-3 text-[#1b362d]/75">
                                    <div className="text-[11px]">{c.email || '—'}</div>
                                    <div className="mt-1 font-mono text-[11px] font-medium text-[#23495d] whitespace-nowrap">
                                      {cleanPhone ? (
                                        <a
                                          href={`https://wa.me/${cleanPhone}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          title={`Enviar WhatsApp a ${c.name}`}
                                          className="inline-flex items-center gap-1 rounded-md border border-[#155724]/25 bg-[#dcfce7]/55 px-2 py-0.5 text-[11px] font-semibold text-[#155724] hover:bg-[#dcfce7]"
                                        >
                                          <MessageCircle className="h-3 w-3" aria-hidden="true" />
                                          <span>{c.whatsapp}</span>
                                        </a>
                                      ) : (
                                        '—'
                                      )}
                                    </div>
                                  </td>
                                  <td className="py-2.5 pr-3 text-[11px] text-[#1b362d]/80">
                                    <div className="font-semibold text-[#1b362d]">
                                      {c.originCity || '—'}
                                    </div>
                                    {(c.ageRange || c.groupMode) && (
                                      <div className="mt-0.5 text-[10px] text-[#1b362d]/65">
                                        {[c.ageRange, c.groupMode].filter(Boolean).join(' · ')}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 pr-3 text-[11px] text-[#1b362d]">
                                    {c.medalAwarded ? (
                                      <div>
                                        <span className="inline-flex items-center gap-1 rounded-md border border-[#c8a642]/60 bg-[#f8efd4] px-2 py-0.5 text-[10px] font-bold text-[#7a5812]">
                                          <Award className="h-3 w-3" aria-hidden="true" />
                                          <span>{c.medalAwarded}</span>
                                        </span>
                                        {typeof c.elapsedDays === 'number' && (
                                          <div className="mt-0.5 text-[10px] tabular-nums text-[#1b362d]/65">
                                            {c.elapsedDays} {c.elapsedDays === 1 ? 'día' : 'días'}
                                          </div>
                                        )}
                                      </div>
                                    ) : typeof c.elapsedDays === 'number' ? (
                                      <span className="tabular-nums text-[#1b362d]/70">
                                        {c.elapsedDays} d
                                      </span>
                                    ) : (
                                      <span className="text-[#1b362d]/45">—</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 pr-3 whitespace-nowrap">
                                    {c.reptilesUnlocked ? (
                                      <span className="inline-flex items-center rounded-md border border-[#155724]/30 bg-[#dcfce7]/60 px-2 py-0.5 text-[10px] font-bold text-[#155724]">
                                        Desbloqueados (34/34)
                                      </span>
                                    ) : bioCount > 0 ? (
                                      <span className="inline-flex items-center rounded-md border border-[#e2dac8] bg-[#f7f4eb] px-2 py-0.5 text-[10px] font-semibold text-[#1b362d]/70">
                                        En ruta ({bioCount}/32)
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-[#1b362d]/45">—</span>
                                    )}
                                  </td>
                                  <td className="max-w-[220px] py-2.5 pr-3 text-[11px] text-[#1b362d]/80">
                                    {c.testimony ? (
                                      <p className="line-clamp-3 italic leading-relaxed" title={c.testimony}>
                                        “{c.testimony}”
                                      </p>
                                    ) : (
                                      <span className="text-[#1b362d]/45">—</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 pr-3 text-[#1b362d]">
                                    <div className="font-bold tabular-nums whitespace-nowrap">
                                      {c.piecesValidated} val.
                                      {bioCount > 0 && (
                                        <span className="ml-1 font-semibold text-[10px] text-[#23495d]">
                                          · {bioCount} bio
                                        </span>
                                      )}
                                    </div>
                                    {(() => {
                                      const linkedCodes = pieces
                                        .filter((p) => p.albumCode === c.albumCode)
                                        .map((p) => p.code);
                                      return linkedCodes.length > 0 ? (
                                        <div className="mt-0.5 font-mono text-[10px] text-[#1b362d]/65">
                                          {linkedCodes.join(', ')}
                                        </div>
                                      ) : null;
                                    })()}
                                  </td>
                                  <td className="py-2.5 pr-3 text-[#1b362d]/75">
                                    {isFullPass ? (
                                      <div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="inline-flex items-center rounded-md border border-[#c8a642]/60 bg-[#fffbeb] px-2 py-0.5 text-[11px] font-semibold text-[#7a5812]">
                                            Pase Completo ({c.speciesNames.length} especies)
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedSpeciesCollectorCode(
                                                isExpandedList ? null : c.albumCode
                                              )
                                            }
                                            className="text-[10px] font-semibold text-[#23495d] underline"
                                          >
                                            {isExpandedList ? 'Ocultar' : 'Ver'}
                                          </button>
                                        </div>
                                        {isExpandedList && (
                                          <p className="mt-1.5 text-[11px] leading-relaxed text-[#1b362d]/70">
                                            {c.speciesNames.join(', ')}
                                          </p>
                                        )}
                                      </div>
                                    ) : (
                                      <span>{c.speciesNames.join(', ') || '—'}</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditingCollector({
                                          albumCode: c.albumCode,
                                          name: c.name,
                                          email: c.email || '',
                                          whatsapp: c.whatsapp || '',
                                        })
                                      }
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-2.5 py-1 text-[11px] font-semibold text-[#1b362d] hover:border-[#c8a642]"
                                    >
                                      <Pencil className="h-3 w-3 text-[#8c5a3c]" aria-hidden="true" />
                                      <span>Editar</span>
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="mt-2.5 text-xs text-[#1b362d]/65">
                        {metrics.collectors.length === 0
                          ? 'Los coleccionistas aparecerán aquí cuando validen una pieza o registren un hallazgo bioacústico.'
                          : 'Ningún coleccionista coincide con el filtro ingresado.'}
                      </p>
                    )}
                  </div>

                  {/* Promotional / Lot Return Monitor */}
                  <div className="rounded-xl border border-[#c8a642]/80 bg-[#f8efd4]/35 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#7a5812]">
                          <Gift className="h-4 w-4" aria-hidden="true" />
                          <span>
                            Monitor de Piezas No Comerciales y Retorno Comercial (
                            {metrics.promoMonitor.totalEmitted} emitidas)
                          </span>
                        </h4>
                        <p className="mt-1 text-[11px] tabular-nums text-[#1b362d]/75">
                          Activación:{' '}
                          <strong>
                            {metrics.promoMonitor.activatedCount}/{metrics.promoMonitor.totalEmitted}{' '}
                            ({metrics.promoMonitor.activationPct}%)
                          </strong>{' '}
                          · Familias con Retorno:{' '}
                          <strong className="text-[#1b362d]">
                            {metrics.promoMonitor.familiesWithReturn}
                          </strong>{' '}
                          · Piezas Comerciales Posteriores:{' '}
                          <strong className="text-[#23495d]">
                            +{metrics.promoMonitor.subsequentSold}
                          </strong>
                        </p>
                      </div>

                      <select
                        value={monitorCategoryFilter}
                        onChange={(e) =>
                          setMonitorCategoryFilter(e.target.value as 'all' | LotCategory)
                        }
                        aria-label="Filtrar monitor por categoría de lote"
                        className="min-h-[34px] rounded-lg border border-[#c8a642]/60 bg-[#fffdf9] px-2.5 text-[11px] font-semibold text-[#1b362d]"
                      >
                        <option value="all">Todos los lotes no comerciales</option>
                        <option value="promocional">Solo Promocionales</option>
                        <option value="familiar">Solo Familiares</option>
                        <option value="asociado">Solo Asociados</option>
                        <option value="operador">Solo Operadores Turísticos</option>
                      </select>
                    </div>

                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#e2dac8] text-[11px] text-[#7a5812]">
                          <tr>
                            <th className="py-2 pr-3">Token</th>
                            <th className="py-2 pr-3">Categoría</th>
                            <th className="py-2 pr-3">Detalle / Especie</th>
                            <th className="py-2 pr-3">Estado</th>
                            <th className="py-2 pr-3">Escaneos</th>
                            <th className="py-2 pr-3">Explorador / Álbum</th>
                            <th className="py-2">Retorno</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e2dac8]/60">
                          {metrics.promoMonitor.rows
                            .filter(
                              (r) =>
                                monitorCategoryFilter === 'all' ||
                                r.lotCategory === monitorCategoryFilter
                            )
                            .map((r) => (
                              <tr key={r.code}>
                                <td className="py-2 pr-3 font-mono font-bold text-[#8c5a3c]">
                                  {r.code}
                                </td>
                                <td className="py-2 pr-3">
                                  <span
                                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${
                                      LOT_CATEGORY_META[r.lotCategory].badgeClass
                                    }`}
                                  >
                                    {LOT_CATEGORY_META[r.lotCategory].label}
                                  </span>
                                </td>
                                <td className="py-2 pr-3 text-[#1b362d]">{r.label}</td>
                                <td className="py-2 pr-3 font-semibold text-[#1b362d]">
                                  {r.status}
                                </td>
                                <td className="py-2 pr-3 font-mono tabular-nums text-[#23495d]">
                                  {r.scans}
                                </td>
                                <td className="py-2 pr-3 text-[#1b362d]/70">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span>
                                      {r.collectorName
                                        ? `${r.collectorName} (${r.albumCode ?? ''})`
                                        : r.albumCode
                                          ? `Álbum ${r.albumCode}`
                                          : 'Sin registrar'}
                                    </span>
                                    {r.status === 'Validado' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setAssigningPiece({
                                            code: r.code,
                                            albumCode: r.albumCode || '',
                                            name: r.collectorName || '',
                                            email: r.collectorEmail || '',
                                            whatsapp: r.collectorWhatsapp || '',
                                          })
                                        }
                                        className="rounded border border-[#c8a642]/70 bg-[#fffdf9] px-1.5 py-0.5 text-[10px] font-semibold text-[#8c5a3c] hover:bg-[#f8efd4]"
                                      >
                                        {r.collectorName ? 'Editar' : 'Asignar'}
                                      </button>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2 tabular-nums text-[#1b362d]/70">
                                  {r.commercialReturnCount > 0
                                    ? `+${r.commercialReturnCount} compras`
                                    : 'Sin compras aún'}
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Georeferenced Sightings Summary with albumCode */}
                  <div className="rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#1b362d]">
                        <MapPin className="h-4 w-4 text-[#23495d]" aria-hidden="true" />
                        <span>
                          Resumen de Avistamientos Georreferenciados ({metrics.sightings.totalSynced})
                        </span>
                      </h4>
                      {Object.keys(metrics.sightings.byLocality ?? {}).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {Object.entries(metrics.sightings.byLocality).map(([loc, count]) => (
                            <span
                              key={loc}
                              className="rounded-md border border-[#e2dac8] bg-[#f7f4eb] px-2 py-0.5 text-[10px] font-semibold text-[#1b362d]"
                            >
                              {loc}: {count}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {metrics.sightings.sightings.length > 0 ? (
                      <div className="mt-3 max-h-72 overflow-auto rounded-lg border border-[#e2dac8]/70">
                        <table className="w-full text-left text-xs">
                          <thead className="sticky top-0 bg-[#f7f4eb] text-[10px] font-bold uppercase text-[#1b362d]/80">
                            <tr>
                              <th className="px-3 py-2">Álbum</th>
                              <th className="px-3 py-2">Especie</th>
                              <th className="px-3 py-2">Localidad</th>
                              <th className="px-3 py-2">Coordenadas</th>
                              <th className="px-3 py-2">Explorador</th>
                              <th className="px-3 py-2 text-right">Fecha</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#e2dac8]/60">
                            {metrics.sightings.sightings.slice(0, 60).map((s) => (
                              <tr key={s.id} className="hover:bg-[#f7f4eb]/40">
                                <td className="px-3 py-2 font-mono text-[11px] font-bold text-[#8c5a3c] whitespace-nowrap">
                                  {s.albumCode || 'Sin álbum'}
                                </td>
                                <td className="px-3 py-2 font-semibold text-[#1b362d]">
                                  <span className="font-mono text-[10px] text-[#8c5a3c]">
                                    {s.plateNumber}
                                  </span>{' '}
                                  · {s.commonName}
                                </td>
                                <td className="px-3 py-2 text-[#1b362d]/80">{s.locality || '—'}</td>
                                <td className="px-3 py-2 font-mono text-[10px] tabular-nums text-[#23495d] whitespace-nowrap">
                                  {Number(s.lat).toFixed(4)}, {Number(s.lng).toFixed(4)}
                                </td>
                                <td className="px-3 py-2 text-[11px] text-[#1b362d]/75">
                                  {s.explorerLabel || '—'}
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-[10px] tabular-nums text-[#1b362d]/65 whitespace-nowrap">
                                  {s.observedAt ? s.observedAt.slice(0, 10) : '—'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-[#1b362d]/65">
                        Aún no hay avistamientos georreferenciados sincronizados en D1.
                      </p>
                    )}
                  </div>

                  {/* Cloud Sync Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-4">
                    <div>
                      <p className="text-xs font-bold text-[#1b362d]">
                        Sincronización de Registros de Territorio y Catálogo
                      </p>
                      <p className="text-[11px] tabular-nums text-[#1b362d]/65">
                        Avistamientos pendientes en dispositivo: {userSightings.length} · Total
                        sincronizados: {metrics.sightings.totalSynced}
                      </p>
                      {syncBanner && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#1b362d]">
                          <Check className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                          <span>{syncBanner}</span>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDownloadProjectZip()}
                        disabled={downloadingProjectZip}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-[#c8a642] bg-[#f7f4eb] px-4 py-2 text-xs font-semibold text-[#1b362d] hover:bg-[#efe6cf] disabled:opacity-60"
                      >
                        {downloadingProjectZip ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#8c5a3c]" aria-hidden="true" />
                        ) : (
                          <Download className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                        )}
                        <span>{downloadingProjectZip ? 'Empaquetando...' : 'Descargar ZIP GitHub'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSyncWithApi()}
                        disabled={syncing}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1b362d] px-4 py-2 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 text-[#c8a642] ${syncing ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{syncing ? 'Sincronizando...' : 'Sincronizar /api'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ================= TAB 5: CONTACTO Y MAPA DEL TALLER ================= */}
              {activeTab === 'contacto' && (
                <AdminContactMapTab
                  initialContact={workshopContact}
                  adminKey={adminKey}
                  onSaved={(contact) => {
                    setWorkshopContact(contact);
                    onContactUpdated?.(contact);
                  }}
                  onAuthExpired={clearAdminSession}
                />
              )}

              {/* ================= TAB 6: LECTOR / ESCRITOR NTAG215 ================= */}
              {activeTab === 'nfc' && (
                <AdminNfcStudio
                  adminKey={adminKey}
                  pieces={pieces}
                  catalog={catalog}
                  lots={lots}
                  nfcSecurity={nfcSecurity}
                  onNfcSecuritySaved={(cfg) => setNfcSecurity(cfg)}
                  onPieceUpdated={(updated) =>
                    setPieces((prev) =>
                      prev.map((p) => (p.code === updated.code ? updated : p))
                    )
                  }
                  onAuthExpired={clearAdminSession}
                />
              )}

              {/* ================= TAB 7: SESIONES SONORAS OFICIALES (R2 + D1) ================= */}
              {activeTab === 'sesiones' && (
                <AdminOfficialSoundSessionsTab
                  adminKey={adminKey}
                  catalog={catalog}
                  sessions={soundSessions}
                  onSessionsChanged={(next) => setSoundSessions(next)}
                  onAuthExpired={clearAdminSession}
                />
              )}

              {/* ================= TAB 8: ENTRENAR ASISTENTE IA ================= */}
              {activeTab === 'asistente' && (
                <AdminAsistenteTab
                  adminKey={adminKey}
                  onAuthExpired={clearAdminSession}
                />
              )}

              {/* ================= TAB 9: TALLERES Y HUINCHA SUPERIOR ================= */}
              {activeTab === 'talleres' && (
                <AdminTalleresTab
                  adminKey={adminKey}
                  onAuthExpired={clearAdminSession}
                  onUpdated={onTalleresUpdated}
                />
              )}
            </>
          )}
        </div>
      </div>

      {/* INLINE PER-PIECE QR + PIN PREVIEW DIALOG */}
      {activeQrModalPiece && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#14251f]/70 p-4 backdrop-blur-xs print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`Código QR de ${activeQrModalPiece.piece.code}`}
          onClick={() => setActiveQrModalPiece(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#c8a642] bg-[#fffdf9] p-5 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="text-left">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8c5a3c]">
                  {LOT_CATEGORY_META[activeQrModalPiece.piece.lotCategory]?.label ??
                    activeQrModalPiece.piece.lotCategory}
                </p>
                <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                  {activeQrModalPiece.speciesTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveQrModalPiece(null)}
                aria-label="Cerrar vista QR"
                className="rounded-lg p-1 text-[#1b362d]/60 hover:bg-[#f7f4eb] hover:text-[#1b362d]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mx-auto my-4 h-52 w-52 overflow-hidden rounded-xl border border-[#e2dac8] bg-[#fffdf9] p-2">
              <img
                src={activeQrModalPiece.qrDataUrl}
                alt={`Código QR para ${activeQrModalPiece.piece.code}`}
                className="h-full w-full object-contain"
              />
            </div>

            <p className="font-mono text-sm font-bold text-[#1b362d]">
              {activeQrModalPiece.piece.code}
            </p>
            <p className="mx-auto mt-1 inline-block rounded-lg border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1 font-mono text-xs font-bold text-[#23495d]">
              PIN: {activeQrModalPiece.piece.pin}
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void downloadCompositeQrPng(
                    activeQrModalPiece.piece,
                    activeQrModalPiece.speciesTitle,
                    activeQrModalPiece.qrDataUrl
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#1b362d] px-3.5 py-1.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
              >
                <Download className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                <span>Descargar PNG</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleCopyPieceUrl(
                    activeQrModalPiece.piece,
                    `modal::${activeQrModalPiece.piece.code}`
                  )
                }
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#e2dac8] bg-[#f7f4eb] px-3 py-1.5 text-xs font-semibold text-[#1b362d] hover:border-[#c8a642]"
              >
                <Copy className="h-3.5 w-3.5 text-[#8c5a3c]" aria-hidden="true" />
                <span>
                  {copiedPieceUrl === `modal::${activeQrModalPiece.piece.code}`
                    ? 'Copiada'
                    : 'Copiar URL'}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleProgramNfcPiece(
                    activeQrModalPiece.piece,
                    `modal::${activeQrModalPiece.piece.code}`
                  )
                }
                disabled={nfcBusyCode === `modal::${activeQrModalPiece.piece.code}`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#23495d]/35 bg-[#e5eff4] px-3 py-1.5 text-xs font-semibold text-[#23495d]"
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>NFC</span>
              </button>
              <button
                type="button"
                onClick={() => void handlePieceAction(activeQrModalPiece.piece.code, 'delete')}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#9f2d2d]/30 bg-[#f9ecec] px-3 py-1.5 text-xs font-semibold text-[#9f2d2d] hover:bg-[#9f2d2d] hover:text-[#fffdf9]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Borrar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeManualDoc && (
        <div
          className="fixed inset-0 z-[60] flex flex-col bg-[#1b362d]/70 p-2 backdrop-blur-xs sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Visor de documentación ANIDA"
        >
          <div className="mx-auto flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#c8a642]/50 bg-[#f7f4eb] shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2dac8] bg-[#1b362d] px-4 py-2.5 text-[#fffdf9]">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#c8a642]" aria-hidden="true" />
                <span className="font-serif-editorial text-lg font-semibold">
                  {activeManualDoc === 'frontend'
                    ? 'Manual del Sitio Front End · ANIDA 2.0'
                    : 'Manual del Sitio Back End · ANIDA 2.0'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCopiedManual(false);
                    setManualRefreshNonce(Date.now());
                    setActiveManualDoc((prev) => (prev === 'frontend' ? 'backend' : 'frontend'));
                  }}
                  className="inline-flex min-h-[36px] items-center rounded-lg border border-[#c8a642]/40 bg-[#24473c] px-3 text-xs font-semibold text-[#e7d598] hover:bg-[#2d574a]"
                >
                  {activeManualDoc === 'frontend' ? 'Ir a Back End' : 'Ir a Front End'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const url =
                      activeManualDoc === 'frontend'
                        ? `/docs/manual-frontend-anida.html?v=${Date.now()}`
                        : `/docs/manual-backend-anida.html?v=${Date.now()}`;
                    try {
                      const res = await fetch(url, { cache: 'no-store' });
                      const html = await res.text();
                      downloadTextFile(
                        activeManualDoc === 'frontend'
                          ? 'ANIDA-Manual-FrontEnd.html'
                          : 'ANIDA-Manual-BackEnd.html',
                        html,
                        'text/html;charset=utf-8'
                      );
                    } catch {
                      // Ignore fetch error
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#c8a642] px-3 text-xs font-semibold text-[#1b362d] hover:bg-[#d6b656]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Descargar HTML</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const url =
                      activeManualDoc === 'frontend'
                        ? `/docs/manual-frontend-anida.html?v=${Date.now()}`
                        : `/docs/manual-backend-anida.html?v=${Date.now()}`;
                    try {
                      const res = await fetch(url, { cache: 'no-store' });
                      const html = await res.text();
                      downloadTextFile(
                        activeManualDoc === 'frontend'
                          ? 'ANIDA-Manual-FrontEnd.doc'
                          : 'ANIDA-Manual-BackEnd.doc',
                        html,
                        'application/msword;charset=utf-8'
                      );
                    } catch {
                      // Ignore fetch error
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#c8a642]/40 bg-[#24473c] px-3 text-xs font-semibold text-[#fffdf9] hover:bg-[#2d574a]"
                >
                  <Download className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  <span>Word (.doc)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    try {
                      manualIframeRef.current?.contentWindow?.focus();
                      manualIframeRef.current?.contentWindow?.print();
                    } catch {
                      window.print();
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#c8a642]/40 bg-[#24473c] px-3 text-xs font-semibold text-[#fffdf9] hover:bg-[#2d574a]"
                >
                  <Printer className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const docText =
                        manualIframeRef.current?.contentDocument?.body?.innerText || '';
                      if (docText && navigator.clipboard) {
                        await navigator.clipboard.writeText(docText);
                        setCopiedManual(true);
                        window.setTimeout(() => setCopiedManual(false), 2500);
                      }
                    } catch {
                      // Ignore clipboard errors
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#c8a642]/40 bg-[#24473c] px-3 text-xs font-semibold text-[#fffdf9] hover:bg-[#2d574a]"
                >
                  {copiedManual ? (
                    <Check className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-[#c8a642]" aria-hidden="true" />
                  )}
                  <span>{copiedManual ? 'Copiado' : 'Copiar texto'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveManualDoc(null)}
                  aria-label="Cerrar manual"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#fffdf9]/25 text-[#fffdf9] hover:bg-[#24473c]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <iframe
              ref={manualIframeRef}
              title={
                activeManualDoc === 'frontend'
                  ? 'Manual Front End ANIDA 2.0'
                  : 'Manual Back End ANIDA 2.0'
              }
              src={
                activeManualDoc === 'frontend'
                  ? `/docs/manual-frontend-anida.html?v=${manualRefreshNonce}`
                  : `/docs/manual-backend-anida.html?v=${manualRefreshNonce}`
              }
              className="h-full w-full flex-1 border-0 bg-[#f7f4eb]"
            />
          </div>
        </div>
      )}

      {/* Expanded Species Pieces Modal (for easy reading on mobile & desktop) */}
      {expandedSpeciesId && (() => {
        const sp = catalog.find((item) => item.id === expandedSpeciesId);
        if (!sp) return null;
        const spPieces = pieces.filter((p) => {
          const plateMatch = p.plates.includes(sp.plateNumber);
          if (!plateMatch) return false;
          if (pieceLotFilter !== 'all' && p.lotCategory !== pieceLotFilter) return false;
          if (pieceStatusFilter !== 'all' && p.status !== pieceStatusFilter) return false;
          return true;
        });

        return (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0d1411]/80 p-3 sm:p-6 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label={`Vista ampliada de ${sp.commonName}`}
          >
            <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#c8a642]/50 bg-[#fffdf9] shadow-2xl">
              <div className="flex items-center justify-between gap-3 border-b border-[#e2dac8] bg-[#1b362d] px-5 py-3.5 text-[#fffdf9]">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#c8a642]">
                    {sp.id} · {sp.series} · Lámina {sp.plateNumber}
                  </p>
                  <h3 className="truncate font-serif-editorial text-xl font-bold">
                    {sp.commonName} ({spPieces.length} fichas)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedSpeciesId(null)}
                  aria-label="Cerrar vista ampliada"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 text-[#fffdf9] hover:bg-[#24473c]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                {spPieces.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#1b362d]/65">
                    No hay tokens que coincidan con el filtro actual para esta especie.
                  </p>
                ) : (
                  spPieces.map((piece) => {
                    const catMeta = LOT_CATEGORY_META[piece.lotCategory];
                    const rowScopeKey = `exp::${sp.id}::${piece.code}`;
                    const isOrphanValidated = piece.status === 'Validado' && !piece.albumCode;
                    return (
                      <div
                        key={piece.code}
                        className="rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/60 p-4"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-bold text-[#1b362d]">
                                {piece.code}
                              </span>
                              <span
                                className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${catMeta.badgeClass}`}
                              >
                                {catMeta.label}
                              </span>
                              {piece.plates.length > 1 && (
                                <span className="rounded bg-[#8c5a3c]/15 px-2 py-0.5 text-[10px] font-semibold text-[#8c5a3c]">
                                  Pase {piece.plates.length} láminas
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#1b362d]/80">
                              Estado: <strong>{piece.status}</strong> · PIN:{' '}
                              <strong className="font-mono text-sm text-[#23495d]">
                                {piece.pin}
                              </strong>{' '}
                              · Escaneos: <strong>{piece.scans}</strong>
                            </p>
                            <p className="text-xs text-[#1b362d]/70">
                              {piece.albumCode
                                ? `Álbum: ${piece.albumCode}${
                                    piece.collectorName ? ` · ${piece.collectorName}` : ''
                                  }`
                                : isOrphanValidated
                                  ? 'Validado sin coleccionista registrado'
                                  : 'Disponible para entregar o validar'}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                            <button
                              type="button"
                              onClick={() => void handleOpenPieceQr(piece, sp.commonName)}
                              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#c8a642] bg-[#f8efd4] px-3.5 text-xs font-bold text-[#7a5812] hover:bg-[#f2e2b3]"
                            >
                              <QrCode className="h-4 w-4" />
                              <span>QR</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyPieceUrl(piece, rowScopeKey)}
                              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#1b362d] px-3.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c]"
                            >
                              {copiedPieceUrl === rowScopeKey ? 'Copiada' : 'URL'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleProgramNfcPiece(piece, rowScopeKey)}
                              disabled={nfcBusyCode === rowScopeKey}
                              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#23495d]/35 bg-[#e5eff4] px-3.5 text-xs font-semibold text-[#23495d] hover:bg-[#d7e7f0]"
                            >
                              <Radio className="h-4 w-4" />
                              <span>NFC</span>
                            </button>
                            {piece.status === 'Validado' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAssigningPiece({
                                    code: piece.code,
                                    albumCode: piece.albumCode || '',
                                    name: piece.collectorName || '',
                                    email: piece.collectorEmail || '',
                                    whatsapp: piece.collectorWhatsapp || '',
                                  })
                                }
                                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#c8a642] bg-[#fffdf9] px-3.5 text-xs font-semibold text-[#8c5a3c] hover:bg-[#f8efd4]"
                              >
                                <UserPlus className="h-4 w-4" />
                                <span>{isOrphanValidated ? 'Asignar' : 'Dueño'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handlePieceAction(piece.code, 'validate')}
                              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#2d574a] px-3.5 text-xs font-semibold text-[#fffdf9] hover:bg-[#1b362d]"
                            >
                              Validar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handlePieceAction(piece.code, 'release')}
                              className="inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[#c8a642] px-3.5 text-xs font-semibold text-[#1b362d] hover:bg-[#b59436]"
                            >
                              Liberar
                            </button>
                            <button
                              type="button"
                              onClick={() => void handlePieceAction(piece.code, 'delete')}
                              className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-[#9f2d2d]/30 bg-[#f9ecec] px-3.5 text-xs font-semibold text-[#9f2d2d] hover:bg-[#9f2d2d] hover:text-[#fffdf9]"
                            >
                              Borrar
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Edit Collector Modal (Rectificación de Nombre, Correo, WhatsApp) */}
      {editingCollector && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0d1411]/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Rectificar datos de coleccionista"
        >
          <form
            onSubmit={(e) => void handleSaveCollectorEdit(e)}
            className="w-full max-w-md rounded-2xl border border-[#e2dac8] bg-[#fffdf9] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#8c5a3c]">
                  Álbum {editingCollector.albumCode}
                </p>
                <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                  Rectificar datos del coleccionista
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCollector(null)}
                className="rounded-lg p-1 text-[#1b362d]/60 hover:bg-[#f7f4eb]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1b362d]">
                  Nombre completo
                </label>
                <input
                  type="text"
                  value={editingCollector.name}
                  onChange={(e) =>
                    setEditingCollector((prev) =>
                      prev ? { ...prev, name: e.target.value } : null
                    )
                  }
                  required
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1b362d]">
                  WhatsApp (+569...)
                </label>
                <input
                  type="tel"
                  value={editingCollector.whatsapp}
                  onChange={(e) =>
                    setEditingCollector((prev) =>
                      prev ? { ...prev, whatsapp: e.target.value } : null
                    )
                  }
                  placeholder="+569..."
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1b362d]">
                  Correo electrónico
                </label>
                <input
                  type="email"
                  value={editingCollector.email}
                  onChange={(e) =>
                    setEditingCollector((prev) =>
                      prev ? { ...prev, email: e.target.value } : null
                    )
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCollector(null)}
                className="min-h-[42px] rounded-xl border border-[#e2dac8] px-4 text-xs font-semibold text-[#1b362d]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={collectorSaveBusy}
                className="min-h-[42px] rounded-xl bg-[#1b362d] px-4 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
              >
                {collectorSaveBusy ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Assign Collector Modal (for orphaned validated pieces like VALE-FULLZ49) */}
      {assigningPiece && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#0d1411]/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Asignar coleccionista a ficha validada"
        >
          <form
            onSubmit={(e) => void handleAssignPieceCollector(e)}
            className="w-full max-w-md rounded-2xl border border-[#c8a642] bg-[#fffdf9] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase text-[#8c5a3c]">
                  Token {assigningPiece.code}
                </p>
                <h3 className="font-serif-editorial text-xl font-bold text-[#1b362d]">
                  Asignar o actualizar coleccionista
                </h3>
                <p className="mt-0.5 text-[11px] text-[#1b362d]/70">
                  Vincula esta ficha validada a un álbum ANIDA-XXXX para que aparezca en el
                  directorio activo sin afectar datos previos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssigningPiece(null)}
                className="rounded-lg p-1 text-[#1b362d]/60 hover:bg-[#f7f4eb]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#1b362d]">
                  Nombre completo del coleccionista *
                </label>
                <input
                  type="text"
                  value={assigningPiece.name}
                  onChange={(e) =>
                    setAssigningPiece((prev) =>
                      prev ? { ...prev, name: e.target.value } : null
                    )
                  }
                  placeholder="Ej. Valeska Arriaza"
                  required
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1b362d]">
                  Código de Álbum ANIDA (deja vacío para generar uno nuevo)
                </label>
                <input
                  type="text"
                  value={assigningPiece.albumCode}
                  onChange={(e) =>
                    setAssigningPiece((prev) =>
                      prev ? { ...prev, albumCode: e.target.value.toUpperCase() } : null
                    )
                  }
                  placeholder="Ej. ANIDA-VALE (opcional)"
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 font-mono text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#1b362d]">
                    WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={assigningPiece.whatsapp}
                    onChange={(e) =>
                      setAssigningPiece((prev) =>
                        prev ? { ...prev, whatsapp: e.target.value } : null
                      )
                    }
                    placeholder="+569..."
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1b362d]">
                    Correo
                  </label>
                  <input
                    type="email"
                    value={assigningPiece.email}
                    onChange={(e) =>
                      setAssigningPiece((prev) =>
                        prev ? { ...prev, email: e.target.value } : null
                      )
                    }
                    placeholder="correo@..."
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-[#e2dac8] bg-[#f7f4eb]/40 px-3 text-xs text-[#1b362d] focus:border-[#c8a642] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssigningPiece(null)}
                className="min-h-[42px] rounded-xl border border-[#e2dac8] px-4 text-xs font-semibold text-[#1b362d]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={collectorSaveBusy}
                className="min-h-[42px] rounded-xl bg-[#1b362d] px-4 text-xs font-semibold text-[#fffdf9] hover:bg-[#24473c] disabled:opacity-60"
              >
                {collectorSaveBusy ? 'Asignando...' : 'Asignar Coleccionista'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
