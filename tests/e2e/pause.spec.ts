import { expect, test, type Page } from '@playwright/test';
import { button, frames, xrFrames } from './helpers';

/** The game stops when it loses the mouse, and asks for the mouse again at every key and click while it is played. */
async function open(page: Page, profile: boolean): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  if (profile) await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], autoPicture: true, pixelRatio: 1 };
    } as typeof find;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=game');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  expect(await page.evaluate(() => window.__tab2vr.profile?.id === 'test')).toBe(profile);
  await page.evaluate(() => {
    const game = { pauses: 0, paused: false }, canvas = document.querySelector<HTMLElement>('canvas[data-engine]')!;
    Object.assign(window, { __game: game });
    const ask = () => { if (!game.paused && document.pointerLockElement !== canvas) void canvas.requestPointerLock()?.catch(() => {}); };
    for (const t of ['click', 'keyup']) addEventListener(t, () => setTimeout(ask), true);
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas && !game.paused) { game.paused = true; game.pauses++; } });
  });
}
const pauses = (page: Page) => page.evaluate(() => (window as unknown as { __game: { pauses: number } }).__game.pauses);
const has = (page: Page) => page.evaluate(() => document.pointerLockElement?.localName ?? null);
/** The headset takes its time, as a real one does. */
const slow = (page: Page, ms: number, fails = false) => page.evaluate(([wait, no]) => {
  const xr = navigator.xr!, original = xr.requestSession.bind(xr);
  xr.requestSession = async (...args) => {
    await new Promise((r) => setTimeout(r, wait));
    if (no) throw new DOMException('no headset', 'NotSupportedError');
    return original(...args);
  };
}, [ms, fails] as const);

for (const profile of [false, true]) {
  const kind = profile ? 'a game with a profile' : 'an unknown game';
  for (const wait of [0, 1500]) test(`${kind} is not paused by starting VR with the keyboard, the headset answers after ${wait} ms`, async ({ page }) => {
    await open(page, profile);
    if (wait) await slow(page, wait);
    await page.keyboard.press('Alt+v'); // both keys are let go of at nearly the same time: the game asks twice
    await expect.poll(() => xrFrames(page)).toBeGreaterThan(20);
    await page.waitForTimeout(500);
    expect(await pauses(page)).toBe(0);
    expect(await has(page)).toBe('canvas');
  });

  test(`${kind} is not paused when the browser takes the mouse away while VR starts; the player's own pause and the exit still count`, async ({ page }) => {
    await open(page, profile);
    await page.mouse.click(640, 500);
    await expect.poll(() => has(page)).toBe('canvas');
    await slow(page, 1000);
    await page.keyboard.press('Alt+v');
    await page.waitForTimeout(300);
    await page.evaluate(() => Document.prototype.exitPointerLock.call(document)); // the window of the headset's program comes to the front
    await expect.poll(() => xrFrames(page)).toBeGreaterThan(20);
    expect(await pauses(page)).toBe(0);
    expect(await has(page)).toBe('canvas');

    await page.evaluate(() => document.exitPointerLock()); // the game's own menu
    await expect.poll(() => pauses(page)).toBe(1);
    expect(await has(page)).toBeNull();

    await page.evaluate(() => { (window as unknown as { __game: { paused: boolean } }).__game.paused = false; void document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock(); });
    await expect.poll(() => has(page)).toBe('canvas');
    await page.evaluate(() => window.__tab2vr.exit('test'));
    await expect.poll(() => pauses(page), 'out of the headset the game waits').toBe(2);
  });

  test(`${kind} plays on on the screen when VR does not start`, async ({ page }) => {
    await open(page, profile);
    await page.mouse.click(640, 500);
    await expect.poll(() => has(page)).toBe('canvas');
    await slow(page, 500, true);
    await page.keyboard.press('Alt+v');
    await expect.poll(() => page.evaluate(() => !window.__tab2vr.entering && !window.__tab2vr.presenting && window.__tab2vr.log.lines.some((l) => /no headset/.test(l)))).toBe(true);
    await page.waitForTimeout(300);
    expect(await pauses(page)).toBe(0);
    expect(await has(page)).toBe('canvas');
  });
}

test('an unknown game that has the mouse is paused with Y', async ({ page }) => {
  await open(page, false);
  await page.evaluate(() => addEventListener('keydown', (e) => { if (e.code === 'Escape') document.exitPointerLock(); }));
  await page.mouse.click(640, 500);
  await expect.poll(() => has(page)).toBe('canvas');
  await page.keyboard.press('Alt+v');
  await expect.poll(() => xrFrames(page)).toBeGreaterThan(20);
  await page.waitForTimeout(500);
  expect(await pauses(page)).toBe(0);
  await button(page, 'y-button', 1, 'left');
  await page.waitForTimeout(150);
  await button(page, 'y-button', 0, 'left');
  await expect.poll(() => pauses(page)).toBe(1);
});
