import { defineConfig } from '@playwright/test';

const url = 'http://localhost:3000';

export default defineConfig({
  testMatch: 'screenshots.ts',
  snapshotPathTemplate: 'public/docs/{arg}-{projectName}{ext}',
  updateSnapshots: 'changed',
  fullyParallel: true,
  use: { baseURL: url, deviceScaleFactor: 2 },
  expect: { toHaveScreenshot: { scale: 'device', stylePath: './screenshots.css' } },
  projects: [
    { name: 'light', use: { colorScheme: 'light' } },
    { name: 'dark', use: { colorScheme: 'dark' } },
  ],
  webServer: { command: 'pnpm dev', url, reuseExistingServer: true },
});
