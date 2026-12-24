import { expect, test } from '@playwright/test';
import { enterVr, expectReadyMenu, frames, noteShaders } from './helpers';

// A shader that is asked for in the middle of the game stops everything until the driver has made it.
for (const three of ['three', 'three-r150']) for (const mode of ['composer', 'hdr']) {
  test(`${three}, ${mode}: looking for a lens in the page's picture needs no shaders of its own`, async ({ page }) => {
    await page.addInitScript(() => {
      Error.stackTraceLimit = 80;
      const made: string[] = Object.assign(window, { __made: [] as string[] }).__made, { linkProgram } = WebGL2RenderingContext.prototype;
      WebGL2RenderingContext.prototype.linkProgram = function (p) { made.push(new Error().stack ?? ''); linkProgram.call(this, p); };
    });
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    await page.goto(`/?three=${three}&mode=${mode}`);
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    await enterVr(page);
    const checked = () => page.evaluate(() => !!(window.__tab2vr as unknown as { eyeFrames?: { bend?: { target: unknown } } }).eyeFrames?.bend?.target);
    await expect.poll(checked, 'the check has been made').toBe(true);
    await page.waitForTimeout(300);
    const made = await page.evaluate(() => (window as unknown as { __made: string[] }).__made);
    expect(made.length, 'the page has some').toBeGreaterThan(0);
    expect(made.filter((s) => /LensCheck/.test(s))).toEqual([]);
  });
}

// The page's own first frame comes later than the headset's: its world is not drawn without its picture before the shaders for that are there.
for (const mode of ['composer', 'hdr']) test(`${mode}: the first frames in VR wait for no shader`, async ({ page }) => {
  await page.addInitScript(() => {
    Error.stackTraceLimit = 80;
    const waited: string[] = Object.assign(window, { __waited: [] as string[] }).__waited, { getProgramInfoLog } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.getProgramInfoLog = function (p) {
      const stack = new Error().stack ?? '';
      if (/drawXr/.test(stack) && this.getExtension('KHR_parallel_shader_compile') && !this.getProgramParameter(p, 0x91b1)) waited.push(stack);
      return getProgramInfoLog.call(this, p);
    };
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(`/?mode=${mode}&every=400`);
  await expect.poll(() => frames(page)).toBeGreaterThan(3);
  await enterVr(page);
  await expect.poll(() => page.evaluate(() => (window.__tab2vr as unknown as { mainDrawn: boolean }).mainDrawn), 'there is a picture').toBe(true);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => (window as unknown as { __waited: string[] }).__waited)).toEqual([]);
});

for (const three of ['three', 'three-r150']) test(`${three}: the first menu in VR needs no new shader`, async ({ page }) => {
  await noteShaders(page);
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(`/?three=${three}`);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await expectReadyMenu(page);
});
