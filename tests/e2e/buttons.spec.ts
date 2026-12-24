import { expect, test, type Page } from '@playwright/test';
import { button, enterVr, frames } from './helpers';

// Pages without a profile: everything that the page can do is on the controllers, and the player sees what is where.
interface Buttons { rows: string[]; ring: string[]; shown: string | null; aloft: boolean }
const buttons = (page: Page) => page.evaluate(() => (window.__tab2vr.report() as unknown as { buttons: Buttons }).buttons);
const HELP = [['WASD', 'Move'], ['Space', 'Jump'], ['Shift', 'Sprint'], ['R', 'Reload'], ['E', 'Use'], ['C', 'Crouch'], ['F', 'Flashlight'], ['G', 'Grenade'], ['V', 'Melee'], ['H', 'Heal'], ['M', 'Map'], ['X', 'Seal suit'], ['T', 'Pulse'], ['Q', 'Scan']];

async function open(page: Page, html = ''): Promise<void> {
  await page.route(/\/\?/, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: await r.text() + `<script>window.help = ${JSON.stringify(HELP)}</script>${html}` });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=shooter&pad=off');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await page.evaluate(() => {
    for (const el of document.querySelectorAll<HTMLElement>('body > div, body > div *')) el.style.pointerEvents = el.dataset['engine'] ? 'auto' : 'none';
    const w = window as unknown as { came: string[] };
    w.came = [];
    window.addEventListener('keydown', (e) => w.came.push(e.code), true);
    document.querySelector<HTMLElement>('canvas[data-engine]')!.requestPointerLock();
  });
}

test('the keys that a page lists in its scripts: each has a button or a place on the ring, and the pictures say so', async ({ page }) => {
  await open(page);
  await expect.poll(async () => (await buttons(page)).shown, 'when the game begins').toBe('front');
  await expect.poll(async () => (await buttons(page)).ring.length, { timeout: 15000 }).toBeGreaterThan(0);
  const { rows, ring } = await buttons(page), all = [...rows, ...ring].join('\n');
  for (const [, what] of HELP) expect(all, what).toContain(what);
  expect(rows.join()).toContain('press + tilt More');

  // Up on the ring is the first of them.
  const code = ring[0]!.split(' ')[0]!, stick = (x: number, y: number) => page.evaluate(([a, b]) => window.__xrDevice.controllers.right!.updateAxes('thumbstick', a!, b!), [x, y]);
  await button(page, 'thumbstick', 1);
  await stick(0, -1);
  await expect.poll(async () => (await buttons(page)).shown).toBe('ring');
  await page.waitForTimeout(1000);
  const came = () => page.evaluate(() => (window as unknown as { came: string[] }).came);
  expect(await came(), 'nothing before it is let go').not.toContain(code);
  await button(page, 'thumbstick', 0);
  await stick(0, 0);
  await expect.poll(came).toContain(code);
  expect(await page.evaluate(() => (window.__tab2vr as unknown as { panel: { settingsOpen: boolean } }).panel.settingsOpen), 'the settings stay closed').toBe(false);

  // A look at the controllers brings the pictures back.
  await expect.poll(async () => (await buttons(page)).shown, { timeout: 20000 }).toBeNull();
  await page.evaluate(() => {
    const d = window.__xrDevice;
    d.quaternion.set(-0.34, 0, 0, 0.94);
    for (const [h, x] of [['left', -0.12], ['right', 0.12]] as const) { d.controllers[h]!.position.set(x, 1.2, -0.42); d.controllers[h]!.quaternion.set(0.3, 0, 0, 0.95); }
  });
  await expect.poll(async () => (await buttons(page)).shown).toBe('hands');
});

test('the list is found after dozens of other scripts, too: a game in one file', async ({ page }) => {
  const many = Array.from({ length: 40 }, (_, i) => `<script>window.n${i} = ${i}</script>`).join('');
  await open(page, many + '<script>window.pad = { gamepad: { jump: 0, melee: 1, reload: 2, swap: 3, aim: 6, fire: 7, crouch: 11 } }</script>');
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { log: string[] }).log.filter((l) => l.includes('the scripts name')).join()), { timeout: 15000 }).toMatch(/7 buttons of a gamepad/);
});

test('what the page says of a key for a moment is on its button for that moment', async ({ page }) => {
  await open(page, '<div id="hint" style="position:fixed;bottom:9px"><b>SHIFT</b> <span>Sprint</span></div>');
  const grip = async () => (await buttons(page)).rows.find((r) => r.startsWith('left grip'));
  await expect.poll(grip, { timeout: 15000 }).toBe('left grip Sprint');
  await expect.poll(async () => (await buttons(page)).shown, { timeout: 20000 }).toBeNull();
  await page.evaluate(() => { document.querySelector('#hint')!.innerHTML = '<b>SHIFT</b> <span>Fly</span>'; });
  await expect.poll(grip).toBe('left grip Fly');
  expect((await buttons(page)).shown, 'this is news').toBe('front');
  await page.evaluate(() => { document.querySelector('#hint')!.innerHTML = '<b>SHIFT</b> <span>Sprint</span>'; });
  await expect.poll(grip).toBe('left grip Sprint');
});

test('who can fly takes off with the right stick alone: a jump, and then the key that the page offers in the air', async ({ page }) => {
  await open(page, `<div id="hint" style="position:fixed;bottom:9px"><p><b>SPACE</b> <span>Jump</span></p><p><b>SHIFT</b> <span>Sprint</span></p></div><script>window.texts = ['Fly / hover in air'];
    addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat) setTimeout(() => { document.querySelector('#hint').innerHTML = '<p><b>SPACE</b> <span>Drop</span></p><p><b>SHIFT</b> <span>Fly</span></p>'; }, 100); });</script>`);
  await expect.poll(async () => (await buttons(page)).rows.join(), { timeout: 15000 }).toContain('right stick ↑ Take off');
  const stick = (y: number) => page.evaluate((v) => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, v), y);
  await stick(-1);
  await expect.poll(async () => (await buttons(page)).aloft).toBe(true);
  expect((await page.evaluate(() => (window as unknown as { came: string[] }).came)).filter((k, i, all) => all[i - 1] !== k).slice(0, 2)).toEqual(['Space', 'ShiftLeft']);
  expect((await buttons(page)).rows.join()).toContain('right stick ↓ Fly down');
  await stick(0);
});

test('a hero who hops from cover to cover with the D-pad does it with the left stick', async ({ page }) => {
  await page.route(/\/\?/, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: await r.text() + '<script>window.pad = { fire: [7, 0], pause: [9], hopL: [14], hopR: [15], shove: [2], ads: [6], swapNext: [3], grenade: [5] }</script>' });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=raf');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await expect.poll(async () => (await buttons(page)).rows.join(), { timeout: 15000 }).toContain('left stick ←→ Hop');
  const push = (x: number, y: number) => page.evaluate(([a, b]) => window.__xrDevice.controllers.left!.updateAxes('thumbstick', a!, b!), [x, y]);
  const pad = () => page.evaluate(() => { const { pressed, axes } = (window as unknown as { __fixture: { pressed: number[]; axes: number[] } }).__fixture; return { pressed, axes: axes.slice(0, 2).map((v) => Math.round(v * 10) / 10 + 0) }; });
  await push(-1, 0);
  await expect.poll(pad).toEqual({ pressed: [14], axes: [0, 0] });
  await push(1, 0);
  await expect.poll(pad).toEqual({ pressed: [15], axes: [0, 0] });
  await push(0, 1);
  await expect.poll(pad).toEqual({ pressed: [], axes: [0, 1] });
});
