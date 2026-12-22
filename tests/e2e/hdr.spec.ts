import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames } from './helpers';

/** The grey wall in the left eye. */
async function wall(page: Page): Promise<number> {
  const clip = { x: 100, y: 300, width: 4, height: 4 };
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const ctx = Object.assign(document.createElement('canvas'), { width: 4, height: 4 }).getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(1, 1, 1, 1).data[0]!;
  }, png);
}

for (const three of ['three', 'three-r150']) {
  for (const film of [false, true]) {
    test(`${three}: a page with its own final shader, film colours ${film ? 'on' : 'off'}`, async ({ page }) => {
      await page.addInitScript((on) => localStorage.setItem('tab2vr.settings', JSON.stringify({ fullPicture: false, filmColors: on })), film);
      await page.addInitScript({ path: 'dist/test/emulator.js' });
      await page.addInitScript({ path: 'dist/tab2vr.user.js' });
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(`/?three=${three}&mode=hdr`);
      await expect.poll(() => frames(page)).toBeGreaterThan(5);
      expect(await wall(page), 'on the page').toBeGreaterThan(110);

      await enterVr(page);
      const v = await wall(page);
      if (film) { expect(v).toBeGreaterThan(130); expect(v).toBeLessThan(155); } else expect(v).toBeLessThan(60);

      const red = await eyes(page, 'red');
      expect(red.left.count).toBeGreaterThan(100);
      expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);

      const r = await page.evaluate(() => window.__tab2vr.report() as { passes: Record<string, number>; frames: { count: number }; log: string[] });
      expect(r.passes.main, 'the reflection is not drawn to the headset').toBeLessThanOrEqual(r.frames.count + 2);
      expect(r.log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);

      await page.getByRole('button', { name: 'Exit VR' }).click();
      await expect(page.getByRole('button', { name: 'Enter VR' })).toBeVisible();
      await expect.poll(() => wall(page), 'the page is itself again').toBeGreaterThan(110);
      await enterVr(page);
      expect(errors).toEqual([]);
    });
  }
}

for (const three of ['three', 'three-r150']) {
  test(`${three}: a page that looks at its own scene first, and finishes the picture itself`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tab2vr.settings', JSON.stringify({ filmColors: true })));
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/?three=${three}&mode=water`);
    await page.evaluate(() => {
      (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], exposureUniform: 'gain', film: { finish: { input: 'map' } }, headCamera: true, depthPrepass: true };
    });
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    const flat = await wall(page);
    expect((await eyes(page, 'cyan')).right.count, 'the page sees red ahead').toBeGreaterThan(1000);

    await enterVr(page);
    expect(Math.abs((await wall(page)) - flat), "the page's own colours").toBeLessThan(4);
    const red = await eyes(page, 'red');
    expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);
    const lamp = await eyes(page, 'cyan');
    expect(Math.min(lamp.left.count, lamp.right.count), 'both eyes').toBeGreaterThan(1000);
    const r = await page.evaluate(() => window.__tab2vr.report() as { passes: Record<string, number>; frames: { count: number } });
    expect(r.passes['main'], 'once a frame').toBeLessThanOrEqual(r.frames.count + 2);

    await page.evaluate(() => { const a = 0.2; window.__xrDevice.quaternion.set(0, Math.sin(a), 0, Math.cos(a)); });
    await expect.poll(async () => (await eyes(page, 'cyan')).right.count, "the page's camera turned with the head: no red ahead").toBe(0);

    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect.poll(async () => (await eyes(page, 'cyan')).right.count, 'the page is itself again').toBeGreaterThan(1000);
    expect(Math.abs((await wall(page)) - flat)).toBeLessThan(4);
    expect(errors).toEqual([]);
  });
}
