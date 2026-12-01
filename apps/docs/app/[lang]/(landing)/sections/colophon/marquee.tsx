'use client';
import { cn } from '@/lib/cn';
import { text } from '../../ui/story';
import s from './marquee.module.css';

/** px a second, slow enough to read a name as it passes */
const speed = 30;

function watch(element: HTMLElement | null) {
  const run = element?.firstElementChild?.firstElementChild;
  if (!element || !(run instanceof HTMLElement)) return;
  element.style.setProperty('--duration', `${run.offsetWidth / speed}s`);
  const observer = new IntersectionObserver(([entry]) =>
    element.toggleAttribute('data-in-view', entry.isIntersecting),
  );
  observer.observe(element);
  return () => observer.disconnect();
}

export function Marquee({ names, href, label }: { names: string[]; href: string; label: string }) {
  const run = names.map((name) => <span key={name}>{name}</span>);
  return (
    <a
      ref={watch}
      href={href}
      aria-label={label}
      className={cn(
        s.marquee,
        text.readout,
        // a short fade at the margins, so no name is cut mid-letter
        'block overflow-hidden whitespace-nowrap text-ink-muted outline-offset-4 outline-orange [mask-image:linear-gradient(to_right,transparent,#000_3rem,#000_calc(100%-3rem),transparent)] focus-visible:outline-2',
      )}
    >
      <span className={s.track}>
        <span className={s.run}>{run}</span>
        <span aria-hidden className={s.run}>
          {run}
        </span>
      </span>
    </a>
  );
}
