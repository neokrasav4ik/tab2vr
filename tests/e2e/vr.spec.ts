import { expect, test } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames } from './helpers';

for (const three of ['three', 'three-r150', 'three-r128']) {
  for (const mode of ['raf', 'animloop', 'composer', 'normals', 'r3f']) {
    test(`${three}, ${mode}: stereo in, page keeps running, clean exit`, async ({ page }, info) => {
      await page.addInitScript({ path: 'dist/test/emulator.js' });
      await page.addInitScript({ path: 'dist/tab2vr.user.js' });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`/?three=${three}&mode=${mode}`);
      await expect.poll(() => frames(page)).toBeGreaterThan(5);
      expect((await eyes(page, 'magenta')).left.count, 'flat overlay before VR').toBeGreaterThan(0);

      await enterVr(page);
      await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
      const before = await frames(page);
      await expect.poll(() => frames(page), 'page logic runs in VR').toBeGreaterThan(before + 10);

      const red = await eyes(page, 'red');
      expect(red.left.count).toBeGreaterThan(100);
      expect(red.right.count).toBeGreaterThan(100);
      expect(red.left.x - red.right.x, 'a near object is further right for the left eye').toBeGreaterThan(0.01);
      if (mode === 'composer' || mode === 'normals') await expect.poll(async () => { const { left, right } = await eyes(page, 'magenta'); return Math.min(left.count, right.count); }, 'flat overlay hangs before both eyes').toBeGreaterThan(40);
      else expect((await eyes(page, 'magenta')).left.count, 'flat overlay is not drawn in VR').toBe(0);

      const report = await page.evaluate(() => window.__tab2vr.report() as { passes: Record<string, number>; log: string[] });
      expect(report.passes.main).toBeGreaterThan(10);
      expect(report.passes.aux, 'the mirror is a helper pass').toBeGreaterThan(10);
      expect(report.log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);

      await page.getByRole('button', { name: 'Exit VR' }).click();
      await expect(page.getByRole('button', { name: 'Enter VR' })).toBeVisible();
      const after = await frames(page);
      await expect.poll(() => frames(page), 'page runs on after VR').toBeGreaterThan(after + 10);

      await enterVr(page); // a second entry works too
      expect(errors).toEqual([]);
    });
  }
}

test('head turn, recenter and controllers', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/');
  await enterVr(page);
  expect(await page.evaluate(() => window.__fixture!.connected)).toBe(1);

  expect((await eyes(page, 'yellow')).left.count).toBe(0);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); }); // turn around
  await expect.poll(async () => (await eyes(page, 'yellow')).left.count).toBeGreaterThan(100);

  // Hold the left stick: "straight ahead" is now where the head looks, i.e. the red box again.
  await page.evaluate(() => { window.__xrDevice.controllers.left!.updateButtonValue('thumbstick', 1); });
  await expect.poll(async () => (await eyes(page, 'red')).left.count).toBeGreaterThan(100);
  await page.evaluate(() => { window.__xrDevice.controllers.left!.updateButtonValue('thumbstick', 0); });

  await page.evaluate(() => {
    const { left, right } = window.__xrDevice.controllers;
    right!.updateButtonValue('trigger', 1);
    left!.updateAxes('thumbstick', -1, 0);
  });
  await expect.poll(() => page.evaluate(() => window.__fixture!.pressed)).toEqual([7]);
  expect(await page.evaluate(() => window.__fixture!.axes[0])).toBe(-1);

  const n = await xrFrames(page);
  await expect.poll(() => xrFrames(page)).toBeGreaterThan(n);
});

test('where the head was before the headset showed the page does not count', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.addInitScript(() => {
    // The first frames come with a made-up pose: the head is turned around.
    let n = 0;
    addEventListener('DOMContentLoaded', () => {
      const { getViewerPose } = XRFrame.prototype;
      XRFrame.prototype.getViewerPose = function (space) {
        const pose = getViewerPose.call(this, space);
        if (n < 12 && window.__xrDevice.quaternion.y) Object.defineProperty(pose, 'emulatedPosition', { value: true });
        return pose;
      };
      const count = () => { if (window.__tab2vr.frameStats.frames && ++n === 12) window.__xrDevice.quaternion.set(0, 0, 0, 1); requestAnimationFrame(count); };
      count();
      window.__xrDevice.quaternion.set(0, 1, 0, 0);
    });
  });
  await page.goto('/');
  await enterVr(page);
  await expect.poll(async () => (await eyes(page, 'red')).left.count).toBeGreaterThan(100);
  expect((await eyes(page, 'yellow')).left.count).toBe(0);
});

test('asks for a WebGL context the headset can use', async ({ page }) => {
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, attrs?: object) {
      if (type === 'webgl2') Object.assign(window, { __attrs: attrs });
      return native.call(this, type, attrs);
    } as typeof native;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  expect(await page.evaluate(() => (window as unknown as { __attrs: object }).__attrs)).toMatchObject({ xrCompatible: true });
});

test('late start: finds a game that is already running', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.goto('/');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await page.addScriptTag({ path: 'dist/tab2vr.user.js' });
  await expect.poll(() => page.evaluate(() => window.__tab2vr.ready)).toBe(true);
});
