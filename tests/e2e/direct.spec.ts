import { expect, test, type Page } from '@playwright/test';
import { aimAt, button, enterVr, eyes, frames, pull, xrFrames } from './helpers';

// Pages that draw with WebGPU themselves. On the processor: works on any machine, slowly.
test.use({ launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
test.describe.configure({ timeout: 90_000 });

interface Report { api: string; three: string; direct: string[] | null; webGpuSession: boolean; gpu: string; passes: Record<string, number>; frames: { count: number }; log: string[] }
const report = (page: Page) => page.evaluate(() => window.__tab2vr.report()) as Promise<Report>;
const enter = (page: Page) => page.getByRole('button', { name: 'Enter VR' });
const status = (page: Page) => page.locator('.bar span').innerText();
const canvas = (page: Page) => page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.width, c.height, c.clientWidth, c.clientHeight]; });

async function open(page: Page, query = '', binding = true): Promise<string[]> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  if (binding) await page.addInitScript({ path: 'dist/test/emulator-webgpu.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/error|warning/.test(m.type()) && !/404|powerPreference/.test(m.text())) errors.push(m.text()); });
  await page.goto('/?three=direct&' + query);
  await expect.poll(() => frames(page), { timeout: 30_000 }).toBeGreaterThan(8);
  return errors;
}

test('own WebGPU behind the functions of three.js: the page still goes into VR with its own drawing', async ({ page }) => {
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const facade = { domElement: document.createElement('canvas'), render() {}, setAnimationLoop() {}, getContext: () => null, getRenderTarget: () => null, xr: {}, info: { render: {} } };
    (window as unknown as { __THREE_DEVTOOLS__?: EventTarget }).__THREE_DEVTOOLS__?.dispatchEvent(new CustomEvent('observe', { detail: facade }));
  }));
  await open(page);
  expect((await report(page)).log.join('\n')).toContain('in the clothes of three.js');
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }).toBeGreaterThan(100);
  expect((await report(page)).direct).not.toBeNull();
});

