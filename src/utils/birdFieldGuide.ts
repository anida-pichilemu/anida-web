import { useCallback, useEffect, useState } from 'react';
import type { SpeciesCardData } from '../types/species';

/**
 * Local common names for Pichilemu, Cáhuil, Pañul & Secano Costero (Chile)
 * mapped from BirdNET V2.4 scientific names.
 */
export const CHILEAN_BIRDNET_COMMON_NAMES: Record<string, string> = {
  // --- Aves frecuentes en Pichilemu, Cáhuil, Punta de Lobos, Pañul y Ciruelos ---
  'vanellus chilensis': 'Queltehue',
  'sicalis luteola': 'Chirihue común',
  'tachycineta meyeni': 'Golondrina chilena',
  'pygochelidon cyanoleuca': 'Golondrina de dorso negro',
  'hirundo rustica': 'Golondrina bermeja',
  'coragyps atratus': 'Jote de cabeza negra',
  'cathartes aura': 'Jote de cabeza colorada',
  'vultur gryphus': 'Cóndor',
  'pelecanus thagus': 'Pelícano chileno',
  'nannopterum brasilianum': 'Yeco',
  'phalacrocorax brasilianus': 'Yeco',
  'phalacrocorax gaimardi': 'Lile',
  'phalacrocorax bougainvillii': 'Guanay',
  'leucocarbo atriceps': 'Cormorán imperial',
  'sula variegata': 'Piquero común',
  'larus dominicanus': 'Gaviota dominicana',
  'larus belcheri': 'Gaviota peruana',
  'leucophaeus pipixcan': 'Gaviota de Franklin',
  'leucophaeus modestus': 'Gaviota garuma',
  'chroicocephalus maculipennis': 'Gaviota cáhuil',
  'chroicocephalus serranus': 'Gaviota andina',
  'sterna hirundinacea': 'Gaviotín sudamericano',
  'thalasseus elegans': 'Gaviotín elegante',
  'rynchops niger': 'Rayador',
  'ardea alba': 'Garza grande',
  'ardea cocoi': 'Garza cuca',
  'egretta thula': 'Garza chica',
  'egretta caerulea': 'Garza azul',
  'bubulcus ibis': 'Garcita bueyera',
  'butorides striata': 'Garcita azulada',
  'nycticorax nycticorax': 'Huairavo',
  'ixobrychus involucris': 'Huairavillo',
  'theristicus melanopis': 'Bandurria',
  'plegadis chihi': 'Cuervo de pantano',
  'phoenicopterus chilensis': 'Flamenco chileno',
  'coscoroba coscoroba': 'Cisne coscoroba',
  'cygnus melancoryphus': 'Cisne de cuello negro',
  'himantopus mexicanus': 'Perrito',
  'haematopus palliatus': 'Pilpilén común',
  'haematopus ater': 'Pilpilén negro',
  'charadrius falklandicus': 'Chorlo de doble collar',
  'charadrius modestus': 'Chorlo chileno',
  'charadrius nivosus': 'Chorlo nevado',
  'charadrius collaris': 'Chorlo de collar',
  'numenius phaeopus': 'Zarapito común',
  'limosa haemastica': 'Zarapito de pico recto',
  'tringa melanoleuca': 'Pitotoy grande',
  'tringa flavipes': 'Pitotoy chico',
  'tringa semipalmata': 'Playero grande',
  'calidris alba': 'Playero blanco',
  'calidris bairdii': 'Playero de Baird',
  'actitis macularius': 'Playero manchado',
  'gallinago paraguaiae': 'Becacina',
  'troglodytes aedon': 'Chercán común',
  'cistothorus platensis': 'Chercán de las vegas',
  'curaeus curaeus': 'Tordo chileno',
  'agelasticus thilius': 'Trile',
  'molothrus bonariensis': 'Mirlo común',
  'leistes loyca': 'Loica',
  'sturnella loyca': 'Loica',
  'spinus barbatus': 'Jilguero común',
  'phrygilus gayi': 'Cometocino de Gay',
  'phrygilus patagonicus': 'Cometocino patagónico',
  'rhopospina fruticeti': 'Yal común',
  'rhopospina alaudina': 'Platero',
  'diuca diuca': 'Diuca',
  'zonotrichia capensis': 'Chincol',
  'saltator aurantiirostris': 'Pepitero',
  'zenaida auriculata': 'Tórtola común',
  'columbina picui': 'Tortolita cuyana',
  'patagioenas araucana': 'Torcaza',
  'metriopelia melanoptera': 'Tórtola cordillerana',
  'columba livia': 'Paloma doméstica',
  'sephanoides sephaniodes': 'Picaflor chico',
  'patagona gigas': 'Picaflor gigante',
  'cinclodes fuscus': 'Churrete acanelado',
  'cinclodes patagonicus': 'Churrete patagónico',
  'cinclodes nigrofumosus': 'Churrete costero',
  'cinclodes oustaleti': 'Churrete chico',
  'aphrastura spinicauda': 'Rayadito',
  'leptasthenura aegithaloides': 'Tijeral común',
  'sylviorthorhynchus desmursii': 'Colilarga',
  'pseudasthenes humicola': 'Canastero',
  'asthenes pyrrholeuca': 'Canastero de cola larga',
  'pteroptochos tarnii': 'Hued-hued del sur',
  'pteroptochos megapodius': 'Turca',
  'scelorchilus rubecula': 'Chucao',
  'scelorchilus albicollis': 'Tapaculo',
  'scytalopus fuscus': 'Churrín del norte',
  'eugralla paradoxa': 'Churrín de la mocha',
  'anairetes parulus': 'Cachudito',
  'elaenia albiceps': 'Fío-fío',
  'lessonia rufa': 'Colegial',
  'tachuris rubrigastra': 'Siete colores',
  'phleocryptes melanops': 'Trabajador',
  'colorhamphus parvirostris': 'Viudita',
  'hymenops perspicillatus': 'Run-run',
  'muscisaxicola maclovianus': 'Dormilona tontita',
  'agriornis lividus': 'Mero',
  'xolmis pyrope': 'Diucón',
  'pyrope pyrope': 'Diucón',
  'phytotoma rara': 'Rara',
  'mimus thenca': 'Tenca',
  'turdus falcklandii': 'Zorzal',
  'pardirallus sanguinolentus': 'Pidén común',
  'gallinula galeata': 'Tagüita común',
  'fulica armillata': 'Tagua común',
  'fulica leucoptera': 'Tagua chica',
  'fulica rufifrons': 'Tagua de frente roja',
  'porphyrio martinica': 'Tagüita purpúrea',
  'anas georgica': 'Pato jergón grande',
  'anas flavirostris': 'Pato jergón chico',
  'anas bahamensis': 'Pato gargantillo',
  'mareca sibilatrix': 'Pato real',
  'spatula platalea': 'Pato cuchara',
  'spatula cyanoptera': 'Pato colorado',
  'netta peposaca': 'Pato negro',
  'oxyura vittata': 'Pato rana de pico delgado',
  'podiceps major': 'Huala',
  'podiceps occipitalis': 'Blanquillo',
  'podilymbus podiceps': 'Picurio',
  'rollandia rolland': 'Pimpollo',
  'passer domesticus': 'Gorrión común',
  'tyto alba': 'Lechuza blanca',
  'glaucidium nana': 'Chuncho',
  'bubo magellanicus': 'Tucúquere',
  'bubo virginianus': 'Tucúquere',
  'asio flammeus': 'Nuco',
  'athene cunicularia': 'Pequén',
  'strix rufipes': 'Concón',
  'caracara plancus': 'Traro',
  'milvago chimango': 'Tiuque',
  'daptrius chimango': 'Tiuque',
  'falco sparverius': 'Cernícalo',
  'falco femoralis': 'Halcón perdiguero',
  'falco peregrinus': 'Halcón peregrino',
  'elanus leucurus': 'Bailarín',
  'circus cinereus': 'Vari',
  'accipiter chilensis': 'Peuquito',
  'geranoaetus melanoleucus': 'Águila chilena',
  'geranoaetus polyosoma': 'Aguilucho',
  'buteo albigula': 'Aguilucho chico',
  'parabuteo unicinctus': 'Peuco',
  'pandion haliaetus': 'Águila pescadora',
  'colaptes pitius': 'Pitío',
  'veniliornis lignarius': 'Carpinterito',
  'campephilus magellanicus': 'Carpintero negro',
  'nothoprocta perdicaria': 'Perdiz chilena',
  'callipepla californica': 'Codorniz californiana',
  'enicognathus leptorhynchus': 'Choroy',
  'enichognathus leptorhynchus': 'Choroy',
  'cyanoliseus patagonus': 'Tricahue',
  'myiopsitta monachus': 'Cotorra argentina',
  'nymphicus hollandicus': 'Cacatúa ninfa',
  'systellura longirostris': 'Gallina ciega',
  'megaceryle torquata': 'Martín pescador grande',
  'spheniscus humboldti': 'Pingüino de Humboldt',
  'spheniscus magellanicus': 'Pingüino de Magallanes',
  'aegithalos caudatus': 'Mito',
};

