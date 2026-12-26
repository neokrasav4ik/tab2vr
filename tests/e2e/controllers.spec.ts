import { expect, test, type Page } from '@playwright/test';
import { aim, aimAt, button, enterVr, eyes, frames, pull } from './helpers';

const events = (page: Page) => page.evaluate(() => window.__fixture!.events);
const pressed = (page: Page) => page.evaluate(() => window.__fixture!.pressed);
const settings = (page: Page) => page.evaluate(() => window.__tab2vr.settings);
const mode = (page: Page) => page.evaluate(() => (window.__tab2vr.report() as { pointer: { mode: string } }).pointer.mode);
const errors = (page: Page) => page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /error|no menu/i.test(l) && !/GL error: 0/.test(l)));
const stick = (page: Page, x: number, y: number) => page.evaluate(([a, b]) => window.__xrDevice.controllers.right!.updateAxes('thumbstick', a, b), [x, y] as const);

async function open(page: Page, query: string): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto('/?' + query);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await page.evaluate(() => { window.__fixture!.events.length = 0; });
}
async function openSettings(page: Page): Promise<void> {
  await button(page, 'thumbstick', 1);
  await expect.poll(() => mode(page)).toBe('settings');
  await button(page, 'thumbstick', 0);
  await page.waitForTimeout(400);
}

test('a field that asks for a name gets one from the first press, the next press is Enter; other fields stay empty', async ({ page }) => {
  await open(page, 'three=three&ui=form');
  await page.evaluate(() => {
    document.querySelector('[role=menu]')!.insertAdjacentHTML('afterbegin', `<div><p>Enter your name</p><input id="who" maxlength="4" style="width:300px;height:50px"></div>
      <form><input id="nick" name="nickName" style="width:300px;height:50px"></form><form><input id="mail" placeholder="Your name or e-mail" style="width:300px;height:50px"></form>`);
    const w = window as unknown as { told: string[] }; w.told = [];
    document.querySelector('#who')!.addEventListener('keydown', (e) => w.told.push((e as KeyboardEvent).key + ' ' + (e.target as HTMLInputElement).value));
    for (const f of document.forms) f.addEventListener('submit', (e) => { e.preventDefault(); w.told.push('submit ' + f.querySelector('input')!.value); });
  });
  await expect.poll(() => mode(page)).toBe('menu');
  const told = () => page.evaluate(() => (window as unknown as { told: string[] }).told);
  const press = async (id: string) => { await aimAt(page, page.locator(id)); await pull(page); await page.waitForTimeout(700); }; // slower than a double click
  await press('#who');
  await expect(page.locator('#who')).toHaveValue('Play');
  expect(await told()).toEqual([]);
  await press('#who');
  expect(await told()).toEqual(['Enter Play']);
  await press('#nick'); await press('#nick');
  expect(await told()).toEqual(['Enter Play', 'submit Player']);
  await press('#mail'); await press('#mail');
  await expect(page.locator('#mail')).toHaveValue('');
  expect(await told()).toHaveLength(2);
});

test('a small field at the edge that asks for a name is a menu, a field of a chat is not', async ({ page }) => {
  await open(page, 'three=three&ui=none');
  const field = (id: string, hint: string) => page.evaluate(([id, hint]) => document.body.insertAdjacentHTML('beforeend',
    `<input id="${id}" placeholder="${hint}" style="position:fixed;z-index:1000;left:540px;top:620px;width:200px;height:40px">`), [id, hint] as const);
  await field('say', 'Player chat');
  await page.waitForTimeout(3500); // the mouse has just been used
  expect(await mode(page)).toBe('off');
  await page.evaluate(() => document.querySelector('#say')!.remove());
  await field('who', 'Type Name');
  await expect.poll(() => mode(page)).toBe('menu');
  await aimAt(page, page.locator('#who')); await pull(page);
  await expect(page.locator('#who')).toHaveValue('Player');
  await page.evaluate(() => document.querySelector('#who')!.remove());
  await expect.poll(() => mode(page), 'the game goes on').toBe('off');
});

