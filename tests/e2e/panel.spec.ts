import { expect, test, type Page } from '@playwright/test';
import { aim, aimAt, button, enterVr, pull } from './helpers';

// Our own buttons, with the mouse on the page and with the ray in VR: each of them is pressed.
const settings = (page: Page) => page.evaluate(() => ({ ...window.__tab2vr.settings }) as Record<string, unknown>);
const presenting = (page: Page) => page.evaluate(() => window.__tab2vr.presenting);
const named = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const errors = (page: Page) => page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l)));

async function open(page: Page, ui = 'hud'): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?ui=' + ui);
  await expect(named(page, 'Enter VR')).toBeEnabled();
}

/** Presses everything in the list of settings, and scrolls it with our own buttons only. */
async function pressAll(page: Page, press: (el: ReturnType<Page['locator']>) => Promise<void>): Promise<number> {
  const all = page.locator('.settings .row:visible').locator('input,button'), n = await all.count(), up = page.locator('.more button').first(), down = page.locator('.more button').last();
  const inside = (el: ReturnType<Page['locator']>) => el.evaluate((e) => { const a = e.getBoundingClientRect(), b = e.closest('.rows')!.getBoundingClientRect(); return a.top < b.top - 1 ? -1 : a.bottom > b.bottom + 1 ? 1 : 0; });
  for (let i = 0; i < n; i++) {
    const el = all.nth(i), key = await el.evaluate((e) => (e as HTMLElement).dataset['key'] ?? null);
    for (let t = 0, way; t < 30 && (way = await inside(el)); t++) await press(way < 0 ? up : down);
    expect(await inside(el)).toBe(0);
    const before = await settings(page);
    await press(el);
    if (key) await expect.poll(async () => (await settings(page))[key] !== before[key] || (await el.getAttribute('type')) === 'range', key).toBe(true); // a slider may have been in its middle
    else await expect(el).toHaveAttribute('aria-pressed', 'true');
  }
  return n;
}

for (const [width, height] of [[1280, 560], [1920, 1080]] as const) {
  test(`on the page the buttons are large and the row is small, window of ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.mouse.move(20, height - 20);
    const row = page.locator('.bar').first(), enter = named(page, 'Enter VR');
    await expect(named(page, 'Copy diagnostics')).toBeHidden();
    const [r, e] = [(await row.boundingBox())!, (await enter.boundingBox())!];
    expect(e.height).toBeGreaterThan(47);
    expect(r.width * r.height, 'of the game under it').toBeLessThan(width * height * 0.03);
    await enter.hover();
    await expect(named(page, 'Copy diagnostics')).toBeVisible();
    expect(await enter.boundingBox(), 'nothing moves under the mouse').toEqual(e);
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => { (window as unknown as { __copied: string }).__copied = t; } } }); });
    await named(page, 'Copy diagnostics').click();
    await expect(page.locator('.bar span')).toHaveText('diagnostics copied');
    await named(page, 'Settings').click();
    const box = (await page.locator('.settings').boundingBox())!;
    expect(box.y + box.height, 'all of it is in the window').toBeLessThanOrEqual(height);
    expect(await pressAll(page, (el) => el.click())).toBeGreaterThan(20);
    await named(page, 'Defaults').click();
    await named(page, 'Reset view').click();
    await named(page, 'Close').click();
    await expect(page.locator('.settings')).toBeHidden();
    await enter.hover();
    await named(page, '×').click();
    await expect(row).toBeHidden();
    expect(await errors(page)).toEqual([]);
  });
}

test('in VR each button of ours can be pressed with the ray', async ({ page }) => {
  test.setTimeout(180_000);
  await open(page, 'form'); // the row is there while the page shows a menu
  await enterVr(page);
  await page.waitForTimeout(600);
  const shift = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { barShift: number } }).ui.barShift);
  const press = async (el: ReturnType<Page['locator']>) => { await aimAt(page, el); await pull(page); };
  const inRow = async (name: string) => { // it is shown above the page
    await expect.poll(shift).toBeGreaterThan(0);
    const b = (await named(page, name).boundingBox())!, up = await shift();
    await aim(page, b.x + b.width / 2, b.y + b.height / 2 - up);
    await expect.poll(() => page.evaluate(() => document.querySelector('tab2vr-panel')!.shadowRoot!.querySelector('[data-lit]')?.textContent), 'lit').toBe(name);
    await pull(page);
  };
  const degrees = await page.evaluate(() => {
    const { shape } = (window.__tab2vr as unknown as { ui: { screen: { shape: { width: number; distance: number } } } }).ui.screen;
    return Math.min(...[...document.querySelector('tab2vr-panel')!.shadowRoot!.querySelectorAll('.bar button')].map((b) => b.getBoundingClientRect().height / innerWidth * shape.width / shape.distance * 57.3));
  });
  expect(degrees).toBeGreaterThan(2.5);
  await inRow('Recenter');
  await inRow('Copy diagnostics');
  await expect(page.locator('.bar span')).toHaveText(/diagnostics/);
  await inRow('Settings');
  await expect(page.locator('.settings')).toBeVisible();
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__tab2vr.change = new Proxy(window.__tab2vr.change, { apply: (f, self, [c]) => Reflect.apply(f, self, ['settingsWidth' in c || 'menuDistance' in c ? {} : c]) }); }); // the screen itself stays where it is
  expect(await pressAll(page, press)).toBeGreaterThan(20);
  await press(named(page, 'Defaults'));
  await press(named(page, 'Reset view'));
  await press(named(page, 'Close'));
  await expect(page.locator('.settings')).toBeHidden();
  await inRow('×');
  await expect(page.locator('.bar').first()).toBeHidden();
  await button(page, 'thumbstick', 1);
  await expect(page.locator('.settings')).toBeVisible();
  await button(page, 'thumbstick', 0);
  await page.waitForTimeout(600);
  await press(named(page, 'Exit VR'));
  await expect.poll(() => presenting(page)).toBe(false);
  expect(await errors(page)).toEqual([]);
});