/**
 * Verified direct wildlife photography URLs for all ANIDA catalog birds
 * and frequently detected Chilean & continental BirdNET species.
 */
export const BIRD_WILDLIFE_PHOTOS: Record<string, string> = {
  // --- 24 ANIDA Catalog Birds ---
  'geranoaetus melanoleucus':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/1583597/medium.JPG',
  'pseudasthenes humicola':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9c/Canastero_%28Pseudasthenes_humicola%29.jpg/330px-Canastero_%28Pseudasthenes_humicola%29.jpg',
  'falco sparverius':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/67/American_Kestrel_%28Falco_sparverius%29_%2814547482002%29.jpg/330px-American_Kestrel_%28Falco_sparverius%29_%2814547482002%29.jpg',
  'zonotrichia capensis':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/112061150/medium.jpeg',
  'scelorchilus rubecula':
    'https://static.inaturalist.org/photos/285165353/medium.jpeg',
  'cygnus melancoryphus':
    'https://static.inaturalist.org/photos/213754116/medium.jpg',
  'diuca diuca':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fc/Diuca_diuca_Sierra_Pailem%C3%A1n%2C_R%C3%ADo_Negro%2C_Argentina_001.jpg/330px-Diuca_diuca_Sierra_Pailem%C3%A1n%2C_R%C3%ADo_Negro%2C_Argentina_001.jpg',
  'xolmis pyrope':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Fire-eyed_diucon_%28Pyrope_pyrope%29_Chiloe.jpg/330px-Fire-eyed_diucon_%28Pyrope_pyrope%29_Chiloe.jpg',
  'pyrope pyrope':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Fire-eyed_diucon_%28Pyrope_pyrope%29_Chiloe.jpg/330px-Fire-eyed_diucon_%28Pyrope_pyrope%29_Chiloe.jpg',
  'elaenia albiceps':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8b/White-crested_Elaenia_%28Elaenia_albiceps%29_%2815934867376%29.jpg/330px-White-crested_Elaenia_%28Elaenia_albiceps%29_%2815934867376%29.jpg',
  'megaceryle torquata':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8f/MARTIM-PESCADOR-GRANDE_%28Megaceryle_torquata%29.jpg/330px-MARTIM-PESCADOR-GRANDE_%28Megaceryle_torquata%29.jpg',
  'asio flammeus':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Short_Eared_Owl_on_the_Ground.jpg/330px-Short_Eared_Owl_on_the_Ground.jpg',
  'athene cunicularia':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5e/Athene_cunicularia_-near_Goiania%2C_Goias%2C_Brazil-8_edit.jpg/330px-Athene_cunicularia_-near_Goiania%2C_Goias%2C_Brazil-8_edit.jpg',
  'nothoprocta perdicaria':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Nothoprocta_perdicaria_perdicaria_248303578.jpg/330px-Nothoprocta_perdicaria_perdicaria_248303578.jpg',
  'parabuteo unicinctus':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/TF_Wildpark_Johannismuehle_03-14_img11.jpg/330px-TF_Wildpark_Johannismuehle_03-14_img11.jpg',
  'spheniscus humboldti':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e3/Spheniscus_humboldti_%28Humboldt-Pinguine_-_Humboldt_Penguins%29_-_Weltvogelpark_Walsrode_2013-01.jpg/330px-Spheniscus_humboldti_%28Humboldt-Pinguine_-_Humboldt_Penguins%29_-_Weltvogelpark_Walsrode_2013-01.jpg',
  'colaptes pitius':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b5/Chilean_Flicker.jpg/330px-Chilean_Flicker.jpg',
  'fulica armillata':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Red-gartered-coot.jpg/330px-Red-gartered-coot.jpg',
  'pteroptochos megapodius':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Turca%2C_Alto_del_Naranjo_01nov14_.jpg/330px-Turca%2C_Alto_del_Naranjo_01nov14_.jpg',
  'mimus thenca':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/Chilean_Mockingbird.jpg/330px-Chilean_Mockingbird.jpg',
  'milvago chimango':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Chimango_caracara_%28Daptrius_chimango_temucoensis%29_female_Puerto_Varas.jpg/330px-Chimango_caracara_%28Daptrius_chimango_temucoensis%29_female_Puerto_Varas.jpg',
  'daptrius chimango':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f6/Chimango_caracara_%28Daptrius_chimango_temucoensis%29_female_Puerto_Varas.jpg/330px-Chimango_caracara_%28Daptrius_chimango_temucoensis%29_female_Puerto_Varas.jpg',
  'bubo magellanicus':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Tucuquere_Bubo_magellanicus.jpg/330px-Tucuquere_Bubo_magellanicus.jpg',
  'bubo virginianus':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f4/Tucuquere_Bubo_magellanicus.jpg/330px-Tucuquere_Bubo_magellanicus.jpg',
  'turdus falcklandii':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/Austral_thrush_-_Tierra_del_Fuego_-_South_America_-_Feb._2015.jpg/330px-Austral_thrush_-_Tierra_del_Fuego_-_South_America_-_Feb._2015.jpg',
  'leistes loyca':
    'https://static.inaturalist.org/photos/285457365/medium.jpg',
  'sturnella loyca':
    'https://static.inaturalist.org/photos/285457365/medium.jpg',
  'chroicocephalus maculipennis':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/2667918/medium.jpg',
  'larus dominicanus':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/227539170/medium.jpg',

  // --- Common Birds detected in BirdNET ---
  'melanerpes carolinus':
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Red-bellied_Woodpecker-27527.jpg/330px-Red-bellied_Woodpecker-27527.jpg',
  'vanellus chilensis':
    'https://upload.wikimedia.org/wikipedia/commons/f/f2/Vanellus_chilensis_%28close-up-2%29.jpg',
  'troglodytes aedon':
    'https://static.inaturalist.org/photos/103258086/medium.jpeg',
  'callipepla californica':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/443842323/medium.jpg',
  'sephanoides sephaniodes':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/238706641/medium.jpg',
  'patagona gigas':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/315790756/medium.jpg',
  'agriornis lividus':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/202242399/medium.jpg',
  'vultur gryphus':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/74741181/medium.jpg',
  'spilornis cheela':
    'https://static.inaturalist.org/photos/282387150/medium.jpg',
  'tringa semipalmata':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/168931162/medium.jpeg',
  'copsychus saularis':
    'https://static.inaturalist.org/photos/62295683/medium.jpg',
  'colorhamphus parvirostris':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/82631780/medium.jpg',
  'geranoaetus polyosoma':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/12113090/medium.jpg',
  'spinus barbatus':
    'https://static.inaturalist.org/photos/77748917/medium.jpg',
  'pteroptochos tarnii':
    'https://static.inaturalist.org/photos/285165396/medium.jpg',
  'aphrastura spinicauda':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/33114942/medium.jpg',
  'metriopelia melanoptera':
    'https://static.inaturalist.org/photos/350522992/medium.jpeg',
  'glaucidium nana':
    'https://static.inaturalist.org/photos/122451534/medium.jpeg',
  'nymphicus hollandicus':
    'https://static.inaturalist.org/photos/526931141/medium.jpg',
  'trochalopteron elliotii':
    'https://static.inaturalist.org/photos/65084658/medium.jpeg',
  'aegithalos caudatus':
    'https://inaturalist-open-data.s3.amazonaws.com/photos/115550098/medium.jpg',
};

