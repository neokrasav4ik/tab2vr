import { chromium, expect, test } from '@playwright/test';
import { cp, readFile, writeFile } from 'node:fs/promises';
import { enterVr, eyes } from './helpers';

test('extension: runs only on sites that are turned on', async ({ baseURL }, info) => {
  // The browser's permission prompt can't be clicked from a test, so this copy has access to localhost from the start.
  const dir = info.outputPath('extension');
  await cp('dist/extension', dir, { recursive: true });
  const manifest = JSON.parse(await readFile(dir + '/manifest.json', 'utf8'));
  await writeFile(dir + '/manifest.json', JSON.stringify({ ...manifest, host_permissions: ['http://localhost/*'] }));

  const context = await chromium.launchPersistentContext(info.outputPath('profile'), {
    channel: 'chromium', baseURL, args: [`--load-extension=${dir}`, `--disable-extensions-except=${dir}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await context.addInitScript({ path: 'dist/test/emulator.js' });
    const page = await context.newPage();
    await page.goto('/');
    expect(await page.evaluate(() => '__tab2vr' in window)).toBe(false);

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
    await expect(popup.getByRole('button')).toBeVisible();
    const setSite = (enabled: boolean) => popup.evaluate(
      ([pattern, on]) => chrome.runtime.sendMessage({ type: 'set-site', patterns: [pattern], enabled: on }),
      [new URL(baseURL!).origin + '/*', enabled] as const,
    );
    expect(await setSite(true)).toEqual({ ok: true });
    await page.bringToFront();
    await page.reload();
    await enterVr(page);
    expect((await eyes(page, 'red')).right.count).toBeGreaterThan(100);

    await page.keyboard.press('Alt+x');
    const enter = page.getByRole('button', { name: 'Enter VR' });
    await expect(enter).toBeVisible();
    await enter.hover();
    await page.getByRole('button', { name: '×' }).click();
    await expect(enter).toBeHidden();
    // The popup asks for the active tab; opened as a page, that would be itself.
    const button = await context.newPage();
    await button.addInitScript((url) => {
      const { query } = chrome.tabs;
      chrome.tabs.query = (async () => (await query({})).filter((t) => t.url?.startsWith(url))) as typeof query;
      window.close = () => {};
    }, new URL(baseURL!).origin);
    await button.goto(popup.url());
    await button.getByRole('button', { name: 'Show the panel' }).click();
    await expect(enter).toBeVisible();

    expect(await setSite(false)).toEqual({ ok: true });
    await page.reload();
    expect(await page.evaluate(() => '__tab2vr' in window)).toBe(false);
    await button.reload();
    await expect(button.locator('#toggle')).toBeEnabled();
    await expect(button.getByRole('button', { name: 'Show the panel' }), 'nothing to show').toBeHidden();
  } finally {
    await context.close();
  }
});
