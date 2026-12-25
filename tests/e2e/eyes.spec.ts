import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames, sameSharpness } from './helpers';

interface Game { frames: number; game: { steps: number; sizes: string[] }; camera: { position: { x: number; y: number; z: number }; fov: number; aspect: number; view: { fullWidth: number; width: number } | null; matrixWorldInverse: { copy(...a: unknown[]): unknown } } }
const game = (page: Page) => page.evaluate(() => {
  const { frames, game: { steps, sizes }, camera: { position: p, aspect } } = window.__fixture as unknown as Game;
  return { frames, steps, sizes: [...sizes], position: [p.x, p.y, p.z], aspect };
});

for (const three of ['three', 'three-r150']) {
  test(`${three}: the page draws its own finished picture for each eye`, async ({ page }) => {
    await sameSharpness(page);
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/?three=${three}&mode=game`);
    await page.evaluate((lens) => {
      (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeLens: lens, marks: [{ at: '#mark', shape: 'box', size: 6, color: [0, 1, 1] }] };
    }, three === 'three' ? 'exact' : true);
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    const before = await game(page);
    await page.evaluate(() => { // what the page may read from its camera
      const c = (window.__fixture as unknown as Game).camera, { copy } = c.matrixWorldInverse, seen = new Set<string>();
      Object.assign(window, { __lenses: seen });
      c.matrixWorldInverse.copy = function (...a) { seen.add(`${c.fov.toFixed(1)} ${c.aspect.toFixed(2)}${c.view ? ' view' : ''}`); return copy.apply(this, a); };
    });
    const lens = () => page.evaluate(() => { const { fov, view } = (window.__fixture as unknown as Game).camera; return [fov, view]; });
    const own = await lens();

    await enterVr(page);
    await page.waitForTimeout(500);
    const red = await eyes(page, 'red'), mark = await eyes(page, 'cyan');
    expect(red.left.count).toBeGreaterThan(100);
    expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);
    for (const eye of ['left', 'right'] as const) {
      expect(mark[eye].count, 'the mark is drawn').toBeGreaterThan(20);
      expect(Math.abs(mark[eye].x - red[eye].x), 'the mark is on the box').toBeLessThan(0.03);
    }

    expect(await page.evaluate(() => [...(window as unknown as { __lenses: Set<string> }).__lenses]), 'as wide as the eye while it draws').toContain(three === 'three' ? '90.0 0.89 view' : '90.0 0.89');
    expect(await lens(), 'between the frames it is its own').toEqual(own);

    await page.evaluate(() => window.__xrDevice.position.set(0.2, 1.6, 0)); // the head moves aside: the camera of the page must not
    const a = await game(page), xrA = await xrFrames(page);
    await page.waitForTimeout(500);
    const b = await game(page), xrB = await xrFrames(page);
    expect((b.frames - a.frames) / (b.steps - a.steps), 'two pictures, one step').toBeCloseTo(2, 1);
    expect(Math.abs(b.steps - a.steps - (xrB - xrA))).toBeLessThanOrEqual(3);
    expect(b.sizes, 'told once').toHaveLength(1);
    expect(b.sizes[0]).toBe('640x720');
    expect(b.position, 'the head does not push the camera of the page').toEqual(before.position);

    // Behind the player.
    await page.evaluate(() => window.__xrDevice.quaternion.set(0, 1, 0, 0));
    await page.waitForTimeout(300);
    const yellow = await eyes(page, 'yellow');
    expect(yellow.left.count).toBeGreaterThan(100);
    expect(yellow.right.count).toBeGreaterThan(100);

    const r = await page.evaluate(() => window.__tab2vr.report() as { log: string[] });
    expect(r.log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(page.getByRole('button', { name: 'Enter VR' })).toBeVisible();
    await expect.poll(async () => (await game(page)).sizes.at(-1), 'the page fills its window again').toBe('1280x720');
    expect((await game(page)).aspect).toBeCloseTo(1280 / 720);
    expect(await page.evaluate(() => [innerWidth, Object.hasOwn((window.__fixture as unknown as Game).camera, 'updateMatrixWorld')])).toEqual([1280, false]);
    await enterVr(page);
    expect(errors).toEqual([]);
  });
}

for (const density of [1, 2]) {
  test(`the page takes its size from the element around its canvas, density ${density}`, async ({ page }) => {
    await sameSharpness(page);
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/?mode=game&size=container');
    await page.evaluate((eyeDensity) => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeDensity }; }, density);
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    const container = await page.evaluateHandle(() => document.querySelector('canvas')!.parentElement!);

    for (let i = 0; i < 2; i++) { // out and in again
      await enterVr(page);
      await page.waitForTimeout(500);
      const red = await eyes(page, 'red');
      expect(red.left.count, 'the world is drawn').toBeGreaterThan(100);
      expect(red.right.count).toBeGreaterThan(100);
      expect((await game(page)).sizes.at(-1)).toBe(`${640 / density}x${720 / density}`);
      expect(await container.evaluate((e) => [e.clientWidth, e.getBoundingClientRect().width, Object.getOwnPropertyNames(e)]), 'only while it is told').toEqual([1280, 1280, []]);

      await page.evaluate(() => window.dispatchEvent(new Event('resize'))); // the player changes the window
      await page.waitForTimeout(300);
      expect((await eyes(page, 'red')).left.count, 'still drawn').toBeGreaterThan(100);
      expect((await page.evaluate(() => window.__tab2vr.report() as { log: string[] })).log.filter((l) => /GL error: [1-9]/.test(l))).toEqual([]);

      await page.getByRole('button', { name: 'Exit VR' }).click();
      await expect(page.getByRole('button', { name: 'Enter VR' })).toBeVisible();
      await expect.poll(async () => (await game(page)).sizes.at(-1)).toBe('1280x720');
    }
    expect(errors).toEqual([]);
  });
}

test('what the page shows for one of its frames only, like the flash of a shot, is there for both eyes', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=composer&flash=on');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, pixelRatio: 1 }; });
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await page.waitForTimeout(500);
  let seen = 0;
  for (let i = 0; i < 30 && seen < 3; i++) {
    const { left, right } = await eyes(page, 'red');
    // A slow computer takes just as many frames for each picture, and may meet only those without the flash: another moment is tried.
    if (Math.max(left.count, right.count) < 100) { await page.waitForTimeout(5 + (i % 7) * 7); continue; }
    seen++;
    expect(Math.min(left.count, right.count), 'the other eye').toBeGreaterThan(Math.max(left.count, right.count) * 0.8);
  }
  expect(seen).toBeGreaterThan(0);
});

for (const once of [true, false]) test(`both eyes see a thing with the same triangles, ${once ? 'one run' : 'two runs'} of the page`, async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?three=three&mode=shooter&lod=1.46'); // the left eye is nearer than that, the right one is not
  await page.evaluate((eyeOnce) => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeOnce }; }, once);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await page.waitForTimeout(500);
  const near = await eyes(page, 'cyan'), far = await eyes(page, 'yellow');
  expect(near.left.count).toBeGreaterThan(200);
  expect(near.right.count, 'the right eye sees the box too').toBeGreaterThan(200);
  expect(far.left.count + far.right.count, 'and no ball').toBeLessThan(20);
});

// Side by side in one buffer: drawn again for the second eye, a map that lands in the place of another leaves that eye without the shadow.
for (const three of ['three', 'three-r150', 'three-r128']) for (const way of ['buffer', 'told']) test(`${three}: both eyes see the same shadow, its place in the page's maps set through the ${way === 'told' ? 'renderer' : 'buffer'}`, async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await sameSharpness(page);
  await page.goto(`/?three=${three}&mode=composer&shadows=${way}`);
  await expect.poll(() => frames(page)).toBeGreaterThan(20);
  await enterVr(page);
  await page.evaluate(() => { window.__xrDevice.ipd = 0; }); // from one place the eyes have to see the same
  await page.waitForTimeout(1000);
  const dark = await eyes(page, 'magenta'), light = await eyes(page, 'cyan');
  expect(dark.left.count).toBeGreaterThan(200);
  expect(light.left.count).toBeGreaterThan(200);
  for (const { left, right } of [dark, light]) expect(Math.abs(right.count - left.count), JSON.stringify([dark, light])).toBeLessThan(left.count * 0.05);
  expect(dark.left.x, 'on its right half').toBeGreaterThan(light.left.x);
});
