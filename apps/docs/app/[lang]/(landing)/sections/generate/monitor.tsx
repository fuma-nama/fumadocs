'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Grille, Key } from '../../ui/material';
import m from '../../ui/material.module.css';
import { Body, Hint, onlyNear, type Pose, Screen } from '../../ui/stage';
import { ADDED, field, path } from './demo';
import type { FrameMessage, FrameState, Header } from './frame';
import s from './monitor.module.css';

export function Monitor({ wide, tall, file }: { wide: Pose; tall: Pose; file: string }) {
  // the server renders the final revision, the state without script or motion
  const [revision, setRevision] = useState(ADDED);
  const [pressed, setPressed] = useState(false);
  /** the frame shows its first state and, if the scene moves, the card is seen */
  const [on, setOn] = useState(false);
  const added = revision % 2 === 0;
  const sync = useRef<((revision: number) => void) | null>(null);

  // The frame loads as the scene nears the view and shows the revision it's given. The landing
  // keeps the scene: when it's seen, when the demo stops, and where the schema's header is.
  const frame = useCallback((element: HTMLIFrameElement | null) => {
    if (!element) return;
    const card = element.closest<HTMLElement>('[data-stage]')!;
    const state: FrameState = {
      type: 'generate:state',
      revision: ADDED,
      armed: card.hasAttribute('data-armed'),
      seen: false,
      drill: false,
    };
    let hello = false;
    let ready = false;
    let header: Header | undefined;
    let stopped = false;
    let start: number | undefined;
    let land: number | undefined;
    let watcher: IntersectionObserver | undefined;

    const post = (next: Partial<FrameState>) => {
      Object.assign(state, next);
      if (hello) element.contentWindow?.postMessage(state, location.origin);
    };
    sync.current = (revision) => post({ revision });

    const stop = () => {
      stopped = true;
      clearTimeout(start);
      clearTimeout(land);
      watcher?.disconnect();
      if (state.drill) post({ drill: false });
    };

    // Opening the schema scrolls its header into view, and the scroll reaches the landing: the
    // frame opens it only while the header is whole in view, clear of its scroll margin. WebKit's
    // observer misplaces what the monitor's 3D pose draws, so this watches the card, flat on the
    // page, in a viewport moved by the header's place in it.
    const drill = () => {
      if (!header || stopped) return;
      const box = card.getBoundingClientRect();
      const screen = element.getBoundingClientRect();
      const scale = screen.height / header.viewport;
      const top = screen.top + (header.top - header.margin) * scale;
      const bottom = screen.top + header.bottom * scale;
      watcher = new IntersectionObserver(
        ([entry]) => post({ drill: entry.intersectionRatio === 1 }),
        { rootMargin: `${top - box.top}px 0px ${box.bottom - bottom}px 0px`, threshold: 1 },
      );
      watcher.observe(card);
    };

    // once the frame is ready and, if the scene moves, the card is seen
    const begin = () => {
      if (!ready || (state.armed && !state.seen)) return;
      setOn(true);
      if (stopped) return;
      if (!state.armed) return drill();
      start = window.setTimeout(drill, 1100);
      land = window.setTimeout(() => setRevision(ADDED), 1900);
    };

    const onMessage = (e: MessageEvent<FrameMessage>) => {
      if (e.source !== element.contentWindow || e.origin !== location.origin) return;
      const message = e.data;
      if (message.type === 'generate:hello') {
        hello = true;
        post({});
      } else if (message.type === 'generate:ready' && !ready) {
        ready = true;
        header = message.header;
        begin();
      } else if (message.type === 'generate:opened') {
        watcher?.disconnect();
        post({ drill: false });
      } else if (message.type === 'generate:stop') stop();
    };

    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        element.src = '/story/demo/generate';
      },
      { rootMargin: '100% 0px' },
    );
    near.observe(element);

    // to the first revision under the screen that's still off
    if (state.armed) setRevision(1);
    const seen = new MutationObserver(() => {
      if (!card.hasAttribute('data-seen')) return;
      seen.disconnect();
      post({ seen: true });
      begin();
    });
    if (state.armed) seen.observe(card, { attributes: true, attributeFilter: ['data-seen'] });

    // the demo stops once the visitor uses the key or the page; the frame reports its own
    const events = ['pointerdown', 'keydown', 'focusin'];
    for (const type of events) card.addEventListener(type, stop);
    addEventListener('message', onMessage);
    return () => {
      stop();
      for (const type of events) card.removeEventListener(type, stop);
      removeEventListener('message', onMessage);
      near.disconnect();
      seen.disconnect();
      sync.current = null;
    };
  }, []);

  useEffect(() => sync.current?.(revision), [revision]);

  return (
    <Body wide={wide} tall={tall} radius={18} shadow={false} baked>
      {/* a monitor's face: the screen in a 16 px margin, and a chin under it with the readout
          and the key. The page is laid out 882 px wide, the narrowest that keeps the schema beside
          a whole request, and drawn at a scale that reads at the card's size; a phone's screen
          holds the request and the schema. */}
      <Screen
        live
        className="inset-x-[16px] top-[16px] bottom-[60px] @max-[480px]:inset-x-[8px] @max-[480px]:top-[8px] @max-[480px]:bottom-[56px]"
      >
        <div ref={onlyNear} className="absolute inset-0">
          {/* WebKit lays out the page of a zoomed frame at the zoomed size and draws it zoomed
              again, so the frame undoes the camera's zoom and is scaled instead. Its height is
              the screen's, which a percentage gives at the camera's zoom. */}
          <iframe
            ref={frame}
            title={`API page of GET ${path}`}
            className="absolute top-0 left-0 h-[calc(100%/0.82/var(--camera-zoom))] w-[882px] origin-top-left scale-[calc(var(--camera-zoom)*0.82)] border-0 [zoom:calc(1/var(--camera-zoom))] @max-[480px]:h-[calc(100%/0.754/var(--camera-zoom))] @max-[480px]:w-[392px] @max-[480px]:scale-[calc(var(--camera-zoom)*0.754)]"
          />
        </div>
        <div
          aria-hidden
          data-on={on || undefined}
          className={cn(s.off, 'pointer-events-none absolute inset-0 bg-[var(--glass)]')}
        />
      </Screen>
      {/* the readout reports the schema's last change, and the key beside it makes the next */}
      <div className="absolute inset-x-[16px] bottom-[13px] flex h-[34px] items-center justify-between [--spacing:calc(var(--mm)/10)] @max-[480px]:inset-x-[8px] @max-[480px]:bottom-[12px]">
        <div className="flex items-center gap-[10px]">
          <div
            className={cn(
              m.glass,
              'flex gap-[8px] rounded-[5px] px-[9px] py-[7px] font-mono text-[9.5px] leading-none tracking-[0.02em] text-white/85',
            )}
          >
            <span>{file}</span>
            <span className="text-white/45">rev {revision}</span>
            {revision > 1 && (
              <span>
                {added ? '+' : '−'}
                {field}
              </span>
            )}
          </div>
          <span className="relative size-124">
            <Key
              label={
                added
                  ? `Remove the ${field} field from the schema`
                  : `Add the ${field} field to the schema`
              }
              icon={added ? Minus : Plus}
              onClick={() => {
                setPressed(true);
                setRevision(revision + 1);
              }}
              className="top-1/2 left-1/2"
            />
            <Hint
              used={pressed}
              className={cn(s.hint, 'top-1/2 left-1/2 size-124 -translate-1/2 rounded-full')}
            />
          </span>
        </div>
        {/* the grille's field, without the microphone hole past its end */}
        <span className="relative h-84 w-260 overflow-hidden @max-[480px]:hidden">
          <Grille className="absolute inset-y-0 left-0 h-full w-310" />
        </span>
      </div>
    </Body>
  );
}
