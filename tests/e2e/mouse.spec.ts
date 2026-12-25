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

    await expect.poll(async () => Math.abs((await look(page)).yaw - 0.4), 'the page gets parts of a pixel').toBeLessThan(0.0004);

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

test('a page that composes its matrices itself and has no menu: the eyes differ, the mouse is taken at once, time does not jump', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], eyeFrames: true, eyeDelay: 0.01, handCamera: true, pixelRatio: 1, mouse: { turn: 0.002, takes: 'canvas', sight: 'Mouse2' }, keys: { 'left-trigger': 'Mouse2' } };
    } as typeof find;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?three=three&mode=shooter&matrices=own');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await point(page, 0);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.pointerLockElement?.localName)).toBe('canvas');

  const red = await eyes(page, 'red');
  expect(red.left.x - red.right.x, 'each eye from its own place').toBeGreaterThan(0.01);
  const apart = async () => { const h = await eyes(page, 'magenta'); return h.left.x - h.right.x; };
  const parallax = (k: number) => page.evaluate((n) => window.__tab2vr.change({ weaponParallax: n }), k);
  const usual = await eyes(page, 'magenta');
  expect(usual.left.count).toBeGreaterThan(20);
  // About half of the magenta is the flat badge, which is the same for both eyes: the box itself moves twice as much.
  const usually = usual.left.x - usual.right.x;
  expect(usually, 'what the page holds has depth, too').toBeGreaterThan(0.006);
  await parallax(1);
  await expect.poll(apart, 'all of the depth').toBeGreaterThan(0.02);
  const near = await eyes(page, 'magenta');
  expect(near.left.x - near.right.x, 'the usual setting is easier for the eyes').toBeGreaterThan(usually * 2);
  expect(near.left.count / usual.left.count, 'but it looks as big').toBeCloseTo(1, 0);
  const size = (k: number) => page.evaluate((n) => window.__tab2vr.change({ weaponSize: n }), k);
  await size(1);
  await page.waitForTimeout(200);
  const large = await eyes(page, 'magenta');
  await size(0.6);
  await page.waitForTimeout(200);
  const small = await eyes(page, 'magenta');
  expect(small.left.count / large.left.count, 'what the page holds looks smaller').toBeLessThan(0.9);
  expect(small.left.x - small.right.x, 'and is as near').toBeGreaterThan(0.015);
  await size(0.8);
  await button(page, 'trigger', 1, 'left');
  await expect.poll(async () => Math.abs(await apart()), 'taking aim: the weapon is right before each eye').toBeLessThan(0.004);
  await button(page, 'trigger', 0, 'left');
  await expect.poll(apart, 'and in its place again').toBeGreaterThan(0.02);

  const clock = () => page.evaluate(() => [(window.__fixture as unknown as { look: { clock: number } }).look.clock, performance.now()] as const);
  const a = await clock();
  await page.waitForTimeout(600);
  const b = await clock();
  expect(Math.abs(b[0] - a[0] - (b[1] - a[1])), 'the second eye is not a step of its own').toBeLessThan(200);

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('input[data-key=weaponParallax]').fill('0.5');
  expect(await page.evaluate(() => window.__tab2vr.settings.weaponParallax)).toBe(0.5);
  await page.locator('input[data-key=steadyAim]').fill('2');
  expect(await page.evaluate(() => window.__tab2vr.settings.steadyAim)).toBe(2);
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Exit VR' }).click();
  await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
});

