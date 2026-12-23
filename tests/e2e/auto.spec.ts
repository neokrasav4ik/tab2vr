import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames } from './helpers';

// Pages without a profile: tab2vr looks at how they draw and chooses how to get their picture into the headset.
interface Report { picture: { mode: string; why: string } | null; profile: string | null; passes: Record<string, number>; log: string[] }
const report = (page: Page) => page.evaluate(() => window.__tab2vr.report() as unknown as Report);
async function open(page: Page, query: string, settings: object = {}): Promise<string[]> {
  await page.addInitScript((s) => { if (!localStorage.getItem('tab2vr.settings')) localStorage.setItem('tab2vr.settings', JSON.stringify(s)); }, settings);
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?' + query);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  return errors;
}
async function stereo(page: Page): Promise<void> {
  await expect.poll(async () => { const { left, right } = await eyes(page, 'red'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'red');
  expect(left.x - right.x, 'stereo').toBeGreaterThan(0.01);
}

for (const three of ['three', 'three-r150']) {
  for (const [mode, picture] of [['raf', 'simple'], ['composer', 'full'], ['hdr', 'full'], ['water', 'full']] as const) {
    test(`${three}, ${mode}: ${picture} picture`, async ({ page }) => {
      const errors = await open(page, `three=${three}&mode=${mode}`);
      await enterVr(page);
      await page.waitForTimeout(400);
      await stereo(page);
      const r = await report(page);
      expect(r).toMatchObject({ profile: null, picture: { mode: picture } });
      expect(r.log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
      await page.evaluate(() => window.__xrDevice.quaternion.set(0, 1, 0, 0));
      await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
      await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 0, 0, 1); window.__tab2vr.exit(); });
      await page.waitForTimeout(500);
      await enterVr(page);
      await stereo(page);
      expect(errors).toEqual([]);
    });
  }
}

for (const query of ['three=three&mode=raf', 'three=three-r150&mode=raf', 'three=three&mode=composer']) test(`${query}: a page that finishes its picture on another canvas`, async ({ page }) => {
  const errors = await open(page, query + '&finish=canvas');
  const flat = await eyes(page, 'red');
  expect(flat.left.count + flat.right.count, 'bright on the page').toBeGreaterThan(100);
  for (let k = 0; k < 2; k++) {
    await enterVr(page);
    await page.waitForTimeout(400);
    await stereo(page); // the raw red is too dark to be counted
    const r = await report(page);
    expect(r.picture).toMatchObject({ mode: 'full', why: expect.stringContaining('another canvas') });
    expect(r.log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
    await page.evaluate(() => window.__tab2vr.exit());
    await page.waitForTimeout(500);
  }
  expect((await eyes(page, 'red')).left.count, 'the page goes on as before').toBeGreaterThan(flat.left.count * 0.8);
  expect(errors).toEqual([]);
});

test('a HUD that the page draws on a canvas is on the screen in VR, its background is not', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=canvas');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'magenta');
  expect(left.count + right.count, 'the picture behind the page').toBeLessThan(20_000);
  await page.waitForTimeout(3000);
  expect((await eyes(page, 'cyan')).left.count, 'it stays').toBeGreaterThan(100);
  await stereo(page);
  expect(errors).toEqual([]);
});

test('a page that updates its camera before it places it: the head turns the view of both eyes', async ({ page }) => {
  await open(page, 'mode=composer&matrices=late');
  await enterVr(page);
  await stereo(page);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'yellow');
  expect(Math.abs(left.count - right.count), 'the same in both').toBeLessThan(left.count * 0.2);
});

test('a page that writes the places of both its cameras itself: the world and what the player holds turn away in both eyes', async ({ page }) => {
  await open(page, 'mode=shooter&matrices=world');
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'magenta'); return Math.min(e.left.count, e.right.count); }, 'what it holds').toBeGreaterThan(100);
  const held = await eyes(page, 'magenta');
  expect(Math.abs(held.left.count - held.right.count), 'the same in both').toBeLessThan(held.left.count * 0.2);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
  const e = await eyes(page, 'magenta');
  expect(e.left.count + e.right.count).toBe(0);
});