for (const query of ['', 'zup', 'still', 'origin', 'limit=5']) {
  test(`own WebGPU ${query}: stereo in, the page's effects in their place, clean exit`, async ({ page }, info) => {
    const errors = await open(page, query);
    if (query === 'origin') await page.waitForTimeout(500);
    const flat = await eyes(page, 'red'), size = await canvas(page);
    expect(flat.left.count + flat.right.count, 'the page before VR').toBeGreaterThan(100);
    await enterVr(page);
    await page.waitForTimeout(500);
    const missed = (r: Report) => r.frames.count - r.passes['main']! - r.passes['repeated']!, atFirst = missed(await report(page));
    expect(atFirst, 'nothing to show only until the page draws for the first time').toBeLessThanOrEqual(query === 'limit=5' ? 40 : 2);
    await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });

    const red = await eyes(page, 'red'), ball = await eyes(page, 'magenta');
    expect(Math.min(red.left.count, red.right.count, ball.left.count, ball.right.count)).toBeGreaterThan(100);
    expect(red.left.x - red.right.x, 'a near object is further right for the left eye').toBeGreaterThan(0.01);
    expect(Math.abs(red.left.x - ball.left.x), 'the ball is right above the box').toBeLessThan(0.012);
    expect(Math.abs(red.right.x - ball.right.x), 'for the other eye, too').toBeLessThan(0.012);

    await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
    await expect.poll(async () => (await eyes(page, 'red')).left.x, 'the head moves the camera').toBeLessThan(red.left.x - 0.05);
    await expect.poll(async () => (await eyes(page, 'magenta')).left.x, 'and what is drawn with the inverse matrix').toBeLessThan(ball.left.x - 0.05);
    await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
    await expect.poll(async () => (await eyes(page, 'yellow')).left.count, 'the head turns the camera').toBeGreaterThan(2000);

    const r = await report(page);
    expect(r).toMatchObject({ api: 'WebGPU', webGpuSession: true });
    expect(r.gpu).toContain('WebGPU');
    expect(missed(r), 'both eyes in every frame of the headset from then on').toBe(atFirst);
    if (query === 'limit=5') expect(r.passes['repeated'], 'what the page skips is shown again for the new pose').toBeGreaterThan(5);
    else expect(r.passes['repeated']).toBeLessThanOrEqual(1);
    expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);

    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(enter(page)).toBeVisible();
    const after = await frames(page);
    await expect.poll(() => frames(page), 'page runs on after VR').toBeGreaterThan(after + 5);
    await page.waitForTimeout(400);
    expect(await canvas(page)).toEqual(size);
    const back = await eyes(page, 'red');
    expect(Math.abs(back.left.count + back.right.count - flat.left.count - flat.right.count), 'the page looks as before').toBeLessThan(flat.left.count * 0.05);

    await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 0, 0, 1); });
    await enterVr(page); // a second entry works too
    await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }).toBeGreaterThan(100);
    expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('what the page blends with its last picture is right for each eye, also when the head moves', async ({ page }) => {
  const errors = await open(page, 'older');
  await page.evaluate(() => { (window.__tab2vr as unknown as { direct: { recorder: { history: boolean } } }).direct.recorder.history = true; }); // `eyeHistory`; the page makes new textures for VR
  await expect.poll(async () => { const e = await eyes(page, 'cyan'); return e.left.count + e.right.count; }, 'the page before VR').toBeGreaterThan(100);
  await enterVr(page);
  const both = async () => { const e = await eyes(page, 'cyan'); return Math.min(e.left.count, e.right.count); };
  await expect.poll(both, { message: 'both eyes', timeout: 20_000 }).toBeGreaterThan(100);
  const still = await eyes(page, 'cyan');
  expect(Math.abs(still.left.x - still.right.x), 'far away').toBeLessThan(0.02);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, Math.sin(-0.1), 0, Math.cos(-0.1)); });
  await expect.poll(async () => (await eyes(page, 'cyan')).left.x, { message: 'it stays where it is in the world', timeout: 20_000 }).toBeLessThan(still.left.x - 0.05);
  await expect.poll(both, { timeout: 20_000 }).toBeGreaterThan(100);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test("the page's second canvas is drawn once, also when a frame is shown again", async ({ page }) => {
  const errors = await open(page, 'preview&limit=5');
  await enterVr(page);
  await expect.poll(async () => (await report(page)).passes['repeated']).toBeGreaterThan(5);
  const r = await report(page), red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('without a distance between the eyes both see the same', async ({ page }) => {
  const errors = await open(page, 'still');
  await enterVr(page);
  await page.evaluate(() => { window.__xrDevice.ipd = 0; });
  await page.waitForTimeout(600);
  const red = await eyes(page, 'red'), ball = await eyes(page, 'magenta');
  expect(red.left).toEqual(red.right);
  expect(ball.left).toEqual(ball.right);
  expect(errors).toEqual([]);
});

test('leaving with a held button', async ({ page }) => {
  const errors = await open(page);
  for (let i = 0; i < 2; i++) {
    await enterVr(page);
    await expect.poll(async () => (await eyes(page, 'red')).left.count).toBeGreaterThan(100);
    await button(page, 'y-button', 1, 'left');
    await expect(enter(page)).toBeVisible({ timeout: 10_000 });
    await button(page, 'y-button', 0, 'left');
  }
  const after = await frames(page);
  await expect.poll(() => frames(page), 'page runs on after VR').toBeGreaterThan(after + 5);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('menu, settings and resolution from the controllers', async ({ page }, info) => {
  const errors = await open(page, 'ui=form');
  await enterVr(page);
  await page.waitForTimeout(1000);
  await aimAt(page, page.locator('#start'));
  await info.attach('menu', { body: await page.screenshot(), contentType: 'image/png' });
  await pull(page);
  await expect.poll(() => page.evaluate(() => window.__fixture!.events)).toContain('click start');

  await button(page, 'thumbstick', 1);
  await expect(page.locator('input[data-key=levelHorizon]')).toBeVisible();
  await button(page, 'thumbstick', 0);
  await expect(page.locator('input[data-key=shadows]'), 'nobody knows the lights of this page').toBeHidden();
  await page.waitForTimeout(1000);
  await aimAt(page, page.locator('input[data-key=levelHorizon]'));
  await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });
  await pull(page);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.settings.levelHorizon)).toBe(false);
  await page.evaluate(() => window.__tab2vr.change({ framebufferScale: 0.5 }));
  await expect.poll(() => canvas(page)).toEqual([320, 360, 320, 360]);
  await button(page, 'b-button', 1); // closes the settings
  await expect(page.locator('input[data-key=levelHorizon]')).toBeHidden(); // held for at least a frame, however slow
  await button(page, 'b-button', 0);
  await expect.poll(async () => (await eyes(page, 'red')).right.count).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('HUD during play', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('tab2vr.settings', JSON.stringify({ hud: true })));
  const errors = await open(page, 'ui=hud');
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'cyan'); return Math.min(e.left.count, e.right.count); }).toBeGreaterThan(100);
  await info.attach('hud', { body: await page.screenshot(), contentType: 'image/png' });
  await page.evaluate(() => { for (const el of document.querySelectorAll('div')) if (el.textContent === '██████' && !el.children.length) el.remove(); });
  await expect.poll(async () => { const e = await eyes(page, 'cyan'); return e.left.count + e.right.count; }, 'what the page has taken away is gone').toBe(0);
  expect(errors).toEqual([]);
});

