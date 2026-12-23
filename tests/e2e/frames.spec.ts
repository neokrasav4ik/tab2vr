import { chromium, expect, test, type BrowserContext, type Frame, type Page } from '@playwright/test';
import { cp, readFile, writeFile } from 'node:fs/promises';

// Games inside a frame from another address.
const PORT = 4173;
const GAME = `http://game.localhost:${PORT}/`, SHELL = `http://shell.localhost:${PORT}/frame.html`, SITE = `http://localhost:${PORT}/frame.html`;
const ALLOW = 'xr-spatial-tracking; gamepad';
const site = (params: Record<string, string>, base = SITE) => base + '?' + new URLSearchParams(params);
const at = (page: Page, url: string): Frame => page.frames().find((f) => f.url().startsWith(url) && f !== page.mainFrame())!;
/** Does tab2vr run in the game's frame? Unknown while the page is being reloaded. */
const reached = (page: Page) => at(page, GAME)?.evaluate(() => '__tab2vr' in window).catch(() => null);
const enter = (frame: Frame) => frame.getByRole('button', { name: 'Enter VR' });
const said = (frame: Frame) => frame.locator('.bar > span');

async function open(page: Page, url: string): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(url);
}

async function play(frame: Frame): Promise<void> {
  await enter(frame).click();
  await expect.poll(() => frame.evaluate(() => window.__tab2vr.frameStats.frames)).toBeGreaterThan(10);
  expect(await frame.evaluate(() => window.__tab2vr.presenting)).toBe(true);
}

test('a game in a frame has the panel there, and the page around it has none', async ({ page }) => {
  await open(page, site({ frame: GAME, allow: ALLOW }));
  await play(at(page, GAME));
  await expect(enter(page.mainFrame())).toBeHidden();
});

test('a frame in a frame', async ({ page }) => {
  await open(page, site({ frame: site({ frame: GAME, allow: ALLOW }, SHELL), allow: ALLOW }));
  await expect.poll(() => at(page, GAME) !== undefined).toBe(true);
  await play(at(page, GAME));
  await expect(enter(page.mainFrame())).toBeHidden();
  await expect(enter(at(page, SHELL))).toBeHidden();
});

test('a sandboxed frame without storage', async ({ page }) => {
  await open(page, site({ frame: GAME, allow: ALLOW, sandbox: 'allow-scripts allow-pointer-lock' }));
  const game = at(page, GAME);
  await expect(enter(game)).toBeEnabled();
  // The emulated headset, unlike a real one, can't do without a storage.
  await game.evaluate(() => Object.defineProperty(window, 'localStorage', { value: { getItem: () => null, setItem() {} } }));
  await play(game);
});

test('a frame that may not open VR says so', async ({ page }) => {
  await open(page, site({ frame: GAME }));
  const game = at(page, GAME);
  await expect(said(game)).toContainText('Open the game in its own tab');
  await expect(enter(game)).toBeDisabled();
  await expect(enter(page.mainFrame())).toBeHidden();
});

test('no panel in an ad or a frame without a game', async ({ page }) => {
  await open(page, site({ ad: GAME, frame: site({}, SHELL), allow: ALLOW }));
  await expect.poll(() => at(page, GAME)?.evaluate(() => window.__fixture?.frames ?? 0)).toBeGreaterThan(60);
  await expect(enter(at(page, GAME))).toBeHidden();
  await expect(enter(at(page, SHELL))).toBeHidden();
  await expect(said(page.mainFrame())).toContainText('no 3D scene there yet');
});

test('a page with a game of its own does not care about its frames', async ({ page }) => {
  await open(page, `http://localhost:${PORT}/`);
  await page.evaluate((src) => {
    const f = Object.assign(document.createElement('iframe'), { src, width: 700, height: 500 });
    f.style.cssText = 'position:fixed;left:0;bottom:0;opacity:.2;pointer-events:none';
    document.body.append(f);
  }, site({}, SHELL));
  await page.waitForTimeout(4000);
  await expect(said(page.mainFrame())).not.toContainText('frame from another site');
  await play(page.mainFrame());
});

// ------------------------------------------------------------- the extension

interface Calls { asked: string[][] }

