import React, { useMemo } from 'react';
import type { SpeciesCardData, SvgLayoutConfig } from '../types/species';

export const DEFAULT_SVG_LAYOUT: SvgLayoutConfig = {
  tt: 147,
  bt: 827,
  bw: 840,
  sc: 29,
  ft: 1395,
  ht: 90,
  textAlign: 'left',
  lineSpacing: 1.28,
  hideText: false,
};

export function getDefaultHeaderText(species: SpeciesCardData): string {
  const romanMap: Record<string, string> = {
    '01': 'I', '02': 'II', '03': 'III', '04': 'IV', '05': 'V',
    '06': 'VI', '07': 'VII', '08': 'VIII', '09': 'IX', '10': 'X',
    '11': 'XI', '12': 'XII', '13': 'XIII', '14': 'XIV', '15': 'XV',
    '16': 'XVI', '17': 'XVII', '18': 'XVIII', '19': 'XIX', '20': 'XX',
    '21': 'XXI', '22': 'XXII', '23': 'XXIII', '24': 'XXIV', '25': 'XXV',
    '26': 'XXVI', '27': 'XXVII', '28': 'XXVIII', '29': 'XXIX', '30': 'XXX',
    '31': 'XXXI', '32': 'XXXII', '33': 'XXXIII', '34': 'XXXIV'
  };
  const numClean = species.plateNumber.replace(/\D/g, '').padStart(2, '0');
  const roman = romanMap[numClean] || species.plateNumber;
  return `LÁMINA ${roman} — ${species.series.toUpperCase()}`;
}

export function buildFrontPlateText(species: SpeciesCardData): string {
  if (species.frontDescription && species.frontDescription.trim().length > 0) {
    return species.frontDescription.trim();
  }
  const parts = [
    species.fieldNote,
    species.habitat ? `Hábitat: ${species.habitat}` : '',
    species.diet ? `Alimentación: ${species.diet}` : '',
    species.behavior ? `Comportamiento: ${species.behavior}` : '',
    species.keyTrait ? `Rasgo clave: ${species.keyTrait}` : '',
  ].filter(Boolean);
  return parts.join(' | ');
}

interface PositionedLine {
  text: string;
  x: number;
  y: number;
  boldPrefixLen: number;
}

export function splitFrontAndBackNotes(rawText: string): { front: string; backOnly: string } {
  const idx = rawText.indexOf('||');
  if (idx === -1) {
    return { front: rawText.trim(), backOnly: '' };
  }
  return {
    front: rawText.slice(0, idx).trim(),
    backOnly: rawText.slice(idx + 2).trim(),
  };
}

function getAvailableHorizontalSpan(
  baseLeft: number,
  baseRight: number,
  lineY: number,
  fontSize: number,
  avoidZones: Array<{ x: number; y: number; w: number; h: number }>
): { left: number; right: number; jumpToY: number | null } {
  const bandTop = lineY - fontSize * 0.85;
  const bandBottom = lineY + fontSize * 0.28;
  const overlapping = avoidZones.filter(
    (z) => z.w > 0 && z.h > 0 && bandBottom >= z.y && bandTop <= z.y + z.h
  );
  if (overlapping.length === 0) {
    return { left: baseLeft, right: baseRight, jumpToY: null };
  }

  let segments: Array<[number, number]> = [[baseLeft, baseRight]];
  let maxBottom = lineY;

  for (const z of overlapping) {
    const zLeft = z.x - 10;
    const zRight = z.x + z.w + 10;
    if (z.y + z.h > maxBottom) maxBottom = z.y + z.h;
    const nextSegments: Array<[number, number]> = [];
    for (const [sL, sR] of segments) {
      if (zRight <= sL || zLeft >= sR) {
        nextSegments.push([sL, sR]);
      } else {
        if (zLeft > sL) nextSegments.push([sL, zLeft]);
        if (zRight < sR) nextSegments.push([zRight, sR]);
      }
    }
    segments = nextSegments;
  }

  let best: [number, number] | null = null;
  let bestWidth = 0;
  for (const seg of segments) {
    const w = seg[1] - seg[0];
    if (w > bestWidth) {
      bestWidth = w;
      best = seg;
    }
  }

  if (!best || bestWidth < 170) {
    return { left: baseLeft, right: baseRight, jumpToY: maxBottom + fontSize * 1.05 };
  }

  return { left: best[0], right: best[1], jumpToY: null };
}

