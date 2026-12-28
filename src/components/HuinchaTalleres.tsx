import React from 'react';

export interface HuinchaItem {
  id: number;
  mensaje: string;
  url_accion: string | null;
  activo: number;
  actualizado_en?: string;
}

interface HuinchaTalleresProps {
  huincha: HuinchaItem | null;
}

function isSafeHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const HuinchaTalleres: React.FC<HuinchaTalleresProps> = ({ huincha }) => {
  if (!huincha || huincha.activo !== 1 || !huincha.mensaje.trim()) {
    return null;
  }

  const safeHref = isSafeHref(huincha.url_accion);
  const text = huincha.mensaje.trim();
  const segments = [0, 1, 2, 3];

  const renderGroup = (prefix: string, ariaHidden?: boolean) => (
    <div
      key={prefix}
      aria-hidden={ariaHidden}
      className="flex shrink-0 items-center gap-10 pr-10"
    >
      {segments.map((idx) => (
        <span
          key={`${prefix}-${idx}`}
          className="inline-flex items-center gap-3 whitespace-nowrap text-xs font-medium tracking-wide text-[#faf8f2]"
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#c8a642]"
            aria-hidden="true"
          />
          {safeHref ? (
            <a
              href={safeHref}
              target={safeHref.startsWith('http') ? '_blank' : undefined}
              rel={safeHref.startsWith('http') ? 'noopener noreferrer' : undefined}
              tabIndex={ariaHidden ? -1 : undefined}
              className="underline decoration-[#c8a642]/60 underline-offset-4 transition-colors hover:text-[#e7d598]"
            >
              {text}
            </a>
          ) : (
            <span>{text}</span>
          )}
        </span>
      ))}
    </div>
  );

  return (
    <div
      className="anida-marquee-shell relative w-full overflow-hidden border-b border-[#c8a642]/30 bg-[#1b362d] py-2 text-[#faf8f2]"
      role="region"
      aria-label="Anuncio destacado de talleres ANIDA"
    >
      <div className="anida-marquee-track">
        {renderGroup('g1', false)}
        {renderGroup('g2', true)}
      </div>
    </div>
  );
};