test('a menu that the page scales to its window stays as it is, while the picture gets the size of an eye', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div id="fits" style="position:fixed;width:100px;height:100px;transform-origin:0 0"></div>');
    const fit = () => { document.querySelector<HTMLElement>('#fits')!.style.transform = `scale(${innerWidth / 100},${innerHeight / 100})`; };
    addEventListener('resize', fit);
    fit();
  });
  const box = () => page.evaluate(() => { const { width, height } = document.querySelector('#fits')!.getBoundingClientRect(); return [width, height, innerWidth, innerHeight].map(Math.round); });
  const before = await box(), size = await canvas(page);
  expect(before.slice(0, 2)).toEqual(before.slice(2));
  await enterVr(page);
  await expect.poll(async () => (await canvas(page))[0], 'the picture').not.toBe(size[0]);
  expect(await box(), 'the menu').toEqual(before);
  await page.evaluate(() => { dispatchEvent(new Event('resize')); });
  expect(await box(), 'when the window really changes').toEqual(before);
  expect(errors).toEqual([]);
});

test('in and out ten times', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await open(page);
  const size = await canvas(page);
  for (let i = 1; i <= 10; i++) {
    await enter(page).click();
    await expect.poll(() => xrFrames(page)).toBeGreaterThan(3);
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(enter(page)).toBeVisible();
  }
  await expect.poll(() => canvas(page)).toEqual(size);
  expect((await report(page)).log.filter((l) => /error|leaving VR/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('no flag: says what to do, the page keeps running', async ({ page }) => {
  const errors = await open(page, '', false);
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('chrome://flags/#webxr-webgpu-binding');
  const n = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(n + 5);
  expect((await eyes(page, 'red')).left.count).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('no headset: the page still gets its WebGPU, and an explanation', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __noXrAdapter: boolean }).__noXrAdapter = true; });
  const errors = await open(page);
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('connect it and reload');
  expect(errors).toEqual([]);
});

test('the graphics device is lost in VR: out of VR, and it says to reload', async ({ page }) => {
  await open(page);
  await enterVr(page);
  await page.evaluate(() => { (window.__tab2vr as unknown as { direct: { device: GPUDevice } }).direct.device.destroy(); });
  await expect(enter(page)).toBeVisible();
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('reload the page');
});

for (const query of ['swim', 'swim&zup']) {
  test(`own WebGPU ${query}: the page is played with the controllers`, async ({ page }) => {
    interface Swim { keys: Set<string>; swimmer: { yaw: number; pitch: number; at: number[]; light: number } }
    const swim = () => page.evaluate(() => { const { keys, swimmer } = window.__fixture as unknown as Swim; return { ...swimmer, keys: [...keys], menu: getComputedStyle(document.querySelector('#menu')!).display !== 'none' }; });
    const stick = (hand: 'left' | 'right', x: number, y: number) => page.evaluate(([h, a, b]) => window.__xrDevice.controllers[h]!.updateAxes('thumbstick', a, b), [hand, x, y] as const);
    await page.addInitScript(() => localStorage.setItem('tab2vr.settings', '{"buttonHelp":true}'));
    const errors = await open(page, query);
    await enterVr(page);
    await expect.poll(async () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { state: string } }).ui.state)).toBe('menu');
    await aimAt(page, page.locator('#dive'));
    await pull(page);
    await expect.poll(async () => (await swim()).menu, 'the trigger has pressed the button').toBe(false);
    await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { buttons: { shown: string } }).buttons.shown), 'the names of the buttons').toBe('front');
    const white = async (cards: boolean) => { const { left, right } = await eyes(page, 'white', cards); return Math.min(left.count, right.count); };
    const withCards = await white(true);
    expect(withCards, 'in both eyes').toBeGreaterThan(await white(false) + 300);

    await stick('left', 0, -1);
    await expect.poll(async () => (await swim()).keys, 'the left stick swims').toEqual(['ArrowUp']);
    await expect.poll(async () => (await swim()).at[2], 'forward').toBeLessThan(2.95);
    await stick('left', 0, 0);
    await expect.poll(async () => (await swim()).keys).toEqual([]);
    const { yaw } = await swim();
    await stick('right', 1, 0);
    await expect.poll(async () => (await swim()).yaw, 'the right stick turns').toBeLessThan(yaw - 0.1);
    await stick('right', 0, 0);

    const { keys: map } = await page.evaluate(() => (window.__tab2vr.report() as unknown as { controls: { keys: Record<string, string> } }).controls);
    expect(Object.values(map)).toEqual(expect.arrayContaining(['ArrowUp', 'KeyE', 'KeyQ', 'KeyT', 'ShiftLeft']));

    await button(page, 'y-button', 1, 'left');
    await page.waitForTimeout(200);
    await button(page, 'y-button', 0, 'left');
    await expect.poll(async () => (await swim()).menu, 'Y opens the menu').toBe(true);
    await page.waitForTimeout(2500);
    expect((await swim()).menu, 'and it stays').toBe(true);
    const words = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last?: { items: Array<{ text: string; own: boolean }> } } }).ui.last?.items.filter((i) => !i.own).map((i) => i.text));
    await expect.poll(words, 'the keys in its list are called what the player holds').toEqual(['Dive', 'Left stick', 'Swim', 'Right stick', 'Down / up', 'Left grip', 'Faster', 'A', 'Torch', 'Y', 'Menu']);
    expect(errors).toEqual([]);
  });
}