for (const three of ['three', 'three-r150']) {
  test(`${three}: the page's menu works with a ray and the trigger`, async ({ page }, info) => {
    await open(page, `three=${three}&ui=form`);
    await expect.poll(() => mode(page)).toBe('menu');
    await aimAt(page, page.locator('#start'));
    await info.attach('ray', { body: await page.screenshot(), contentType: 'image/png' });
    await button(page, 'trigger', 1);
    await page.waitForTimeout(150);
    expect(await pressed(page), 'the game does not see a press on a button').toEqual([]);
    await button(page, 'trigger', 0);
    await expect.poll(() => events(page)).toEqual(['click start']);

    await aimAt(page, page.locator('#level'), 'left');
    await aim(page, -900, 300, 'right');
    await pull(page, 'left');
    await expect(page.locator('#level')).toHaveValue('Normal');

    // Away from the buttons the trigger belongs to the game.
    await aim(page, 1100, 600, 'left');
    await button(page, 'trigger', 1, 'left');
    await expect.poll(() => pressed(page)).toEqual([6]);
    // ...even if the ray then slides over a button.
    await aimAt(page, page.locator('#start'), 'left');
    expect(await pressed(page)).toEqual([6]);
    await button(page, 'trigger', 0, 'left');
    expect((await events(page)).filter((e) => e === 'click start')).toHaveLength(1);
    expect(await errors(page)).toEqual([]);
  });
}

test('dragging a slider of the page', async ({ page }) => {
  await open(page, 'ui=form');
  await expect.poll(() => mode(page)).toBe('menu'); // it comes to its place only then, a ray set earlier would miss the slider
  const b = (await page.locator('#volume').boundingBox())!;
  await aim(page, b.x + b.width * 0.5, b.y + b.height / 2);
  await button(page, 'trigger', 1);
  await page.waitForTimeout(100);
  await aim(page, b.x + b.width * 0.8, b.y + b.height / 2);
  await button(page, 'trigger', 0);
  await expect.poll(() => events(page)).toContain('change volume');
  expect(Math.abs(+(await page.locator('#volume').inputValue()) - 80)).toBeLessThan(4);
});

test('in a menu the stick moves the slider and the list under the ray, and the game does not see it', async ({ page }) => {
  await open(page, 'ui=form');
  await expect.poll(() => mode(page)).toBe('menu');
  const seen = () => page.evaluate(() => Math.max(0, ...[...navigator.getGamepads()].flatMap((p) => p?.axes.map(Math.abs) ?? [])));
  await aimAt(page, page.locator('#volume'));
  await stick(page, 1, 0);
  await expect.poll(async () => +(await page.locator('#volume').inputValue())).toBeGreaterThan(50);
  expect(await seen()).toBeLessThan(0.1);
  await stick(page, 0, 0);
  await aimAt(page, page.locator('#list'));
  await stick(page, 0, 1);
  await expect.poll(() => page.locator('#list').evaluate((e) => e.scrollTop)).toBeGreaterThan(50);
  expect(await seen()).toBeLessThan(0.1);
  await stick(page, 0, 0);
  expect(await errors(page)).toEqual([]);
});

test('everything in the settings can be done from a controller', async ({ page }, info) => {
  await open(page, 'ui=hud');
  await openSettings(page);
  expect((await settings(page)).hud, 'on, without a profile').toBe(true);
  await aimAt(page, page.getByLabel('HUD during play'));
  await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });
  await pull(page);
  expect((await settings(page)).hud).toBe(false);
  await aimAt(page, page.getByLabel('View from behind'));
  await pull(page);
  expect((await settings(page)).chase).toBe(true);
  await aimAt(page, page.getByRole('button', { name: '1 of 3' }));
  await pull(page);
  expect((await settings(page)).shadowEvery).toBe(3);

  // The stick moves the slider under the ray step by step, and the game doesn't notice.
  await aimAt(page, page.getByLabel('View up'));
  for (const x of [1, 0, 1, 0]) { await stick(page, x, 0); await page.waitForTimeout(100); }
  expect((await settings(page)).up).toBeCloseTo(0.1);
  await stick(page, 1, 0);
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => window.__fixture!.axes)).toEqual([0, 0, 0, 0]);
  await stick(page, 0, 0);

  await aimAt(page, page.getByRole('button', { name: 'Reset view' }));
  await pull(page);
  expect(await settings(page)).toMatchObject({ up: 0, chase: false });

  // B closes the settings, and the game doesn't see that press.
  await button(page, 'b-button', 1);
  await expect(page.getByRole('button', { name: 'Reset view' })).toBeHidden();
  await page.waitForTimeout(100);
  expect(await pressed(page)).toEqual([]);
  await button(page, 'b-button', 0);
  await page.waitForTimeout(100); // the release has to last a frame
  await button(page, 'b-button', 1);
  await expect.poll(() => pressed(page), 'the next one is for the game').toEqual([1]);
  await button(page, 'b-button', 0);

  await openSettings(page);
  await aimAt(page, page.getByRole('button', { name: 'Restart VR' }));
  await pull(page);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.log.lines.filter((l) => /first headset frame/.test(l)).length)).toBe(2);
  await page.waitForTimeout(600);
  await aimAt(page, page.getByRole('button', { name: 'Exit VR' }));
  await pull(page);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect(await errors(page)).toEqual([]);
});

