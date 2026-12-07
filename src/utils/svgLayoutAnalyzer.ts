import type { SvgAvoidZone, SvgLayoutConfig } from '../types/species';

export interface SvgLayoutAnalysisResult {
  layout: SvgLayoutConfig;
  mainStartY: number;
  mainEndY: number;
  detectedZones: SvgAvoidZone[];
  summary: string;
}

interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function parsePathBBox(d: string): BBox | null {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return null;
  let i = 0;
  let cmd = 'M';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const add = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  const num = () => {
    const val = Number(tokens[i++]);
    return Number.isFinite(val) ? val : 0;
  };

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z' || cmd === 'z') {
        cx = sx;
        cy = sy;
        add(cx, cy);
        continue;
      }
    }
    if (cmd === 'M' || cmd === 'L') {
      cx = num();
      cy = num();
      if (cmd === 'M') {
        sx = cx;
        sy = cy;
        cmd = 'L';
      }
      add(cx, cy);
    } else if (cmd === 'm' || cmd === 'l') {
      cx += num();
      cy += num();
      if (cmd === 'm') {
        sx = cx;
        sy = cy;
        cmd = 'l';
      }
      add(cx, cy);
    } else if (cmd === 'H') {
      cx = num();
      add(cx, cy);
    } else if (cmd === 'h') {
      cx += num();
      add(cx, cy);
    } else if (cmd === 'V') {
      cy = num();
      add(cx, cy);
    } else if (cmd === 'v') {
      cy += num();
      add(cx, cy);
    } else if (cmd === 'C') {
      add(num(), num());
      add(num(), num());
      cx = num();
      cy = num();
      add(cx, cy);
    } else if (cmd === 'c') {
      add(cx + num(), cy + num());
      add(cx + num(), cy + num());
      cx += num();
      cy += num();
      add(cx, cy);
    } else if (cmd === 'S' || cmd === 'Q') {
      add(num(), num());
      cx = num();
      cy = num();
      add(cx, cy);
    } else if (cmd === 's' || cmd === 'q') {
      add(cx + num(), cy + num());
      cx += num();
      cy += num();
      add(cx, cy);
    } else if (cmd === 'T') {
      cx = num();
      cy = num();
      add(cx, cy);
    } else if (cmd === 't') {
      cx += num();
      cy += num();
      add(cx, cy);
    } else if (cmd === 'A') {
      i += 5;
      cx = num();
      cy = num();
      add(cx, cy);
    } else if (cmd === 'a') {
      i += 5;
      cx += num();
      cy += num();
      add(cx, cy);
    } else {
      i++;
    }
  }

  return minX <= maxX && minY <= maxY ? { minX, minY, maxX, maxY } : null;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

/**
 * Returns true if an RGB color represents ink or strong watercolor pigment
 * rather than parchment background or soft aged-paper tan stains.
 */
function isDrawingColorRgb(r: number, g: number, b: number): boolean {
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;
  // Dark ink outlines and shadows
  if (lum < 0.48) return true;
  // Distinct saturated watercolor pigment (greens, russets, blues, ochre plumage)
  if (lum < 0.72 && chroma >= 46) return true;
  return false;
}

function isParchmentHex(hex: string): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  return !isDrawingColorRgb(rgb[0], rgb[1], rgb[2]);
}

