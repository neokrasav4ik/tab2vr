import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames } from './helpers';

const screen = (page: Page) => page.evaluate(() => (window.__tab2vr.report() as { menuScreen: { state: string; texts: number } }).menuScreen);
const cyan = async (page: Page) => (await eyes(page, 'cyan')).left.count;
const errors = (page: Page) => page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /error|no menu/i.test(l) && !/GL error: 0/.test(l)));

async function open(page: Page, query: string): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?' + query);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
}

for (const three of ['three', 'three-r150']) {
  test(`${three}: the page's menu is on a screen in VR`, async ({ page }, info) => {
    await open(page, `three=${three}&ui=menu`);
    await enterVr(page);
    await expect.poll(() => cyan(page)).toBeGreaterThan(200);
    await info.attach('menu', { body: await page.screenshot(), contentType: 'image/png' });
    const { left, right } = await eyes(page, 'cyan');
    expect(right.count).toBeGreaterThan(200);
    expect(left.x, 'the screen has depth').toBeGreaterThan(right.x);
    expect((await eyes(page, 'red')).left.count, 'the world is still there').toBeGreaterThan(20);

    // Looking away and staying there brings the screen along.
    await page.evaluate(() => { window.__xrDevice.quaternion.set(0, Math.sin(0.9), 0, Math.cos(0.9)); });
    await expect.poll(async () => { const e = (await eyes(page, 'cyan')).left; return e.count > 200 && Math.abs(e.x - left.x) < 0.1; }).toBe(true);

    await page.keyboard.press('Alt+m');
    await expect.poll(() => cyan(page)).toBe(0);
    expect(await errors(page)).toEqual([]);
  });
}

test('HUD text shows up only when turned on', async ({ page }) => {
  await open(page, 'ui=hud');
  await enterVr(page);
  // The click on "Enter VR" counts as mouse movement, which shows everything for a while.
  await expect.poll(() => screen(page), { timeout: 10_000 }).toMatchObject({ state: 'empty', texts: 0 });
  expect(await cyan(page)).toBe(0);
  await page.keyboard.press('Alt+u');
  await expect.poll(() => cyan(page)).toBeGreaterThan(200);
  expect(await screen(page)).toMatchObject({ state: 'hud', texts: 1 });
});

test('leaves out hidden, clipped and fading text', async ({ page }) => {
  await open(page, 'ui=menu');
  await page.keyboard.press('Alt+h');
  await enterVrByKey(page);
  await expect.poll(() => screen(page)).toMatchObject({ state: 'menu', texts: 1 });
});

test('settings: open from the controller, apply, survive a reload', async ({ page }, info) => {
  await open(page, 'ui=menu');
  await enterVr(page);
  const stick = (v: number) => page.evaluate((x) => window.__xrDevice.controllers.right!.updateButtonValue('thumbstick', x), v);
  await stick(1);
  await expect(page.getByRole('button', { name: 'Restart VR' })).toBeVisible();
  await stick(0);
  await expect.poll(async () => (await screen(page)).texts).toBeGreaterThan(30);
  await expect.poll(() => cyan(page), 'the page is hidden behind the settings').toBe(0);
  await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });

  await page.getByLabel('Resolution').fill('0.5');
  await page.getByRole('button', { name: '1 of 2' }).click();
  await page.getByLabel('Shadows', { exact: true }).uncheck();
  await page.getByRole('button', { name: 'Restart VR' }).click();
  await expect.poll(() => page.evaluate(() => window.__tab2vr.xrInfo!.scale)).toBe(0.5); // the emulator's buffer itself has a fixed size
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(true);
  expect(await errors(page)).toEqual([]);

  await page.reload();
  const settings = () => page.evaluate(() => window.__tab2vr.settings);
  expect(await settings()).toMatchObject({ framebufferScale: 0.5, shadowEvery: 2, shadows: false });
  await page.keyboard.press('Alt+s');
  await page.getByRole('button', { name: 'Defaults' }).click();
  expect(await settings()).toMatchObject({ framebufferScale: 1, shadowEvery: 1, shadows: true });
});

async function enterVrByKey(page: Page): Promise<void> {
  await page.keyboard.press('Alt+v');
  await expect.poll(() => page.evaluate(() => window.__tab2vr.frameStats.frames)).toBeGreaterThan(10);
}
