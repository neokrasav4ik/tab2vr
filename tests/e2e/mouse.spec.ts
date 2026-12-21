import { expect, test, type Page } from '@playwright/test';
import { button, enterVr, eyes, frames } from './helpers';

interface Shooter { look: { yaw: number; pitch: number; shots: number } }
const look = (page: Page) => page.evaluate(() => ({ ...(window.__fixture as unknown as Shooter).look }));
const point = (page: Page, yaw: number) => page.evaluate((a) => window.__xrDevice.controllers.right!.quaternion.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)), yaw);
const lock = (page: Page, on: boolean) => page.evaluate((o) => { if (o) void document.querySelector('canvas')!.requestPointerLock(); else document.exitPointerLock(); }, on);

for (const three of ['three', 'three-r150']) {
  test(`${three}: a page that knows only the mouse is played with the controllers`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    // The profile has to be there from the start: it takes over the page's pointer lock.
    await page.addInitScript(() => {
      const find = Array.prototype.find;
      Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
        if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
        Array.prototype.find = find;
        return {
          id: 'test', match: [], eyeFrames: true, handCamera: true, drawsEvery: 3, pixelRatio: 1,
          mouse: { turn: 0.002 }, keys: { 'right-trigger': 'Mouse0' },
        };
      } as typeof find;
    });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    await page.goto(`/?three=${three}&mode=shooter`);
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    expect(await page.evaluate(() => window.__tab2vr.profile?.id)).toBe('test');
    await enterVr(page);

    // Without the mouse the page draws every third frame: both eyes must have a picture in each frame anyway.
    await page.waitForTimeout(300);
    for (let i = 0; i < 3; i++) {
      const red = await eyes(page, 'red');
      expect(red.left.count).toBeGreaterThan(100);
      expect(red.right.count).toBeGreaterThan(100);
    }
    expect(await page.evaluate(() => window.__tab2vr.stats.repeated)).toBe(0);

    await point(page, 0);
    await lock(page, true);
    await page.waitForTimeout(500);
    await point(page, 0.4);
    await expect.poll(async () => (await look(page)).yaw).toBeCloseTo(0.4, 1);
    const before = await eyes(page, 'red');
    expect((before.left.x + before.right.x) / 2, 'the world has not turned').toBeCloseTo(0.5, 1);
    const held = await eyes(page, 'magenta');
    expect(held.left.count, 'what the page holds is where it aims').toBeGreaterThan(20);
    expect((held.left.x + held.right.x) / 2).toBeLessThan(0.45);
    expect((held.left.x + held.right.x) / 2, 'as wide as the eye sees').toBeGreaterThan(0.15);

    await button(page, 'trigger', 1);
    await expect.poll(async () => (await look(page)).shots).toBe(1);
    await button(page, 'trigger', 0);

    await point(page, 0);
    await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', -1, 0));
    await expect.poll(async () => (await look(page)).yaw, 'the body turns to the left').toBeCloseTo(Math.PI / 6, 1);
    await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, 0));

    await lock(page, false);
    await page.waitForTimeout(200);
    const { yaw } = await look(page);
    await point(page, 0.5);
    await page.waitForTimeout(300);
    expect((await look(page)).yaw, 'a menu is not turned').toBe(yaw);

    await lock(page, true);
    await page.waitForTimeout(100);
    const lost = page.evaluate(() => new Promise((done) => document.addEventListener('pointerlockchange', () => done(document.pointerLockElement), { once: true })));
    await page.getByRole('button', { name: 'Exit VR' }).click();
    expect(await lost, 'the page knows that it has no mouse any more').toBeNull();
    const log = await page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l)));
    expect(log).toEqual([]);
    expect(errors).toEqual([]);
  });
}
