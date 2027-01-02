import { expect, test } from '@playwright/test';
import { colorsAt, enterVr, eyes, frames, sameSharpness } from './helpers';

test.setTimeout(90_000); // on a slow processor
for (const three of ['three', 'three-r150']) for (const how of ['hide', 'take', 'move', 'camera', 'count', 'number', 'clip', 'scenes', 'cameras', 'turns', 'over']) test(`${three}: both eyes see the same two worlds, drawn one after the other into one picture: ${how}`, async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await sameSharpness(page);
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`/?three=${three}&mode=two&how=${how}&hud=off`);
  await expect.poll(() => frames(page)).toBeGreaterThan(20);
  await enterVr(page);
  await page.evaluate(() => { window.__xrDevice.ipd = 0; }); // from one place the eyes have to see the same
  // No head is as straight as the emulator's. With one that is, what the page writes is just what the eye had: nobody can tell that it wrote.
  if (how === 'over') await page.evaluate(() => { window.__xrDevice.quaternion.set(0, Math.sin(0.01), 0, Math.cos(0.01)); });
  await page.waitForTimeout(1500);
  const red = await eyes(page, 'red'), yellow = await eyes(page, 'yellow'), all = JSON.stringify({ red, yellow });
  for (const { left, right } of [red, yellow]) {
    expect(left.count, all).toBeGreaterThan(300);
    expect(Math.abs(right.count - left.count), all).toBeLessThan(left.count * 0.05);
    expect(right.x, all).toBeCloseTo(left.x, 1);
    expect(right.y, all).toBeCloseTo(left.y, 1);
  }
  // … in the same colors, also those of what a buffer was cleared with
  const [left, right] = await colorsAt(page, [red.left, red.right].map(({ x, y }, eye) => ({ x: (x + eye) / 2, y }))) as [number[], number[]];
  left.forEach((v, i) => { expect(Math.abs(v - right[i]!), `${left} ${right}`).toBeLessThan(4); });
  // … each world from its own place, and with the same depth, wherever the head is
  if (how === 'camera' || how === 'over') for (const up of [0.25, -0.25]) {
    await page.evaluate((up) => { window.__xrDevice.ipd = 0.1; window.__xrDevice.position.y += up; }, up);
    await page.waitForTimeout(700);
    const [r, y] = [await eyes(page, 'red'), await eyes(page, 'yellow')], both = JSON.stringify({ up, r, y });
    for (const { left, right } of [r, y]) {
      expect(right.count, both).toBeGreaterThan(300);
      expect(left.x - right.x, both).toBeGreaterThan(0.005);
      expect(right.y, both).toBeCloseTo(left.y, 2);
    }
    expect(Math.abs((r.left.x - r.right.x) - (y.left.x - y.right.x)), both).toBeLessThan(0.004);
    // … and he is in one of them: what hangs upside down moves as the other does
    for (const [now, before] of [[r, red], [y, yellow]] as const) expect((now.left.y - before.left.y) * Math.sign(up), both).toBeGreaterThan(0.01);
    expect(r.left.y - red.left.y, both).toBeCloseTo(y.left.y - yellow.left.y, 1);
    await page.evaluate((up) => { window.__xrDevice.position.y -= up; }, up);
  }
  expect(errors).toEqual([]);
});

for (const three of ['three', 'three-r150']) test(`${three}: a sky that the page paints behind one of two worlds, by where its camera looks, is the right way up for both eyes`, async ({ page }, info) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await sameSharpness(page);
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(`/?three=${three}&mode=two&how=sky&hud=off`);
  await expect.poll(() => frames(page)).toBeGreaterThan(20);
  await enterVr(page);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, Math.sin(0.01), 0, Math.cos(0.01)); });
  await page.waitForTimeout(1500);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const colors = await colorsAt(page, [0.45, 0.95].flatMap((x) => [{ x, y: 0.3 }, { x, y: 0.85 }])) as number[][];
  const way = colors.map((c) => (c[2]! > c[1]! ? 'sky' : 'ground'));
  expect(way, JSON.stringify(colors)).toEqual(['sky', 'ground', 'sky', 'ground']);
});
