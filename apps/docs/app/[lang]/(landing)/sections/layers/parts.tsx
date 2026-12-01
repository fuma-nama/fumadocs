import type { CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Command,
  CornerDownLeft,
  FileInput,
  ListTree,
  type LucideIcon,
  Search,
  Sun,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import m from './parts.module.css';
import { face } from './pose';

export const light = m.light;

export function mm(n: number): string {
  return `calc(${n} * var(--mm))`;
}

function box(x: number, y: number, w: number, h = w): CSSProperties {
  return { position: 'absolute', left: mm(x), top: mm(y), width: mm(w), height: mm(h) };
}

function round(x: number, y: number, d: number): CSSProperties {
  return { ...box(x - d / 2, y - d / 2, d), borderRadius: '50%' };
}

function Scale({
  x,
  y,
  ring,
  r,
  dot,
  count,
  from,
  to,
}: Record<'x' | 'y' | 'ring' | 'r' | 'dot' | 'count' | 'from' | 'to', number>) {
  const dots = [];
  // engines differ in the last bits of sin and cos: rounded, the server's markup is the client's
  const fixed = (v: number) => Math.round(v * 1000) / 1000;
  for (let i = 0; i < count; i++) {
    const angle = ((from + ((to - from) * i) / (count - 1)) * Math.PI) / 180;
    dots.push(
      <circle
        key={i}
        cx={fixed(r * Math.sin(angle))}
        cy={fixed(-r * Math.cos(angle))}
        r={dot / 2}
      />,
    );
  }
  return (
    <svg
      viewBox={`${-ring / 2} ${-ring / 2} ${ring} ${ring}`}
      className="overflow-visible fill-graphite"
      style={round(x, y, ring)}
    >
      <circle
        r={ring / 2}
        fill="none"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
        className="stroke-graphite"
      />
      {dots}
    </svg>
  );
}

function Pictogram({ icon: Icon, size }: { icon: LucideIcon; size: number }) {
  return (
    <Icon strokeWidth={1.75} className="m-auto" style={{ width: mm(size), height: mm(size) }} />
  );
}

export const board = { w: 300, h: 58, y: 184 };

/** on the body's 10 mm margin, in line with the glass's edges and the panel band's edges */
export const holes = [
  [10, 194],
  [290, 194],
  [10, 232],
  [290, 232],
] as const;

/** a cartridge, its first `depth` mm in the board's dock when seated */
export const cartridge = { w: 56, h: 26, depth: 14 };

const dock = [board.w - cartridge.depth, (board.h - cartridge.h) / 2] as const;

const keys = [
  { x: 194.4, y: 203.4, icon: ArrowLeft },
  { x: 205.3, y: 203.4, icon: ArrowRight },
  { x: 216.4, y: 203.4, icon: Sun },
  { x: 216.4, y: 221.4, icon: CornerDownLeft },
];

export function Front() {
  return (
    <div
      className={cn(m.solid, 'relative')}
      style={
        { width: mm(face.w), height: mm(face.h), borderRadius: mm(8), '--t': 9 } as CSSProperties
      }
    >
      <span className="-z-10 rounded-full bg-orange" style={box(270, -2.2, 6, 4)} />
      <div className={m.glass} style={{ ...box(10, 10, 280, 175), borderRadius: mm(4.5) }}>
        <div
          style={{
            ...box(4, 4, 272, 167),
            borderRadius: mm(1.5),
            background:
              'linear-gradient(150deg, rgb(255 255 255 / 0.07), transparent 38%), color-mix(in oklab, var(--glass), white 4%)',
          }}
        />
      </div>
      {holes.map(([x, y]) => (
        <span key={`${x}-${y}`} className={m.seat} style={round(x, y, 5.8)}>
          <span className="bg-glass" style={round(2.9, 2.9, 2.2)} />
        </span>
      ))}

      <div className={m.glass} style={{ ...box(14, 199, 26, 9), borderRadius: mm(2.2) }}>
        <span className="bg-orange" style={round(23.4, 4.5, 1.3)} />
      </div>
      <span
        style={{
          ...box(14.4, 217.3, 25, 8),
          borderRadius: mm(4),
          background: `radial-gradient(circle, var(--graphite) ${mm(0.44)}, transparent calc(${mm(0.44)} + 0.5px)) 0 0 / ${mm(1.7)} ${mm(1.7)}`,
        }}
      />
      <span
        className="bg-[color-mix(in_oklab,var(--orange)_45%,var(--cap))]"
        style={round(44, 203.4, 1.4)}
      />
      <span className="bg-graphite" style={round(43.9, 221.4, 0.8)} />
      <span
        className="bg-[color-mix(in_oklab,var(--orange)_55%,var(--cap))]"
        style={round(49.7, 200, 1.1)}
      />
      {[53.3, 56.9, 60.5, 64.1].map((x) => (
        <span key={x} className="bg-graphite" style={round(x, 200, 1.1)} />
      ))}
      <span className="rounded-full bg-graphite" style={box(48.75, 204.8, 16.5, 2.4)} />
      <span
        className={cn(m.cap, m.thumb)}
        style={{ ...box(49, 204.3, 3.5, 3.4), borderRadius: mm(0.6), '--t': 1.5 } as CSSProperties}
      />
      <Scale x={56.9} y={221.4} ring={13.1} r={4.9} dot={0.6} count={7} from={-75} to={75} />
      <span className={m.cap} style={round(56.9, 221.4, 6.4)} />
      <span
        className="bg-graphite"
        style={{
          ...round(56.8, 221.3, 4.7),
          boxShadow: 'inset 0.5px 0.5px 0 rgb(255 255 255 / 0.25)',
        }}
      />

      <span
        className="bg-graphite"
        style={{ ...box(86.9, 211.9, 87.8, 0.8), borderRadius: mm(0.4) }}
      />
      <span
        style={{
          ...box(88.8, 216.9, 84.6, 2.2),
          background: `repeating-linear-gradient(to right, var(--graphite) 0 1px, transparent 1px ${mm(21)}) 0 0 / 100% 100%, repeating-linear-gradient(to right, var(--graphite) 0 1px, transparent 1px ${mm(4.2)}) 0 0 / 100% ${mm(1.3)} no-repeat`,
        }}
      />
      <span
        className={cn(m.cap, 'flex')}
        style={{ ...box(111.6, 208.7, 3.7, 7.9), borderRadius: mm(0.8), '--t': 2 } as CSSProperties}
      >
        <span className="m-auto rounded-full bg-orange" style={{ width: mm(0.5), height: mm(5) }} />
      </span>

      {keys.map(({ x, y, icon }) => (
        <span key={`${x}-${y}`} className={cn(m.cap, 'flex text-ink')} style={round(x, y, 8.6)}>
          <Pictogram icon={icon} size={4} />
        </span>
      ))}
      <span className={m.cap} style={{ ...box(190.2, 217.1, 19.3, 8.6), borderRadius: mm(4.3) }} />
      <span className={cn(m.glass, 'flex text-white')} style={round(227.3, 203.4, 8.6)}>
        <Pictogram icon={Command} size={4} />
      </span>
      <span
        className="flex bg-orange text-on-orange shadow-[0_0_0_0.75px_rgb(var(--shade)/0.35),1px_1.5px_2px_rgb(var(--shade)/0.25)]"
        style={round(227.3, 221.4, 8.6)}
      >
        <Pictogram icon={Search} size={4} />
      </span>
      <span className={m.cap} style={{ ...round(245.8, 213.1, 12.5), '--t': 4 } as CSSProperties} />
      <span className={m.cap} style={{ ...round(245.6, 212.9, 6.2), '--t': 3 } as CSSProperties} />
      <span className="bg-orange" style={round(243.1, 208.6, 0.9)} />
      <Scale x={273} y={212.2} ring={26.25} r={10.9} dot={0.55} count={31} from={-150} to={150} />
      <span className={m.cap} style={{ ...round(273, 212.2, 12.5), '--t': 3 } as CSSProperties} />
      <span
        className="bg-orange shadow-[inset_0.75px_0.75px_0_rgb(255_255_255/0.3),1px_2px_3px_rgb(var(--shade)/0.3)]"
        style={round(272.8, 212, 9)}
      />
    </div>
  );
}

const middle = board.h / 2;

const contacts = [-8, -4, 0, 4, 8];

/** one for each framework Fumadocs runs on */
const adapters = [true, false, false, false, false];

export function Board({ seated }: { seated: boolean }) {
  const pinholes = [];
  for (let i = 0; i < 8; i++)
    for (const row of [-1.27, 1.27])
      pinholes.push(<circle key={`${i}${row}`} cx={17.6 + i * 2.54} cy={middle + row} r={0.5} />);
  const comb = [];
  for (let i = 0; i < 24; i++)
    comb.push(<rect key={i} x={121.9 + i * 2.4} y={9} width={1} height={2} rx={0.2} />);

  return (
    <div
      className={cn(m.solid, 'relative')}
      style={
        { width: mm(board.w), height: mm(board.h), borderRadius: mm(4), '--t': 3 } as CSSProperties
      }
    >
      {holes.map(([x, y]) => (
        <span
          key={`${x}-${y}`}
          className={m.boss}
          style={{ ...round(x, y - board.y, 7), '--t': 1.2 } as CSSProperties}
        >
          <span className={m.hole} style={round(3.5, 3.5, 2.6)} />
        </span>
      ))}
      <span className={m.glass} style={{ ...box(120, 8, 60, 4), borderRadius: mm(0.8) }} />
      <svg
        aria-hidden
        viewBox={`0 0 ${board.w} ${board.h}`}
        className="absolute inset-0 size-full fill-(--hole)"
      >
        {pinholes}
        <g className="fill-(--metal)">{comb}</g>
      </svg>
      <span className={m.glass} style={{ ...box(44, middle - 4.5, 13.7, 9), borderRadius: mm(1) }}>
        {adapters.map((on, i) => (
          <span
            key={i}
            className="bg-white/8"
            style={{ ...box(1.4 + i * 2.54, 1.5, 1.3, 6), borderRadius: mm(0.3) }}
          >
            <span
              className={m.key}
              style={
                {
                  ...box(0, on ? 3.4 : 0, 1.3, 2.6),
                  borderRadius: mm(0.3),
                  '--cap': 'var(--metal)',
                  '--t': 0.4,
                } as CSSProperties
              }
            />
          </span>
        ))}
      </span>
      <span
        className={cn(m.key, 'flex text-ink')}
        style={{ ...round(142, middle, 11), '--t': 1.2 } as CSSProperties}
      >
        <Pictogram icon={ListTree} size={4.4} />
      </span>
      <span
        className={cn(m.key, 'flex text-ink')}
        style={{ ...round(156, middle, 11), '--t': 1.2 } as CSSProperties}
      >
        <Pictogram icon={Search} size={4.4} />
      </span>
      <span className={m.slot} style={{ ...box(245, middle - 9, 2, 18), borderRadius: mm(1) }} />
      <span
        className={cn(m.key, 'transition-[translate] duration-200 ease-[ease]')}
        style={
          {
            ...box(244.3, middle - 9, 3.4, 7),
            borderRadius: mm(1.7),
            translate: seated ? `0 ${mm(11)}` : '0 0',
            '--cap': 'var(--orange)',
            '--t': 1.6,
          } as CSSProperties
        }
      />
      <span
        className={cn(m.boss, 'flex text-ink')}
        style={{ ...round(271, middle, 18), '--t': 2.5 } as CSSProperties}
      >
        <Pictogram icon={FileInput} size={4} />
      </span>
      <span className={m.hole} style={round(284, middle - 14, 1.8)}>
        <span
          className={cn(m.fade, 'absolute inset-0 rounded-full bg-orange')}
          style={{ opacity: seated ? 1 : 0 }}
        />
      </span>
      <span
        className={m.slot}
        style={{
          ...box(dock[0], dock[1] - 1, cartridge.depth, cartridge.h + 2),
          borderRadius: `${mm(1)} 0 0 ${mm(1)}`,
        }}
      >
        {contacts.map((y) => (
          <span
            key={y}
            className="bg-(--metal) shadow-[0.5px_0.5px_0_rgb(var(--shade)/0.4)]"
            style={{ ...box(0.3, cartridge.h / 2 + 1 + y - 0.55, 1.6, 1.1), borderRadius: mm(0.3) }}
          />
        ))}
      </span>
    </div>
  );
}

export function Cartridge({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <div
      className={cn(m.solid, 'relative')}
      style={
        {
          width: mm(cartridge.w),
          height: mm(cartridge.h),
          borderRadius: mm(2.5),
          '--t': 4,
        } as CSSProperties
      }
    >
      {contacts.map((y) => (
        <span
          key={y}
          className={m.hole}
          style={{ ...box(1.4, cartridge.h / 2 + y - 0.55, 2.6, 1.1), borderRadius: mm(0.3) }}
        />
      ))}
      <span className={m.groove} style={box(cartridge.depth, 2.5, 0.4, cartridge.h - 5)} />
      <span
        className={cn(m.seat, 'flex text-graphite/60')}
        style={{ ...box(18, 4, 22, cartridge.h - 8), borderRadius: mm(1.5) }}
      >
        <Icon strokeWidth={1.5} className="m-auto" style={{ width: mm(6), height: mm(6) }} />
      </span>
      <span
        style={{
          ...box(44.5, 4, 7.8, cartridge.h - 8),
          background: `linear-gradient(to right, var(--rim) 0 ${mm(0.35)}, transparent 0 ${mm(1.1)}, rgb(var(--shade) / 0.22) 0 ${mm(1.45)}, transparent 0) 0 0 / ${mm(2.6)} 100% repeat-x`,
        }}
      />
    </div>
  );
}

export function Switch({ on }: { on: boolean }) {
  return (
    <span
      className={cn(m.solid, 'relative block')}
      style={{ width: mm(30), height: mm(14), borderRadius: mm(7), '--t': 5 } as CSSProperties}
    >
      <span className={m.seat} style={{ ...box(5, 4.6, 16, 4.8), borderRadius: mm(2.4) }} />
      <span
        className={cn(m.cap, m.thumb, 'transition-[translate] duration-300 ease-[ease]')}
        style={
          {
            ...box(5.4, 3.6, 7.2, 6.8),
            borderRadius: mm(1.6),
            translate: on ? `${mm(8)} 0` : '0 0',
            '--t': 2.5,
          } as CSSProperties
        }
      />
      <span className={on ? 'bg-orange' : m.seat} style={round(25.4, 7, 2)} />
    </span>
  );
}
