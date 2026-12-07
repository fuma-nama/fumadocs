'use client';
import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Command, CornerDownLeft, Search, Sun } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Preset } from './presets';
import { createScreen, layouts, type Screen, tabs, useScreen } from './screen';
import { Grille, Key, Led, mod, Scale } from '../../ui/material';
import { Hint, onlyNear } from '../../ui/stage';
import m from '../../ui/material.module.css';
import { clamp, Fader, Index, Selector, Turn } from './parts';

const zooms = [0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5];

/** the fader's scale: 21 ticks, every fifth longer */
let scale = '';
for (let i = 0; i <= 20; i++) scale += `M${i * 4.2} 0v${i % 5 === 0 ? 2.4 : 1.4}`;

/** the fader scrolls the screen; only it follows the scroll */
function Scroll({
  screen,
  onChange,
  onEngage,
  className,
}: {
  screen: Screen;
  onChange: (at: number) => void;
  onEngage: (active: boolean) => void;
  className: string;
}) {
  const scroll = useScreen(screen, 'scroll');
  return (
    <Fader
      label="Scroll"
      value={scroll}
      valueText={`${Math.round(scroll * 100)}%`}
      ticks={scale}
      onChange={onChange}
      onStep={(by) => onChange(clamp(scroll + by * 0.05, 1))}
      onEngage={onEngage}
      className={className}
    />
  );
}

type Part = 'theme' | 'layout' | 'tab' | 'scroll' | 'zoom';

const pad = (n: number) => String(n).padStart(2, '0');

interface MachineProps {
  presets: Preset[];
  pages: string[];
  version: string;
  className?: string;
}