export function flowNaturalistLines(
  rawText: string,
  options: {
    bt: number;
    baseLeft: number;
    baseRight: number;
    align: 'left' | 'center' | 'right';
    sc: number;
    lineSpacing: number;
    footerY: number;
    avoidZones?: Array<{ x: number; y: number; w: number; h: number }>;
  }
): { lines: PositionedLine[]; effectiveSc: number } {
  const { front } = splitFrontAndBackNotes(rawText);
  const clean = front.replace(/\[(?:POS|LAYOUT):[^\]]+\]/g, '').trim();
  if (!clean) return { lines: [], effectiveSc: options.sc };

  const zones = options.avoidZones ?? [];
  const bullets = clean
    .split(' | ')
    .map((segment) => segment.trim())
    .filter(Boolean);

  const runFlow = (fontSize: number, spacingMult: number): PositionedLine[] => {
    const lineStep = fontSize * spacingMult;
    const positioned: PositionedLine[] = [];
    let curY = options.bt;

    for (const segment of bullets) {
      const words = `- ${segment}`.split(/\s+/).filter(Boolean);
      let idx = 0;
      let isFirstLineOfBullet = true;

      while (idx < words.length) {
        let span = getAvailableHorizontalSpan(
          options.baseLeft,
          options.baseRight,
          curY,
          fontSize,
          zones
        );
        let guard = 0;
        while (span.jumpToY !== null && guard < 8) {
          curY = span.jumpToY;
          span = getAvailableHorizontalSpan(
            options.baseLeft,
            options.baseRight,
            curY,
            fontSize,
            zones
          );
          guard++;
        }

        const spanWidth = Math.max(120, span.right - span.left);
        const maxChars = Math.max(12, Math.floor(spanWidth / (fontSize * 0.52)));
        let lineText = isFirstLineOfBullet ? '' : ' ';

        while (idx < words.length) {
          const candidate = lineText.trim().length === 0 ? `${lineText}${words[idx]}` : `${lineText} ${words[idx]}`;
          if (candidate.trim().length > maxChars && lineText.trim().length > 0) {
            break;
          }
          lineText = candidate;
          idx++;
        }

        const trimmed = lineText.trimStart();
        const lineContent = isFirstLineOfBullet ? trimmed : `  ${trimmed}`;
        const colonIdx = lineContent.indexOf(':');
        const boldPrefixLen =
          isFirstLineOfBullet && colonIdx > 0 && colonIdx < 24 ? colonIdx + 1 : 0;

        const lineX =
          options.align === 'center'
            ? (span.left + span.right) / 2
            : options.align === 'right'
              ? span.right
              : span.left;

        positioned.push({
          text: lineContent,
          x: Math.round(lineX),
          y: Math.round(curY),
          boldPrefixLen,
        });

        curY += lineStep;
        isFirstLineOfBullet = false;
      }
    }

    return positioned;
  };

  let effectiveSc = options.sc;
  let spacing = options.lineSpacing;
  let flow = runFlow(effectiveSc, spacing);
  const maxAllowedY = options.footerY - 46;

  // Gently scale down if dense notes would collide with the footer
  let attempts = 0;
  while (flow.length > 0 && flow[flow.length - 1].y > maxAllowedY && attempts < 4) {
    effectiveSc = Math.max(18, Math.round(effectiveSc * 0.91 * 10) / 10);
    spacing = Math.max(1.12, spacing * 0.96);
    flow = runFlow(effectiveSc, spacing);
    attempts++;
  }

  return { lines: flow, effectiveSc };
}

interface SvgPlateCompositorProps {
  species: SpeciesCardData;
  svgUrl: string;
  totalPlates?: number;
  isLocked?: boolean;
  overrideLayout?: SvgLayoutConfig;
  overrideCommonName?: string;
  overrideScientificName?: string;
  overrideDescription?: string;
  showDebugZones?: boolean;
  onImageError: () => void;
}

