import React from 'react';
import { ANIDA_A_PATH, ANIDA_WORDMARK_PATH } from './anidaPaths';

export type AnidaBrandTone = 'earth' | 'inverse' | 'badge';

interface AnidaIsotipoProps {
  size?: number;
  variant?: AnidaBrandTone;
  interactive?: boolean;
  isLoading?: boolean;
  className?: string;
}

const BIRD_BODY_D =
  'M 39.5,32.6 C 45.2,30.0 49.5,26.3 53.5,21.3 C 56.8,16.7 60.0,12.5 64.2,12.0 ' +
  'C 67.2,11.6 69.5,13.0 70.9,14.8 L 76.6,15.5 L 71.4,18.2 ' +
  'C 71.3,22.0 69.0,26.4 64.9,29.3 C 61.6,31.5 56.8,32.3 51.4,32.5 ' +
  'C 47.0,32.7 43.0,33.3 39.5,32.6 Z';

const BIRD_EYE_HOLE =
  'M 67.45,15.2 A 1.45,1.45 0 1,0 64.55,15.2 A 1.45,1.45 0 1,0 67.45,15.2 Z';

const BIRD_WING_HOLE =
  'M 48.2,28.8 C 53.6,27.2 58.2,24.6 61.4,21.5 C 62.0,20.9 62.9,21.8 62.2,22.5 ' +
  'C 58.8,25.8 54.0,28.5 48.5,30.1 C 47.8,30.3 47.5,29.0 48.2,28.8 Z';

export const ANIDA_ISOTIPO_BIRD_D = `${BIRD_BODY_D} ${BIRD_EYE_HOLE} ${BIRD_WING_HOLE}`;

/**
 * Isotipo oficial de ANIDA en tono café tierra (#5B4430):
 * - Uso reservado exclusivamente para estados de carga o espacios reducidos.
 */
export const AnidaIsotipo: React.FC<AnidaIsotipoProps> = ({
  size = 44,
  variant = 'earth',
  interactive = false,
  isLoading = false,
  className = '',
}) => {
  const isBadge = variant === 'badge';
  const toneColor = variant === 'inverse' ? '#fffdf9' : '#5B4430';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={isLoading ? 'status' : undefined}
      aria-label={isLoading ? 'Cargando ANIDA' : undefined}
      aria-hidden={isLoading ? undefined : true}
      className={`shrink-0 ${interactive ? 'group/anida overflow-visible' : ''} ${
        isLoading ? 'animate-pulse motion-reduce:animate-none' : ''
      } ${className}`}
    >
      {isBadge && (
        <rect
          x="4"
          y="4"
          width="112"
          height="112"
          rx="28"
          fill="#f7f4eb"
          stroke="#5B4430"
          strokeOpacity="0.28"
          strokeWidth="2.5"
        />
      )}

      <g transform={isBadge ? 'translate(60 60) scale(0.92) translate(-60 -60)' : undefined}>
        {/* Open naturalist ring */}
        <path
          d="M 78.5,20.0 A 44,44 0 1,1 45.0,19.2"
          stroke={toneColor}
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M 23.0,78.0 A 40.5,40.5 0 0,1 26.0,34.0"
          stroke={toneColor}
          strokeWidth="1.5"
          strokeOpacity="0.72"
          strokeLinecap="round"
        />
        <path
          d="M 97.0,44.0 A 40.5,40.5 0 0,1 89.0,86.0"
          stroke={toneColor}
          strokeWidth="1.5"
          strokeOpacity="0.72"
          strokeLinecap="round"
        />

        {/* Exact traced original ANIDA botanical 'A' */}
        <g transform="translate(34 35) scale(0.39)">
          <path fillRule="evenodd" clipRule="evenodd" d={ANIDA_A_PATH} fill={toneColor} />
        </g>

        {/* Perched native songbird in pure monochrome cutout */}
        <g
          className={
            interactive
              ? 'origin-[58px_26px] transition-transform duration-300 ease-out group-hover/anida:-translate-y-0.5 group-hover/anida:rotate-2 motion-reduce:transition-none'
              : undefined
          }
        >
          <path
            d="M 55.2,31.2 L 54.4,35.6 M 60.4,30.8 L 61.0,35.6"
            stroke={toneColor}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path fillRule="evenodd" clipRule="evenodd" d={ANIDA_ISOTIPO_BIRD_D} fill={toneColor} />
        </g>
      </g>
    </svg>
  );
};

interface AnidaWordmarkProps {
  variant?: 'earth' | 'inverse';
  showTagline?: boolean;
  className?: string;
}

/**
 * Logotipo tipográfico oficial de ANIDA en tono café tierra (#5B4430)
 * con bajada integrada CONOCER · AMAR · PROTEGER exactamente al ancho de ANIDA.
 */
export const AnidaWordmark: React.FC<AnidaWordmarkProps> = ({
  variant = 'earth',
  showTagline = true,
  className = 'w-[164px] h-auto',
}) => {
  const fill = variant === 'inverse' ? '#fffdf9' : '#5B4430';

  return (
    <svg
      viewBox={showTagline ? '0 0 551 210' : '0 0 551 160'}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="ANIDA - Conocer, Amar, Proteger"
      className={`block shrink-0 ${className}`}
    >
      <path fillRule="evenodd" clipRule="evenodd" d={ANIDA_WORDMARK_PATH} fill={fill} />
      {showTagline && (
        <text
          x="0"
          y="203"
          textLength="551"
          lengthAdjust="spacingAndGlyphs"
          fontFamily="'Plus Jakarta Sans', system-ui, -apple-system, sans-serif"
          fontWeight="700"
          fontSize="35"
          fill={fill}
        >
          CONOCER · AMAR · PROTEGER
        </text>
      )}
    </svg>
  );
};

interface AnidaLogoLockupProps {
  interactive?: boolean;
  isLoading?: boolean;
}

/**
 * Regla de marca ANIDA: nunca mostrar isotipo y logotipo juntos.
 * - En carga o espacios reducidos (< sm): solo Isotipo café tierra.
 * - En espacio normal (>= sm): solo Logotipo café tierra con bajada vectorial integrada al ancho de ANIDA.
 */
export const AnidaLogoLockup: React.FC<AnidaLogoLockupProps> = ({
  interactive = true,
  isLoading = false,
}) => {
  if (isLoading) {
    return (
      <div className="flex items-center py-0.5">
        <AnidaIsotipo size={44} variant="earth" interactive={interactive} isLoading />
      </div>
    );
  }

  return (
    <div className={interactive ? 'group/anida flex items-center' : 'flex items-center'}>
      <div className="sm:hidden">
        <AnidaIsotipo size={42} variant="earth" interactive={interactive} />
      </div>
      <div className="hidden sm:inline-flex">
        <h1 className="leading-none">
          <AnidaWordmark variant="earth" showTagline className="w-[178px] md:w-[196px] h-auto" />
        </h1>
      </div>
    </div>
  );
};