for (const [where, hang] of [['', ''], [' and hangs on the camera there', '&hang=on']] as const) test(`what the page holds is in a scene of its own${where}, and a pause draws nothing: both eyes see it all`, async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], eyeFrames: true, handCamera: 'apart', drawsEvery: 3, redraws: true, pixelRatio: 1, mouse: { turn: 0.002 } };
    } as typeof find;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?three=three&mode=shooter&hand=apart&pause=still' + hang);
  await page.locator('canvas').first().waitFor();
  await page.evaluate(() => { dispatchEvent(new Event('resize')); });
  await expect.poll(() => frames(page)).toBeGreaterThan(2);
  await enterVr(page);
  await point(page, 0);
  await lock(page, true);
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__tab2vr.change({ weaponParallax: 1 }));
  await page.waitForTimeout(200);
  const held = await eyes(page, 'magenta');
  expect(held.left.count).toBeGreaterThan(20);
  expect(held.left.x - held.right.x, 'it has depth').toBeGreaterThan(0.02);

  await page.evaluate(() => window.__xrDevice.quaternion.set(0, Math.sin(0.15), 0, Math.cos(0.15)));
  await page.waitForTimeout(300);
  const turned = await eyes(page, 'magenta');
  expect(turned.left.x - held.left.x, 'it stays with the body when the head turns').toBeGreaterThan(0.05);

  await lock(page, false);
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__tab2vr.stats.repeated = 0; });
  await page.waitForTimeout(500);
  for (const e of Object.values(await eyes(page, 'red'))) expect(e.count).toBeGreaterThan(100);
  expect(await page.evaluate(() => window.__tab2vr.stats.repeated), 'the pause is drawn, too').toBe(0);
  const { z } = await page.evaluate(() => (window.__fixture as unknown as { camera: { position: { z: number } } }).camera.position);
  expect(z, 'with the head turned, the camera stays where the page has left it').toBeCloseTo(3, 5);
});

test('what the page holds is carried along by a copy of the camera, which is the eye by then: it stays in the hand all the same', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], eyeFrames: true, eyeDelay: 0.01, handCamera: 'apart', drawsEvery: 3, pixelRatio: 1, mouse: { turn: 0.002 } };
    } as typeof find;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?three=three&mode=shooter&hand=carried');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await point(page, 0);
  await lock(page, true);
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__tab2vr.change({ weaponParallax: 1 }));
  await page.waitForTimeout(200);
  const held = await eyes(page, 'magenta');
  expect(held.left.count).toBeGreaterThan(20);
  expect(held.left.x - held.right.x, 'it has depth').toBeGreaterThan(0.02);
  await page.evaluate(() => window.__tab2vr.change({ weaponParallax: 0 }));
  const flat = async () => { const h = await eyes(page, 'magenta'); return Math.abs(h.left.x - h.right.x); };
  await expect.poll(flat, 'without depth both eyes see it in the same place: it was put around the first one').toBeLessThan(0.004);
  await page.evaluate(() => window.__tab2vr.change({ weaponParallax: 1 }));
  await expect.poll(flat).toBeGreaterThan(0.02);

  await page.evaluate(() => window.__xrDevice.quaternion.set(0, Math.sin(0.15), 0, Math.cos(0.15)));
  await page.waitForTimeout(300);
  expect((await eyes(page, 'magenta')).left.x - held.left.x, 'it does not turn with the head').toBeGreaterThan(0.05);
  await page.evaluate(() => window.__xrDevice.quaternion.set(0, 0, 0, 1));
  await point(page, 0.4);
  await expect.poll(async () => (await eyes(page, 'magenta')).left.x - held.left.x, 'it turns with the hand').toBeLessThan(-0.05);
});

