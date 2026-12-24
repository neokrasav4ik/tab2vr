import { expect, test } from '@playwright/test';
import { enterVr, eyes } from './helpers';

test('the view does not go up and down with the steps of the page, unless it is asked to', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?matrices=steps');
  await enterVr(page);
  const swing = () => page.evaluate(async () => {
    const t = window.__tab2vr as unknown as { active: { camera: { matrixWorld: { elements: number[] } } }; rig: { world: { elements: number[] } } }, page: number[] = [], ours: number[] = [];
    for (const end = performance.now() + 2000; performance.now() < end;) { await new Promise((ok) => requestAnimationFrame(ok)); page.push(t.active.camera.matrixWorld.elements[13]!); ours.push(t.rig.world.elements[13]!); }
    const d = (a: number[]) => Math.max(...a) - Math.min(...a);
    return { page: d(page), ours: d(ours) };
  });
  await page.waitForTimeout(5000);
  const on = await swing();
  expect(on.page).toBeGreaterThan(0.09);
  expect(on.ours).toBeLessThan(0.03);
  await page.evaluate(() => (window.__tab2vr as unknown as { change(s: object): void }).change({ steadyWalk: false }));
  await page.waitForTimeout(500);
  expect((await swing()).ours).toBeGreaterThan(0.09);
});

test('what the player holds does not go up and down before the view that stays', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=shooter&hand=apart&pad=off');
  await enterVr(page);
  const at = async (high: number) => {
    await page.evaluate((h) => { (window.__tab2vr as unknown as { rig: { walk: { poll(): number } } }).rig.walk.poll = () => h; }, high); // so much the page's camera is too high
    await page.waitForTimeout(500);
    const { left, right } = await eyes(page, 'magenta');
    expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
    return left.y;
  };
  expect(Math.abs(await at(0.1) - await at(-0.1))).toBeLessThan(0.005); // of the picture's height
});