/** The browser's permission prompt can't be pressed from a test: the copy has access to these addresses from the start, and the popup's question is only noted. */
async function extension(dir: string, act: (context: BrowserContext, page: Page, popup: () => Promise<Page>) => Promise<void>): Promise<void> {
  await cp('dist/extension', dir + '/ext', { recursive: true });
  const manifest = JSON.parse(await readFile(dir + '/ext/manifest.json', 'utf8'));
  await writeFile(dir + '/ext/manifest.json', JSON.stringify({ ...manifest, host_permissions: ['http://localhost/*', 'http://game.localhost/*', 'http://shell.localhost/*'] }));
  const context = await chromium.launchPersistentContext(dir + '/profile', { channel: 'chromium', args: [`--load-extension=${dir}/ext`, `--disable-extensions-except=${dir}/ext`] });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await context.addInitScript({ path: 'dist/test/emulator.js' });
    const page = await context.newPage();
    await act(context, page, async () => {
      const popup = await context.newPage();
      // The popup asks for the active tab; opened as a page, that would be itself.
      await popup.addInitScript((url) => {
        const { query } = chrome.tabs, w = window as unknown as Calls;
        chrome.tabs.query = (async () => (await query({})).filter((t) => t.url === url)) as typeof query;
        w.asked = [];
        chrome.permissions.request = (async (p: { origins: string[] }) => { w.asked.push(p.origins); return true; }) as typeof chrome.permissions.request;
        window.close = () => { document.title = 'closed'; };
      }, page.url());
      await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
      await expect(popup.locator('#toggle')).toBeEnabled();
      return popup;
    });
  } finally { await context.close(); }
}
const asked = (popup: Page) => popup.evaluate(() => (window as unknown as Calls).asked);
const closed = (popup: Page) => expect(popup).toHaveTitle('closed');
const own = (url: string) => new URL(url).origin + '/*';

test('extension: turns on the site and the frame with its game together', async ({}, info) => {
  await extension(info.outputPath('x'), async (_, page, popup) => {
    await page.goto(site({ frame: GAME, allow: ALLOW }));
    const p = await popup();
    await expect(p.locator('#hint')).toContainText(`game.localhost:${PORT}`);
    await p.getByRole('button', { name: 'VR on this site' }).click();
    await closed(p);
    expect(await asked(p)).toEqual([[own(SITE), own(GAME)]]);
    await page.bringToFront();
    await expect.poll(() => reached(page)).toBe(true);
    await play(at(page, GAME));

    const off = await popup();
    await expect(off.locator('#game')).toBeHidden();
    await off.getByRole('button', { name: 'Turn off VR on this site' }).click();
    await closed(off);
    await expect.poll(() => reached(page)).toBe(false);
  });
});

test('extension: the frame that comes later, on a site that is on already', async ({}, info) => {
  await extension(info.outputPath('x'), async (_, page, popup) => {
    await page.goto(site({ frame: GAME, allow: ALLOW, later: '1' }));
    const first = await popup();
    await first.getByRole('button', { name: 'VR on this site' }).click();
    await closed(first);
    expect(await asked(first)).toEqual([[own(SITE)]]);
    await expect.poll(() => page.evaluate(() => '__tab2vr' in window)).toBe(true);
    await page.bringToFront();
    await page.getByRole('button', { name: 'Run game' }).click();
    await expect(said(page.mainFrame())).toContainText('VR in the game’s frame');

    const second = await popup();
    await second.getByRole('button', { name: 'VR in the game’s frame' }).click();
    await closed(second);
    expect(await asked(second)).toEqual([[own(GAME)]]);
    await page.bringToFront();
    await page.getByRole('button', { name: 'Run game' }).click();
    await expect.poll(() => reached(page)).toBe(true);
    await play(at(page, GAME));
  });
});

test('extension: a game whose frame may not open VR gets a tab of its own', async ({}, info) => {
  await extension(info.outputPath('x'), async (context, page, popup) => {
    await page.goto(site({ frame: GAME + '?level=2' }));
    const p = await popup();
    await expect(p.locator('#toggle')).toBeHidden();
    const [tab] = await Promise.all([context.waitForEvent('page'), p.getByRole('button', { name: 'Open the game in its own tab' }).click()]);
    await closed(p);
    expect(await asked(p)).toEqual([[own(GAME)]]);
    await expect(tab).toHaveURL(GAME + '?level=2');
    expect(context.pages().filter((q) => q.url().startsWith(GAME))).toHaveLength(1);
    await tab.bringToFront();
    await tab.reload(); // the emulator may have come too late for a tab that the browser opens
    await play(tab.mainFrame());
  });
});