for (const height of [480, 600, 760, 950, 1200]) {
  test(`the buttons under the settings are always there, window of ${height} px`, async ({ page }, info) => {
    await page.setViewportSize({ width: 1280, height });
    await open(page, 'three=three');
    // The longest list there is: a game with a weapon in the hands.
    await page.evaluate(() => { for (const el of document.querySelector('tab2vr-panel')!.shadowRoot!.querySelectorAll<HTMLElement>('.settings .row')) el.hidden = false; });
    await openSettings(page);
    await page.waitForTimeout(500);
    await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });
    const seen = await page.evaluate(() => {
      const root = document.querySelector('tab2vr-panel')!.shadowRoot!, rows = root.querySelector('.rows')!, last = root.querySelector('.settings')!.getBoundingClientRect();
      const { going, screen } = (window.__tab2vr as unknown as { ui: { going: unknown; screen: { shape: { view: { h: number } } } } }).ui;
      const { shape } = screen as unknown as { shape: { width: number; distance: number } }, px = (h: number) => (h / (last.width + 32)) * shape.width / shape.distance * 57.3;
      const low = [...root.querySelectorAll('.settings button, .settings .row')].map((e) => e.getBoundingClientRect().height).filter((h) => h);
      return { least: Math.min(...low), degrees: px(Math.min(...low)), rows: rows.clientHeight / (rows.querySelector('.row')!.clientHeight || 1), bottom: last.bottom, view: screen.shape.view.h * innerHeight, busy: !!going };
    });
    expect(seen.bottom).toBeLessThan(height);
    expect(seen.least, 'large enough for a ray, px').toBeGreaterThan(43);
    expect(seen.degrees, 'and in VR, degrees').toBeGreaterThan(2);
    expect(seen.rows).toBeGreaterThan(2);
    // All of the settings can be reached with the trigger alone.
    const last = page.getByLabel('MSAA'), down = page.getByRole('button', { name: '▼' });
    await expect(last).not.toBeInViewport();
    for (let i = 0; i < 20 && (await down.isEnabled()); i++) { await aimAt(page, down); await pull(page); }
    await expect(last).toBeInViewport();
    await expect(down).toBeDisabled();
    await aimAt(page, last);
    await expect.poll(() => page.evaluate(() => document.querySelector('tab2vr-panel')!.shadowRoot!.querySelector('[data-lit]')?.textContent), 'the ray lights up what it is on').toContain('MSAA');
    await pull(page);
    await expect(last).toBeChecked();
    for (const name of ['Restart VR', 'Point at the page', 'Reset view', 'Defaults', 'Close']) {
      const b = (await page.getByRole('button', { name, exact: true }).boundingBox())!;
      expect(b.y + b.height, name).toBeLessThan(seen.bottom);
    }
    await aimAt(page, page.getByRole('button', { name: 'Close', exact: true }));
    await pull(page);
    await expect.poll(() => mode(page), 'and they work').not.toBe('settings');
    expect(await errors(page)).toEqual([]);
  });
}

