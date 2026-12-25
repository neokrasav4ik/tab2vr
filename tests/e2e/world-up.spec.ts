import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames, sameSharpness } from './helpers';

/** Where the red box is for each eye: the head as it stands, raised, and turned around (yellow then). */
async function seen(page: Page, query: string, eyeFrames: boolean) {
  await sameSharpness(page);
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(`/?${query}`);
  if (eyeFrames) await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyeFrames: true, eyeLens: 'exact' }; });
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await page.waitForTimeout(500);
  const still = await eyes(page, 'red');
  await page.evaluate(() => window.__xrDevice.position.set(0.1, 1.8, 0));
  await page.waitForTimeout(400);
  const raised = await eyes(page, 'red');
  await page.evaluate(() => window.__xrDevice.quaternion.set(0, 1, 0, 0));
  await page.waitForTimeout(400);
  const behind = await eyes(page, 'yellow');
  return { still, raised, behind };
}

for (const [mode, eyeFrames] of [['game', true], ['raf', false]] as const) {
  test(`a world with z up looks the same as one with y up, mode ${mode}`, async ({ page, context }) => {
    const y = await seen(page, `mode=${mode}`, eyeFrames), z = await seen(await context.newPage(), `mode=${mode}&zup`, eyeFrames);
    expect(y.raised.left.y - y.still.left.y, 'a raised head sees the box elsewhere').not.toBeCloseTo(0, 1);
    for (const at of ['still', 'raised', 'behind'] as const) for (const eye of ['left', 'right'] as const) {
      expect(y[at][eye].count).toBeGreaterThan(100);
      expect(Math.abs(z[at][eye].x - y[at][eye].x), `${at}, ${eye}, x`).toBeLessThan(0.02);
      expect(Math.abs(z[at][eye].y - y[at][eye].y), `${at}, ${eye}, y`).toBeLessThan(0.02);
      expect(z[at][eye].count / y[at][eye].count, `${at}, ${eye}, size`).toBeCloseTo(1, 1);
    }
  });
}