export function Machine({ presets, pages, version, className }: MachineProps) {
  const screen = useMemo(() => createScreen(pages), [pages]);
  const ready = useScreen(screen, 'ready');
  const busy = useScreen(screen, 'busy');
  const dark = useScreen(screen, 'dark');
  // unbounded: the dial turns round and round, the preset is its detent modulo the presets
  const [turns, setTurns] = useState(0);
  const [layout, setLayout] = useState(0);
  const [tab, setTab] = useState(0);
  const [zoom, setZoom] = useState(3);
  const [on, setOn] = useState(true);
  const [themed, setThemed] = useState(false);
  const [engaged, setEngaged] = useState<Part | null>(null);
  const preset = presets[mod(turns, presets.length)];

  useEffect(() => {
    screen.show({ tab: tabs[tab].id, layout: layouts[layout].id, preset });
  }, [screen, tab, layout, preset]);

  function wake<A extends unknown[]>(act: (...args: A) => void) {
    return (...args: A) => {
      setOn(true);
      act(...args);
    };
  }

  function engage(part: Part) {
    return (active: boolean) =>
      setEngaged((current) => (active ? part : current === part ? null : current));
  }

  const lit = on && ready;
  // the home layout and the demos are a page each
  const paging = tab === 0 && layouts[layout].id !== 'home';
  let reading: ReactNode = version;
  if (engaged === 'theme') reading = pad(mod(turns, presets.length) + 1);
  else if (engaged === 'layout') reading = pad(layout + 1);
  else if (engaged === 'tab') reading = pad(tab + 1);
  else if (engaged === 'zoom') reading = Math.round(zooms[zoom] * 100);
  else if (engaged === 'scroll') reading = <Percent screen={screen} />;

  // lengths are 0.1 mm from the slab's top left; `max-sm:` is the phone's 150 mm portrait machine
  return (
    // a stage of its own, so the theme dial's hint draws once the machine is in view
    <div
      data-stage="hero"
      className={cn('relative w-3000 [--spacing:calc(var(--mm)/10)] max-sm:w-1500', className)}
    >
      <button
        type="button"
        aria-label="Power"
        aria-pressed={on}
        onClick={() => setOn(!on)}
        className={cn(
          m.switch,
          'absolute -top-20 left-2700 h-28 w-60 cursor-pointer outline-offset-2 outline-orange focus-visible:outline-2 max-sm:left-1200',
          'after:absolute after:-inset-x-20 after:-top-40 after:bottom-0',
        )}
      />
      <div className={cn(m.body, 'relative h-2420 rounded-[calc(var(--mm)*8)] max-sm:h-2720')}>
        <div
          className={cn(
            m.glass,
            'absolute top-100 left-100 h-1750 w-2800 rounded-[calc(var(--mm)*4)] max-sm:h-1700 max-sm:w-1300',
          )}
        >
          {/* The frame's width picks the docs' layout. From a 1440px page, the full desktop
              layout of 1280px, with its table of contents, at 7 to 9px on the screen (272 mm
              wide); below that, the 768px layout where its 14px text stays at least 10px, or a
              narrower one at 10px. On a phone's 122 mm frame, the smallest phone's 320px.
              `tan(atan2())` divides two lengths. */}
          <div
            ref={onlyNear}
            className={cn(
              'absolute inset-40 overflow-hidden rounded-[calc(var(--mm)*1.6)] transition-opacity duration-700 ease-out motion-reduce:transition-none',
              '[--fit:clamp(0.72,tan(atan2(var(--mm)*122,320px)),1)] sm:[--fit:clamp(0.72,tan(atan2(var(--mm)*272,768px)),1)] min-[90rem]:[--fit:min(1,tan(atan2(var(--mm)*272,1280px)))]',
              !lit && 'opacity-0',
            )}
            style={{ '--zoom': zooms[zoom] } as CSSProperties}
          >
            {/* operated from the panel: Tab goes from part to part, not through the page on screen */}
            <iframe
              ref={screen.mount}
              tabIndex={-1}
              title={
                tab === 0
                  ? `${layouts[layout].name} layout in the ${preset.name} theme`
                  : `${tabs[tab].name} demo in the ${preset.name} theme`
              }
              className="absolute top-0 left-0 h-[calc(100%/var(--fit)/var(--zoom))] w-[calc(100%/var(--fit)/var(--zoom))] origin-top-left scale-[calc(var(--fit)*var(--zoom))] border-0"
            />
          </div>
        </div>

        <div className="absolute top-1995 left-140 h-290 w-520 max-sm:top-1940">
          <div
            aria-hidden
            className={cn(
              m.glass,
              'absolute top-0 left-0 flex h-90 w-260 items-center justify-between rounded-[calc(var(--mm)*2.5)] px-27 text-[length:calc(var(--mm)*3.4)] leading-none tracking-[-0.01em]',
            )}
          >
            <span className={cn(!on && 'invisible')}>{reading}</span>
            <svg
              viewBox="-1 -1 2 2"
              className={cn(
                'size-13 fill-white/85 transition-opacity',
                (!lit || busy) && 'opacity-20',
              )}
            >
              <circle r={1} />
            </svg>
          </div>
          <Grille className="absolute top-183 left-0 h-84 w-310" />
          <Led on={lit} r={0.6} className="top-45 left-300" />
          <Selector
            value={tab}
            on={on}
            onChange={wake(setTab)}
            onEngage={engage('tab')}
            className="absolute top-0 left-336 h-90 w-188"
          />
          <Turn
            label="Zoom"
            value={zoom}
            count={zooms.length}
            text={`${Math.round(zooms[zoom] * 100)}%`}
            angle={(value) => (value - 3) * 26}
            onChange={wake(setZoom)}
            onEngage={engage('zoom')}
            className="top-225 left-430 size-130"
          >
            {(angle) => (
              <>
                <Scale count={7} sweep={156} radius={4.9} angle={angle} />
                <span className={cn(m.boss, m.encoderCollar, 'inset-32 [--h:0.8]')} />
                <span className={cn(m.boss, m.encoder, 'inset-42 [--h:5.2]')} />
              </>
            )}
          </Turn>
        </div>

        <Scroll
          screen={screen}
          onChange={wake(screen.scrollTo)}
          onEngage={engage('scroll')}
          className="absolute top-2088 left-869 h-111 w-880 max-sm:top-2033 max-sm:left-780 max-sm:w-580"
        />

        <div className="absolute top-1998 left-1902 h-264 w-958 max-sm:top-2320 max-sm:left-140 max-sm:w-1220">
          <Key
            label="Previous page"
            icon={ArrowLeft}
            disabled={!paging}
            onClick={wake(() => screen.step(-1))}
            className="top-42 left-42"
          />
          <Key
            label="Next page"
            icon={ArrowRight}
            disabled={!paging}
            onClick={wake(() => screen.step(1))}
            className="top-42 left-152"
          />
          <Key
            label="Dark mode"
            icon={Sun}
            aria-pressed={dark}
            onClick={wake(screen.flip)}
            className="top-42 left-262"
          />
          <Key
            label="Search shortcut"
            icon={Command}
            onClick={wake(() => screen.search(true))}
            className="top-42 left-372"
          />
          <Key
            label="Scroll down"
            wide
            onClick={wake(screen.scrollPage)}
            className="top-222 left-97"
          />
          <Key
            label="Enter"
            icon={CornerDownLeft}
            onClick={wake(screen.enter)}
            className="top-222 left-262"
          />
          <Key
            label="Search"
            icon={Search}
            onClick={wake(() => screen.search(false))}
            className="top-222 left-372"
          />
          <Turn
            label="Layout"
            value={layout}
            count={layouts.length}
            text={layouts[layout].name}
            angle={(value) => -75 + value * 30}
            onChange={wake(setLayout)}
            onEngage={engage('layout')}
            className="top-132 left-556 size-124 max-sm:left-818"
          >
            {(angle) => (
              <span className={cn(m.boss, m.knob, 'inset-0 [--h:1.3]')}>
                <Index size={12.4} at={4.7} r={0.42} angle={angle} className="fill-graphite" />
                <span className={cn(m.boss, m.knobCap, 'inset-31 [--h:6]')} />
              </span>
            )}
          </Turn>
          <Turn
            label="Theme"
            value={turns}
            count={presets.length}
            round
            text={preset.name}
            angle={(value) => value * 30}
            onChange={wake((value: number) => {
              setTurns(value);
              setThemed(true);
            })}
            onEngage={engage('theme')}
            className="top-132 left-828 size-260 max-sm:left-1090"
          >
            {(angle) => (
              <>
                <Scale count={31} sweep={300} radius={11.4} angle={angle} />
                <span className={cn(m.boss, m.collar, 'inset-66 [--h:0.8]')} />
                <span className={cn(m.boss, m.dial, 'inset-85 [--h:7.6]')} />
              </>
            )}
          </Turn>
          <Hint
            used={themed}
            className="top-132 left-828 size-290 -translate-1/2 rounded-full max-sm:left-1090"
          />
        </div>
      </div>
    </div>
  );
}

function Percent({ screen }: { screen: Screen }) {
  return Math.round(useScreen(screen, 'scroll') * 100);
}
