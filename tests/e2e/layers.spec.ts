import { expect, test } from '@playwright/test';
import { enterVr, eyes, frames } from './helpers';

for (const three of ['three', 'three-r150']) {
  test(`${three}: a page that draws the world in parts, by layers`, async ({ page }) => {
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`/?three=${three}&mode=layers`);
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    await enterVr(page);

    for (const color of ['red', 'yellow'] as const) { // the first part and the second one
      const { left, right } = await eyes(page, color);
      expect(left.count, color + ', left eye').toBeGreaterThan(100);
      expect(right.count, color + ', right eye').toBeGreaterThan(100);
      expect(left.x - right.x, color + ', stereo').toBeGreaterThan(0.005);
    }
    const hidden = await eyes(page, 'magenta');
    expect([hidden.left.count, hidden.right.count], 'hidden from the page camera').toEqual([0, 0]);
    expect(errors).toEqual([]);
  });
}
