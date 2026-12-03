/**
 * Renders the landing's stage sets into `ui/studio/`. Run after changing a set, its camera or its
 * object's pose, `node ./scripts/landing-sets/index.ts [set ...] [--preview] [--url=<docs>]`, with
 * Blender 5 on `PATH` or in `BLENDER`, and commit what it writes. A preview, to place the light,
 * takes seconds. A set whose bodies are `baked` also needs the docs served (`--url`, by default
 * `http://localhost:3000/`) and Chrome: their walls and shadows are captured from the page as the
 * browser draws them, and laid over the render. So does a set with a `face`: another stage's object
 * is captured flat, once per theme, and laid on its body in the render.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { frames, sets } from '../../app/[lang]/(landing)/ui/sets.ts';
import { openChrome } from '../chrome.ts';

const landing = join(import.meta.dirname, '../../app/[lang]/(landing)');
const preview = process.argv.includes('--preview');
const url =
  process.argv.find((arg) => arg.startsWith('--url='))?.slice('--url='.length) ??
  'http://localhost:3000/';
const chosen = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
for (const name of chosen)
  if (!(name in sets)) throw new Error(`No set named ${name}: ${Object.keys(sets).join(', ')}`);

const blender = process.env.BLENDER ?? 'blender';
if (spawnSync(blender, ['--version']).error)
  throw new Error(
    `Blender not found: put it on PATH or set BLENDER to its executable (${blender})`,
  );

const shells = mkdtempSync(join(tmpdir(), 'landing-shells-'));
let chrome: Awaited<ReturnType<typeof openChrome>> | undefined;
let loaded: string | undefined;

/**
 * Part of a stage as the page draws it, alone on a transparent ground: `element` captured by its
 * rect, with only `shown` visible in it, laid out from a viewport `width` px wide at `scale`. Its
 * parent leaves the layout, `fit` px wide, so no column clips it and a card's container query picks
 * its frame; `mm` draws an object at that many px to its millimetre. Nothing when nothing shows.
 */
