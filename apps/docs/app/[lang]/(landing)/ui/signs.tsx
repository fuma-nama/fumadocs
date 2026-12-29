import type { ReactNode } from 'react';
import { fine, heavy } from './story';

/** the family's signs on a 104 unit square: the Features moons, Write's, and the blog's tags */
export const signs: Record<string, ReactNode> = {
  openapi: (
    <>
      <path d="M48 18A34 34 0 0 0 48 86Z" fill="currentColor" />
      <path d="M56 18A34 34 0 0 1 56 86" {...fine} />
      <path d="M64 52H78" {...heavy} />
    </>
  ),
  asyncapi: (
    <>
      <clipPath id="moon-asyncapi">
        <circle cx={52} cy={52} r={34} />
      </clipPath>
      <g clipPath="url(#moon-asyncapi)" fill="currentColor">
        <rect x={18} y={0} width={18} height={104} />
        <rect x={41} y={0} width={13} height={104} />
        <rect x={58} y={0} width={9} height={104} />
        <rect x={71} y={0} width={6} height={104} />
        <rect x={80} y={0} width={6} height={104} />
      </g>
      <path d="M4 52H100" {...fine} />
    </>
  ),
  graphql: (
    <>
      <clipPath id="moon-graphql">
        <circle cx={52} cy={52} r={34} />
      </clipPath>
      <g clipPath="url(#moon-graphql)" fill="currentColor">
        <rect x={0} y={0} width={43} height={104} />
        <rect x={61} y={0} width={43} height={104} />
      </g>
      <g clipPath="url(#moon-graphql)" fill="currentColor" transform="translate(0 14)">
        <rect x={47} y={0} width={10} height={104} />
      </g>
      <path d="M52 4V100" {...fine} />
    </>
  ),
  blog: (
    <>
      <circle cx={40} cy={40} r={28} {...fine} />
      <circle cx={62} cy={62} r={32} fill="var(--paper)" />
      <circle cx={62} cy={62} r={28} fill="currentColor" />
    </>
  ),
  changelog: (
    <>
      <circle cx={52} cy={52} r={34} fill="currentColor" />
      <circle cx={38} cy={64} r={9} {...heavy} stroke="var(--paper)" />
      <circle cx={44} cy={59} r={20} {...heavy} stroke="var(--paper)" />
      <path d="M90 22A44 44 0 0 1 64 94" {...fine} />
    </>
  ),
  mdx: (
    <>
      <circle cx={62} cy={50} r={34} fill="currentColor" />
      <path d="M6 44V56" {...fine} />
      <path d="M6 50H28" {...heavy} />
      <path
        d="M31 50Q34.5 43 38 50T45 50T52 50T59 50T66 50T73 50T80 50T87 50"
        {...heavy}
        stroke="var(--paper)"
      />
      <path d="M6 94H62" {...fine} />
    </>
  ),
  factory: (
    <>
      <circle cx={52} cy={52} r={30} fill="currentColor" />
      <path d="M38 43H66M38 53H66M38 63H54" {...heavy} stroke="var(--paper)" />
      <path d="M52 8A44 44 0 0 1 96 52M52 96A44 44 0 0 1 8 52" {...fine} />
      <circle cx={96} cy={52} r={5} fill="currentColor" />
      <circle cx={8} cy={52} r={5} fill="currentColor" />
    </>
  ),
  feedback: (
    <>
      <path d="M18 58A34 34 0 0 0 86 58Z" fill="currentColor" />
      <path d="M18 46A34 34 0 0 1 86 46" {...heavy} />
      <path d="M4 52H100" {...fine} />
    </>
  ),
  llms: (
    <>
      <path d="M52 18A34 34 0 0 0 52 86Z" fill="currentColor" />
      <g fill="currentColor">
        <circle cx={62} cy={32} r={3} />
        <circle cx={62} cy={42} r={3} />
        <circle cx={62} cy={52} r={3} />
        <circle cx={62} cy={62} r={3} />
        <circle cx={62} cy={72} r={3} />
        <circle cx={72} cy={32} r={3} />
        <circle cx={72} cy={42} r={3} />
        <circle cx={72} cy={52} r={3} />
        <circle cx={72} cy={62} r={3} />
        <circle cx={72} cy={72} r={3} />
        <circle cx={82} cy={52} r={3} />
      </g>
      <path d="M52 18A34 34 0 0 1 52 86" {...fine} />
    </>
  ),
  og: (
    <>
      <circle cx={38} cy={52} r={28} fill="currentColor" />
      <circle cx={84} cy={52} r={12} fill="currentColor" />
      <path d="M38 24L84 40M38 80L84 64" {...fine} />
    </>
  ),
  story: (
    <>
      <circle cx={52} cy={52} r={30} fill="currentColor" />
      <path d="M58 46L70 34" {...heavy} stroke="var(--paper)" />
      <path d="M22.3 81.7A42 42 0 1 1 81.7 81.7" {...fine} />
    </>
  ),
};