test('settings size and distance: the screen waits until the slider is let go', async ({ page }, info) => {
  await page.setViewportSize({ width: 1600, height: 900 });
  await open(page, 'ui=form');
  const shape = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { screen: { shape: { width: number; distance: number; view: { w: number } } } } }).ui.screen.shape);
  await expect.poll(async () => (await shape()).width).toBeCloseTo(2.4);
  await openSettings(page);
  await expect.poll(async () => (await shape()).view.w, 'the settings fill the screen').toBeLessThan(0.7);
  const before = await shape();
  expect(before.width, 'smaller than the menus of the page').toBeLessThan(1.51);
  await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });

  await page.getByLabel('Settings size').scrollIntoViewIfNeeded();
  const b = (await page.getByLabel('Settings size').boundingBox())!;
  await aim(page, b.x + b.width / 2, b.y + b.height / 2);
  await button(page, 'trigger', 1);
  await page.waitForTimeout(100);
  await aim(page, b.x + b.width * 0.9, b.y + b.height / 2);
  const width = (await settings(page)).settingsWidth;
  expect(width).toBeGreaterThan(2.2);
  expect(await shape()).toEqual(before);
  await button(page, 'trigger', 0);
  await expect.poll(async () => (await shape()).width / before.width).toBeCloseTo(width / 1.5);

  await aimAt(page, page.getByLabel('Menu distance'));
  const { menuDistance } = await settings(page);
  for (const x of [1, 0, 1, 0]) { await stick(page, x, 0); await page.waitForTimeout(100); }
  expect((await settings(page)).menuDistance).toBeCloseTo(menuDistance + 0.2);
  expect((await shape()).distance).toBeCloseTo(menuDistance);
  await expect.poll(async () => (await shape()).distance).toBeCloseTo(menuDistance + 0.2);

  // The ray still finds what it points at.
  await aimAt(page, page.getByRole('button', { name: 'Defaults' }));
  await pull(page);
  await expect.poll(async () => (await shape()).width).toBeCloseTo(before.width);
  await button(page, 'b-button', 1);
  await expect.poll(async () => (await shape()).view.w).toBe(1);
  await button(page, 'b-button', 0);
  expect((await shape()).width).toBeCloseTo(2.4);
  await aimAt(page, page.locator('#start'));
  await info.attach('menu', { body: await page.screenshot(), contentType: 'image/png' });
  await pull(page);
  await expect.poll(() => events(page)).toContain('click start');
  expect(await errors(page)).toEqual([]);
});

for (const three of ['three', 'three-r150']) {
  test(`${three}: world scale changes the world, not the menu`, async ({ page }, info) => {
    await open(page, `three=${three}&ui=form`);
    const depth = async () => { const e = await eyes(page, 'red'); return { shift: e.left.x - e.right.x, size: e.left.count }; };
    // As drawn: between the cameras three.js has made for the two eyes, scene units.
    const eyeGap = () => page.evaluate(() => {
      type Cam = { matrixWorld: { elements: number[] } };
      const { views } = window.__tab2vr as unknown as { views: Array<{ renderer: { xr: { getCamera(): { cameras: Cam[] } } } }> };
      const [a, b] = views[0]!.renderer.xr.getCamera().cameras.map((c) => c.matrixWorld.elements);
      return Math.hypot(a![12]! - b![12]!, a![13]! - b![13]!, a![14]! - b![14]!);
    });
    const menu = () => page.evaluate(() => {
      const { ui: { screen: { group } }, rig: { meter } } = window.__tab2vr as unknown as { ui: { screen: { group: { matrix: { elements: number[] } } } }; rig: { meter: number } };
      const [x, y, z] = group.matrix.elements;
      return Math.hypot(x!, y!, z!) / meter;
    });
    const setScale = async (worldScale: number) => {
      await page.evaluate((k) => window.__tab2vr.change({ worldScale: k }), worldScale);
      await page.waitForTimeout(500);
    };
    // The menu covers a part of the box, and so does the note at the start, which goes away after a few seconds.
    await expect.poll(() => page.evaluate(() => window.__tab2vr.log.lines.some((l) => l.includes('menu screen ready')))).toBe(true);
    await page.evaluate(() => (window.__tab2vr as unknown as { say(text: string, ms: number): void }).say('', 0));
    await page.waitForTimeout(300);
    const one = await depth();
    const gap = await eyeGap();
    expect(gap).toBeCloseTo(0.063, 3);
    await setScale(0.5);
    await info.attach('small world', { body: await page.screenshot(), contentType: 'image/png' });
    const small = await depth();
    expect(await eyeGap(), 'eyes twice as far apart').toBeCloseTo(gap * 2, 4);
    expect(small.shift / one.shift, 'more depth in the picture').toBeGreaterThan(1.8); // the menu covers a part of the box: not exactly 2
    expect(await menu()).toBeCloseTo(1);
    await setScale(4);
    await info.attach('big world', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await eyeGap()).toBeCloseTo(gap / 4, 4);
    expect((await depth()).shift / one.shift).toBeLessThan(0.35);
    expect(await menu()).toBeCloseTo(1);

    // Head movements are scaled too: half a meter towards the box is an eighth of a meter here. Measured against the same world: at the start the menu still covers more or less of the box.
    const far = (await depth()).size;
    await page.evaluate(() => { window.__xrDevice.position.z -= 0.5; });
    await page.waitForTimeout(300);
    const near = (await depth()).size;
    await page.evaluate(() => { window.__xrDevice.position.z += 0.5; });
    expect(near / far).toBeGreaterThan(1.1);
    expect(near / far).toBeLessThan(1.6);

    // The ray still works, the slider moves in both directions, and "Reset view" brings it all back.
    await openSettings(page);
    await aimAt(page, page.getByLabel('World scale'));
    await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });
    for (const x of [-1, 0, -1, 0]) { await stick(page, x, 0); await page.waitForTimeout(100); }
    expect((await settings(page)).worldScale).toBeCloseTo(3.48);
    await aimAt(page, page.getByRole('button', { name: 'Reset view' }));
    await pull(page);
    expect((await settings(page)).worldScale).toBe(1);
    expect(await page.evaluate(() => (window.__tab2vr.report() as { eyeDistanceMm: number }).eyeDistanceMm)).toBeGreaterThan(50);
    expect(await errors(page)).toEqual([]);
  });
}

