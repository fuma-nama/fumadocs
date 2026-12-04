import type { CSSProperties } from 'react';
import { File as Page } from 'lucide-react';
import { cn } from '@/lib/cn';
import { card } from '../write/pose';
import { chip } from './pose';
import m from './parts.module.css';

export function mm(n: number): string {
  return `calc(${n} * var(--mm))`;
}

function box(x: number, y: number, w: number, h: number): CSSProperties {
  return { left: mm(x), top: mm(y), width: mm(w), height: mm(h) };
}

/** a part you can plug into a layer's seat, printed with its maker's mark, a 24-unit path */
export interface Part {
  name: string;
  mark: string;
}

/** a part's sides under its top face, in its stock */
function Sides({ className }: { className: string }) {
  return (
    <>
      <span className={cn(className, m.right)} />
      <span className={cn(className, m.top)} />
      <span className={cn(className, m.bottom)} />
    </>
  );
}

const lid = { size: 32, top: 4, mark: 22 };

/**
 * A search engine's chip: a ceramic package in the body's tone with pin 1 cut off at its top left,
 * under a nickel lid engraved with the engine's mark, and laser-marked with its name
 */
export function Chip({ part }: { part: Part }) {
  const { size } = chip;
  const inset = (lid.size - lid.mark) / 2;
  return (
    <>
      <Sides className={m.ceramic} />
      <span className={cn(m.ceramic, m.package, 'absolute inset-0')}>
        <span
          className={cn(m.lid, 'absolute')}
          style={box((size - lid.size) / 2, lid.top, lid.size, lid.size)}
        >
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className={cn(m.engraving, 'absolute')}
            style={box(inset, inset, lid.mark, lid.mark)}
          >
            <path d={part.mark} />
          </svg>
        </span>
        <span
          className="absolute inset-x-0 text-center leading-none font-semibold tracking-[-0.01em] whitespace-nowrap text-(--legend)"
          style={{ top: mm(41), fontSize: mm(8.5) }}
        >
          {part.name}
        </span>
      </span>
    </>
  );
}

/** Write's card, printed with a content source instead of a page */
export function Card({ part }: { part: Part }) {
  return (
    <>
      <Sides className={m.stock} />
      <span className={cn(m.stock, m.print, 'absolute inset-0 overflow-hidden text-[#191917]')}>
        <svg
          aria-hidden
          viewBox="0 0 24 24"
          className="absolute fill-current"
          style={box(7, 7, 22, 22)}
        >
          <path d={part.mark} />
        </svg>
        <Page
          aria-hidden
          strokeWidth={1.8}
          className="absolute opacity-60"
          style={box(card.w - 15, 6, 9, 9)}
        />
        <span
          className="absolute leading-none font-semibold tracking-[-0.01em] whitespace-nowrap"
          style={{ left: mm(7), bottom: mm(7), fontSize: mm(10) }}
        >
          {part.name}
        </span>
      </span>
    </>
  );
}
