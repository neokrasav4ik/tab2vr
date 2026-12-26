import { expect, test, type Page } from '@playwright/test';
import { button, enterVr, frames } from './helpers';

// Pages without a profile: everything that the page can do is on the controllers, and the player sees what is where.
interface Buttons { rows: string[]; ring: string[]; shown: string | null; aloft: boolean }
const buttons = (page: Page) => page.evaluate(() => (window.__tab2vr.report() as unknown as { buttons: Buttons }).buttons);
const HELP = [['WASD', 'Move'], ['Space', 'Jump'], ['Shift', 'Sprint'], ['R', 'Reload'], ['E', 'Use'], ['C', 'Crouch'], ['F', 'Flashlight'], ['G', 'Grenade'], ['V', 'Melee'], ['H', 'Heal'], ['M', 'Map'], ['X', 'Seal suit'], ['T', 'Pulse'], ['Q', 'Scan']];

async function open(page: Page, html = '', help = true): Promise<void> {
  await page.route(/\/\?/, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: await r.text() + `<script>window.help = ${JSON.stringify(HELP)}</script>${html}` });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  if (help) await page.addInitScript(() => localStorage.setItem('tab2vr.settings', '{"buttonHelp":true}'));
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

test('a button that a headset lacks is on the ring while the page asks for it, and what is to be held is held', async ({ page }) => {
  await page.route(/\/\?/, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: await r.text() + '<script>window.pad = { camera: [3], gearDown: [4], gearUp: [5], pause: [9], lights: [12], hide: [13], photo: [14] }</script><div style="position:fixed;top:40px;left:0"><div id="stuck" style="display:none"><span style="display:none"><kbd>R</kbd></span><span>Hold <kbd><svg width="9" height="9"></svg></kbd> View / Create</span>Back to the road <b>+10 s</b></div></div>' });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=raf');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  const ring = async () => (await buttons(page)).ring;
  await expect.poll(async () => (await ring()).join(), { timeout: 15000 }).toContain('pad12 Lights');
  expect((await ring()).join()).not.toContain('pad8');
  await page.evaluate(() => { document.getElementById('stuck')!.style.display = ''; });
  await expect.poll(async () => (await ring())[0]).toBe('pad8 Back to the road');
  const longest = page.evaluate(() => new Promise<number>((done) => {
    let from = 0;
    const look = setInterval(() => {
      const on = (window as unknown as { __fixture: { pressed: number[] } }).__fixture.pressed.includes(8);
      if (on) from ||= performance.now(); else if (from) { clearInterval(look); done(performance.now() - from); }
    }, 20);
  }));
  const tilt = (y: number) => page.evaluate((v) => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, v), y);
  await button(page, 'thumbstick', 1);
  await tilt(-1);
  await expect.poll(async () => (await buttons(page)).shown).toBe('ring');
  // The page has nothing more to ask: under his thumb nothing moves.
  await page.evaluate(() => { document.getElementById('stuck')!.style.display = 'none'; });
  await page.waitForTimeout(700);
  expect((await ring())[0]).toBe('pad8 Back to the road');
  await button(page, 'thumbstick', 0);
  await tilt(0);
  expect(await longest).toBeGreaterThan(1500);
  await expect.poll(async () => (await ring()).join()).not.toContain('pad8');
});

test("the page's own crosshair, two rings of CSS that it moves with the stick, stands out in the world and not on the HUD", async ({ page }) => {
  await page.route(/\/\?/, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: await r.text() + `<style>#aim{position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;pointer-events:none}#aim::before,#aim::after{content:'';position:absolute;inset:0;border-radius:50%}
      #aim::before{border:2px solid #fff}#aim::after{inset:14px;background:#ff3b2f}</style><div style="position:fixed;inset:0;pointer-events:none"><div id="aim" style="transform:translate(640px,360px)"></div></div>
      <script>setInterval(() => { const p = navigator.getGamepads()[0]; window.at = [640 + 300 * (p ? p.axes[2] : 0), 360]; document.querySelector('#aim').style.transform = 'translate(' + window.at[0].toFixed(1) + 'px,360.0px)'; }, 16)</script>` });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=raf');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  const far = () => page.evaluate(() => { const [m, ...more] = (window.__tab2vr as unknown as { ui: { far: Array<{ el: Element; shapes: Array<Record<string, unknown>>; box: Record<string, number> }> } }).ui.far; return m ? { id: m.el.id, more: more.length, box: m.box, shapes: m.shapes.map(({ fill, line, w }) => ({ fill, line, w })) } : null; });
  await expect.poll(far, { timeout: 15000 }).toMatchObject({ id: 'aim', more: 0, shapes: [{ line: 'rgb(255, 255, 255)', w: 2 }, { fill: 'rgb(255, 59, 47)' }] });
  const { box } = (await far())!;
  expect(Math.abs(box['x']! + box['w']! / 2), 'around the place it is moved to').toBeLessThan(1.1);
  await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0.8, 0));
  await expect.poll(() => page.evaluate(() => (window as unknown as { at: number[] }).at[0])).toBeGreaterThan(800);
  await page.waitForTimeout(500);
  expect(await far()).toMatchObject({ id: 'aim', more: 0 });
});