test('third person: the stick turns the page\'s camera and the world with it, the head only looks, the crosshair comes with the aim', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return {
        id: 'test', match: [], eyeFrames: true, eyeClock: true, eyeDelay: 0.2, pixelRatio: 1, handCamera: true, drawsEvery: 3,
        mouse: { turn: 0.002, look: 1, sight: 'Mouse2', takes: 'canvas' }, keys: { 'left-trigger': 'Mouse2', 'right-trigger': 'Mouse0' },
      };
    } as typeof find;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?three=three&mode=shooter');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  const aiming = () => page.evaluate(() => (window.__tab2vr as unknown as { eyeFrames: { aiming: string | null } }).eyeFrames.aiming);

  await point(page, 0.4);
  await page.waitForTimeout(400);
  expect((await look(page)).yaw, 'the hand turns nothing').toBe(0);
  const before = await eyes(page, 'red');

  // Let go in the frame that gets there: asked from outside, a fast machine turns on until what was straight ahead is out of view.
  await page.evaluate(() => new Promise<void>((done) => {
    const stick = window.__xrDevice.controllers.right!, { look } = window.__fixture as unknown as Shooter;
    stick.updateAxes('thumbstick', -1, 0);
    const wait = () => { if (look.yaw > 0.15) { stick.updateAxes('thumbstick', 0, 0); done(); } else setTimeout(wait); };
    wait();
  }));
  await page.waitForTimeout(200);
  const { yaw } = await look(page);
  const turned = await eyes(page, 'red');
  expect(turned.left.x - before.left.x, 'the world turns with the camera').toBeGreaterThan(0.05);

  await page.evaluate(() => window.__xrDevice.quaternion.set(0, Math.sin(0.1), 0, Math.cos(0.1)));
  await page.waitForTimeout(300);
  expect((await look(page)).yaw, 'the head does not turn the camera').toBe(yaw);
  expect((await eyes(page, 'red')).left.x).toBeGreaterThan(turned.left.x);

  expect(await aiming()).toBeNull();
  await page.evaluate(() => window.__xrDevice.controllers.left!.updateButtonValue('trigger', 1));
  await expect.poll(aiming).toBe('head');
  await button(page, 'trigger', 1);
  await expect.poll(async () => (await look(page)).shots).toBe(1);
  await button(page, 'trigger', 0);
  await page.evaluate(() => window.__xrDevice.controllers.left!.updateButtonValue('trigger', 0));
  await expect.poll(aiming).toBeNull();
});

test('a game that has the mouse in a way of its own and reads a gamepad is played with the gamepad', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=game');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await page.evaluate(() => {
    let has: Element | null = null;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => has });
    Element.prototype.requestPointerLock = function () { has = this; document.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve(); };
  });
  await enterVr(page);
  const channel = () => page.evaluate(() => (window.__tab2vr.report() as unknown as { controls: { channel: string } }).controls.channel);
  await expect.poll(channel).toBe('gamepad');
  await lock(page, true);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => document.pointerLockElement?.localName), 'the page has it').toBe('canvas');
  expect(await channel()).toBe('gamepad');
});

test('a game that lets go of the mouse as soon as it is played with a gamepad goes on, and one that is paused shows its menu', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=game&ui=hud');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await page.evaluate(() => {
    let has: Element | null = null;
    const tell = () => document.dispatchEvent(new Event('pointerlockchange'));
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => has });
    Element.prototype.requestPointerLock = function () { has = this; tell(); return Promise.resolve(); };
    Document.prototype.exitPointerLock = () => { has = null; tell(); };
  });
  await enterVr(page);
  const state = () => page.evaluate(() => { const r = window.__tab2vr.report() as unknown as { controls: { channel: string }; menuScreen: { state: string } }; return [r.controls.channel, r.menuScreen.state]; });
  await expect.poll(async () => (await state())[0]).toBe('gamepad');
  await lock(page, true);
  await expect.poll(state).toEqual(['gamepad', 'hud']);
  await page.evaluate(() => { window.__xrDevice.controllers.left!.updateAxes('thumbstick', 0, -1); });
  await page.waitForTimeout(300);
  await lock(page, false);
  await page.waitForTimeout(1500);
  expect(await state(), 'it is played on').toEqual(['gamepad', 'hud']);
  await page.evaluate(() => { window.__xrDevice.controllers.left!.updateAxes('thumbstick', 0, 0); });
  await lock(page, true);
  await page.waitForTimeout(1000);
  await lock(page, false);
  await expect.poll(async () => (await state())[1], 'it was let go for another reason').toBe('menu');
  await lock(page, true);
  await expect.poll(async () => (await state())[1]).toBe('hud');
  await page.evaluate(() => { window.__xrDevice.controllers.left!.updateAxes('thumbstick', 0, -1); });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const over = document.createElement('div');
    over.style.cssText = 'position:fixed;inset:20%;background:#222c;color:#fff;z-index:99999';
    over.innerHTML = '<h1>Game over</h1><button>Try again</button>';
    document.body.append(over);
    document.exitPointerLock();
  });
  await expect.poll(async () => (await state())[1], 'the game is over while he walks').toBe('menu');
});

