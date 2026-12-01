'use client';
import { type RefObject, useCallback, useRef, useState } from 'react';
import { Braces, Database, FileText } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Body, Hint, onlyNear, type Pose } from '../../ui/stage';
import { Board, Cartridge, Front, Switch, board, cartridge, light, mm } from './parts';
import { DEPTH, face, GAP, plate } from './pose';

const sources = {
  mdx: { name: 'Fumadocs MDX', icon: FileText },
  cms: { name: 'A CMS', icon: Database },
  own: { name: 'Your own source', icon: Braces },
};

type Source = keyof typeof sources;

const band = face.h - board.h;
const row = band + (board.h - cartridge.h) / 2;
const bays: Record<Source, number> = { mdx: 50, cms: 110, own: 170 };
const dock = 236;

// the plates cast the parts' shadows
const parts = cn(light, '[--mm:calc(var(--pw)*1px/300)] [&>*]:shadow-none!');

// as the hero's screen sends them
const args = { nav: { title: 'My Docs' } };

/** moves the display's story to a layout in place, as the hero's screen does */
function navigate(frame: HTMLIFrameElement, layout: string) {
  frame.contentWindow?.postMessage(
    { type: 'fumadocs-story:navigate', href: `/story/${layout}`, args },
    location.origin,
  );
}

// The frame loads as the scene nears the view: `loading="lazy"` starts frames thousands of pixels
// away. The knob moves its story in place: a new frame would leave the display empty as it loads.
function Display({ layout, ref }: { layout: string; ref: RefObject<HTMLIFrameElement | null> }) {
  const watch = useCallback(
    (frame: HTMLIFrameElement | null) => {
      if (!frame) return;
      ref.current = frame;
      const near = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return;
          near.disconnect();
          frame.src = `/story/${frame.dataset.layout}`;
        },
        { rootMargin: '100% 0px' },
      );
      near.observe(frame);
      const onMessage = (e: MessageEvent) => {
        if (e.source !== frame.contentWindow || e.origin !== location.origin) return;
        const { type, path } = (e.data ?? {}) as { type?: string; path?: string };
        if (type !== 'fumadocs-story:ready') return;
        frame.contentWindow?.postMessage({ type: 'fumadocs-story:args', args }, location.origin);
        // turned while it loaded
        const layout = frame.dataset.layout!;
        if (path !== `/story/${layout}`) navigate(frame, layout);
      };
      addEventListener('message', onMessage);
      return () => {
        ref.current = null;
        near.disconnect();
        removeEventListener('message', onMessage);
      };
    },
    [ref],
  );

  return (
    <div
      ref={onlyNear}
      className="absolute overflow-hidden bg-fd-background"
      style={{ left: mm(14), top: mm(14), width: mm(272), height: mm(167), borderRadius: mm(1.5) }}
    >
      {/* WebKit lays out the page of a zoomed frame at the zoomed size and draws it zoomed again, so
          the frame undoes the camera's zoom and is scaled instead */}
      <iframe
        ref={watch}
        data-layout={layout}
        title={`${layout} layout`}
        tabIndex={-1}
        className="pointer-events-none absolute top-0 left-0 h-[472px] w-[768px] origin-top-left scale-[calc(var(--camera-zoom)*tan(atan2(calc(var(--mm)*272),768px)))] border-0 [zoom:calc(1/var(--camera-zoom))]"
      />
    </div>
  );
}

const layouts = ['docs', 'notebook', 'flux', 'glass', 'spacious'];

export function Stack({ wide, tall }: { wide: Omit<Pose, 'h'>; tall: Omit<Pose, 'h'> }) {
  const [apart, setApart] = useState(true);
  const [seated, setSeated] = useState<Source>('mdx');
  const [layout, setLayout] = useState(0);
  const [used, setUsed] = useState(false);
  const display = useRef<HTMLIFrameElement>(null);
  const step = DEPTH + (apart ? GAP : 0);

  return (
    <>
      <Body
        wide={plate(wide)}
        tall={plate(tall)}
        depth={DEPTH}
        radius={8}
        push={0}
        className={parts}
      >
        <button
          type="button"
          role="switch"
          aria-checked={apart}
          aria-label="Take apart"
          onClick={() => {
            setApart(!apart);
            setUsed(true);
          }}
          className="absolute cursor-pointer rounded-[calc(var(--mm)*7)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
          style={{ left: mm(12), top: mm(band + (board.h - 14) / 2) }}
        >
          <Switch on={apart} />
        </button>
        <Hint
          used={used}
          className="rounded-full"
          style={{
            left: mm(12 - 2),
            top: mm(band + (board.h - 14) / 2 - 2),
            width: mm(34),
            height: mm(18),
          }}
        />
        {(Object.keys(sources) as Source[]).map((source) => (
          <span
            key={source}
            aria-hidden
            className="absolute rounded-[calc(var(--mm)*3)] bg-seat shadow-[inset_1px_1px_1.5px_rgb(var(--shade)/0.3),inset_-0.5px_-0.5px_0_var(--rim)]"
            style={{
              left: mm(bays[source] - 1),
              top: mm(row - 1),
              width: mm(cartridge.w + 2),
              height: mm(cartridge.h + 2),
            }}
          />
        ))}
        <span
          aria-hidden
          className="absolute rounded-[calc(var(--mm)*3)] bg-glass"
          style={{
            left: mm(dock - 1.5),
            top: mm(row - 1.5),
            width: mm(cartridge.w + 3),
            height: mm(cartridge.h + 3),
          }}
        />
        {(Object.keys(sources) as Source[]).map((source) => (
          <button
            key={source}
            type="button"
            aria-label={sources[source].name}
            aria-pressed={seated === source}
            onClick={() => setSeated(source)}
            className="absolute top-0 left-0 cursor-pointer rounded-[calc(var(--mm)*2.5)] transition-[translate] duration-500 ease-[cubic-bezier(0.6,0,0.25,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange motion-reduce:transition-none"
            style={{ translate: `${mm(seated === source ? dock : bays[source])} ${mm(row)}` }}
          >
            <Cartridge icon={sources[source].icon} />
          </button>
        ))}
      </Body>
      <Body
        wide={plate(wide)}
        tall={plate(tall)}
        depth={DEPTH}
        radius={8}
        push={step}
        from={DEPTH}
        shadow={false}
        className={parts}
      >
        <div className="absolute left-0" style={{ top: mm(band) }}>
          <Board seated />
        </div>
      </Body>
      <Body
        wide={plate(wide)}
        tall={plate(tall)}
        depth={DEPTH}
        radius={8}
        push={step * 2}
        from={DEPTH * 2}
        shadow={false}
        className={parts}
      >
        <Front />
        <Display ref={display} layout={layouts[layout]} />
        <span
          aria-live="polite"
          className="absolute flex items-center font-mono leading-none text-white/85"
          style={{ left: mm(16.5), top: mm(199), height: mm(9), fontSize: mm(3.2) }}
        >
          {layouts[layout]}
        </span>
        <button
          type="button"
          aria-label="Next layout"
          onClick={() => {
            const next = (layout + 1) % layouts.length;
            setLayout(next);
            if (display.current) navigate(display.current, layouts[next]);
          }}
          className="absolute cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange"
          style={{ left: mm(56.9 - 6.6), top: mm(221.4 - 6.6), width: mm(13.2), height: mm(13.2) }}
        />
      </Body>
    </>
  );
}