export const SvgPlateCompositor: React.FC<SvgPlateCompositorProps> = ({
  species,
  svgUrl,
  totalPlates = 34,
  isLocked = false,
  overrideLayout,
  overrideCommonName,
  overrideScientificName,
  overrideDescription,
  showDebugZones = false,
  onImageError,
}) => {
  const layout = overrideLayout ?? species.svgLayout ?? DEFAULT_SVG_LAYOUT;
  const commonName = (overrideCommonName ?? species.commonName).trim();
  const scientificName = (overrideScientificName ?? species.scientificName).trim();
  const descriptionText = overrideDescription ?? buildFrontPlateText(species);

  const align = layout.textAlign ?? 'left';
  const defaultTextX = align === 'center' ? 500 : align === 'right' ? 918 : 82;
  const textX = layout.bx !== undefined ? layout.bx : defaultTextX;
  const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
  const baseMult = layout.lineSpacing ?? 1.28;
  const titleX = layout.tx ?? 500;
  const footerX = layout.fx ?? 500;
  const footerY = layout.ft ?? 1395;

  const baseLeft =
    align === 'center'
      ? Math.max(60, 500 - layout.bw / 2)
      : align === 'right'
        ? Math.max(60, textX - layout.bw)
        : textX;
  const baseRight =
    align === 'center'
      ? Math.min(940, 500 + layout.bw / 2)
      : align === 'right'
        ? textX
        : Math.min(940, textX + layout.bw);

  const { lines, effectiveSc } = useMemo(
    () =>
      flowNaturalistLines(descriptionText, {
        bt: layout.bt,
        baseLeft,
        baseRight,
        align,
        sc: layout.sc,
        lineSpacing: baseMult,
        footerY,
        avoidZones: layout.avoidZones,
      }),
    [descriptionText, layout.bt, baseLeft, baseRight, align, layout.sc, baseMult, footerY, layout.avoidZones]
  );

  const titleFontSize = Math.min(
    96,
    Math.max(56, Math.floor(1480 / Math.max(1, commonName.length)))
  );

  const showOverlay = !isLocked && !layout.hideText;
  const resolvedHeaderText =
    layout.hideHeader || layout.headerText === ''
      ? ''
      : (layout.headerText?.trim() || getDefaultHeaderText(species));
  const avoidZones = layout.avoidZones ?? [];

  return (
    <div
      className="plate-protected relative flex h-full w-full items-center justify-center bg-[#f4ecdc] p-0 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="relative aspect-[1000/1450] h-full max-h-full max-w-full overflow-hidden bg-[#f4ecdc]">
        <img
          src={svgUrl}
          alt={isLocked ? 'Lámina bloqueada por descubrir' : `Lámina vectorial de ${commonName}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={onImageError}
          className={`plate-protected h-full w-full object-contain object-center select-none transition-all duration-300 pointer-events-none ${
            isLocked ? 'grayscale brightness-[0.78] opacity-45' : ''
          }`}
          draggable={false}
        />

        {(showOverlay || showDebugZones) && (
          <svg
            viewBox="0 0 1000 1450"
            preserveAspectRatio="xMidYMid meet"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {showDebugZones && (
              <g>
                <rect
                  x={baseLeft}
                  y={layout.bt - effectiveSc}
                  width={Math.max(40, baseRight - baseLeft)}
                  height={Math.max(80, footerY - 40 - (layout.bt - effectiveSc))}
                  fill="rgba(27, 54, 45, 0.05)"
                  stroke="#1b362d"
                  strokeWidth="2.5"
                  strokeDasharray="10 6"
                />
                {avoidZones.map((z, idx) => (
                  <g key={idx}>
                    <rect
                      x={z.x}
                      y={z.y}
                      width={z.w}
                      height={z.h}
                      rx="10"
                      fill="rgba(200, 166, 66, 0.22)"
                      stroke="#b45309"
                      strokeWidth="3"
                      strokeDasharray="8 5"
                    />
                    <text
                      x={z.x + 12}
                      y={z.y + 28}
                      fontFamily="'Plus Jakarta Sans', sans-serif"
                      fontSize="20"
                      fontWeight="700"
                      fill="#92400e"
                    >
                      Dibujo #{idx + 1}
                    </text>
                  </g>
                ))}
              </g>
            )}

            {showOverlay && (
              <>
                {resolvedHeaderText && (() => {
                  const hAlign = layout.headerAlign ?? 'center';
                  const hX =
                    layout.headerX !== undefined
                      ? layout.headerX
                      : hAlign === 'center'
                        ? 500
                        : hAlign === 'right'
                          ? 918
                          : 82;
                  const hAnchor = hAlign === 'center' ? 'middle' : hAlign === 'right' ? 'end' : 'start';
                  return (
                    <text
                      x={hX}
                      y={layout.ht ?? 90}
                      textAnchor={hAnchor}
                      fontFamily="'Plus Jakarta Sans', -apple-system, sans-serif"
                      fontSize="24"
                      fontWeight="700"
                      letterSpacing="2.5"
                      fill="#8c5a3c"
                    >
                      {resolvedHeaderText}
                    </text>
                  );
                })()}

                <text
                  x={titleX}
                  y={layout.tt}
                  textAnchor="middle"
                  fontFamily="'Plus Jakarta Sans', -apple-system, sans-serif"
                  fontSize={titleFontSize}
                  fontWeight="700"
                  letterSpacing="-1.5"
                  fill="#2b2118"
                >
                  {commonName}
                </text>

                <text
                  x={titleX}
                  y={layout.tt + 44}
                  textAnchor="middle"
                  fontFamily="'Cormorant Garamond', Georgia, serif"
                  fontStyle="italic"
                  fontSize="38"
                  fontWeight="600"
                  fill="#4a3b2c"
                >
                  {scientificName}
                </text>

                {lines.map((line, idx) => (
                  <text
                    key={idx}
                    x={line.x}
                    y={line.y}
                    textAnchor={anchor}
                    fontFamily="'Plus Jakarta Sans', -apple-system, sans-serif"
                    fontSize={effectiveSc}
                    fontWeight="500"
                    fill="#2b2118"
                  >
                    {line.boldPrefixLen > 0 ? (
                      <>
                        <tspan fontWeight="700">{line.text.slice(0, line.boldPrefixLen)}</tspan>
                        {line.text.slice(line.boldPrefixLen)}
                      </>
                    ) : (
                      line.text
                    )}
                  </text>
                ))}

                <text
                  x={footerX}
                  y={footerY}
                  textAnchor="middle"
                  fontFamily="'Plus Jakarta Sans', -apple-system, sans-serif"
                  fontSize="20"
                  fontWeight="700"
                  letterSpacing="2.5"
                  fill="#6b533b"
                >
                  COLECCIÓN ANIDA • LÁMINA N° {species.plateNumber} / {totalPlates}
                </text>
              </>
            )}
          </svg>
        )}
      </div>
    </div>
  );
};