for (const side of [0, 0.5, -0.5]) {
  test(`dragging the world scale, head at ${side} m: the world waits until the slider is let go`, async ({ page }) => {
    await open(page, 'ui=form');
    await page.evaluate((x) => { window.__xrDevice.position.x += x; }, side);
    await openSettings(page);
    await page.waitForTimeout(600); // the screen comes after the head
    const state = () => page.evaluate(() => {
      const { settings, rig, ui: { screen } } = window.__tab2vr as unknown as { settings: { worldScale: number }; rig: { meter: number }; ui: { screen: { pos: { x: number; y: number; z: number } } } };
      return { scale: settings.worldScale, meter: rig.meter, pos: [screen.pos.x, screen.pos.y, screen.pos.z] };
    });
    await page.getByLabel('World scale').scrollIntoViewIfNeeded();
    const b = (await page.getByLabel('World scale').boundingBox())!;
    const y = b.y + b.height / 2;
    let applied = 1;
    for (const f of [0.375, 0.6, 0.2, 0.8]) {
      const before = await state();
      // The slider jumps to the ray at once; the hand then moves to the target and stays there.
      await aim(page, b.x + b.width / 2, y);
      await button(page, 'trigger', 1);
      await page.waitForTimeout(100);
      await aim(page, b.x + b.width * f, y);
      const held = await state();
      expect(Math.abs(Math.log2(held.scale) - (-4 + 8 * f)), `x${held.scale} at ${f} of the slider`).toBeLessThan(0.25);
      await page.waitForTimeout(300);
      expect((await state()).scale, 'the hand is still, and so is the slider').toBe(held.scale);
      expect((await state()).meter, 'the world waits').toBeCloseTo(1 / applied, 6);
      await button(page, 'trigger', 0);
      await expect.poll(async () => (await state()).meter).toBeCloseTo(1 / held.scale, 6);
      const after = await state();
      expect(after.scale).toBe(held.scale);
      after.pos.forEach((v, i) => expect(v, 'the menu stays where it was').toBeCloseTo(before.pos[i]!, 2));
      applied = held.scale;
    }
    expect(await errors(page)).toEqual([]);
  });
}

test('pointing at the page: a click anywhere, scrolling, B returns to the game', async ({ page }) => {
  await open(page, 'ui=form');
  await openSettings(page);
  await aimAt(page, page.getByRole('button', { name: 'Point at the page' }));
  await pull(page);
  await expect.poll(() => mode(page)).toBe('page');
  await page.evaluate(() => { window.__fixture!.events.length = 0; });
  await aim(page, 1100, 600);
  await pull(page);
  expect(await events(page)).toHaveLength(1);
  await aimAt(page, page.locator('#list'));
  await stick(page, 0, 1);
  await expect.poll(() => page.locator('#list').evaluate((e) => e.scrollTop)).toBeGreaterThan(50);
  await stick(page, 0, 0);
  await button(page, 'b-button', 1);
  await expect.poll(() => mode(page)).toBe('menu');
  await button(page, 'b-button', 0);
  expect(await errors(page)).toEqual([]);
});