/**
 * Universal safe fallback: Nature bird silhouette in SVG data-URI.
 * Guarantees that a broken image icon NEVER appears.
 */
export const SAFE_BIRD_FALLBACK_SVG =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><rect width="100%" height="100%" fill="%23141c18"/><circle cx="200" cy="150" r="85" fill="%231b362d"/><path d="M160 170 C160 140 185 115 215 115 C230 115 245 125 255 135 L275 130 L260 145 C265 155 265 165 260 175 C250 195 220 205 190 200 L160 215 L170 190 C163 185 160 178 160 170 Z" fill="%23c8a642"/><circle cx="230" cy="132" r="4" fill="%23141c18"/><text x="200" y="260" font-family="sans-serif" font-size="13" fill="%23e2dac8" text-anchor="middle">Observación Bioacústica Silvestre</text></svg>';

interface BirdCacheEntry {
  photoUrl: string;
  extract: string;
  commonName?: string;
}

const CLIENT_CACHE = new Map<string, BirdCacheEntry>();
const IN_FLIGHT_REQUESTS = new Map<string, Promise<BirdCacheEntry>>();
const FAILED_IMAGE_URLS = new Set<string>();

export function getLocalChileanCommonNameSync(
  scientificName: string,
  anidaSpecies?: SpeciesCardData | null,
  fallbackName?: string
): string {
  if (anidaSpecies?.commonName) return anidaSpecies.commonName;
  const norm = (scientificName || '').trim().toLowerCase();
  if (norm && CHILEAN_BIRDNET_COMMON_NAMES[norm]) {
    return CHILEAN_BIRDNET_COMMON_NAMES[norm];
  }
  const cachedCommon = norm ? CLIENT_CACHE.get(norm)?.commonName : undefined;
  if (cachedCommon) return cachedCommon;
  return fallbackName || scientificName;
}

