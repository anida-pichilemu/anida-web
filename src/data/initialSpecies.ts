import type { SpeciesCardData } from '../types/species';

export const INITIAL_SPECIES: SpeciesCardData[] = [
  {
    "id": "ANIDA-01",
    "plateNumber": "01",
    "commonName": "Águila Chilena",
    "scientificName": "Geranoaetus melanoleucus",
    "localities": [
      "Ciruelos",
      "Alto Ramírez",
      "Punta de Lobos"
    ],
    "biome": "Zonas de altura y quebradas del secano costero",
    "series": "Aves",
    "chromatic": {
      "primary": "#3f4f5c",
      "border": "rgba(63, 79, 92, 0.34)",
      "softBg": "rgba(63, 79, 92, 0.06)",
      "label": "Pizarra Granítica"
    },
    "imageUrl": "/src/assets/images/aguila_chilena_1796442429929.jpg",
    "svgUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/01%20AGUILA%20CHILENA%20FICHA%20VECTORIAL.svg",
    "svgLayout": {
      "tt": 168,
      "tx": 500,
      "bt": 937,
      "bx": 82,
      "bw": 836,
      "sc": 40,
      "ft": 1395,
      "fx": 500,
      "ht": 30,
      "headerText": "LÁMINA I - AVES",
      "headerX": 170,
      "textAlign": "left",
      "lineSpacing": 1.25,
      "hideText": false,
      "avoidZones": [
        {
          "x": 804,
          "y": 1164,
          "w": 92,
          "h": 152
        }
      ]
    },
    "taxonomy": {
      "order": "Accipitriformes",
      "family": "Accipitridae",
      "genus": "Geranoaetus",
      "species": "G. melanoleucus"
    },
    "iucn": {
      "code": "LC",
      "label": "Preocupación Menor"
    },
    "habitat": "Zonas de altura y quebradas del secano costero entre Ciruelos, Alto Ramírez y acantilados de Punta de Lobos.",
    "diet": "Planea en corrientes térmicas buscando pequeños mamíferos, degús, cururos y lagartijas.",
    "behavior": "Territorial, monógama y constructora de nidos masivos en riscos.",
    "keyTrait": "Garras Poderosas",
    "acoustic": {
      "description": "Grito agudo y descendente emitido en planeo territorial sobre quebradas.",
      "durationSec": 4.5,
      "callType": "Reclamo territorial en vuelo",
      "freqRangeHz": "2.1 – 4.4 kHz",
      "audioUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/01%20AGUILA%20CHILENA.mp3",
      "synthPreset": "aguila"
    },
    "fieldNote": "Imponente ave rapaz de gran envergadura, plumaje grisáceo y pecho blanco listado.",
    "unlockedByDefault": true,
    "frontDescription": "Imponente ave rapaz de gran envergadura, plumaje grisáceo y pecho blanco listado. | Hábitat: Zonas de altura y quebradas del secano costero. | Alimentación: Planea en corrientes térmicas buscando pequeños mamíferos. | Comportamiento: Territorial, monógama y constructora de nidos masivos en riscos. | Rasgo clave: Garras Poderosas"
  },
  {
    "id": "ANIDA-04",
    "plateNumber": "04",
    "commonName": "Chincol",
    "scientificName": "Zonotrichia capensis",
    "localities": [
      "Ciruelos",
      "Pañul",
      "Barrancas",
      "Pichilemu"
    ],
    "biome": "Matorrales, jardines y bordes del secano",
    "series": "Aves",
    "chromatic": {
      "primary": "#9a583a",
      "border": "rgba(154, 88, 58, 0.34)",
      "softBg": "rgba(154, 88, 58, 0.06)",
      "label": "Canela Espino"
    },
    "imageUrl": "/src/assets/images/chincol_1796442429638.jpg",
    "svgUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/04%20CHINCOL%20FICHA%20VECTORIAL.svg",
    "svgLayout": {
      "tt": 138,
      "tx": 500,
      "bt": 782,
      "bx": 82,
      "bw": 900,
      "sc": 37,
      "ft": 1395,
      "fx": 500,
      "ht": 30,
      "headerX": 170,
      "textAlign": "left",
      "lineSpacing": 1.25,
      "hideText": false,
      "avoidZones": [
        {
          "x": 654,
          "y": 1134,
          "w": 272,
          "h": 202
        }
      ]
    },
    "taxonomy": {
      "order": "Passeriformes",
      "family": "Passerellidae",
      "genus": "Zonotrichia",
      "species": "Z. capensis"
    },
    "iucn": {
      "code": "LC",
      "label": "Preocupación Menor"
    },
    "habitat": "Matorrales, jardines, huertas de Pañul, cercos de Ciruelos y bordes costeros hacia Pichilemu.",
    "diet": "Semillas, granos e insectos que busca picoteando en el suelo.",
    "behavior": "Muy común y cantor, suele andar en parejas o pequeños grupos.",
    "keyTrait": "Copete Puntiagudo",
    "acoustic": {
      "description": "Frase clara de dos notas silbadas seguidas por un trino rápido característico.",
      "durationSec": 4.2,
      "callType": "Canto dialectal matutino",
      "freqRangeHz": "2.8 – 6.2 kHz",
      "audioUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/04%20CHINCOL.mp3",
      "synthPreset": "chincol"
    },
    "fieldNote": "Pequeño pájaro de plumaje parduzco, con un llamativo copete y collar canela.",
    "unlockedByDefault": true,
    "frontDescription": "Pequeño pájaro de plumaje parduzco, con un llamativo copete y collar canela. | Hábitat: Matorrales, jardines, huertas de Pañul, cercos de Ciruelos y bordes costeros hacia Pichilemu. | Alimentación: Semillas, granos e insectos que busca picoteando en el suelo. | Comportamiento: Muy común y cantor, suele andar en parejas o pequeños grupos. | Rasgo clave: Copete Puntiagudo"
  },
  {
    "id": "ANIDA-05",
    "plateNumber": "05",
    "commonName": "Chucao",
    "scientificName": "Scelorchilus rubecula",
    "localities": [
      "Alto Ramírez",
      "Ciruelos"
    ],
    "biome": "Quebradas húmedas de bosque esclerófilo relicto",
    "series": "Aves",
    "chromatic": {
      "primary": "#b4532a",
      "border": "rgba(180, 83, 42, 0.36)",
      "softBg": "rgba(180, 83, 42, 0.06)",
      "label": "Herrumbre de Sotobosque"
    },
    "imageUrl": "/src/assets/images/chucao_1796442429660.jpg",
    "svgUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/05%20CHUCAO%20FICHA%20VECTORIAL.svg",
    "svgLayout": {
      "tt": 168,
      "tx": 500,
      "bt": 853,
      "bx": 86,
      "bw": 900,
      "sc": 40,
      "ft": 1395,
      "fx": 500,
      "ht": 30,
      "headerX": 170,
      "textAlign": "left",
      "lineSpacing": 1.25,
      "hideText": false,
      "avoidZones": [
        {
          "x": 494,
          "y": 1144,
          "w": 432,
          "h": 212
        }
      ]
    },
    "taxonomy": {
      "order": "Passeriformes",
      "family": "Rhinocryptidae",
      "genus": "Scelorchilus",
      "species": "S. rubecula"
    },
    "iucn": {
      "code": "LC",
      "label": "Preocupación Menor"
    },
    "habitat": "Suelos húmedos y densos de quebradas umbrías y bosque relicto en Alto Ramírez y quebradas costeras.",
    "diet": "Invertebrados, insectos y pequeños frutos entre la hojarasca.",
    "behavior": "Muy tímido pero de canto potente; corre velozmente entre matorrales.",
    "keyTrait": "Patas Largas",
    "acoustic": {
      "description": "Secuencia sonora resonante y descendente que anuncia presencia en el sotobosque.",
      "durationSec": 4,
      "callType": "Vocalización territorial de quebrada",
      "freqRangeHz": "0.9 – 2.6 kHz",
      "audioUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/05%20CHUCAO.mp3",
      "synthPreset": "chucao"
    },
    "fieldNote": "Ave rechoncha de patas largas, lomo café y un babero rojizo inconfundible.",
    "unlockedByDefault": true,
    "frontDescription": "Ave rechoncha de patas largas, lomo café y un babero rojizo inconfundible. | Hábitat: Suelos húmedos y densos de quebradas umbrías y bosque relicto en Alto Ramírez y quebradas costeras. | Alimentación: Invertebrados, insectos y pequeños frutos entre la hojarasca. | Comportamiento: Muy tímido pero de canto potente; corre velozmente entre matorrales. | Rasgo clave: Patas Largas"
  },
  {
    "id": "ANIDA-06",
    "plateNumber": "06",
    "commonName": "Cisne de Cuello Negro",
    "scientificName": "Cygnus melancoryphus",
    "localities": [
      "Cáhuil",
      "Barrancas"
    ],
    "biome": "Lagunas salobres y humedales costeros",
    "series": "Aves",
    "chromatic": {
      "primary": "#23495d",
      "border": "rgba(35, 73, 93, 0.34)",
      "softBg": "rgba(35, 73, 93, 0.06)",
      "label": "Azul Estuario"
    },
    "imageUrl": "/src/assets/images/cisne_cuello_negro_1796442429525.jpg",
    "svgUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/06%20CISNE%20DE%20CUELLO%20NEGRO%20FICHA%20VECTORIAL.svg",
    "svgLayout": {
      "tt": 168,
      "tx": 500,
      "bt": 948,
      "bx": 57,
      "bw": 900,
      "sc": 35,
      "ft": 1395,
      "fx": 500,
      "ht": 30,
      "headerX": 170,
      "textAlign": "left",
      "lineSpacing": 1.25,
      "hideText": false,
      "avoidZones": [
        {
          "x": 754,
          "y": 1254,
          "w": 172,
          "h": 111
        }
      ]
    },
    "taxonomy": {
      "order": "Anseriformes",
      "family": "Anatidae",
      "genus": "Cygnus",
      "species": "C. melancoryphus"
    },
    "iucn": {
      "code": "LC",
      "label": "Preocupación Menor"
    },
    "habitat": "Lagunas, esteros y humedales costeros de Cáhuil y Barrancas rodeados de totorales.",
    "diet": "Vegetación acuática sumergida que alcanza con su largo cuello.",
    "behavior": "Anda en parejas o pequeños grupos familiares; ave protegida.",
    "keyTrait": "Cuello Negro",
    "acoustic": {
      "description": "Silbido suave y grave emitido en contacto grupal sobre la superficie del estuario.",
      "durationSec": 4.4,
      "callType": "Llamado de contacto en laguna",
      "freqRangeHz": "0.6 – 1.8 kHz",
      "audioUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/06%20CISNE%20CUELLO%20NEGRO.mp3",
      "synthPreset": "cisne"
    },
    "fieldNote": "Elegante ave acuática de cuerpo blanco y cuello negro, con carúncula roja.",
    "unlockedByDefault": true,
    "frontDescription": "Elegante ave acuática de cuerpo blanco y cuello negro, con carúncula roja. | Hábitat: Lagunas, esteros y humedales costeros de Cáhuil y Barrancas rodeados de totorales. | Alimentación: Vegetación acuática sumergida que alcanza con su largo cuello. | Comportamiento: Anda en parejas o pequeños grupos familiares; ave protegida. | Rasgo clave: Cuello Negro"
  },
  {
    "id": "ANIDA-15",
    "plateNumber": "15",
    "commonName": "Loica",
    "scientificName": "Leistes loyca",
    "localities": [
      "Ciruelos",
      "Pañul",
      "Barrancas",
      "Punta de Lobos"
    ],
    "biome": "Praderas, campos y matorrales abiertos",
    "series": "Aves",
    "chromatic": {
      "primary": "#9f2d2d",
      "border": "rgba(159, 45, 45, 0.34)",
      "softBg": "rgba(159, 45, 45, 0.06)",
      "label": "Carmesí Pradera"
    },
    "imageUrl": "/src/assets/images/loica_1796442431542.jpg",
    "svgUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/15%20LOICA%20FICHA%20VECTORIAL.svg",
    "svgLayout": {
      "tt": 147,
      "bt": 948,
      "bx": 69,
      "bw": 900,
      "sc": 38,
      "fx": 500,
      "ht": 30,
      "headerX": 185,
      "lineSpacing": 1.25,
      "hideText": false
    },
    "taxonomy": {
      "order": "Passeriformes",
      "family": "Icteridae",
      "genus": "Leistes",
      "species": "L. loyca"
    },
    "iucn": {
      "code": "LC",
      "label": "Preocupación Menor"
    },
    "habitat": "Praderas de secano, campos de Ciruelos, Pañul y terrazas abiertas de Punta de Lobos.",
    "diet": "Semillas e insectos en el suelo.",
    "behavior": "El macho canta desde postes o arbustos altos para marcar territorio.",
    "keyTrait": "Pecho Rojo",
    "acoustic": {
      "description": "Canto aflautado y sostenido con inflexiones suaves ejecutado desde perchas altas.",
      "durationSec": 4.1,
      "callType": "Canto de percha en pradera",
      "freqRangeHz": "2.2 – 5.1 kHz",
      "audioUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/16%20LOICA.mp3",
      "synthPreset": "loica"
    },
    "fieldNote": "Ave de pecho rojo intenso en contraste con su dorso oscuro.",
    "unlockedByDefault": true,
    "frontDescription": "Ave de pecho rojo intenso en contraste con su dorso oscuro. | Hábitat: Praderas de secano, campos de Ciruelos, Pañul y terrazas abiertas de Punta de Lobos. | Alimentación: Semillas e insectos en el suelo. | Comportamiento: El macho canta desde postes o arbustos altos para marcar territorio. | Rasgo clave: Pecho Rojo"
  },
  {
    "id": "ANIDA-34",
    "plateNumber": "34",
    "commonName": "Gaviota Cáhuil",
    "scientificName": "Chroicocephalus maculipennis",
    "localities": [
      "Cáhuil",
      "Barrancas",
      "Pichilemu"
    ],
    "biome": "Litoral costero, salinas y humedales de Pichilemu",
    "series": "Aves",
    "chromatic": {
      "primary": "#3b6875",
      "border": "rgba(59, 104, 117, 0.34)",
      "softBg": "rgba(59, 104, 117, 0.06)",
      "label": "Salina Costera"
    },
    "imageUrl": "/src/assets/images/gaviota_cahuil_1796442430859.jpg",
    "svgUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/34%20GAVIOTA%20CAHUIL%20FICHA%20VECTORIAL.svg",
    "svgLayout": {
      "tt": 168,
      "tx": 500,
      "bt": 937,
      "bx": 100,
      "bw": 900,
      "sc": 35,
      "ft": 1395,
      "fx": 500,
      "ht": 30,
      "headerX": 205,
      "textAlign": "left",
      "lineSpacing": 1.25,
      "hideText": false,
      "avoidZones": [
        {
          "x": 734,
          "y": 1184,
          "w": 192,
          "h": 172
        }
      ]
    },
    "imageCropEdge": true,
    "taxonomy": {
      "order": "Charadriiformes",
      "family": "Laridae",
      "genus": "Chroicocephalus",
      "species": "C. maculipennis"
    },
    "iucn": {
      "code": "LC",
      "label": "Preocupación Menor"
    },
    "habitat": "Litoral costero, salinas de Cáhuil, desembocaduras y humedales de Pichilemu.",
    "diet": "Peces pequeños, crustáceos y moluscos en la orilla y cuarteles de sal.",
    "behavior": "Gregaria y migratoria; visita la costa y lagunas durante todo el año.",
    "keyTrait": "Capucha y Salinas",
    "acoustic": {
      "description": "Llamado nasal breve y vibrante en bandadas que sobrevuelan los cuarteles de sal.",
      "durationSec": 3.9,
      "callType": "Reclamo gregario de estuario",
      "freqRangeHz": "1.8 – 4.7 kHz",
      "audioUrl": "https://pub-34fe6b1e51fa4908bdbed0e03b3d0965.r2.dev/34%20GAVIOTA%20C%C3%81HUIL.mp3",
      "synthPreset": "gaviota"
    },
    "fieldNote": "Ave marina de plumaje blanco y grisáceo emblemática del humedal de Cáhuil.",
    "unlockedByDefault": true,
    "frontDescription": "Ave marina de plumaje blanco y grisáceo emblemática del humedal de Cáhuil. | Hábitat: Litoral costero, salinas de Cáhuil, desembocaduras y humedales de Pichilemu. | Alimentación: Peces pequeños, crustáceos y moluscos en la orilla y cuarteles de sal. | Comportamiento: Gregaria y migratoria; visita la costa y lagunas durante todo el año. | Rasgo clave: Capucha y Salinas"
  }
];
