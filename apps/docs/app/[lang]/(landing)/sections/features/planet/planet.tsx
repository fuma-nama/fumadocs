'use client';
import { useId } from 'react';

export interface PlanetProps {
  /** The planet's name. */
  name: string;
  /** What the planet is made of. */
  type: 'terrestrial' | 'gas_giant' | 'ice_giant' | 'dwarf' | 'super_earth';
  /** Whether the planet has a ring system. */
  rings?: boolean;
}

const radius: Record<PlanetProps['type'], number> = {
  dwarf: 8,
  terrestrial: 11,
  super_earth: 13,
  ice_giant: 15,
  gas_giant: 17,
};

export function Planet({ name, type, rings = false }: PlanetProps) {
  const r = radius[type];
  const rx = r * 1.8;
  const ry = r * 0.45;
  const back = `M${-rx} 0A${rx} ${ry} 0 0 1 ${rx} 0`;
  const front = `M${-rx} 0A${rx} ${ry} 0 0 0 ${rx} 0`;
  const mask = useId();

  return (
    <figure className="flex items-center gap-3">
      <svg aria-hidden viewBox="-36 -24 72 48" className="h-12 w-18 shrink-0 overflow-visible">
        <g
          transform="rotate(-16)"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
        >
          {rings && (
            <mask id={mask}>
              <rect x={-36} y={-36} width={72} height={72} fill="white" />
              <path d={front} stroke="black" strokeWidth={8} />
            </mask>
          )}
          {rings && <path d={back} />}
          <circle
            r={r}
            fill="currentColor"
            stroke="none"
            mask={rings ? `url(#${mask})` : undefined}
          />
          {rings && <path d={front} />}
        </g>
      </svg>
      <figcaption className="grid gap-0.5">
        <span className="font-medium">{name}</span>
        <span className="text-xs text-fd-muted-foreground">{type.replace('_', ' ')}</span>
      </figcaption>
    </figure>
  );
}