async function capture({
  page,
  element,
  shown,
  theme,
  width,
  scale,
  fit,
  mm,
  file,
}: {
  page: string;
  element: string;
  shown: string;
  theme: string;
  width: number;
  scale: number;
  fit?: { w: number; h: number };
  mm?: number;
  file: string;
}) {
  chrome ??= await openChrome();
  const { send, run } = chrome;
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height: 900,
    deviceScaleFactor: scale,
    mobile: false,
  });
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-color-scheme', value: theme }],
  });
  if (loaded !== page) {
    await send('Emulation.setDefaultBackgroundColorOverride', {
      color: { r: 0, g: 0, b: 0, a: 0 },
    });
    await send('Page.navigate', { url: page });
    await run(`new Promise((resolve) => {
      const check = () =>
        document.readyState === 'complete' && document.querySelector('[data-stage]')
          ? resolve()
          : setTimeout(check, 100);
      check();
    })`);
    loaded = page;
  }
  const clip = (await run(`(async () => {
    const element = document.querySelector('${element}');
    if (!element) throw new Error('no ${element} on ${page}');
    if (!element.matches('${shown}') && !element.querySelector('${shown}')) return null;
    document.documentElement.classList.toggle('dark', ${theme === 'dark'});
    const box = element.parentElement;
    box.dataset.style = box.getAttribute('style') ?? '';
    element.dataset.style = element.getAttribute('style') ?? '';
    Object.assign(box.style, { position: 'fixed', left: '0', top: '0', zIndex: '99999' });
    ${fit ? `box.style.width = '${fit.w}px';` : ''}
    ${mm ? `element.style.setProperty('--mm', '${mm}px');` : ''}
    for (const shell of element.querySelectorAll('[data-shell]')) shell.hidden = false;
    const style = document.getElementById('capture') ?? document.createElement('style');
    style.id = 'capture';
    style.textContent = \`
      html, body { background: transparent !important; }
      * { visibility: hidden !important; animation: none !important; transition: none !important; }
      [data-stage] { background: none !important; box-shadow: none !important; border-radius: 0 !important; }
      ${shown} { visibility: visible !important; }
      [data-stage] :is(iframe, [data-hint]) { visibility: hidden !important; }
    \`;
    document.head.append(style);
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const r = element.getBoundingClientRect();
    ${
      fit
        ? `if (Math.abs(r.width - ${fit.w}) > 0.01 || Math.abs(r.height - ${fit.h}) > 0.01)
      throw new Error(\`${element} is \${r.width} by \${r.height}, not ${fit.w} by ${fit.h}\`);`
        : ''
    }
    return { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 };
  })()`)) as object | null;
  if (!clip) return;
  const { data } = (await send('Page.captureScreenshot', {
    format: 'png',
    clip,
    captureBeyondViewport: true,
  })) as { data: string };
  // the page as it was, for the next capture
  await run(`(() => {
    for (const node of document.querySelectorAll('[data-style]')) {
      node.setAttribute('style', node.dataset.style);
      delete node.dataset.style;
    }
    document.getElementById('capture').remove();
  })()`);
  const path = join(shells, file);
  writeFileSync(path, Buffer.from(data, 'base64'));
  return path;
}

/**
 * The boxes of the parts matching `selector` in a stage just captured, in its body's millimetres
 * from its top left: each part's material classes, its height (`--h`) and its corner radius.
 */
async function measure(stage: string, selector: string) {
  return chrome!.run(`(() => {
    const stage = document.querySelector('[data-stage="${stage}"]');
    stage.style.setProperty('--mm', '10px');
    const body = stage.querySelector('[class*="__body"]').getBoundingClientRect();
    const parts = [];
    for (const part of stage.querySelectorAll('${selector}')) {
      const r = part.getBoundingClientRect();
      const style = getComputedStyle(part);
      parts.push({
        kind: [...part.classList].flatMap((name) => /__([a-zA-Z]+)$/.exec(name)?.[1] ?? []),
        x: (r.left - body.left) / 10,
        y: (r.top - body.top) / 10,
        w: r.width / 10,
        h: r.height / 10,
        r: Math.min(parseFloat(style.borderTopLeftRadius) / 10, r.width / 20, r.height / 20),
        z: parseFloat(style.getPropertyValue('--h')) || 0,
      });
    }
    stage.style.removeProperty('--mm');
    return parts;
  })()`);
}

const parts: Record<string, unknown> = {};

try {
  for (const [set, cameras] of Object.entries(sets)) {
    if (chosen.length > 0 && !chosen.includes(set)) continue;
    // a section's set, or a page's own beside it
    const dir = existsSync(join(landing, set)) ? set : `sections/${set}`;
    const {
      pose,
      bodies = { wide: [pose.wide], tall: [pose.tall] },
      hang,
      face,
    } = await import(pathToFileURL(join(landing, dir, 'pose.ts')).href);
    const page = new URL(dir === set ? set : '', url).href;
    // an object laid on a body of the set, drawn flat at `face.mm`: one per theme
    const faces: Record<string, string | undefined> = {};
    for (const frame of ['wide', 'tall'] as const)
      for (const theme of ['light', 'dark']) {
        const out = join(landing, `ui/studio/${set}-${frame}-${theme}.avif`);
        const scale = preview ? 0.5 : 2;
        const { w, h } = { ...frames[frame], ...cameras[frame] };
        const fit = frame === 'tall' ? Math.ceil(w / 479) : 1;
        const job = {
          set,
          frame,
          theme,
          camera: { ...frames[frame], ...cameras[frame] },
          bodies: bodies[frame],
          hang: hang?.[frame],
          samples: preview ? 16 : 64,
          scale,
          shell: await capture({
            page,
            element: `[data-stage="${set}"]`,
            shown: `[data-stage="${set}"] [data-shell]`,
            theme,
            // a viewport whose layout gives the frame's card, so its container query picks the
            // frame; the tall frame only below the card's 480 px query, so one drawn wider is
            // captured smaller and finer
            width: frame === 'wide' ? 1440 : 390,
            scale: scale * fit,
            fit: { w: w / fit, h: h / fit },
            file: `${set}-${frame}-${theme}.png`,
          }),
          face:
            face &&
            (faces[theme] ??= await capture({
              page,
              element: `[data-stage="${face.stage}"]`,
              shown: face.shown ?? `[data-stage="${face.stage}"], [data-stage="${face.stage}"] *`,
              theme,
              width: 1440,
              scale: 2,
              mm: face.mm,
              file: `${face.stage}-${theme}.png`,
            })),
          // the object's parts as boxes in its millimetres, for a set that builds them
          parts: face?.parts && (parts[face.stage] ??= await measure(face.stage, face.parts)),
          out,
        };
        const start = performance.now();
        const run = spawnSync(
          blender,
          [
            '-b',
            '--factory-startup',
            '--python-exit-code',
            '1',
            '-P',
            join(import.meta.dirname, 'scene.py'),
            '--',
            JSON.stringify(job),
          ],
          { encoding: 'utf8' },
        );
        if (run.status !== 0)
          throw new Error(
            `Blender failed on ${set}-${frame}-${theme}:\n${run.stderr || run.stdout}`,
          );
        const seconds = ((performance.now() - start) / 1000).toFixed(1);
        console.log(
          `${set}-${frame}-${theme}.avif  ${(statSync(out).size / 1024).toFixed(1)} KB  ${seconds}s`,
        );
      }
  }
} finally {
  await chrome?.close();
  rmSync(shells, { recursive: true, force: true });
}