function computeLayoutFromGrid(
  grid: Uint16Array[],
  baseLayout?: Partial<SvgLayoutConfig>,
  cellThreshold = 1
): SvgLayoutAnalysisResult {
  // 1. Find top clearance for title (tt) scanning y=18..46 (180..460px), inner x=20..80
  let mainStartY = 230;
  for (let y = 18; y <= 46; y++) {
    let cnt = 0;
    for (let x = 20; x < 80; x++) {
      if (grid[y][x] >= cellThreshold) cnt++;
    }
    if (cnt >= 6) {
      mainStartY = y * 10;
      break;
    }
  }
  const suggestedTt = Math.max(118, Math.min(168, mainStartY - 82));

  // 2. Find bottom of primary central illustration (mainEndY):
  // Walk rows downward from y=50..108; if we hit a clean 5-row blank band (>=50px) after y=70, stop so
  // lower detached vignettes do not stretch mainEndY downward.
  let mainEndY = 780;
  let seenCentral = false;
  let blankRun = 0;
  for (let y = 46; y <= 108; y++) {
    let cnt = 0;
    for (let x = 18; x < 82; x++) {
      if (grid[y][x] >= cellThreshold) cnt++;
    }
    if (cnt >= 6) {
      seenCentral = true;
      blankRun = 0;
      mainEndY = (y + 1) * 10;
    } else if (seenCentral && y >= 70) {
      blankRun++;
      if (blankRun >= 5) break;
    }
  }
  const suggestedBt = Math.max(760, Math.min(1090, mainEndY + 26));

  // 3. Connected-component clustering in the lower text region (y = startRow..134, inner x = 9..90)
  // Bridges 1-cell gaps via 2-cell dilation neighborhood during flood fill so a single drawing
  // (like a nest+eggs or claw sketch) merges cleanly without merging distant ink splatters.
  const startRow = Math.min(128, Math.max(76, Math.floor((suggestedBt - 10) / 10)));
  const visited = Array.from({ length: 145 }, () => new Uint8Array(100));
  const rawComponents: Array<{ minX: number; minY: number; maxX: number; maxY: number; cells: number }> = [];

  for (let sy = startRow; sy <= 134; sy++) {
    for (let sx = 9; sx <= 90; sx++) {
      if (visited[sy][sx] || grid[sy][sx] < cellThreshold) continue;
      const queue: Array<[number, number]> = [[sx, sy]];
      visited[sy][sx] = 1;
      let minX = sx;
      let maxX = sx;
      let minY = sy;
      let maxY = sy;
      let cells = 0;

      while (queue.length > 0) {
        const [cx, cy] = queue.pop()!;
        cells++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 9 || nx > 90 || ny < startRow || ny > 134) continue;
            if (!visited[ny][nx] && grid[ny][nx] >= cellThreshold) {
              visited[ny][nx] = 1;
              queue.push([nx, ny]);
            }
          }
        }
      }

      // Filter out stray ink speckles and tiny isolated marks
      const boxW = (maxX - minX + 1) * 10;
      const boxH = (maxY - minY + 1) * 10;
      if (cells >= 12 && boxW >= 40 && boxH >= 40) {
        rawComponents.push({ minX, minY, maxX, maxY, cells });
      }
    }
  }

  // Keep up to 4 most significant secondary drawing zones sorted top-to-bottom
  const detectedZones: SvgAvoidZone[] = rawComponents
    .sort((a, b) => b.cells - a.cells)
    .slice(0, 4)
    .map((c) => {
      const pad = 16;
      const zx = Math.max(60, c.minX * 10 - pad);
      const zy = Math.max(suggestedBt - 10, c.minY * 10 - pad);
      const zw = Math.min(940 - zx, (c.maxX - c.minX + 1) * 10 + pad * 2);
      const zh = Math.min(1365 - zy, (c.maxY - c.minY + 1) * 10 + pad * 2);
      return {
        x: Math.round(zx),
        y: Math.round(zy),
        w: Math.round(zw),
        h: Math.round(zh),
      };
    })
    .filter((z) => z.w >= 50 && z.h >= 50)
    .sort((a, b) => a.y - b.y);

  const suggestedSc = suggestedBt > 980 ? 29 : suggestedBt > 890 ? 30 : 32;
  const preservedAlign = baseLayout?.textAlign ?? 'left';

  const layout: SvgLayoutConfig = {
    ...baseLayout,
    tt: suggestedTt,
    tx: baseLayout?.tx ?? 500,
    bt: suggestedBt,
    bx:
      baseLayout?.bx ??
      (preservedAlign === 'center' ? 500 : preservedAlign === 'right' ? 918 : 82),
    bw: 836,
    sc: suggestedSc,
    ft: baseLayout?.ft ?? 1395,
    fx: baseLayout?.fx ?? 500,
    textAlign: preservedAlign,
    lineSpacing: baseLayout?.lineSpacing ?? 1.26,
    hideText: false,
    avoidZones: detectedZones,
  };

  const describeZone = (z: SvgAvoidZone) => {
    const cx = z.x + z.w / 2;
    const pos = cx < 380 ? 'izquierda' : cx > 620 ? 'derecha' : 'centro';
    return `viñeta (${pos}, ${z.w}×${z.h} en Y=${z.y})`;
  };

  const summary =
    detectedZones.length > 0
      ? `Dibujo principal hasta Y=${mainEndY}; texto acomodado evitando ${detectedZones.map(describeZone).join(' y ')}.`
      : `Dibujo principal hasta Y=${mainEndY}; área inferior libre para texto completo (ancho 836px).`;

  return {
    layout,
    mainStartY,
    mainEndY,
    detectedZones,
    summary,
  };
}

/**
 * Inspects an Illustrator / vector SVG string and maps all dark ink & colored pigment
 * primitives onto a 100x145 occupancy grid (10px cells in 1000x1450 space)
 * to calculate optimal title Y, body start Y, font size, and secondary drawing avoidZones.
 */
