import QRCode from 'qrcode';
import { ANIDA_ISOTIPO_BIRD_D } from '../components/AnidaBrand';
import { ANIDA_A_PATH } from '../components/anidaPaths';
import type { SpeciesCardData } from '../types/species';

export interface UserSighting {
  id: string;
  speciesId: string;
  commonName: string;
  scientificName: string;
  plateNumber: string;
  locality: string;
  lat: number;
  lng: number;
  observedAt: string;
  notes: string;
  source: 'gps' | 'manual';
  photoDataUrl?: string;
  soundSessionId?: string;
  synced?: boolean;
  albumCode?: string;
  explorerLabel?: string;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function sightingsToCsv(sightings: UserSighting[]): string {
  const headers = [
    'id',
    'fecha_iso',
    'especie_id',
    'lamina',
    'nombre_comun',
    'nombre_cientifico',
    'localidad',
    'latitud',
    'longitud',
    'origen',
    'notas',
  ];
  const rows = sightings.map((s) =>
    [
      s.id,
      s.observedAt,
      s.speciesId,
      s.plateNumber,
      s.commonName,
      s.scientificName,
      s.locality,
      s.lat.toFixed(6),
      s.lng.toFixed(6),
      s.source,
      s.notes,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return `\uFEFF${[headers.join(','), ...rows].join('\r\n')}`;
}

export function sightingsToGeoJson(sightings: UserSighting[]): string {
  const collection = {
    type: 'FeatureCollection',
    name: 'ANIDA_Avistamientos_Secano_Costero',
    features: sightings.map((s) => ({
      type: 'Feature',
      id: s.id,
      geometry: {
        type: 'Point',
        coordinates: [Number(s.lng.toFixed(6)), Number(s.lat.toFixed(6))],
      },
      properties: {
        speciesId: s.speciesId,
        plateNumber: s.plateNumber,
        commonName: s.commonName,
        scientificName: s.scientificName,
        locality: s.locality,
        observedAt: s.observedAt,
        notes: s.notes,
        source: s.source,
      },
    })),
  };
  return JSON.stringify(collection, null, 2);
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontBuilder: (size: number) => string,
  maxSize: number,
  minSize: number
): { size: number; text: string } {
  let size = maxSize;
  while (size >= minSize) {
    ctx.font = fontBuilder(size);
    if (ctx.measureText(text).width <= maxWidth) {
      return { size, text };
    }
    size -= 2;
  }
  ctx.font = fontBuilder(minSize);
  let clipped = text;
  while (clipped.length > 4 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1).trimEnd();
  }
  return {
    size: minSize,
    text: clipped.length < text.length ? `${clipped}…` : text,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / Math.max(1, img.height);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
  } else {
    drawW = w;
    drawH = w / imgRatio;
  }
  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawContainImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.width / Math.max(1, img.height);
  const boxRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  if (imgRatio > boxRatio) {
    drawW = w;
    drawH = w / imgRatio;
  } else {
    drawH = h;
    drawW = h * imgRatio;
  }
  const dx = x + (w - drawW) / 2;
  const dy = y + (h - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

async function loadSafeImageFromUrl(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (!url.startsWith('data:') && !url.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function normalizeSvgForCanvas(svgText: string): string {
  const viewBoxMatch = svgText.match(/viewBox=["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  const targetW = viewBoxMatch ? Math.round(Number.parseFloat(viewBoxMatch[1])) || 1000 : 1000;
  const targetH = viewBoxMatch ? Math.round(Number.parseFloat(viewBoxMatch[2])) || 1400 : 1400;

  return svgText.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    const cleaned = attrs
      .replace(/\bwidth\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\bheight\s*=\s*["'][^"']*["']/gi, '');
    return `<svg${cleaned} width="${targetW}" height="${targetH}">`;
  });
}

async function loadSpeciesEmblem(
  species: SpeciesCardData | null | undefined,
  isUnlocked: boolean
): Promise<{ img: HTMLImageElement; cleanup?: () => void } | null> {
  if (!species) return null;

  // Prefer photographic plate if unlocked and locally bundled
  if (isUnlocked && species.imageUrl && species.imageUrl.startsWith('/')) {
    const img = await loadSafeImageFromUrl(species.imageUrl);
    if (img) return { img };
  }

  if (species.svgUrl) {
    try {
      const res = await fetch(`/api?action=download-plate&id=${encodeURIComponent(species.id)}`);
      if (res.ok) {
        const rawSvg = await res.text();
        const normalizedSvg = normalizeSvgForCanvas(rawSvg);
        const blob = new Blob([normalizedSvg], { type: 'image/svg+xml;charset=utf-8' });
        const objectUrl = URL.createObjectURL(blob);
        const img = await loadSafeImageFromUrl(objectUrl);
        if (img && img.width > 0 && img.height > 0) {
          return { img, cleanup: () => URL.revokeObjectURL(objectUrl) };
        }
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      // Fallback below
    }
  }

  return null;
}

function drawAnidaIsotipoCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  mode: 'dark' | 'light'
) {
  const scale = size / 120;
  const toneColor = mode === 'dark' ? '#fffdf9' : '#1b362d';

  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(scale, scale);

  // Open naturalist ring
  ctx.strokeStyle = toneColor;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(60, 60, 44, -Math.PI * 0.36, Math.PI * 1.37, false);
  ctx.stroke();

  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(60, 60, 40.5, Math.PI * 0.85, Math.PI * 1.18, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(60, 60, 40.5, -Math.PI * 0.13, Math.PI * 0.22, false);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Exact traced original ANIDA botanical 'A'
  if (typeof Path2D !== 'undefined') {
    ctx.save();
    ctx.translate(34, 35);
    ctx.scale(0.39, 0.39);
    ctx.fillStyle = toneColor;
    ctx.fill(new Path2D(ANIDA_A_PATH), 'evenodd');
    ctx.restore();

    // Perch legs + monochrome bird with hollow eye/wing cutouts
    ctx.strokeStyle = toneColor;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(55.2, 31.2);
    ctx.lineTo(54.4, 35.6);
    ctx.moveTo(60.4, 30.8);
    ctx.lineTo(61.0, 35.6);
    ctx.stroke();

    ctx.fillStyle = toneColor;
    ctx.fill(new Path2D(ANIDA_ISOTIPO_BIRD_D), 'evenodd');
  }

  ctx.restore();
}

export interface FieldPostcardOptions {
  species?: SpeciesCardData | null;
  commonName?: string;
  scientificName?: string;
  plateNumber?: string;
  fieldNote?: string;
  isUnlocked: boolean;
  locality: string;
  observedAt: string;
  coordsLabel: string;
  notes?: string;
  customPhotoDataUrl?: string;
  detectionSource?: 'bioacoustic' | 'field';
  confidencePct?: number;
  shareUrl?: string;
  siteDisplayLabel?: string;
}

export async function generateFieldPostcardPng(options: FieldPostcardOptions): Promise<Blob> {
  const {
    species = null,
    isUnlocked,
    locality,
    observedAt,
    coordsLabel,
    notes,
    customPhotoDataUrl,
    detectionSource = 'field',
    confidencePct,
    shareUrl,
    siteDisplayLabel,
  } = options;

  const displayCommonName = (species?.commonName || options.commonName || 'Ave del Secano').trim();
  const displayScientificName = (
    species?.scientificName ||
    options.scientificName ||
    'Avistamiento registrado'
  ).trim();
  const displayPlateNumber = species?.plateNumber || options.plateNumber || '';
  const fallbackNote =
    species?.fieldNote ||
    options.fieldNote ||
    'Registro ciudadano de biodiversidad en el corredor del Secano Costero de O’Higgins.';

  const resolvedShareUrl =
    shareUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}/?tab=escuchar` : 'https://anida.cl');
  const resolvedHost = (() => {
    if (siteDisplayLabel) return siteDisplayLabel;
    try {
      const parsed = new URL(resolvedShareUrl);
      return parsed.host;
    } catch {
      return 'anida.cl';
    }
  })();

  const WIDTH = 1080;
  const HEIGHT = 1920;
  const MARGIN_X = 92;
  const CONTENT_W = WIDTH - MARGIN_X * 2; // 896px

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el lienzo 1080×1920.');
  }

  // 1. Warm archival parchment backdrop
  ctx.fillStyle = '#f7f4eb';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Double hairline editorial border
  ctx.strokeStyle = '#c8a642';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, WIDTH - 72, HEIGHT - 72);

  ctx.strokeStyle = '#e2dac8';
  ctx.lineWidth = 2;
  ctx.strokeRect(52, 52, WIDTH - 104, HEIGHT - 104);

  // 2. Top dark forest header band with ANIDA isotipo badge on the right
  ctx.fillStyle = '#1b362d';
  ctx.fillRect(52, 52, WIDTH - 104, 174);

  drawAnidaIsotipoCanvas(ctx, WIDTH - MARGIN_X - 54, 52 + 87, 108, 'dark');

  const headerTextMaxW = CONTENT_W - 134;
  const kickerText =
    detectionSource === 'bioacoustic'
      ? 'ANIDA · HALLAZGO BIOACÚSTICO · CONOCER · AMAR · PROTEGER'
      : 'ANIDA · POSTAL DE CAMPO · CONOCER · AMAR · PROTEGER';
  const fittedKicker = fitSingleLineText(
    ctx,
    kickerText,
    headerTextMaxW,
    (s) => `600 ${s}px "Plus Jakarta Sans", system-ui, sans-serif`,
    22,
    15
  );
  ctx.fillStyle = '#c8a642';
  ctx.font = `600 ${fittedKicker.size}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(fittedKicker.text, MARGIN_X, 114);

  const headerTitleText = displayPlateNumber
    ? `Lámina N° ${displayPlateNumber} · ${locality}`
    : `Registro de Campo · ${locality}`;
  const fittedHeader = fitSingleLineText(
    ctx,
    headerTitleText,
    headerTextMaxW,
    (s) => `700 ${s}px "Cormorant Garamond", Georgia, serif`,
    52,
    32
  );
  ctx.fillStyle = '#fffdf9';
  ctx.font = `700 ${fittedHeader.size}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(fittedHeader.text, MARGIN_X, 182);

  // 3. Hero Frame (Environment Photo + Species Medallion / Illustration)
  const frameX = MARGIN_X;
  const frameY = 264;
  const frameW = CONTENT_W;
  const frameH = 900;
  const pad = 18;
  const innerX = frameX + pad;
  const innerY = frameY + pad;
  const innerW = frameW - pad * 2;
  const innerH = frameH - pad * 2;

  ctx.fillStyle = '#fffdf9';
  ctx.fillRect(frameX, frameY, frameW, frameH);
  ctx.strokeStyle = '#d9cfba';
  ctx.lineWidth = 3;
  ctx.strokeRect(frameX, frameY, frameW, frameH);

  const photoImg = customPhotoDataUrl ? await loadSafeImageFromUrl(customPhotoDataUrl) : null;
  const emblem = await loadSpeciesEmblem(species, isUnlocked);

  try {
    if (photoImg) {
      // Draw real environment photograph cover-cropped cleanly
      drawCoverImage(ctx, photoImg, innerX, innerY, innerW, innerH);

      // Measured contrast scrim along bottom of photograph
      const scrimH = 190;
      const grad = ctx.createLinearGradient(0, innerY + innerH - scrimH, 0, innerY + innerH);
      grad.addColorStop(0, 'rgba(20, 37, 31, 0)');
      grad.addColorStop(0.55, 'rgba(20, 37, 31, 0.58)');
      grad.addColorStop(1, 'rgba(20, 37, 31, 0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(innerX, innerY + innerH - scrimH, innerW, scrimH);

      // Bottom-left photo caption inside scrim
      const badgeLabel =
        detectionSource === 'bioacoustic'
          ? confidencePct
            ? `DETECTADO POR BIOACÚSTICO ANIDA · ${confidencePct}%`
            : 'DETECTADO POR BIOACÚSTICO ANIDA'
          : 'FOTOGRAFÍA DE ENTORNO · AVISTAMIENTO';
      ctx.fillStyle = '#c8a642';
      ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(badgeLabel, innerX + 28, innerY + innerH - 64);

      const photoLocLine = `${locality} · Secano Costero O’Higgins`;
      ctx.fillStyle = '#fffdf9';
      ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(photoLocLine, innerX + 28, innerY + innerH - 28);

      // Optional bottom-right framed species plate medallion when unlocked & available
      if (emblem && isUnlocked) {
        const medW = 148;
        const medH = 196;
        const medX = innerX + innerW - medW - 22;
        const medY = innerY + innerH - medH - 22;
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#fffdf9';
        drawRoundedRectPath(ctx, medX, medY, medW, medH, 10);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = '#c8a642';
        ctx.lineWidth = 3;
        drawRoundedRectPath(ctx, medX, medY, medW, medH, 10);
        ctx.stroke();

        drawContainImage(ctx, emblem.img, medX + 8, medY + 8, medW - 16, medH - 16);
      }
    } else if (emblem) {
      // No user photo yet -> show archival naturalista plate
      ctx.fillStyle = '#faf7ee';
      ctx.fillRect(innerX, innerY, innerW, innerH);
      ctx.save();
      if (!isUnlocked) {
        ctx.filter = 'grayscale(0.7) contrast(0.9) opacity(0.68)';
      }
      drawContainImage(ctx, emblem.img, innerX + 20, innerY + 20, innerW - 40, innerH - 80);
      ctx.restore();

      ctx.fillStyle = 'rgba(27, 54, 45, 0.72)';
      ctx.textAlign = 'center';
      ctx.font = '500 21px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        detectionSource === 'bioacoustic'
          ? 'Escuchado en terreno · Agrega una foto de tu entorno antes de compartir'
          : 'Lámina de referencia · Adjunta una fotografía de tu avistamiento',
        WIDTH / 2,
        innerY + innerH - 24
      );
      ctx.textAlign = 'left';
    } else {
      // Clean ANIDA isotipo fallback (no broken image box)
      ctx.fillStyle = '#efe9d5';
      ctx.fillRect(innerX, innerY, innerW, innerH);

      drawAnidaIsotipoCanvas(ctx, WIDTH / 2, innerY + innerH * 0.40, 260, 'light');

      ctx.textAlign = 'center';
      ctx.fillStyle = '#1b362d';
      ctx.font = '700 44px "Cormorant Garamond", Georgia, serif';
      const centerTitle = fitSingleLineText(
        ctx,
        displayCommonName,
        innerW - 80,
        (s) => `700 ${s}px "Cormorant Garamond", Georgia, serif`,
        46,
        30
      );
      ctx.font = `700 ${centerTitle.size}px "Cormorant Garamond", Georgia, serif`;
      ctx.fillText(centerTitle.text, WIDTH / 2, innerY + innerH * 0.67);

      ctx.fillStyle = '#8c5a3c';
      ctx.font = 'italic 30px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(displayScientificName, WIDTH / 2, innerY + innerH * 0.73);

      ctx.fillStyle = 'rgba(27, 54, 45, 0.72)';
      ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(
        detectionSource === 'bioacoustic'
          ? `Identificación bioacústica${confidencePct ? ` (${confidencePct}% confianza)` : ''}`
          : 'Registro naturalista en terreno',
        WIDTH / 2,
        innerY + innerH * 0.81
      );
      ctx.textAlign = 'left';
    }
  } finally {
    emblem?.cleanup?.();
  }

  // 4. Zero-Overflow Species Title & Metadata Card
  let cursorY = frameY + frameH + 68;

  // Auto-size & wrap species common name so it NEVER overflows the right border
  let titleFontSize = 62;
  ctx.font = `700 ${titleFontSize}px "Cormorant Garamond", Georgia, serif`;
  let titleLines = wrapTextLines(ctx, displayCommonName, CONTENT_W);
  if (titleLines.length > 2 || ctx.measureText(titleLines[0] ?? '').width > CONTENT_W) {
    titleFontSize = 48;
    ctx.font = `700 ${titleFontSize}px "Cormorant Garamond", Georgia, serif`;
    titleLines = wrapTextLines(ctx, displayCommonName, CONTENT_W);
  }
  titleLines = titleLines.slice(0, 2);

  ctx.fillStyle = '#1b362d';
  ctx.font = `700 ${titleFontSize}px "Cormorant Garamond", Georgia, serif`;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, MARGIN_X, cursorY + idx * (titleFontSize + 4));
  });
  cursorY += (titleLines.length - 1) * (titleFontSize + 4) + 46;

  // Scientific name + optional detection pill text (unboxed typographic style)
  const sciLine =
    detectionSource === 'bioacoustic' && confidencePct
      ? `${displayScientificName}  ·  Bioacústico ${confidencePct}%`
      : displayScientificName;
  const fittedSci = fitSingleLineText(
    ctx,
    sciLine,
    CONTENT_W,
    (s) => `italic 600 ${s}px "Cormorant Garamond", Georgia, serif`,
    34,
    24
  );
  ctx.fillStyle = '#8c5a3c';
  ctx.font = `italic 600 ${fittedSci.size}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(fittedSci.text, MARGIN_X, cursorY);
  cursorY += 28;

  // Hairline divider
  ctx.strokeStyle = '#e2dac8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, cursorY);
  ctx.lineTo(WIDTH - MARGIN_X, cursorY);
  ctx.stroke();
  cursorY += 44;

  // Date, Locality, Coordinates
  const dateObj = new Date(observedAt);
  const formattedDate = Number.isNaN(dateObj.getTime())
    ? observedAt
    : dateObj.toLocaleDateString('es-CL', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

  ctx.fillStyle = '#1b362d';
  ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Localidad: ${locality}`, MARGIN_X, cursorY);
  cursorY += 38;

  ctx.fillText(`Fecha: ${formattedDate}`, MARGIN_X, cursorY);
  cursorY += 38;

  ctx.fillStyle = '#5c6b64';
  ctx.font = '500 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`Coordenadas: ${coordsLabel}`, MARGIN_X, cursorY);
  cursorY += 42;

  // Field Note (clamped cleanly above footer)
  const noteText =
    notes && notes.trim().length > 0 ? `Nota de campo: ${notes.trim()}` : fallbackNote;
  ctx.fillStyle = '#1b362d';
  ctx.font = '400 23px "Plus Jakarta Sans", system-ui, sans-serif';
  const noteLines = wrapTextLines(ctx, noteText, CONTENT_W).slice(0, 2);
  noteLines.forEach((line, idx) => {
    if (cursorY + idx * 32 < HEIGHT - 285) {
      ctx.fillText(line, MARGIN_X, cursorY + idx * 32);
    }
  });

  // 5. Viral Footer Banner with Scannable QR Code + ANIDA Web URL
  const footerY = HEIGHT - 252;
  const footerH = 200;
  ctx.fillStyle = '#1b362d';
  ctx.fillRect(52, footerY, WIDTH - 104, footerH);

  // Gold top hairline on footer
  ctx.fillStyle = '#c8a642';
  ctx.fillRect(52, footerY, WIDTH - 104, 4);

  // QR Code Tile
  const qrSize = 152;
  const qrX = MARGIN_X;
  const qrY = footerY + (footerH - qrSize) / 2;
  ctx.fillStyle = '#fffdf9';
  drawRoundedRectPath(ctx, qrX, qrY, qrSize, qrSize, 12);
  ctx.fill();

  try {
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, resolvedShareUrl, {
      width: qrSize - 16,
      margin: 1,
      color: {
        dark: '#1b362d',
        light: '#fffdf9',
      },
      errorCorrectionLevel: 'M',
    });
    ctx.drawImage(qrCanvas, qrX + 8, qrY + 8, qrSize - 16, qrSize - 16);
  } catch {
    // Graceful text fallback inside QR box if QR rendering fails
    ctx.fillStyle = '#1b362d';
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ANIDA', qrX + qrSize / 2, qrY + qrSize / 2 + 6);
    ctx.textAlign = 'left';
  }

  // Footer Viral Copy beside QR
  const textX = qrX + qrSize + 30;
  const textMaxW = WIDTH - MARGIN_X - textX;

  ctx.fillStyle = '#c8a642';
  ctx.font = '700 19px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('ESCUCHA E IDENTIFICA AVES EN VIVO', textX, footerY + 52);

  ctx.fillStyle = '#fffdf9';
  ctx.font = '700 38px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Bioacústico y Álbum ANIDA', textX, footerY + 96);

  const fittedHost = fitSingleLineText(
    ctx,
    resolvedHost,
    textMaxW,
    (s) => `600 ${s}px "Plus Jakarta Sans", system-ui, sans-serif`,
    22,
    16
  );
  ctx.fillStyle = '#e7efe9';
  ctx.font = `600 ${fittedHost.size}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(fittedHost.text, textX, footerY + 132);

  ctx.fillStyle = 'rgba(247, 244, 235, 0.78)';
  ctx.font = '400 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(
    'Escanea el QR para abrir el reconocedor bioacústico y explorar el Secano Costero',
    textX,
    footerY + 166,
    textMaxW
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('No se pudo generar la imagen PNG de la postal.'));
          return;
        }
        resolve(blob);
      },
      'image/png',
      0.95
    );
  });
}