test('the panel does not cover the buttons of the page', async ({ page }) => {
  await open(page, 'ui=form');
  // Where the panel shows its last message, there is nothing of ours to press.
  await page.evaluate(() => {
    const host = document.querySelector('tab2vr-panel')!;
    const last = host.shadowRoot!.querySelector('.bar span')!.getBoundingClientRect();
    const b = Object.assign(document.createElement('button'), { id: 'under', textContent: 'X' });
    b.style.cssText = `position:fixed;z-index:1001;left:${last.left + 5}px;top:${last.top}px;width:40px;height:${last.height}px`;
    document.body.append(b);
  });
  await aimAt(page, page.locator('#under'));
  await pull(page);
  await expect.poll(() => events(page)).toContain('click under');
  expect(await errors(page)).toEqual([]);
});

test('our row of buttons is above the page and covers nothing', async ({ page }, info) => {
  await open(page, 'ui=form');
  const bar = (await page.getByRole('button', { name: 'Settings' }).boundingBox())!;
  const at = { x: bar.x + bar.width / 2, y: bar.y + bar.height / 2 };
  await page.evaluate(({ x, y }) => {
    document.querySelector('[role=menu]')!.insertAdjacentHTML('beforeend', `<button id="top" style="position:fixed;left:${x - 60}px;top:${y - 15}px;width:120px;height:30px">Top</button>`);
  }, at);
  const shift = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { barShift: number } }).ui.barShift);
  await expect.poll(shift).toBeGreaterThan(bar.y + bar.height);
  await page.waitForTimeout(300);
  await aim(page, at.x, at.y);
  await info.attach('bar', { body: await page.screenshot(), contentType: 'image/png' });
  await pull(page);
  await expect.poll(() => events(page), 'the page is pressed, not the buttons over it').toEqual(['click top']);
  expect(await mode(page)).toBe('menu');

  await aim(page, at.x, at.y - (await shift()));
  await pull(page);
  await expect.poll(() => mode(page), 'the row itself works in its new place').toBe('settings');
  expect(await events(page)).toEqual(['click top']);
  expect(await errors(page)).toEqual([]);
});

test('the row of buttons stays where it is after Enter VR was clicked in it', async ({ page }) => {
  await open(page, 'ui=hud');
  const shift = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { barShift: number } }).ui.barShift);
  await expect.poll(shift).toBeGreaterThan(0);
  const b = (await page.getByRole('button', { name: 'Settings' }).boundingBox())!, [x, y] = [b.x - 20, b.y + b.height / 2];
  await page.evaluate(([px, py]) => { const { ui } = window.__tab2vr as unknown as { ui: { mouse: object; start(): void } }; ui.mouse = { x: px, y: py, at: performance.now() }; ui.start(); }, [x, y] as const);
  await expect.poll(shift).toBeGreaterThan(0);
  // The browser itself reports the mouse again when the page changes under it, and a hand lets go of it.
  for (const d of [0, 4, 0, 8]) {
    await page.mouse.move(x + d, y);
    await page.waitForTimeout(300);
    expect(await shift()).toBeGreaterThan(0);
  }
  await page.mouse.move(x + 60, y);
  await expect.poll(shift, 'a mouse that is really moved has it at once').toBe(0);
  expect(await errors(page)).toEqual([]);
});

