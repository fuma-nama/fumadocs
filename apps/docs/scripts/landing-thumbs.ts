/**
 * Bakes the Features pads' thumbnails into `public/landing/features/`. Run after changing a feature
 * or its preview, with the docs served, `node ./scripts/landing-thumbs.ts [url]`, with Chrome on
 * `PATH` or in `CHROME`, and commit what it writes. Baked, not live: the twelve previews rendered
 * on the pads would add a third of the landing's elements.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openChrome } from './chrome.ts';

const url = process.argv[2] ?? 'http://localhost:3000/';
const out = join(import.meta.dirname, '../public/landing/features');
mkdirSync(out, { recursive: true });

const { send, run, close } = await openChrome();
try {
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1440,
    height: 900,
    deviceScaleFactor: 2,
    mobile: false,
  });
  await send('Page.enable');
  await send('Page.navigate', { url });
  await run(`new Promise((resolve) => {
    if (document.readyState === 'complete') resolve();
    else addEventListener('load', resolve, { once: true });
  })`);

  for (const theme of ['light', 'dark']) {
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: theme }],
    });
    const names = (await run(`(async () => {
      document.documentElement.classList.toggle('dark', ${theme === 'dark'});
      await document.fonts.ready;
      document.querySelector('#features [data-stage]').scrollIntoView({ block: 'center' });
      await new Promise((r) => setTimeout(r, 2500));
      return [...document.querySelectorAll('#features button[aria-pressed]')].map((pad) =>
        pad.getAttribute('aria-label').slice('Show '.length),
      );
    })()`)) as string[];

    for (const [i, name] of names.entries()) {
      const clip = await run(`(async () => {
        document.querySelectorAll('#features button[aria-pressed]')[${i}].click();
        await new Promise((r) => setTimeout(r, 1800));
        // a preview whose code loads on demand has its part once it renders
        for (let tries = 0; ; tries++) {
          const live = document.querySelector('#features [inert]');
          const target = live.querySelector('[data-pad]') ?? live;
          if (!target.dataset.pad || target.querySelector(target.dataset.pad)) break;
          if (tries === 50) throw new Error('the pad part of ${name} never rendered');
          await new Promise((r) => setTimeout(r, 200));
        }
        document.getElementById('thumb')?.remove();
        const pad = document.querySelector('#features button[aria-pressed] img').parentElement;
        const aspect = pad.offsetWidth / pad.offsetHeight;
        const flat = document.querySelector('#features [inert]').parentElement.cloneNode(true);
        flat.id = 'thumb';
        Object.assign(flat.style, {
          position: 'fixed', left: '0', top: '0', width: 'auto', height: 'auto', zIndex: '99999',
          transform: 'none', borderRadius: '0', border: '0', animation: 'none', clipPath: 'none',
        });
        const screen = flat.querySelector('[inert]');
        Object.assign(screen.style, { zoom: '1', animation: 'none', clipPath: 'none' });
        document.body.append(flat);
        await new Promise((r) => setTimeout(r, 300));

        const bounds = screen.getBoundingClientRect();
        const target = screen.querySelector('[data-pad]') ?? screen;
        const parts = target.dataset.pad ? target.querySelectorAll(target.dataset.pad) : [target];
        let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
        const range = document.createRange();
        for (const part of parts) {
          // a part's text, not its box: a heading's box spans the column
          range.selectNodeContents(part);
          let r = range.getBoundingClientRect();
          if (r.width === 0) r = part.getBoundingClientRect();
          left = Math.min(left, r.left);
          top = Math.min(top, r.top);
          right = Math.max(right, Math.min(r.right, bounds.right));
          bottom = Math.max(bottom, Math.min(r.bottom, bounds.bottom));
        }
        let width, height, x, y;
        if (parts.length === 1 && parts[0] instanceof HTMLImageElement) {
          // an image fills the pad from its start, where an image's title begins
          width = Math.min(right - left, (bottom - top) * aspect);
          height = width / aspect;
          x = left;
          y = (top + bottom - height) / 2;
        } else {
          // 150 px at least, so its text keeps one size across the pads
          const margin = 16;
          width = Math.max(right - left, (bottom - top) * aspect, 150) + 2 * margin;
          height = width / aspect;
          if (height > bounds.height) {
            height = bounds.height;
            width = height * aspect;
          }
          const start = right - left > width ? (left + right - width) / 2 : left - margin;
          x = Math.min(Math.max(bounds.left, start), bounds.right - width);
          y = Math.min(Math.max(bounds.top, (top + bottom - height) / 2), bounds.bottom - height);
        }
        // whole parts only: what the crop's top or bottom would cut, or a side would cut though
        // the crop could hold it, is left out, unless it holds the part
        for (const el of screen.querySelectorAll('*')) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.right <= x || r.left >= x + width || r.bottom <= y || r.top >= y + height) continue;
          // code runs on past a side as it does in its block
          const cutSide =
            (r.left < x - 0.5 || r.right > x + width + 0.5) && r.width < width && !el.closest('pre');
          const cutEnd = r.top < y - 0.5 || r.bottom > y + height + 0.5;
          if (!cutSide && !cutEnd) continue;
          let related = false;
          for (const part of parts) if (el.contains(part) || part.contains(el)) related = true;
          if (!related) el.style.opacity = '0';
        }
        // the screenshot's clip is in the document, not the viewport; drawn at the pad's size
        return { x: x + scrollX, y: y + scrollY, width, height, scale: pad.offsetWidth / width };
      })()`);
      const { data } = (await send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 88,
        clip,
      })) as { data: string };
      const file = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${theme}.jpg`;
      writeFileSync(join(out, file), Buffer.from(data, 'base64'));
      console.log(file);
    }
  }
} finally {
  await close();
}
