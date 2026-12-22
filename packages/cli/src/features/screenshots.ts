import path from 'node:path';
import { resolveCommand } from 'package-manager-detector/commands';
import type { Feature } from '@/features';
import type { Framework } from '@/project';
import { getAgent } from '@/project/package-manager';
import { exists } from '@/utils/fs';
import { formatCommand, scripts } from './utils';

/** the default ports of dev servers */
const ports: Record<Framework, number> = {
  next: 3000,
  'react-router': 5173,
  'tanstack-start': 3000,
  waku: 3000,
  astro: 4321,
};

const configFile = 'screenshots.config.ts';

const config = (port: number, dev: string) => `import { defineConfig } from '@playwright/test';

// the app to capture
const url = 'http://localhost:${port}';

export default defineConfig({
  testMatch: 'screenshots.ts',
  snapshotPathTemplate: 'public/screenshots/{arg}-{projectName}{ext}',
  // keep the images that look the same
  updateSnapshots: 'changed',
  // Vite can reload the page on its first run
  retries: 2,
  use: { baseURL: url, deviceScaleFactor: 2 },
  expect: { toHaveScreenshot: { scale: 'device', stylePath: './screenshots.css' } },
  projects: [
    { name: 'light', use: { colorScheme: 'light' } },
    { name: 'dark', use: { colorScheme: 'dark' } },
  ],
  webServer: { command: '${dev}', url, reuseExistingServer: true },
});
`;

const css = `/* hide what shouldn't be in screenshots, like dev tools */
nextjs-portal,
astro-dev-toolbar {
  display: none;
}
`;

const shots = (url: string) => `import { expect, test } from '@playwright/test';

test('search', async ({ page }) => {
  await page.goto('${url}', { waitUntil: 'networkidle' });
  await page.keyboard.press('ControlOrMeta+k');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page).toHaveScreenshot('search.webp');
});
`;

export const screenshots: Feature = {
  id: 'screenshots',
  title: 'Screenshots',
  description: 'capture the images of your docs from the running app, in light and dark mode',
  detect: ({ cwd }) => exists(path.join(cwd, configFile)),
  async apply(ctx) {
    const { framework, source } = ctx.project;
    const agent = getAgent(ctx.project);
    const run = (script: string) => formatCommand(resolveCommand(agent, 'run', [script])!);
    ctx.addDependencies({ '@playwright/test': null }, true);
    await ctx.write(configFile, config(ports[framework], run('dev')));
    await ctx.write('screenshots.css', css);
    await ctx.write('screenshots.ts', shots(source.baseUrl));
    await ctx.packageJson((data) =>
      scripts(data, {
        // the browser is only downloaded when missing
        screenshots: `playwright install chromium --only-shell && playwright test -c ${configFile}`,
      }),
    );
    await ctx.append('.gitignore', ['test-results']);
    ctx.note(`Take the screenshots of \`screenshots.ts\` with \`${run('screenshots')}\`.`);
    ctx.note(
      `To capture another app, like your product, change \`url\` and \`webServer\` in \`${configFile}\`. See https://fumadocs.dev/docs/guides/screenshots.`,
    );
  },
};