for (const dialog of [false, true]) {
  test('the mouse reaches our row of buttons from the edge of the page' + (dialog ? ', also over a dialog' : ''), async ({ page }, info) => {
    await open(page, 'ui=hud');
    if (dialog) await page.evaluate(() => {
      const d = document.createElement('dialog');
      d.style.cssText = 'transform:translate(20px,60px);overflow:hidden;width:300px;height:200px';
      d.innerHTML = '<button>Resume</button>';
      document.body.append(d);
      d.showModal();
    });
    const settings = page.getByRole('button', { name: 'Settings' });
    const shift = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { barShift: number } }).ui.barShift);
    await page.waitForTimeout(700);
    await page.mouse.move(300, 300);
    await expect.poll(shift).toBeGreaterThan(0);
    const b = (await settings.boundingBox())!;
    expect(b.y).toBeLessThan(30);
    for (const y of [60, 30, 1]) { await page.mouse.move(b.x + b.width / 2, y); await page.waitForTimeout(100); }
    await expect.poll(shift, 'the row has come down to the mouse').toBe(0);
    const at = (y: number) => page.evaluate((v) => {
      const { screen } = (window.__tab2vr as unknown as { ui: { screen: { cursor: { position: { y: number }; visible: boolean }; point(x: number, y: number): number[] } } }).ui;
      return { visible: screen.cursor.visible, off: Math.abs(screen.cursor.position.y - screen.point(0, v / innerHeight)[1]!) };
    }, y);
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(200);
    await info.attach('cursor', { body: await page.screenshot(), contentType: 'image/png' });
    const on = await at(b.y + b.height / 2);
    expect(on.visible).toBe(true);
    expect(on.off, 'the cursor is where the mouse really is').toBeLessThan(0.01);
    await page.mouse.move(b.x + b.width / 2, 300);
    await expect.poll(shift, 'the row goes back above the page').toBeGreaterThan(0);
    await page.evaluate(() => { document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) (window as unknown as { __left: boolean }).__left = true; }); });
    await page.mouse.move(b.x + b.width / 2, 1);
    await page.mouse.move(b.x + b.width / 2, -30);
    await expect.poll(() => page.evaluate(() => (window as unknown as { __left?: boolean }).__left)).toBe(true);
    await expect.poll(async () => (await at(0)).visible, 'no cursor while the mouse is outside').toBe(false);
    await page.mouse.click(b.x + b.width / 2, 1);
    await expect.poll(() => mode(page), 'and presses it').toBe('settings');
    expect(await errors(page)).toEqual([]);
  });
}

for (const [what, html] of Object.entries({
  icon: '<svg class="art" width="200" height="200" viewBox="0 0 10 10" style="color:#0ff"><rect width="10" height="10" fill="currentColor"/></svg>',
  background: '<i class="art" style="display:block;width:200px;height:200px;background-size:200% 100%;background-position:100% 0"></i>',
  plate: '<div class="card" style="width:200px;height:200px;background:linear-gradient(#0ff,#0ff)"></div>',
})) test(`a menu's ${what} is on the screen`, async ({ page }) => {
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], pictures: '.art', plates: '.card' };
    } as typeof find;
  });
  await open(page, 'three=three&ui=menu');
  const cyan = async () => (await eyes(page, 'cyan')).left.count;
  await page.waitForTimeout(500);
  const before = await cyan();
  await page.evaluate((h) => {
    document.body.insertAdjacentHTML('beforeend', `<div id="art" style="position:fixed;z-index:1000;left:40px;top:300px">${h}</div>`);
    const el = document.querySelector<HTMLElement>('i.art');
    if (!el) return;
    // The left half is red, the right one cyan: only that one shows.
    const paint = Object.assign(document.createElement('canvas'), { width: 64, height: 32 }), c = paint.getContext('2d')!;
    for (const [i, color] of ['#f00', '#0ff'].entries()) { c.fillStyle = color; c.fillRect(i * 32, 0, 32, 32); }
    el.style.backgroundImage = `url("${paint.toDataURL()}")`;
  }, html);
  await expect.poll(cyan).toBeGreaterThan(before + 200);
  await page.evaluate(() => document.querySelector('#art')!.remove());
  await expect.poll(cyan, 'and gone with it').toBeLessThan(before + 50);
  expect(await errors(page)).toEqual([]);
});

