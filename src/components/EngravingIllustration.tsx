import React, { useEffect, useState } from 'react';
import type { EngravingVariant, SpeciesCardData } from '../types/species';
import { SvgPlateCompositor } from './SvgPlateCompositor';

interface EngravingIllustrationProps {
  variant: EngravingVariant;
  accentColor: string;
  commonName: string;
  svgUrl?: string;
  species?: SpeciesCardData;
  isLocked?: boolean;
  fallbackImageUrl?: string;
  fallbackCropEdge?: boolean;
}

export const EngravingIllustration: React.FC<EngravingIllustrationProps> = ({
  variant,
  accentColor,
  commonName,
  svgUrl,
  species,
  isLocked = false,
  fallbackImageUrl,
  fallbackCropEdge = false,
}) => {
  const [svgError, setSvgError] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setSvgError(false);
    setImgError(false);
  }, [svgUrl, fallbackImageUrl]);

  if (svgUrl && !svgError && species) {
    return (
      <SvgPlateCompositor
        species={species}
        svgUrl={svgUrl}
        isLocked={isLocked}
        onImageError={() => setSvgError(true)}
      />
    );
  }

  if (svgUrl && !svgError) {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-[#fffdf9] p-2">
        <img
          src={svgUrl}
          alt={isLocked ? 'Lámina bloqueada por descubrir' : `Lámina vectorial de ${commonName}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setSvgError(true)}
          className={`h-full w-full object-contain ${
            isLocked ? 'pointer-events-none grayscale brightness-[0.78] opacity-45' : ''
          }`}
          draggable={false}
        />
      </div>
    );
  }

  if (fallbackImageUrl && !imgError) {
    return (
      <img
        src={fallbackImageUrl}
        alt={isLocked ? 'Lámina bloqueada por descubrir' : `Lámina naturalista de ${commonName}`}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setImgError(true)}
        className={`h-full w-full object-cover object-center transition-transform duration-300 ${
          fallbackCropEdge ? 'scale-[1.09]' : ''
        } ${isLocked ? 'pointer-events-none grayscale brightness-[0.78] opacity-45' : ''}`}
        draggable={false}
      />
    );
  }

  return (
    <div
      className="relative flex h-full w-full items-center justify-center bg-[#fffdf9] p-5"
      role="img"
      aria-label={`Grabado naturalista de ${commonName}`}
    >
      <svg
        viewBox="0 0 280 340"
        className="h-full w-full max-h-[280px]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Archival plate frame */}
        <rect
          x="14"
          y="14"
          width="252"
          height="312"
          rx="4"
          stroke={accentColor}
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Coastal dryland flora backdrop */}
        <path
          d="M52 286C62 248 66 218 64 184M74 286C84 242 94 210 104 172M206 286C198 250 198 220 206 186M222 286C218 256 224 226 234 202"
          stroke="#1b362d"
          strokeOpacity="0.28"
          strokeWidth="1.4"
          strokeLinecap="round"
        />

        {variant === 'raptor' && (
          <g>
            <path
              d="M134 108C148 104 160 112 160 126C160 136 154 146 150 156C166 170 168 196 154 218L116 254L108 246L122 204C114 182 118 154 132 140C126 126 126 112 134 108Z"
              fill={accentColor}
              fillOpacity="0.2"
              stroke="#1b362d"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M158 120C168 120 174 126 171 134C166 130 162 130 158 130"
              fill="#c8a642"
              fillOpacity="0.5"
              stroke="#1b362d"
              strokeWidth="1.6"
            />
            <circle cx="148" cy="120" r="2.2" fill="#1b362d" />
            <path d="M136 216L134 252M148 214L150 252" stroke="#c8a642" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M88 254H194" stroke="#8c5a3c" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}

        {variant === 'songbird' && (
          <g>
            <path
              d="M152 126C164 124 174 132 174 144C178 158 170 184 146 196C124 206 106 196 104 178C110 158 132 146 144 138C144 130 146 127 152 126Z"
              fill={accentColor}
              fillOpacity="0.2"
              stroke="#1b362d"
              strokeWidth="1.9"
            />
            <path d="M174 138L194 141L174 146" fill="#1b362d" />
            <circle cx="164" cy="136" r="2" fill="#1b362d" />
            <path d="M110 190L82 222" stroke="#1b362d" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M136 198L134 236M148 196L150 236" stroke="#8c5a3c" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M88 242C122 232 162 234 198 224" stroke="#1b362d" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {variant === 'waterbird' && (
          <g>
            <path
              d="M168 144C180 144 186 154 184 166C194 180 186 210 152 216C118 222 88 210 86 192C86 174 114 164 146 166C154 156 158 144 168 144Z"
              fill={accentColor}
              fillOpacity="0.24"
              stroke="#1b362d"
              strokeWidth="1.9"
            />
            <path d="M184 154L214 158L184 164" fill="#8c5a3c" fillOpacity="0.7" stroke="#1b362d" strokeWidth="1.5" />
            <circle cx="174" cy="154" r="2.2" fill="#1b362d" />
            <path d="M68 222C102 228 178 228 214 222M84 234C116 239 166 239 198 234" stroke="#23495d" strokeOpacity="0.4" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        )}

        {variant === 'owl' && (
          <g>
            <path
              d="M118 118C124 106 156 106 162 118C172 138 172 192 154 222L140 248L126 222C108 192 108 138 118 118Z"
              fill={accentColor}
              fillOpacity="0.22"
              stroke="#1b362d"
              strokeWidth="1.9"
            />
            <circle cx="130" cy="130" r="8" fill="#fffdf9" stroke="#1b362d" strokeWidth="1.5" />
            <circle cx="150" cy="130" r="8" fill="#fffdf9" stroke="#1b362d" strokeWidth="1.5" />
            <circle cx="130" cy="130" r="3" fill="#c8a642" />
            <circle cx="150" cy="130" r="3" fill="#c8a642" />
            <path d="M137 136L140 145L143 136" fill="#1b362d" />
            <path d="M92 232H188" stroke="#8c5a3c" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        )}

        {variant === 'seabird' && (
          <g>
            <path
              d="M140 104C154 104 162 118 160 134C172 162 172 214 156 248H124C112 214 114 162 126 134C124 118 130 104 140 104Z"
              fill={accentColor}
              fillOpacity="0.24"
              stroke="#1b362d"
              strokeWidth="2"
            />
            <path d="M132 136C136 168 136 208 134 246" stroke="#fffdf9" strokeWidth="5" strokeLinecap="round" />
            <path d="M160 120L184 125L160 130" fill="#1b362d" />
            <circle cx="150" cy="118" r="2.2" fill="#fffdf9" />
            <path d="M116 164C102 186 98 208 106 222" stroke="#1b362d" strokeWidth="2" strokeLinecap="round" />
            <path d="M102 252H180" stroke="#23495d" strokeOpacity="0.45" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        )}

        {variant === 'mammal' && (
          <g>
            <path
              d="M94 218C90 186 112 158 148 158C178 158 196 174 202 194C210 198 214 206 208 214C196 224 166 226 136 224C114 224 98 224 94 218Z"
              fill={accentColor}
              fillOpacity="0.22"
              stroke="#1b362d"
              strokeWidth="1.9"
            />
            <ellipse cx="182" cy="158" rx="6" ry="9" fill={accentColor} fillOpacity="0.3" stroke="#1b362d" strokeWidth="1.5" />
            <circle cx="192" cy="176" r="2.3" fill="#1b362d" />
            <path d="M94 208C74 204 58 212 48 224" stroke="#1b362d" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M114 224L110 248M174 224L178 248" stroke="#1b362d" strokeWidth="2" strokeLinecap="round" />
            <path d="M74 250H216" stroke="#8c5a3c" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {variant === 'fox' && (
          <g>
            <path
              d="M92 208C96 180 120 166 154 168C170 156 178 142 190 144L216 156L192 168C186 184 182 204 176 220H164L162 198H126L120 220H108L108 198"
              fill={accentColor}
              fillOpacity="0.2"
              stroke="#1b362d"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path d="M174 146L170 126L184 142" fill={accentColor} fillOpacity="0.35" stroke="#1b362d" strokeWidth="1.6" />
            <path d="M94 198C70 194 52 210 46 226C64 232 84 222 96 208Z" fill={accentColor} fillOpacity="0.28" stroke="#1b362d" strokeWidth="1.7" />
            <circle cx="192" cy="154" r="2" fill="#1b362d" />
            <path d="M84 248H210" stroke="#8c5a3c" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
          </g>
        )}

        {variant === 'reptile' && (
          <g>
            <path
              d="M72 222C94 218 112 200 132 184C152 168 176 164 196 170C204 174 206 182 196 186C174 190 154 198 134 212C112 226 88 232 60 230"
              fill={accentColor}
              fillOpacity="0.24"
              stroke="#1b362d"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path d="M128 214L122 232M166 192L174 212" stroke="#1b362d" strokeWidth="2" strokeLinecap="round" />
            <circle cx="192" cy="176" r="2" fill="#1b362d" />
            <path d="M84 236C116 224 168 220 208 236" stroke="#8c5a3c" strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}

        {variant === 'amphibian' && (
          <g>
            <path
              d="M104 206C98 182 118 160 148 158C174 156 192 172 192 192C192 212 166 222 136 220C118 220 108 214 104 206Z"
              fill={accentColor}
              fillOpacity="0.26"
              stroke="#1b362d"
              strokeWidth="1.9"
            />
            <circle cx="170" cy="162" r="5" fill="#fffdf9" stroke="#1b362d" strokeWidth="1.6" />
            <circle cx="171" cy="162" r="2.2" fill="#1b362d" />
            <path d="M112 214C96 222 92 232 108 234M164 218L174 234" stroke="#1b362d" strokeWidth="2" strokeLinecap="round" />
            <path d="M74 238C110 244 172 244 210 238" stroke="#23495d" strokeOpacity="0.4" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        )}

        {/* Specimen scale line */}
        <line x1="94" y1="298" x2="186" y2="298" stroke={accentColor} strokeOpacity="0.55" strokeWidth="1" />
        <line x1="94" y1="294" x2="94" y2="302" stroke={accentColor} strokeOpacity="0.55" strokeWidth="1" />
        <line x1="186" y1="294" x2="186" y2="302" stroke={accentColor} strokeOpacity="0.55" strokeWidth="1" />
      </svg>
    </div>
  );
};