test('a game that is paused and goes on without the mouse, with more on its screen than before: it is no menu once the player walks', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=game&ui=hud');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await page.evaluate(() => {
    let has: Element | null = null;
    const tell = () => document.dispatchEvent(new Event('pointerlockchange'));
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => has });
    Element.prototype.requestPointerLock = function () { has = this; tell(); return Promise.resolve(); };
    Document.prototype.exitPointerLock = () => { has = null; tell(); };
  });
  await enterVr(page);
  const state = () => page.evaluate(() => (window.__tab2vr.report() as unknown as { menuScreen: { state: string } }).menuScreen.state);
  await lock(page, true);
  await expect.poll(state).toBe('hud');
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    const list = document.createElement('div');
    list.style.cssText = 'position:fixed;left:28%;top:28%;width:12%;z-index:99999;color:#fff';
    list.innerHTML = ['Move', 'Jump', 'Look', 'Fire', 'Use', 'Map', 'Bag', 'Run'].map((t) => `<p style="margin:2px">${t}</p>`).join('');
    document.body.append(list);
    const { camera } = window.__fixture as unknown as { camera: { position: { z: number } } };
    setInterval(() => { if ((navigator.getGamepads()[0]?.axes[1] ?? 0) < -0.5) camera.position.z -= 0.05; }, 20);
    document.exitPointerLock();
  });
  await expect.poll(state, 'it was let go of').toBe('menu');
  await page.waitForTimeout(1500);
  expect(await state(), 'nobody walks').toBe('menu');
  await page.evaluate(() => { window.__xrDevice.controllers.left!.updateAxes('thumbstick', 0, -1); });
  await expect.poll(state, 'he walks').toBe('hud');
  await page.evaluate(() => { window.__xrDevice.controllers.left!.updateAxes('thumbstick', 0, 0); });
  await page.waitForTimeout(1500);
  expect(await state(), 'and stands').toBe('hud');
});

test('a game that hands the mouse on to itself in a way of its own is played with the controllers, and gets its way back', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=shooter&pad=off');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  // As a game does it that has put itself into a frame: the window around it has the mouse. It knows no gamepad.
  await page.evaluate(() => {
    let has: Element | null = null;
    const tell = () => document.dispatchEvent(new Event('pointerlockchange'));
    Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => has });
    Element.prototype.requestPointerLock = function () { has = this; tell(); return Promise.resolve(); };
    Document.prototype.exitPointerLock = () => { has = null; tell(); };
  });
  await lock(page, true);
  await enterVr(page);
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { controls: { channel: string } }).controls.channel)).toBe('mouse');
  await point(page, 0);
  await page.waitForTimeout(500);
  const { yaw } = await look(page);
  await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', -1, 0));
  await expect.poll(async () => (await look(page)).yaw - yaw, 'the stick turns the body').toBeGreaterThan(0.4);
  await page.evaluate(() => window.__xrDevice.controllers.right!.updateAxes('thumbstick', 0, 0));
  await page.evaluate(() => window.__tab2vr.exit('test'));
  await expect.poll(() => page.evaluate(() => document.pointerLockElement)).toBeNull();
  await lock(page, true);
  expect(await page.evaluate(() => document.pointerLockElement?.localName), 'its own way').toBe('canvas');
});