test('a menu that covers the HUD: only it is shown, with its pictures, and a double click works', async ({ page }) => {
  await page.addInitScript(() => {
    const find = Array.prototype.find;
    Array.prototype.find = function (this: Array<{ id?: string }>, ...args: Parameters<typeof find>) {
      if (!this.some((p) => p?.id === 'ridgeline-mtb')) return find.apply(this, args);
      Array.prototype.find = find;
      return { id: 'test', match: [], settings: { hud: true }, menus: '#bag', menusCover: true, pictures: '.icon' };
    } as typeof find;
  });
  await open(page, 'three=three');
  await page.evaluate(() => {
    const paint = document.createElement('canvas');
    paint.width = paint.height = 64;
    const c = paint.getContext('2d')!;
    c.fillStyle = '#0ff';
    c.fillRect(0, 0, 64, 64);
    const icon = `<img class="icon" src="${paint.toDataURL()}" width="200" height="200">`;
    document.body.insertAdjacentHTML('beforeend', `<div id="health" style="position:fixed;left:20px;top:300px;color:#fff">Health 100</div>
      <div id="bag" style="display:none;z-index:1000;position:fixed;left:400px;top:200px"><button id="slot" style="padding:0">${icon}</button></div>`);
    document.querySelector('#slot')!.addEventListener('dblclick', () => window.__fixture!.events.push('double'));
  });
  const texts = () => page.evaluate(() => (window.__tab2vr.report() as { menuScreen: { state: string; texts: number } }).menuScreen);
  await expect.poll(texts).toMatchObject({ state: 'hud', texts: 1 });
  expect((await eyes(page, 'cyan')).left.count).toBe(0);

  await page.evaluate(() => { document.querySelector<HTMLElement>('#bag')!.style.display = 'block'; });
  await expect.poll(async () => (await eyes(page, 'cyan')).left.count).toBeGreaterThan(200);
  await expect.poll(texts).toMatchObject({ state: 'menu' });
  await page.waitForTimeout(500); // the buttons of the panel come a moment after the menu
  const { texts: shown } = await texts();
  await page.evaluate(() => document.querySelector('#health')!.remove());
  await page.waitForTimeout(500);
  expect(await texts(), 'the HUD was not among them').toMatchObject({ state: 'menu', texts: shown });

  await aimAt(page, page.locator('#slot'));
  await pull(page, 'right');
  await page.waitForTimeout(700);
  expect(await events(page)).toEqual(['click img']);
  await pull(page, 'right');
  await pull(page, 'right');
  await expect.poll(() => events(page)).toEqual(['click img', 'click img', 'click img', 'double']);
  expect(await errors(page)).toEqual([]);
});

test('Y opens a <dialog> of the page, and closes it as Escape does', async ({ page }) => {
  await open(page, 'mode=game&pad=keys');
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<dialog id="paused"><button>Resume</button></dialog>');
    const d = document.querySelector<HTMLDialogElement>('#paused')!;
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !d.open) d.showModal(); });
  });
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { controls: { channel: string } }).controls.channel)).toBe('gamepad');
  await page.waitForTimeout(3500); // the mouse has just been used
  const isOpen = () => page.evaluate(() => document.querySelector<HTMLDialogElement>('#paused')!.open);
  for (const is of [true, false, true]) {
    await button(page, 'y-button', 1, 'left');
    await page.waitForTimeout(100);
    await button(page, 'y-button', 0, 'left');
    await expect.poll(isOpen).toBe(is);
    await page.waitForTimeout(1500);
    expect(await isOpen(), 'and so it stays').toBe(is);
  }
  expect(await errors(page)).toEqual([]);
});

for (const elsewhere of [false, true]) for (const closed of ['', '&faded']) test(`a map that the page draws over its game${elsewhere ? ', whose picture is on another canvas' : ''}${closed && ', transparent until then'}: the laser presses on it, and Y closes it`, async ({ page }) => {
  if (elsewhere) await page.addInitScript(() => {
    new MutationObserver((_, o) => {
      const game = document.querySelector<HTMLElement>('canvas[data-engine]');
      if (!game) return;
      o.disconnect();
      const c = document.createElement('canvas');
      c.getContext('bitmaprenderer');
      c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
      game.after(c);
      game.style.display = 'none';
    }).observe(document, { childList: true, subtree: true });
  });
  await open(page, 'mode=game&ui=map' + closed);
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { controls: { channel: string } }).controls.channel)).toBe('gamepad');
  await page.waitForTimeout(3500); // the mouse has just been used
  expect(await mode(page)).toBe('off');
  await page.evaluate(() => { document.getElementById('map')!.hidden = false; });
  await expect.poll(() => mode(page)).toBe('menu');
  await aim(page, 555, 320);
  await pull(page);
  expect(await events(page)).toContain('map 11 6');
  await button(page, 'y-button', 1, 'left');
  await page.waitForTimeout(100);
  await button(page, 'y-button', 0, 'left');
  await expect.poll(() => page.evaluate(() => document.getElementById('map')!.hidden)).toBe(true);
  await expect.poll(() => mode(page)).toBe('off');
  expect(await errors(page)).toEqual([]);
});