export function analyzeSvgLayout(
  svgText: string,
  baseLayout?: Partial<SvgLayoutConfig>
): SvgLayoutAnalysisResult {
  const vbMatch = svgText.match(/viewBox=["']([^"']+)["']/i);
  let vx = 0;
  let vy = 0;
  let vw = 1000;
  let vh = 1450;

  if (vbMatch) {
    const nums = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (nums.length >= 4 && nums[2] > 0 && nums[3] > 0) {
      [vx, vy, vw, vh] = nums;
    }
  } else {
    const rootTag = svgText.match(/<svg([^>]*)>/i)?.[1] ?? '';
    const wRoot = Number.parseFloat(rootTag.match(/\swidth=["']([\d.]+)/i)?.[1] ?? '');
    const hRoot = Number.parseFloat(rootTag.match(/\sheight=["']([\d.]+)/i)?.[1] ?? '');
    if (Number.isFinite(wRoot) && wRoot > 50 && Number.isFinite(hRoot) && hRoot > 50) {
      vw = wRoot;
      vh = hRoot;
    }
  }

  // Identify light parchment / paper CSS classes to ignore background texture shapes
  const parchmentClasses = new Set<string>();
  const styleBlocks = svgText.match(/<style[\s\S]*?<\/style>/gi) ?? [];
  for (const block of styleBlocks) {
    const ruleRe = /([^{}]+)\{([^}]+)\}/g;
    let rm: RegExpExecArray | null;
    while ((rm = ruleRe.exec(block)) !== null) {
      const fillMatch = rm[2].match(/fill:\s*(#[0-9a-fA-F]{3,6}|none)/i);
      if (fillMatch && (fillMatch[1].toLowerCase() === 'none' || isParchmentHex(fillMatch[1]))) {
        rm[1].split(',').forEach((sel) => {
          const cls = sel.trim().replace(/^\./, '');
          if (cls) parchmentClasses.add(cls);
        });
      }
    }
  }

  // Strip non-visual containers and text labels
  const cleanSvg = svgText
    .replace(/<defs[\s\S]*?<\/defs>/gi, '')
    .replace(/<clipPath[\s\S]*?<\/clipPath>/gi, '')
    .replace(/<mask[\s\S]*?<\/mask>/gi, '')
    .replace(/<text[\s\S]*?<\/text>/gi, '');

  const grid = Array.from({ length: 145 }, () => new Uint16Array(100));
  let stampedCount = 0;

  const stampBBox = (b: BBox, isImage = false) => {
    const w = ((b.maxX - b.minX) / vw) * 1000;
    const h = ((b.maxY - b.minY) / vh) * 1450;
    // Ignore large background fills/borders and tiny ink-splatter dots
    if (!isImage && (w > 640 || h > 640)) return;
    if (isImage && w > 960 && h > 1350) return;
    if (w < 4 && h < 4) return;
    const x0 = Math.max(0, Math.floor((((b.minX - vx) / vw) * 1000) / 10));
    const x1 = Math.min(99, Math.floor((((b.maxX - vx) / vw) * 1000) / 10));
    const y0 = Math.max(0, Math.floor((((b.minY - vy) / vh) * 1450) / 10));
    const y1 = Math.min(144, Math.floor((((b.maxY - vy) / vh) * 1450) / 10));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        grid[y][x]++;
      }
    }
    stampedCount++;
  };

  const isParchmentAttr = (attrs: string): boolean => {
    const clsMatch = attrs.match(/class=["']([^"']+)["']/i);
    if (clsMatch) {
      const classes = clsMatch[1].trim().split(/\s+/);
      if (classes.length > 0 && classes.every((c) => parchmentClasses.has(c))) return true;
    }
    const fillMatch = attrs.match(/fill=["'](#[0-9a-fA-F]{3,6}|none)["']/i);
    if (fillMatch && (fillMatch[1].toLowerCase() === 'none' || isParchmentHex(fillMatch[1]))) {
      return true;
    }
    return false;
  };

  // Scan <path>
  const pathRe = /<path([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = pathRe.exec(cleanSvg)) !== null) {
    const attrs = m[1];
    if (isParchmentAttr(attrs)) continue;
    const dMatch = attrs.match(/\sd=["']([^"']+)["']/i);
    if (!dMatch) continue;
    const bbox = parsePathBBox(dMatch[1]);
    if (bbox) stampBBox(bbox);
  }

  // Scan <polygon> and <polyline>
  const polyRe = /<(?:polygon|polyline)([^>]*)>/gi;
  while ((m = polyRe.exec(cleanSvg)) !== null) {
    const attrs = m[1];
    if (isParchmentAttr(attrs)) continue;
    const ptsMatch = attrs.match(/points=["']([^"']+)["']/i);
    if (!ptsMatch) continue;
    const nums = ptsMatch[1].trim().split(/[\s,]+/).map(Number);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i + 1 < nums.length; i += 2) {
      const px = nums[i];
      const py = nums[i + 1];
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    if (minX <= maxX) stampBBox({ minX, minY, maxX, maxY });
  }

  // Scan <circle> and <ellipse>
  const circleRe = /<(?:circle|ellipse)([^>]*)>/gi;
  while ((m = circleRe.exec(cleanSvg)) !== null) {
    const attrs = m[1];
    if (isParchmentAttr(attrs)) continue;
    const cx = Number(attrs.match(/\scx=["']([^"']+)["']/i)?.[1] ?? 0);
    const cy = Number(attrs.match(/\scy=["']([^"']+)["']/i)?.[1] ?? 0);
    const r = Number(attrs.match(/\sr=["']([^"']+)["']/i)?.[1] ?? 0);
    const rx = Number(attrs.match(/\srx=["']([^"']+)["']/i)?.[1] ?? r);
    const ry = Number(attrs.match(/\sry=["']([^"']+)["']/i)?.[1] ?? r);
    if (rx > 0 && ry > 0) {
      stampBBox({ minX: cx - rx, minY: cy - ry, maxX: cx + rx, maxY: cy + ry });
    }
  }

  // Scan <rect> and <image>
  const rectRe = /<(rect|image)([^>]*)>/gi;
  while ((m = rectRe.exec(cleanSvg)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2];
    if (tag === 'rect' && isParchmentAttr(attrs)) continue;
    const xM = attrs.match(/\sx=["']([^"']+)["']/i);
    const yM = attrs.match(/\sy=["']([^"']+)["']/i);
    const wM = attrs.match(/\swidth=["']([^"']+)["']/i);
    const hM = attrs.match(/\sheight=["']([^"']+)["']/i);
    const x = xM ? Number(xM[1]) : 0;
    const y = yM ? Number(yM[1]) : 0;
    const w = wM ? Number(wM[1]) : 0;
    const h = hM ? Number(hM[1]) : 0;
    if (w > 0 && h > 0) {
      stampBBox({ minX: x, minY: y, maxX: x + w, maxY: y + h }, tag === 'image');
    }
  }

  if (stampedCount === 0) {
    return {
      ...computeLayoutFromGrid(grid, baseLayout, 1),
      summary: 'No se detectaron trazos complejos directamente; puedes ajustar las zonas manualmente.',
    };
  }

  return computeLayoutFromGrid(grid, baseLayout, 1);
}

/**
 * Browser-side visual analyzer: renders SVG text (with <text> elements stripped so
 * any built-in header/title inside the SVG isn't confused with artwork) to an offscreen
 * same-origin canvas via Blob URL so nested transforms, <use>, CSS styles, and embedded
 * raster <image>s are measured at their true rendered coordinates.
 */
export async function analyzeSvgInBrowser(
  svgText: string,
  baseLayout?: Partial<SvgLayoutConfig>
): Promise<SvgLayoutAnalysisResult> {
  const geometricFallback = analyzeSvgLayout(svgText, baseLayout);
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return geometricFallback;
  }

  const strippedSvg = svgText.replace(/<text[\s\S]*?<\/text>/gi, '');
  const blob = new Blob([strippedSvg], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);

  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('SVG image render failed'));
      img.src = blobUrl;
    });

    const W = 200;
    const H = 290;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return geometricFallback;

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);

    const data = ctx.getImageData(0, 0, W, H).data;
    const grid = Array.from({ length: 145 }, () => new Uint16Array(100));
    let activeCells = 0;

    for (let gy = 0; gy < 145; gy++) {
      for (let gx = 0; gx < 100; gx++) {
        let hits = 0;
        for (let dy = 0; dy < 2; dy++) {
          for (let dx = 0; dx < 2; dx++) {
            const px = gx * 2 + dx;
            const py = gy * 2 + dy;
            const off = (py * W + px) * 4;
            const r = data[off];
            const g = data[off + 1];
            const b = data[off + 2];
            const a = data[off + 3];
            if (a < 45) continue;
            if (isDrawingColorRgb(r, g, b)) {
              hits++;
            }
          }
        }
        if (hits >= 1) {
          grid[gy][gx] = hits;
          activeCells++;
        }
      }
    }

    if (activeCells < 80) {
      return geometricFallback;
    }

    return computeLayoutFromGrid(grid, baseLayout, 1);
  } catch {
    return geometricFallback;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}