for (const [menu, gives] of [[false, false], [true, false], [false, true]]) test(`a page that asked for the mouse too long after a click gets it in VR${menu ? ', but not while its menu is open' : gives ? ', also when it has noted the refusal and gives it back' : ''}`, async ({ page }) => {
  // As a browser does it at the end of a long load: the click is forgotten by then.
  await page.addInitScript(() => {
    Element.prototype.requestPointerLock = function () { setTimeout(() => document.dispatchEvent(new Event('pointerlockerror'))); return Promise.reject(new DOMException('no gesture', 'NotAllowedError')); };
  });
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?mode=shooter');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  if (gives) await page.evaluate(() => {
    const request = Element.prototype.requestPointerLock;
    let wants = false;
    Element.prototype.requestPointerLock = function () { wants = true; return request.call(this).catch(() => { wants = false; }); };
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && !wants) document.exitPointerLock(); });
    document.addEventListener('keydown', (e) => { if (e.code === 'Escape') document.body.dataset.paused = 'by the key'; });
  });
  await page.evaluate(() => document.querySelector('canvas')!.requestPointerLock().catch(() => {}));
  if (menu) await page.evaluate(() => {
    const el = document.createElement('div');
    el.id = 'late-menu';
    el.style.cssText = 'position:fixed;inset:0;z-index:9;background:#123;color:#fff;font:40px sans-serif';
    el.innerHTML = '<h1>Paused</h1><button style="font-size:40px">Resume</button><button style="font-size:40px">Quit</button>';
    document.body.append(el);
  });
  // The emulator lies over the page and would hide the menu from us.
  await page.addStyleTag({ content: 'body > div:not(#late-menu), body > div:not(#late-menu) * { pointer-events: none !important } canvas[data-engine] { pointer-events: auto !important }' });
  await enterVr(page);
  const has = () => page.evaluate(() => document.pointerLockElement?.localName ?? null);
  if (menu) {
    await page.waitForTimeout(3000);
    expect(await has(), 'the menu is open').toBeNull();
    await page.evaluate(() => document.getElementById('late-menu')!.remove());
  }
  await expect.poll(has).toBe('canvas');
  await point(page, 0);
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { controls: { channel: string } }).controls.channel)).toBe('mouse');
  await point(page, 0.4);
  await expect.poll(async () => (await look(page)).yaw, 'the hand turns the view').toBeCloseTo(0.4, 1);
  await button(page, 'y-button', 1, 'left');
  await page.waitForTimeout(100);
  await button(page, 'y-button', 0, 'left');
  await expect.poll(has, 'Y is a pause').toBeNull();
  if (gives) expect(await page.evaluate(() => document.body.dataset.paused), 'it takes the loss for no pause, but knows the key').toBe('by the key');
  await page.waitForTimeout(1500);
  expect(await has(), 'and it stays one').toBeNull();
});

test('what the page holds hangs on its camera: it has depth, and turns with the hand and not with the head', async ({ page }) => {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], eyeFrames: true, eyeOnce: true, handCamera: true, pixelRatio: 1, mouse: { turn: 0.002 } };
    } as typeof find;
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?three=three&mode=shooter&hand=hung');
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await point(page, 0);
  await lock(page, true);
  await page.waitForTimeout(500);
  await page.evaluate(() => window.__tab2vr.change({ weaponParallax: 1 }));
  await page.waitForTimeout(200);
  const held = await eyes(page, 'cyan');
  expect(held.left.count).toBeGreaterThan(20);
  expect(held.left.x - held.right.x, 'it has depth').toBeGreaterThan(0.02);

  await page.evaluate(() => window.__xrDevice.quaternion.set(0, Math.sin(0.15), 0, Math.cos(0.15)));
  await page.waitForTimeout(300);
  expect((await eyes(page, 'cyan')).left.x - held.left.x, 'it does not turn with the head').toBeGreaterThan(0.05);
  await page.evaluate(() => window.__xrDevice.quaternion.set(0, 0, 0, 1));
  await point(page, 0.4);
  await expect.poll(async () => (await eyes(page, 'cyan')).left.x - held.left.x, 'it turns with the hand').toBeLessThan(-0.05);
});
