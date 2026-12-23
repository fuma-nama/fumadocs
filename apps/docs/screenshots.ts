import { expect, type Page, test } from '@playwright/test';

/** the site itself uses another layout, the stories show each layout with a small page tree */
async function openStory(page: Page, name: string, args?: object) {
  await page.goto(`/story/${name}`, { waitUntil: 'networkidle' });
  // like the pages that frame a story, see `StoryNavigation`
  if (args)
    await page.evaluate(
      (args) => window.postMessage({ type: 'fumadocs-story:args', args }, location.origin),
      args,
    );
}

test('page actions', async ({ page }) => {
  await page.goto('/docs/next', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open in Claude' })).toBeVisible();
  await expect(page).toHaveScreenshot('ai-page-actions.webp', {
    clip: { x: 268, y: 72, width: 840, height: 440 },
  });
});

test('ask AI', async ({ page }) => {
  await page.goto('/docs/next', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Ask AI' }).click();
  await expect(page.getByPlaceholder('Ask a question')).toBeVisible();
  await expect(page).toHaveScreenshot('ai-search.webp');
});

test('docs layout', async ({ page }) => {
  await openStory(page, 'docs');
  await expect(page).toHaveScreenshot('nav-layout-docs.webp', {
    clip: { x: 0, y: 0, width: 268, height: 210 },
  });
  await expect(page).toHaveScreenshot('sidebar.webp', {
    clip: { x: 0, y: 236, width: 268, height: 356 },
  });
  await page.getByRole('button', { name: 'Framework' }).click();
  await expect(page.getByText('Endpoints of the REST API')).toBeVisible();
  await expect(page).toHaveScreenshot('sidebar-tabs.webp', {
    clip: { x: 0, y: 0, width: 268, height: 264 },
  });
});

test('home layout', async ({ page }) => {
  await openStory(page, 'home');
  await expect(page).toHaveScreenshot('nav-layout-home.webp', {
    clip: { x: 0, y: 0, width: 640, height: 120 },
  });
  await page.getByRole('button', { name: 'Documentation' }).click();
  await expect(page.getByText('Add interactive experience')).toBeVisible();
  await expect(page).toHaveScreenshot('nav-layout-menu.webp', {
    clip: { x: 0, y: 0, width: 860, height: 206 },
  });
});

const notebookNavModes = { 'notebook-tab-mode': 'auto', 'notebook-nav-mode': 'top' };

for (const [name, mode] of Object.entries(notebookNavModes)) {
  test(name, async ({ page }) => {
    await openStory(page, 'notebook', {
      nav: { title: 'My Docs', mode },
      tabMode: 'navbar',
      themeSwitch: { mode: 'light-dark' },
      sidebar: { collapsible: true },
    });
    await expect(page.getByRole('link', { name: 'API Reference' })).toBeVisible();
    await expect(page).toHaveScreenshot(`${name}.webp`);
  });
}