test('a crosshair in the middle, two lines of CSS on an empty element, is on the HUD of a page that is played with a gamepad', async ({ page }) => {
  await page.route(/\/\?/, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: await r.text() + `<style>#cross{position:fixed;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;pointer-events:none}#cross::before,#cross::after{content:'';position:absolute;background:#fff}
      #cross::before{left:12px;top:2px;width:2px;height:22px}#cross::after{top:12px;left:2px;height:2px;width:22px}</style><div id="cross"></div>` });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=raf');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  const lines = () => page.evaluate(() => ((window.__tab2vr as unknown as { ui: { last: { boxes: Array<Record<string, unknown>> } | null } }).ui.last?.boxes ?? []).filter((b) => b['color'] === 'rgb(255, 255, 255)').map((b) => [b['w'], b['h']]));
  await expect.poll(lines, { timeout: 15000 }).toEqual([[2, 22], [22, 2]]);
});

test('a slanted button whose colour the page lays under the words with ::after has it in VR, too', async ({ page }) => {
  await page.route(/\/\?/, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, body: await r.text() + `<style>.big{position:relative;z-index:0;width:260px;height:68px;border:0;background:none;color:#141919;font-size:24px}.big::before,.big::after{content:'';position:absolute;inset:-4px;background:#141919;transform:skew(-12deg);z-index:-2}
      .big::after{inset:0;background:linear-gradient(165deg,#ffed64,#ffed64);z-index:-1}</style><div style="position:fixed;left:200px;top:200px"><button class="big">Play again</button><p class="big" style="margin:20px 0">Not a button</p></div>` });
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=raf');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  const yellow = () => page.evaluate(() => ((window.__tab2vr as unknown as { ui: { last: { boxes: Array<Record<string, unknown>> } | null } }).ui.last?.boxes ?? []).filter((b) => b['w'] === 260 && b['h'] === 68).map((b) => [b['kind'], b['color']]));
  await expect.poll(yellow, { timeout: 15000 }).toEqual([['button', 'rgba(255, 237, 100, 1)'], ['plate', 'rgba(255, 237, 100, 1)']]);
});

test('the pictures of the controllers are there only for who has switched them on; the ring of the right stick is for everybody', async ({ page }) => {
  await open(page, undefined, false);
  await expect.poll(async () => (await buttons(page)).ring.length, { timeout: 15000 }).toBeGreaterThan(0);
  const seen = await page.evaluate(async () => { const all = new Set<string>(); for (let i = 0; i < 40; i++) { all.add(String((window.__tab2vr.report() as unknown as { buttons: { shown: string | null } }).buttons.shown)); await new Promise((r) => setTimeout(r, 50)); } return [...all]; });
  expect(seen).toEqual(['null']);
  await page.evaluate(() => {
    const d = window.__xrDevice;
    d.quaternion.set(-0.34, 0, 0, 0.94);
    for (const [h, x] of [['left', -0.12], ['right', 0.12]] as const) { d.controllers[h]!.position.set(x, 1.2, -0.42); d.controllers[h]!.quaternion.set(0.3, 0, 0, 0.95); }
  });
  await page.waitForTimeout(1500);
  expect((await buttons(page)).shown, 'nor when he looks at a controller').toBeNull();
  await button(page, 'thumbstick', 1);
  await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, -1));
  await expect.poll(async () => (await buttons(page)).shown).toBe('ring');
  await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, 0));
  await button(page, 'thumbstick', 0);
  const settings = () => page.evaluate(() => (window.__tab2vr as unknown as { panel: { toggleSettings(): void } }).panel.toggleSettings());
  await settings();
  await expect.poll(async () => (await buttons(page)).shown, 'while our settings are open he can look it up').toBe('hands');
  await settings();
  await expect.poll(async () => (await buttons(page)).shown, 'and then it is gone').toBeNull();
  await page.evaluate(() => (window.__tab2vr as unknown as { change(s: object): void }).change({ buttonHelp: true }));
  await expect.poll(async () => (await buttons(page)).shown).toBe('hands');
});