test('the same while the page walks: a step that ends near an eye does not take the turn of the head away', async ({ page }) => {
  await open(page, 'mode=composer&matrices=walk');
  await enterVr(page);
  await stereo(page);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
  for (let k = 0; k < 8; k++) {
    const { left, right } = await eyes(page, 'yellow');
    expect(Math.min(left.count, right.count), 'in every frame').toBeGreaterThan(100);
    expect(Math.abs(left.count - right.count), 'the same in both').toBeLessThan(left.count * 0.2);
  }
});

test('a game that moves on with each of its frames is not twice as fast', async ({ page }) => {
  await open(page, 'mode=composer');
  await enterVr(page);
  const [a, xrA] = [await frames(page), await xrFrames(page)];
  await page.waitForTimeout(1000);
  const [b, xrB] = [await frames(page), await xrFrames(page)];
  expect(Math.abs(b - a - (xrB - xrA)), 'one frame of the page for one of the headset').toBeLessThanOrEqual(3);
});

test('the simple picture can be chosen, and is remembered', async ({ page }) => {
  await open(page, 'mode=composer');
  await enterVr(page);
  expect((await report(page)).picture!.mode).toBe('full');
  await page.evaluate(() => { const t = window.__tab2vr as unknown as { change(s: object): void; restart(): void }; t.change({ fullPicture: false }); t.restart(); });
  await expect.poll(async () => (await report(page)).picture).toEqual({ mode: 'simple', why: 'chosen in the settings' });
  await stereo(page);
  await page.reload();
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  expect((await report(page)).picture!.mode).toBe('simple');
});

test('a full picture that never comes: back to the simple one, with the reason', async ({ page }) => {
  await open(page, 'mode=composer');
  // The page takes its finished picture elsewhere: nothing of it goes to the screen.
  await page.evaluate(() => { window.__fixture!.astray = true; });
  await enterVr(page);
  await expect.poll(async () => (await report(page)).picture, { timeout: 20_000 }).toEqual({ mode: 'simple', why: 'the full picture stayed empty' });
  await stereo(page);
});

test('a HUD with small letters, made for the shape of an eye, is shown larger and stays in its corner', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=eye-hud');
  await enterVr(page);
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as { menuScreen: { state: string } }).menuScreen.state), { timeout: 10_000 }).toBe('hud');
  const shown = () => page.evaluate(() => {
    const { pictures = [] } = (window.__tab2vr as unknown as { ui: { last: { pictures?: Array<{ x: number; y: number; w: number; h: number; from?: { w: number } }> } } }).ui.last;
    return pictures.map(({ x, y, w, h, from }) => ({ x, bottom: y + h, times: from ? w / from.w : 0 }));
  });
  await expect.poll(async () => (await shown())[0]?.times ?? 0).toBeGreaterThan(1.5);
  const [hud, ...rest] = await shown();
  expect(rest).toEqual([]);
  expect(hud!.x).toBeLessThan(60);
  expect(hud!.bottom).toBeGreaterThan(640);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('the picture behind a menu is behind it in VR too', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=picture');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(10_000);
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a page that smears its picture by its own movement: while the head turns, both eyes get the same', async ({ page }) => {
  await open(page, 'mode=composer&blur=on');
  await enterVr(page);
  await page.waitForTimeout(400);
  const most = await page.evaluate(async () => {
    const state = window.__fixture as unknown as { moves: number[][] };
    let apart = 0, moved = 0;
    for (let i = 0; i < 40; i++) {
      window.__xrDevice.quaternion.set(0, Math.sin(i * 0.01), 0, Math.cos(i * 0.01));
      const { frames } = window.__tab2vr.frameStats;
      while (window.__tab2vr.frameStats.frames < frames + 1) await new Promise((r) => setTimeout(r, 2));
      const [a, b] = state.moves;
      if (i < 5) continue;
      apart = Math.max(apart, Math.abs(a![0]! - b![0]!));
      moved = Math.max(moved, Math.abs(a![0]!));
    }
    return { apart, moved };
  });
  expect(most.moved, 'the head turns').toBeGreaterThan(0.01);
  expect(most.apart).toBeLessThan(0.004);
});