export function getBirdWildlifePhotoSync(scientificName: string): string {
  const norm = (scientificName || '').trim().toLowerCase();
  if (!norm) return SAFE_BIRD_FALLBACK_SVG;

  const cached = CLIENT_CACHE.get(norm)?.photoUrl;
  if (cached && !FAILED_IMAGE_URLS.has(cached)) return cached;

  const exact = BIRD_WILDLIFE_PHOTOS[norm];
  if (exact && !FAILED_IMAGE_URLS.has(exact)) return exact;

  for (const [key, url] of Object.entries(BIRD_WILDLIFE_PHOTOS)) {
    if ((norm.includes(key) || key.includes(norm)) && !FAILED_IMAGE_URLS.has(url)) {
      return url;
    }
  }
  return SAFE_BIRD_FALLBACK_SVG;
}

export async function fetchBirdFieldInfoCached(
  scientificName: string,
  options?: { forceRefresh?: boolean }
): Promise<BirdCacheEntry> {
  const norm = (scientificName || '').trim().toLowerCase();
  if (!norm) {
    return { photoUrl: SAFE_BIRD_FALLBACK_SVG, extract: '' };
  }

  if (!options?.forceRefresh && CLIENT_CACHE.has(norm)) {
    const cached = CLIENT_CACHE.get(norm)!;
    if (!FAILED_IMAGE_URLS.has(cached.photoUrl)) {
      return cached;
    }
  }

  const inflightKey = `${norm}:${options?.forceRefresh ? '1' : '0'}`;
  const existing = IN_FLIGHT_REQUESTS.get(inflightKey);
  if (existing) return existing;

  const reqPromise = fetch(
    `/api/bird-info?scientificName=${encodeURIComponent(norm)}${options?.forceRefresh ? '&refresh=1' : ''}`
  )
    .then((r) => r.json())
    .then((data: { ok?: boolean; photoUrl?: string | null; extract?: string; commonName?: string }) => {
      const candidate = data.photoUrl && !FAILED_IMAGE_URLS.has(data.photoUrl)
        ? data.photoUrl
        : SAFE_BIRD_FALLBACK_SVG;
      const entry: BirdCacheEntry = {
        photoUrl: candidate,
        extract: data.extract || '',
        commonName:
          data.commonName && data.commonName.trim().toLowerCase() !== norm
            ? data.commonName.trim()
            : undefined,
      };
      if (candidate !== SAFE_BIRD_FALLBACK_SVG || entry.extract || entry.commonName) {
        CLIENT_CACHE.set(norm, entry);
      }
      return entry;
    })
    .catch(() => ({ photoUrl: SAFE_BIRD_FALLBACK_SVG, extract: '' }))
    .finally(() => {
      IN_FLIGHT_REQUESTS.delete(inflightKey);
    });

  IN_FLIGHT_REQUESTS.set(inflightKey, reqPromise);
  return reqPromise;
}

