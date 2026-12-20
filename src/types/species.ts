export type IucnCode = 'LC' | 'NT' | 'VU';

export type TaxonomicSeries = 'Aves' | 'Mamíferos' | 'Reptiles' | 'Anfibios';

export type EngravingVariant =
  | 'raptor'
  | 'songbird'
  | 'waterbird'
  | 'owl'
  | 'seabird'
  | 'mammal'
  | 'fox'
  | 'reptile'
  | 'amphibian';

export interface SpeciesChromatic {
  primary: string;
  border: string;
  softBg: string;
  label: string;
}

export interface SpeciesTaxonomy {
  order: string;
  family: string;
  genus: string;
  species: string;
}

export interface SpeciesAcoustic {
  description: string;
  durationSec: number;
  callType: string;
  freqRangeHz: string;
  audioUrl?: string;
  synthPreset:
    | 'aguila'
    | 'chincol'
    | 'chucao'
    | 'cisne'
    | 'loica'
    | 'gaviota'
    | 'queltehue'
    | 'tiuque'
    | 'piden'
    | 'sietecolores'
    | 'pilpilen'
    | 'tagua';
}

export interface SvgAvoidZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SvgLayoutConfig {
  tt: number;
  tx?: number;
  bt: number;
  bx?: number;
  bw: number;
  sc: number;
  ft?: number;
  fx?: number;
  ht?: number;
  headerText?: string;
  headerAlign?: 'left' | 'center' | 'right';
  headerX?: number;
  hideHeader?: boolean;
  textAlign?: 'left' | 'center' | 'right';
  lineSpacing?: number;
  hideText?: boolean;
  avoidZones?: SvgAvoidZone[];
}

export interface SpeciesCardData {
  id: string;
  plateNumber: string;
  commonName: string;
  scientificName: string;
  localities: string[];
  biome: string;
  series: TaxonomicSeries;
  chromatic: SpeciesChromatic;
  imageUrl?: string;
  svgUrl?: string;
  svgLayout?: SvgLayoutConfig;
  frontDescription?: string;
  imageCropEdge?: boolean;
  engravingVariant?: EngravingVariant;
  taxonomy: SpeciesTaxonomy;
  iucn: {
    code: IucnCode;
    label: string;
  };
  habitat: string;
  diet: string;
  behavior?: string;
  keyTrait?: string;
  acoustic: SpeciesAcoustic;
  fieldNote: string;
  unlockedByDefault?: boolean;
}

export interface AlbumApiResponse {
  items: SpeciesCardData[];
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
}

export interface UnlockApiResponse {
  ok: boolean;
  message: string;
  code: string;
  albumCode?: string;
  unlockedPlateNumbers: string[];
  unlockedSpecies: SpeciesCardData[];
}

export type LotCategory =
  | 'comercial'
  | 'promocional'
  | 'familiar'
  | 'asociado'
  | 'operador';

export type PieceStatus = 'Disponible' | 'Pendiente' | 'Validado';

export interface LotDefinition {
  id: string;
  prefix: string;
  name: string;
  category: LotCategory;
  isCustom?: boolean;
}

export interface AdminPieceRecord {
  code: string;
  pin: string;
  label: string;
  plates: string[];
  status: PieceStatus;
  lotPrefix: string;
  lotCategory: LotCategory;
  lotName: string;
  uses: number;
  scans: number;
  albumCode?: string;
  collectorName?: string;
  collectorEmail?: string;
  collectorWhatsapp?: string;
  commercialReturnCount: number;
  createdAt: string;
  validatedAt?: string;
  nfcTagUid?: string;
  nfcProtected?: boolean;
  nfcWrittenAt?: string;
}

export interface NfcWorkshopSecurityConfig {
  passwordHex: string;
  packHex: string;
  auth0Page: number;
  readProtected: boolean;
  updatedAt?: string;
}

export interface ExpeditionMedalRule {
  id: string;
  maxDays: number;
  name: string;
  subtitle: string;
}

export interface ExpeditionRulesConfig {
  maxDays: number;
  silentReptilePlates: string[];
  candidateKeyPlates: string[];
  medals: ExpeditionMedalRule[];
}

export interface ExpeditionMapConfig {
  block1: string[];
  block2: string[];
  block3: string[];
  block4: string[];
  keyPlates: {
    block1: string;
    block2: string;
    block3: string;
    block4: string;
  };
  allKeyPlates: string[];
  generatedAt: string;
}

export interface CollectorRecord {
  albumCode: string;
  name: string;
  email: string;
  whatsapp: string;
  piecesValidated: number;
  speciesNames: string[];
  firstOriginCategory: LotCategory;
  subsequentCommercialCount: number;
  createdAt: string;
  expeditionMap?: ExpeditionMapConfig | null;
  bioPlates?: string[];
  originCity?: string;
  ageRange?: string;
  groupMode?: string;
  testimony?: string;
  completedAt?: string;
  elapsedDays?: number;
  medalAwarded?: string;
  reptilesUnlocked?: boolean;
}

export interface BioClaimResponse {
  ok: boolean;
  expired?: boolean;
  silentReptile?: boolean;
  message?: string;
  albumCode?: string;
  unlockedSpecies?: SpeciesCardData[];
  newlyUnlockedCount?: number;
  totalBioCount?: number;
  unlockedBlockName?: string;
  remainingDays?: number;
  bioPlateNumbers?: string[];
}

export interface BioCloseScienceResponse {
  ok: boolean;
  expired?: boolean;
  message?: string;
  albumCode?: string;
  elapsedDays?: number;
  timeLabel?: string;
  medalAwarded?: string;
  medalRule?: ExpeditionMedalRule;
  magicReturnPath?: string;
}

export interface BioUnlockReptilesResponse {
  ok: boolean;
  message?: string;
  albumCode?: string;
  unlockedSpecies?: SpeciesCardData[];
  bioPlateNumbers?: string[];
  medalAwarded?: string;
  timeLabel?: string;
  elapsedDays?: number;
}

export interface WorkshopContactConfig {
  whatsapp: string;
  email: string;
  instagram: string;
  sector: string;
  lat: number;
  lng: number;
}

export interface TokenInspectResponse {
  ok: boolean;
  message?: string;
  code: string;
  status: PieceStatus;
  lotCategory: LotCategory;
  lotName: string;
  isClaimed: boolean;
  ownerAlbumCode?: string;
  validatedAt?: string;
  species: SpeciesCardData | null;
  totalPlatesInPiece: number;
}

export interface SoundSessionMoment {
  id: string;
  timestampSec: number;
  timeLabel: string;
  confidence: number;
}

export interface SoundSessionSpeciesEntry {
  key: string;
  commonName: string;
  scientificName: string;
  anidaSpeciesId: string | null;
  plateNumber: string | null;
  bestConfidence: number;
  occurrencePct: number | null;
  colorHex: string;
  moments: SoundSessionMoment[];
}

export interface OnlineSoundSessionRecord {
  id: string;
  title: string;
  locality: string;
  lat: number | null;
  lng: number | null;
  week: number;
  durationSec: number;
  recordedAt: string;
  authorLabel: string;
  audioUrl: string;
  species: SoundSessionSpeciesEntry[];
  albumCode?: string;
  isOfficial?: boolean;
}

