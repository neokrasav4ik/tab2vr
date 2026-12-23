import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames } from './helpers';

// Pages that keep to fewer frames than the headset shows, or stop drawing for a while.
interface Box { position: { x: number } }
const both = async (page: Page, color: 'red' | 'yellow') => { const e = await eyes(page, color); return Math.min(e.left.count, e.right.count); };

for (const three of ['three', 'three-r150']) for (const mode of ['composer', 'hdr', 'water']) {
  test(`${three}, ${mode}: a page that draws seldom is whole in both eyes all the time`, async ({ page }, info) => {
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/GL_INVALID|WebGL: /.test(m.text())) errors.push(m.text()); });
    await page.goto(`/?three=${three}&mode=${mode}&every=250`);
    await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeDelay: 0.01, pixelRatio: 1 }; });
    await expect.poll(() => frames(page)).toBeGreaterThan(3);
    await enterVr(page);
    await page.waitForTimeout(900);
    await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
    for (let i = 0; i < 6; i++) {
      const red = await eyes(page, 'red');
      expect(Math.min(red.left.count, red.right.count), 'no eye is black').toBeGreaterThan(100);
      expect(Math.abs(red.left.count - red.right.count)).toBeLessThan(red.left.count * 0.1);
      expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);
      await page.waitForTimeout(37);
    }
    const [a, xrA] = [await frames(page), await xrFrames(page)];
    await page.waitForTimeout(1000);
    const [b, xrB] = [await frames(page), await xrFrames(page)];
    expect(b - a, 'the page keeps its own pace').toBeLessThanOrEqual(5);
    expect(xrB - xrA, 'the headset gets more').toBeGreaterThan(b - a);

    // It stops for good: the head still looks around.
    await page.evaluate(() => { (window.__fixture as unknown as { loading: boolean }).loading = true; });
    await page.evaluate(() => window.__xrDevice.quaternion.set(0, 1, 0, 0));
    await expect.poll(() => both(page, 'yellow'), 'behind the player').toBeGreaterThan(100);
    await page.evaluate(() => { (window.__fixture as unknown as { loading: boolean }).loading = false; window.__tab2vr.exit(); });
    await page.waitForTimeout(500);
    expect(await both(page, 'red'), 'the page is back').toBeGreaterThan(50);
    expect(errors).toEqual([]);
  });
}

for (const three of ['three', 'three-r150']) test(`${three}: a page that draws seldom and copies the depth of its world past three.js: each eye has its own`, async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/GL_INVALID|WebGL: /.test(m.text())) errors.push(m.text()); });
  await page.goto(`/?three=${three}&mode=composer&depth=kept&every=250`);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeDelay: 0.01, pixelRatio: 1 }; });
  await expect.poll(() => frames(page)).toBeGreaterThan(3);
  expect((await eyes(page, 'cyan')).left.count, 'on the monitor').toBe(0);
  await enterVr(page);
  await page.waitForTimeout(900);
  const red = await eyes(page, 'red'), wrong = await eyes(page, 'cyan');
  expect(Math.min(red.left.count, red.right.count), 'no eye is black').toBeGreaterThan(100);
  expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);
  expect([wrong.left.count, wrong.right.count]).toEqual([0, 0]);
  expect(errors).toEqual([]);
});

test('a page that writes the matrices of its camera itself: the head turns the view', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=composer&matrices=world');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeDelay: 0.01, handCamera: true, pixelRatio: 1 }; });
  await expect.poll(() => frames(page)).toBeGreaterThan(3);
  const flat = await eyes(page, 'red');
  await enterVr(page);
  await page.waitForTimeout(300);
  const red = await eyes(page, 'red');
  expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);
  await page.evaluate(() => window.__xrDevice.quaternion.set(0, 1, 0, 0));
  await expect.poll(() => both(page, 'yellow'), 'behind the player').toBeGreaterThan(100);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 0, 0, 1); window.__tab2vr.exit(); });
  await page.waitForTimeout(500);
  const back = await eyes(page, 'red');
  expect(Math.abs(back.left.count - flat.left.count), 'the page is as before').toBeLessThan(flat.left.count * 0.05);
});

for (const three of ['three', 'three-r150']) for (const every of [0, 250]) test(`${three}, every ${every} ms: a page that leaves out what is not in its view goes by where the head looks`, async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(`/?three=${three}&mode=composer&cull=own&every=${every}`);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeDelay: 0.01, pixelRatio: 1 }; });
  await expect.poll(() => frames(page)).toBeGreaterThan(3);
  await enterVr(page);
  await page.waitForTimeout(1200);
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count), 'the page looks up, the head looks straight ahead').toBeGreaterThan(100);
});