/**
 * Resolves both verified wildlife photo AND local Pichilemu/Chilean Spanish common name
 * (falling back via iNaturalist Chile + es.wikipedia when not in the instant catalog).
 */
export function useResolvedBirdInfo(
  scientificName: string,
  anidaSpecies: SpeciesCardData | null,
  fallbackCommonName: string
): {
  photoUrl: string;
  commonName: string;
  onImageError: () => void;
} {
  const norm = (scientificName || '').trim().toLowerCase();
  const [photoUrl, setPhotoUrl] = useState<string>(() => getBirdWildlifePhotoSync(norm));
  const [commonName, setCommonName] = useState<string>(() =>
    getLocalChileanCommonNameSync(norm, anidaSpecies, fallbackCommonName)
  );
  const [triedApiFallback, setTriedApiFallback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setTriedApiFallback(false);

    const syncPhoto = getBirdWildlifePhotoSync(norm);
    const localName = getLocalChileanCommonNameSync(norm, anidaSpecies, fallbackCommonName);
    const hasInstantChileanName =
      Boolean(anidaSpecies?.commonName) ||
      Boolean(norm && CHILEAN_BIRDNET_COMMON_NAMES[norm]) ||
      Boolean(norm && CLIENT_CACHE.get(norm)?.commonName);

    setPhotoUrl(syncPhoto);
    setCommonName(localName);

    if (!norm || (syncPhoto !== SAFE_BIRD_FALLBACK_SVG && hasInstantChileanName)) {
      return () => {
        cancelled = true;
      };
    }

    fetchBirdFieldInfoCached(norm).then((entry) => {
      if (cancelled) return;
      if (entry.photoUrl && entry.photoUrl !== SAFE_BIRD_FALLBACK_SVG) {
        setPhotoUrl(entry.photoUrl);
      }
      if (!hasInstantChileanName && entry.commonName) {
        setCommonName(entry.commonName);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [norm, anidaSpecies, fallbackCommonName]);

  const onImageError = useCallback(() => {
    if (photoUrl && photoUrl !== SAFE_BIRD_FALLBACK_SVG) {
      FAILED_IMAGE_URLS.add(photoUrl);
    }
    if (!triedApiFallback && norm) {
      setTriedApiFallback(true);
      fetchBirdFieldInfoCached(norm, { forceRefresh: true }).then((entry) => {
        if (entry.photoUrl && !FAILED_IMAGE_URLS.has(entry.photoUrl)) {
          setPhotoUrl(entry.photoUrl);
        } else {
          setPhotoUrl(SAFE_BIRD_FALLBACK_SVG);
        }
      });
    } else {
      setPhotoUrl(SAFE_BIRD_FALLBACK_SVG);
    }
  }, [norm, photoUrl, triedApiFallback]);

  return { photoUrl, commonName, onImageError };
}

export interface BirdFieldInfo {
  photoUrl: string;
  commonName?: string;
  extract: string;
  fieldTraits: {
    shapeSize?: string;
    plumage?: string;
    behavior?: string;
    habitat?: string;
  };
  loading: boolean;
  onImageError: () => void;
}

export function useBirdFieldInfo(
  scientificName: string,
  anidaSpecies: SpeciesCardData | null
): BirdFieldInfo {
  const norm = (scientificName || '').trim().toLowerCase();
  const syncPhoto = getBirdWildlifePhotoSync(norm);
  const [photoUrl, setPhotoUrl] = useState<string>(syncPhoto);
  const [resolvedCommon, setResolvedCommon] = useState<string | undefined>(() => {
    if (anidaSpecies?.commonName) return anidaSpecies.commonName;
    if (norm && CHILEAN_BIRDNET_COMMON_NAMES[norm]) return CHILEAN_BIRDNET_COMMON_NAMES[norm];
    return CLIENT_CACHE.get(norm)?.commonName;
  });
  const [extract, setExtract] = useState<string>(CLIENT_CACHE.get(norm)?.extract || '');
  const [loading, setLoading] = useState<boolean>(syncPhoto === SAFE_BIRD_FALLBACK_SVG);
  const [triedApiFallback, setTriedApiFallback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setTriedApiFallback(false);
    const directPhoto = getBirdWildlifePhotoSync(norm);
    setPhotoUrl(directPhoto);

    const localName =
      anidaSpecies?.commonName ||
      (norm ? CHILEAN_BIRDNET_COMMON_NAMES[norm] : undefined) ||
      CLIENT_CACHE.get(norm)?.commonName;
    setResolvedCommon(localName);

    const cached = CLIENT_CACHE.get(norm);
    if (cached && cached.extract && directPhoto !== SAFE_BIRD_FALLBACK_SVG && localName) {
      setExtract(cached.extract);
      setLoading(false);
      return;
    }

    setLoading(directPhoto === SAFE_BIRD_FALLBACK_SVG);
    fetchBirdFieldInfoCached(norm).then((entry) => {
      if (cancelled) return;
      if (directPhoto === SAFE_BIRD_FALLBACK_SVG && entry.photoUrl !== SAFE_BIRD_FALLBACK_SVG) {
        setPhotoUrl(entry.photoUrl);
      }
      if (!localName && entry.commonName) {
        setResolvedCommon(entry.commonName);
      }
      if (entry.extract) {
        setExtract(entry.extract);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [norm, anidaSpecies]);

  const onImageError = useCallback(() => {
    if (photoUrl && photoUrl !== SAFE_BIRD_FALLBACK_SVG) {
      FAILED_IMAGE_URLS.add(photoUrl);
    }
    if (!triedApiFallback && norm) {
      setTriedApiFallback(true);
      fetchBirdFieldInfoCached(norm, { forceRefresh: true }).then((entry) => {
        if (entry.photoUrl && !FAILED_IMAGE_URLS.has(entry.photoUrl)) {
          setPhotoUrl(entry.photoUrl);
        } else {
          setPhotoUrl(SAFE_BIRD_FALLBACK_SVG);
        }
      });
    } else {
      setPhotoUrl(SAFE_BIRD_FALLBACK_SVG);
    }
  }, [norm, photoUrl, triedApiFallback]);

  // Format Merlin Bird ID style field traits
  const fieldTraits = {
    shapeSize:
      anidaSpecies?.keyTrait ||
      (anidaSpecies?.taxonomy?.order ? `Orden ${anidaSpecies.taxonomy.order}` : undefined),
    plumage: anidaSpecies?.fieldNote || (extract ? extract.slice(0, 180) + '...' : undefined),
    behavior: anidaSpecies?.behavior || undefined,
    habitat: anidaSpecies?.habitat || undefined,
  };

  return { photoUrl, commonName: resolvedCommon, extract, fieldTraits, loading, onImageError };
}
