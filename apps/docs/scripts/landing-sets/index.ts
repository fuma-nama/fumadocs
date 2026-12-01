/**
 * Renders the landing's stage sets into `ui/studio/`. Run after changing a set, its camera or its
 * object's pose, `node ./scripts/landing-sets/index.ts [set ...] [--preview] [--url=<docs>]`, with
 * Blender 5 on `PATH` or in `BLENDER`, and commit what it writes. A preview, to place the light,
 * takes seconds. A set whose bodies are `baked` also needs the docs served (`--url`, by default
 * `http://localhost:3000/`) and Chrome: their walls and shadows are captured from the page as the
 * browser draws them, and laid over the render.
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
 * The set's baked bodies as the page draws them, alone on a transparent ground at the frame's size
 * and the render's scale, or nothing when the set has none.
 */
async function capture(
  set: string,
  page: string,
  frame: 'wide' | 'tall',
  theme: string,
  scale: number,
) {
  chrome ??= await openChrome();
  const { send, run } = chrome;
  const { w, h } = { ...frames[frame], ...sets[set as keyof typeof sets][frame] };
  // the tall frame only below the card's 480 px query: one drawn wider is captured smaller and finer
  const fit = frame === 'tall' ? Math.ceil(w / 479) : 1;
  // a viewport whose layout gives the frame's card, so its container query picks the frame
  await send('Emulation.setDeviceMetricsOverride', {
    width: frame === 'wide' ? 1440 : 390,
    height: 900,
    deviceScaleFactor: scale * fit,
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
    const card = document.querySelector('[data-stage="${set}"]');
    if (!card) throw new Error('no ${set} card on ${page}');
    if (!card.querySelector('[data-shell]')) return null;
    document.documentElement.classList.toggle('dark', ${theme === 'dark'});
    // out of the layout, where no column or band clips what lies past the card's column
    Object.assign(card.parentElement.style, { position: 'fixed', left: '0', top: '0', width: '${w / fit}px', zIndex: '99999' });
    for (const shell of card.querySelectorAll('[data-shell]')) shell.hidden = false;
    const style = document.getElementById('shells') ?? document.createElement('style');
    style.id = 'shells';
    style.textContent = \`
      html, body { background: transparent !important; }
      * { visibility: hidden !important; animation: none !important; transition: none !important; }
      [data-stage="${set}"] { background: none !important; box-shadow: none !important; border-radius: 0 !important; }
      [data-stage="${set}"] [data-shell] { visibility: visible !important; }
    \`;
    document.head.append(style);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const r = card.getBoundingClientRect();
    if (Math.abs(r.width - ${w / fit}) > 0.01 || Math.abs(r.height - ${h / fit}) > 0.01)
      throw new Error(\`the ${set} card is \${r.width} by \${r.height}, not ${w / fit} by ${h / fit}\`);
    return { x: r.x, y: r.y, width: r.width, height: r.height, scale: 1 };
  })()`)) as object | null;
  if (!clip) return;
  const { data } = (await send('Page.captureScreenshot', { format: 'png', clip })) as {
    data: string;
  };
  const file = join(shells, `${set}-${frame}-${theme}.png`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  return file;
}

try {
  for (const [set, cameras] of Object.entries(sets)) {
    if (chosen.length > 0 && !chosen.includes(set)) continue;
    // a section's set, or a page's own beside it
    const dir = existsSync(join(landing, set)) ? set : `sections/${set}`;
    const { pose, bodies = { wide: [pose.wide], tall: [pose.tall] } } = await import(
      pathToFileURL(join(landing, dir, 'pose.ts')).href
    );
    for (const frame of ['wide', 'tall'] as const)
      for (const theme of ['light', 'dark']) {
        const out = join(landing, `ui/studio/${set}-${frame}-${theme}.avif`);
        const scale = preview ? 0.5 : 2;
        const job = {
          set,
          frame,
          theme,
          camera: { ...frames[frame], ...cameras[frame] },
          bodies: bodies[frame],
          samples: preview ? 16 : 64,
          scale,
          shell: await capture(set, new URL(dir === set ? set : '', url).href, frame, theme, scale),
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
