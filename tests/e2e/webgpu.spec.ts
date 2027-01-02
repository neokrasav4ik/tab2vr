import { expect, test, type Page } from '@playwright/test';
import { sameSharpness, aimAt, button, colorsAt, enterVr, expectReadyMenu, eyes, frames, noteShaders, pull, putCardsAway, xrFrames, zeroSettled, headsetLenses } from './helpers';

// WebGPU on the processor: works on any machine, slowly.
test.use({ launchOptions: { args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });
test.describe.configure({ timeout: 90_000 });

interface Gpu { __xrGpu: { layers: Array<{ width: number; height: number; scaleFactor: number }> } }
interface Report { api: string; xrGpuBinding: boolean; webGpuSession: boolean; gpu: string; passes: Record<string, number>; frames: { count: number }; xr: { width: number }; log: string[] }
const report = (page: Page) => page.evaluate(() => window.__tab2vr.report()) as Promise<Report>;
const enter = (page: Page) => page.getByRole('button', { name: 'Enter VR' });

async function open(page: Page, query: string, binding = true, three = 'webgpu'): Promise<string[]> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  if (binding) await page.addInitScript({ path: 'dist/test/emulator-webgpu.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()); });
  await page.goto(`/?three=${three}&${query}`);
  await expect.poll(() => frames(page), { timeout: 30_000 }).toBeGreaterThan(5);
  return errors;
}

/** WebGPU on the processor is slow, and the page's picture gets smaller for it. For tests that measure the picture itself. */
const keepSize = (page: Page) => page.evaluate(() => {
  const { detail } = window.__tab2vr as unknown as { detail: { frame(): boolean; told: { scale: number; free: boolean } } | null };
  if (detail) { detail.frame = () => false; detail.told = { scale: 1, free: false }; }
});

for (const mode of ['raf', 'animloop', 'pipeline', 'r3f']) {
  test(`${mode}: stereo in, page keeps running, clean exit`, async ({ page }, info) => {
    await page.addInitScript(() => { localStorage.setItem('tab2vr.settings', JSON.stringify({ fullPicture: false })); }); // its glow is not for counting colours
    const errors = await open(page, 'mode=' + mode);
    const flat = await eyes(page, 'red');
    expect(flat.left.count + flat.right.count, 'the page before VR').toBeGreaterThan(100);

    await enterVr(page);
    await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
    const before = await frames(page);
    await expect.poll(() => frames(page), 'page logic runs in VR').toBeGreaterThan(before + 5);

    const red = await eyes(page, 'red');
    expect(red.left.count).toBeGreaterThan(100);
    expect(red.right.count).toBeGreaterThan(100);
    expect(red.left.x - red.right.x, 'a near object is further right for the left eye').toBeGreaterThan(0.01);

    await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
    await expect.poll(async () => (await eyes(page, 'red')).left.x, 'the head moves the camera').toBeLessThan(red.left.x - 0.05);
    expect((await eyes(page, 'yellow')).left.count, 'only its reflection in the mirror').toBeLessThan(200);
    await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
    await expect.poll(async () => (await eyes(page, 'yellow')).left.count, 'the head turns the camera').toBeGreaterThan(2000);

    const r = await report(page);
    expect(r).toMatchObject({ api: 'WebGPU', xrGpuBinding: true, webGpuSession: true });
    expect(r.gpu).toContain('WebGPU');
    expect(r.passes['main'], 'every headset frame is a frame of the page').toBeGreaterThanOrEqual(r.frames.count - 2);
    expect(r.passes['main'], 'the lamp and the mirror are not the player').toBeLessThanOrEqual(r.frames.count + 1);
    expect(r.passes['repeated']).toBeLessThanOrEqual(1);
    expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);

    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(enter(page)).toBeVisible();
    const after = await frames(page);
    await expect.poll(() => frames(page), 'page runs on after VR').toBeGreaterThan(after + 5);
    const back = await eyes(page, 'red');
    expect(Math.abs(back.left.count + back.right.count - flat.left.count - flat.right.count), 'the page looks as before').toBeLessThan(flat.left.count * 0.05);

    await enterVr(page); // a second entry works too
    expect(await page.evaluate(() => window.__fixture!.events.filter((e) => /without a time/.test(e))), 'the page can count its movement').toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const mode of ['raf', 'pipeline', 'steps']) test(`${mode}: with a reversed depth buffer the near still covers the far`, async ({ page: first, context }) => {
  const look = async (query: string, page: Page) => {
    const errors = await open(page, `mode=${mode}&behind${query}`);
    await keepSize(page);
    await enterVr(page);
    await keepSize(page);
    await page.waitForTimeout(1500);
    const red = await eyes(page, 'red');
    await test.info().attach('vr' + query, { body: await page.screenshot(), contentType: 'image/png' });
    expect(errors).toEqual([]);
    return red;
  };
  const usual = await look('', first), page = await context.newPage(), reversed = await look('&reversed', page);
  expect(await page.evaluate(() => (window.__tab2vr as unknown as { active: { renderer: { reversedDepthBuffer?: boolean } } }).active.renderer.reversedDepthBuffer)).toBe(true);
  for (const side of ['left', 'right'] as const) {
    expect(reversed[side].count / usual[side].count, side).toBeGreaterThan(0.95);
    expect(reversed[side].count / usual[side].count, side).toBeLessThan(1.2); // the first page also shows a hint over the box
  }
  expect(reversed.left.x - reversed.right.x).toBeGreaterThan(0.01);
});

for (const loads of ['stars', 'nothing']) test(`a title over a world without one mesh (${loads}) is in VR, and START can be pressed there`, async ({ page }) => {
  const errors = await open(page, 'loads=' + loads);
  await enterVr(page);
  // On a busy processor a picture takes seconds, and the first one may be from before the menu.
  await expect.poll(async () => (await eyes(page, 'cyan')).left.count, { timeout: 20_000 }).toBeGreaterThan(200);
  expect((await eyes(page, 'cyan')).right.count, 'in both eyes').toBeGreaterThan(200);
  await page.evaluate(() => { document.getElementById('title')!.style.zIndex = '1000'; }); // above the emulator, whose own layer takes the clicks
  await aimAt(page, page.locator('#begin'));
  await pull(page);
  await expect(page.locator('#title')).toHaveCount(0);
  await expect.poll(async () => (await eyes(page, 'red')).left.count, 'the world has come').toBeGreaterThan(20);
  expect(errors).toEqual([]);
});

test('a page whose renderer we have found late goes on in VR and after it', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, '__THREE_DEVTOOLS__', { get: () => new EventTarget(), set: () => {} }); }); // three.js tells someone else of its renderer
  const errors = await open(page, 'mode=animloop');
  await expect.poll(async () => (await report(page)).log.join(), { timeout: 20_000 }).toContain('found (late)');
  await enterVr(page);
  const before = await frames(page);
  await expect.poll(() => frames(page), 'in VR').toBeGreaterThan(before + 5);
  await page.getByRole('button', { name: 'Exit VR' }).click();
  await expect(enter(page)).toBeVisible();
  const after = await frames(page);
  await expect.poll(() => frames(page), 'after VR').toBeGreaterThan(after + 5);
  expect(errors).toEqual([]);
});

for (const mode of ['animloop', 'pipeline']) test(`${mode}: a page that has put its own draw over that of three.js for a while, and deleted it: its world is there in VR`, async ({ page }) => {
  const errors = await open(page, `mode=${mode}&listed`);
  await enterVr(page);
  await keepSize(page); // in a smaller picture its glow is wider, and tints the red
  await page.waitForTimeout(800);
  const red = await eyes(page, 'red');
  expect(red.left.count).toBeGreaterThan(100);
  expect(red.left.x - red.right.x, 'a near object is further right for the left eye').toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
});

test('a page that stops its loop in VR, and gives the renderer back the one it had, goes on in VR and after it', async ({ page }) => {
  const errors = await open(page, 'mode=animloop');
  await enterVr(page);
  await page.evaluate(() => (window.__fixture as unknown as { pauseLoop(): void }).pauseLoop());
  const before = await frames(page);
  await expect.poll(() => frames(page), 'in VR').toBeGreaterThan(before + 5);
  await page.getByRole('button', { name: 'Exit VR' }).click();
  await expect(enter(page)).toBeVisible();
  const after = await frames(page);
  await expect.poll(() => frames(page), 'after VR').toBeGreaterThan(after + 5);
  expect(errors).toEqual([]);
});

for (const small of [false, true]) test(`a page that stops its loop to build its pipeline anew${small ? ', drawn smaller than the eye' : ''}: its last picture stays in the world until it draws again`, async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('tab2vr.settings', JSON.stringify({ fullPicture: true })); });
  const errors = await open(page, 'mode=pipeline&rebuilds' + (small ? '&pixels' : '')), rebuild = (on: boolean) => page.evaluate((on) => (window.__fixture as unknown as { rebuild(on: boolean): void }).rebuild(on), on);
  await enterVr(page);
  await keepSize(page);
  if (small) await page.evaluate(() => { (window.__tab2vr as unknown as { detail: { told: object } }).detail.told = { scale: 0.6, free: false }; });
  await page.waitForTimeout(800);
  const before = await eyes(page, 'red');
  expect(before.left.count).toBeGreaterThan(100);
  await rebuild(true);
  const at = await xrFrames(page);
  await expect.poll(() => xrFrames(page), { message: 'the headset gets its frames', timeout: 30_000 }).toBeGreaterThan(at + 12);
  const held = await eyes(page, 'red');
  for (const eye of ['left', 'right'] as const) {
    expect(Math.abs(held[eye].count - before[eye].count), eye).toBeLessThan(before[eye].count * 0.1);
    expect(Math.abs(held[eye].x - before[eye].x), eye).toBeLessThan(0.01);
  }
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, Math.sin(0.1), 0, Math.cos(0.1)); });
  await expect.poll(async () => (await eyes(page, 'red')).left.x, 'it stays where it is while the head turns').toBeGreaterThan(before.left.x + 0.05);
  const turned = await eyes(page, 'red');
  await rebuild(false);
  const drawn = await frames(page);
  await expect.poll(() => frames(page), { message: 'the page goes on', timeout: 30_000 }).toBeGreaterThan(drawn + 5);
  const after = await eyes(page, 'red');
  expect(Math.abs(after.left.x - turned.left.x), 'and its own picture shows it at the same place').toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

test('a page that builds its pipeline anew in VR, and the player leaves and comes back meanwhile: its last picture is still there', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('tab2vr.settings', JSON.stringify({ fullPicture: true })); });
  const errors = await open(page, 'mode=pipeline&rebuilds'), rebuild = (on: boolean) => page.evaluate((on) => (window.__fixture as unknown as { rebuild(on: boolean): void }).rebuild(on), on);
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(800);
  const before = await eyes(page, 'red');
  expect(before.left.count).toBeGreaterThan(100);
  await rebuild(true);
  for (const time of ['second', 'third']) {
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(enter(page)).toBeVisible();
    await enterVr(page);
    await keepSize(page);
    const at = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { message: 'the headset gets its frames', timeout: 30_000 }).toBeGreaterThan(at + 12);
    const held = await eyes(page, 'red');
    for (const eye of ['left', 'right'] as const) expect(Math.abs(held[eye].count - before[eye].count), `${time} time, ${eye}`).toBeLessThan(before[eye].count * 0.2);
  }
  await rebuild(false);
  const drawn = await frames(page);
  await expect.poll(() => frames(page), { message: 'the page goes on', timeout: 30_000 }).toBeGreaterThan(drawn + 5);
  expect((await eyes(page, 'red')).left.count, 'the page draws').toBeGreaterThan(before.left.count * 0.8);
  expect(errors).toEqual([]);
});

test('VR begins while the page builds its pipeline anew: what its canvas showed last stands in the world until it draws', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('tab2vr.settings', JSON.stringify({ fullPicture: true })); });
  const errors = await open(page, 'mode=pipeline&rebuilds'), rebuild = (on: boolean) => page.evaluate((on) => (window.__fixture as unknown as { rebuild(on: boolean): void }).rebuild(on), on);
  /** How wide the red box is in each half of the picture. By its edges: the glow, which is not the same on every card, changes how red it is. */
  const wide = async () => {
    const shot = (await page.screenshot()).toString('base64');
    return page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()), { width, height } = image, half = width / 2;
      const ctx = new OffscreenCanvas(width, height).getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const px = ctx.getImageData(0, 0, width, height).data, red = (x: number, y: number) => { const i = (y * width + x) * 4; return px[i]! - Math.max(px[i + 1]!, px[i + 2]!) > 80; };
      return [0, half].map((from) => {
        let best = 0;
        for (let y = 80; y < height; y += 2) { let n = 0; for (let x = from; x < from + half; x++) if (red(x, y)) n++; best = Math.max(best, n); }
        return best;
      });
    }, shot);
  };
  await rebuild(true);
  await enterVr(page);
  await keepSize(page);
  const at = await xrFrames(page);
  await expect.poll(() => xrFrames(page), { message: 'the headset gets its frames', timeout: 30_000 }).toBeGreaterThan(at + 12);
  const held = await eyes(page, 'red'), heldWide = await wide();
  for (const eye of ['left', 'right'] as const) expect(held[eye].count, eye).toBeGreaterThan(50);
  await rebuild(false);
  const drawn = await frames(page);
  await expect.poll(() => frames(page), { message: 'the page goes on', timeout: 30_000 }).toBeGreaterThan(drawn + 5);
  const after = await eyes(page, 'red'), afterWide = await wide();
  for (const eye of ['left', 'right'] as const) {
    expect(Math.abs(after[eye].x - held[eye].x), 'its own picture shows it at about the same place').toBeLessThan(0.08);
  }
  for (const [i, w] of heldWide.entries()) {
    expect(w, 'the box is seen').toBeGreaterThan(30);
    expect(Math.abs(w / afterWide[i]! - 1), 'and as large').toBeLessThan(0.1);
  }
  expect(errors).toEqual([]);
});

for (const mode of ['raf', 'pipeline']) test(`${mode}: colours that the canvas itself finishes are the same in VR, and after it`, async ({ page }) => {
  const errors = await open(page, `mode=${mode}&hardware`);
  const sky = async () => { // the background, above everything
    const png = (await page.screenshot({ clip: { x: 100, y: 80, width: 8, height: 8 } })).toString('base64');
    return page.evaluate(async (png) => {
      const picture = await createImageBitmap(await (await fetch('data:image/png;base64,' + png)).blob()), c = new OffscreenCanvas(8, 8).getContext('2d')!;
      c.drawImage(picture, 0, 0);
      return [...c.getImageData(4, 4, 1, 1).data].slice(0, 3);
    }, png);
  };
  const near = (a: number[], b: number[]) => { for (const [i, v] of a.entries()) expect(Math.abs(v - b[i]!), `${a} and ${b}`).toBeLessThan(16); };
  const flat = await sky();
  expect(errors).toEqual([]);
  if (mode === 'raf') near(flat, [0x40, 0x60, 0xa0]); // the other one has a glow
  await enterVr(page);
  await page.waitForTimeout(1000);
  near(await sky(), flat);
  await page.getByRole('button', { name: 'Exit VR' }).click();
  await expect(enter(page)).toBeVisible();
  await page.waitForTimeout(500);
  near(await sky(), flat);
  expect(errors).toEqual([]);
});

test("the page's own pipeline for each eye", async ({ page }, info) => {
  const errors = await open(page, 'mode=closed&ui=menu');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  const flat = await eyes(page, 'cyan');
  expect(flat.left.count, 'the background of the page is seen through the canvas').toBeGreaterThan(50_000);
  await enterVr(page);
  await page.waitForTimeout(800);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });

  const red = await eyes(page, 'red');
  expect(red.left.count).toBeGreaterThan(100);
  expect(red.left.x - red.right.x, 'a near object is further right for the left eye').toBeGreaterThan(0.01);
  const behind = await eyes(page, 'cyan');
  expect(Math.min(behind.left.count, behind.right.count), "the page's background, in both eyes").toBeGreaterThan(50_000);
  await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
  await expect.poll(async () => (await eyes(page, 'red')).left.x, 'the head moves the camera').toBeLessThan(red.left.x - 0.05);
  await page.evaluate(() => { window.__xrDevice.position.set(0, 1.6, 0); window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => (await eyes(page, 'yellow')).right.count, 'the head turns the camera').toBeGreaterThan(2000);
  await button(page, 'thumbstick', 1, 'left'); // recenter: red is ahead again
  await expect.poll(async () => (await eyes(page, 'red')).left.count).toBeGreaterThan(100);
  await button(page, 'thumbstick', 0, 'left');

  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 0, 0, 1); });
  await button(page, 'thumbstick', 1);
  await expect(page.locator('input[data-key=shadows]')).toBeVisible();
  await button(page, 'thumbstick', 0);
  await page.waitForTimeout(1000);
  await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });
  await aimAt(page, page.locator('input[data-key=shadows]'));
  await pull(page);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.settings.shadows), 'the menu is seen by a camera on a layer of its own').toBe(false);

  await button(page, 'b-button', 1);
  await expect(page.locator('input[data-key=shadows]')).toBeHidden();
  await button(page, 'b-button', 0);
  const r = await report(page);
  expect(r.passes['main']).toBeGreaterThanOrEqual(r.frames.count - 2);
  expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  await page.waitForTimeout(500);
  const back = await eyes(page, 'red');
  expect(back.left.count + back.right.count, 'the page looks as before').toBeGreaterThan(100);
  await page.evaluate(() => { void window.__tab2vr.enter(); });
  await expect.poll(async () => (await eyes(page, 'red')).right.count, 'a second entry works too').toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test("effects that the page draws with copies of its camera's matrices are in their place for each eye", async ({ page }, info) => {
  const errors = await open(page, 'mode=ball');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  // The ball is right above the red box.
  const apart = async () => {
    const box = await eyes(page, 'red'), ball = await eyes(page, 'magenta');
    if (Math.min(box.left.count, box.right.count, ball.left.count, ball.right.count) < 100) return 1;
    return Math.max(Math.abs(box.left.x - ball.left.x), Math.abs(box.right.x - ball.right.x));
  };
  await expect.poll(apart).toBeLessThan(0.01);
  const ball = await eyes(page, 'magenta');
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  expect(ball.left.x - ball.right.x, 'and has depth').toBeGreaterThan(0.01);
  await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
  await expect.poll(async () => (await eyes(page, 'magenta')).left.x).toBeLessThan(ball.left.x - 0.05);
  await expect.poll(apart, 'from the side the box shows another face').toBeLessThan(0.05);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test("the page's own pipeline for each eye, three.js r185: each has its own picture there, too", async ({ page }) => {
  const errors = await open(page, 'mode=pipeline&pixels', true, 'webgpu-r185'); // without the glow, which tints the red there
  await enterVr(page);
  // In the first picture three.js has not named its frame yet.
  await expect.poll(async () => {
    const { left, right } = await eyes(page, 'red');
    return Math.min(left.count, right.count) > 100 ? left.x - right.x : 'no red box';
  }, { message: 'a near object is further right for the left eye', timeout: 20_000 }).toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
});

test("a pipeline for each eye: a light's map of its shadows is drawn once for both", async ({ page }) => {
  const errors = await open(page, 'mode=pipeline');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await page.waitForTimeout(1500);
  const drawn = await page.evaluate(async () => {
    interface Lamp { castShadow: boolean; shadow?: { autoUpdate: boolean; updateMatrices(l: unknown): void } }
    const t = window.__tab2vr as unknown as { active: { selector: { main: { traverse(f: (o: Lamp) => void): void } } }; frameStats: { frames: number } };
    let lamp: Lamp | null = null, maps = 0;
    t.active.selector.main.traverse((o) => { if (o.castShadow && o.shadow) lamp = o; });
    const { shadow } = lamp! as Required<Lamp>, { updateMatrices } = shadow, from = t.frameStats.frames;
    shadow.updateMatrices = function (l) { maps++; updateMatrices.call(this, l); };
    while (t.frameStats.frames < from + 20) await new Promise((ok) => setTimeout(ok, 5));
    return { each: maps / (t.frameStats.frames - from), autoUpdate: shadow.autoUpdate };
  });
  expect(drawn.each).toBeGreaterThan(0.8);
  expect(drawn.each).toBeLessThan(1.2);
  expect(drawn.autoUpdate, 'the light is the page\'s again').toBe(true);
  expect(errors).toEqual([]);
});

test("a pipeline for each eye: a light's map that is drawn in every second picture is no memory of an eye, and what reads it is drawn once", async ({ page }) => {
  const errors = await open(page, 'mode=pipeline&lights');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  const found = await page.evaluate(async () => {
    interface Shadow { autoUpdate: boolean; needsUpdate: boolean; map: { texture: object; depthTexture: object } | null; updateMatrices(l: unknown): void }
    interface Lamp { castShadow: boolean; shadow?: Shadow }
    interface Second { tapes: Array<{ items: object[] }> }
    const t = window.__tab2vr as unknown as { active: { selector: { main: { traverse(f: (o: Lamp) => void): void } } }; frameStats: { frames: number }; eyePipeline: { second: Second; history: { remembered: Map<object, unknown> } } };
    let lamp: Lamp | null = null, maps = 0, kept = 0, bundled = 0, looks = 0, asked = 0;
    t.active.selector.main.traverse((o) => { if (o.castShadow && o.shadow) lamp = o; });
    const { shadow } = lamp! as Required<Lamp>, { updateMatrices } = shadow;
    shadow.updateMatrices = function (l) { maps++; updateMatrices.call(this, l); };
    shadow.autoUpdate = false;
    let from = 0, at = 0;
    for (let last = t.frameStats.frames, end = last + 80; t.frameStats.frames < end;) {
      if (t.frameStats.frames !== last) {
        last = t.frameStats.frames;
        const now = last - at >= 2; // a slow machine lets us miss a picture
        if (now) { at = last; shadow.needsUpdate = true; }
        if (last > end - 30) { // by then it is known what is the same for both
          if (!from) { from = last; maps = asked = 0; }
          if (now) asked++;
          looks++;
          if ([shadow.map!.texture, shadow.map!.depthTexture].some((m) => t.eyePipeline.history.remembered.has(m))) kept++;
          if (t.eyePipeline.second.tapes[0]!.items.some((i) => 'bundle' in i)) bundled++;
        }
      }
      await new Promise((ok) => setTimeout(ok, 2));
    }
    return { kept, bundled: bundled / looks, each: maps / asked };
  });
  expect(found.kept).toBe(0);
  expect(found.bundled).toBeGreaterThan(0.8);
  expect(found.each).toBeGreaterThan(0.7);
  expect(found.each).toBeLessThan(1.3);
  expect(errors).toEqual([]);
});

test('a pipeline for each eye: the world is gone through once, and the second eye sees the same as if it were gone through again', async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&lights');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { // a crowd of the same things, one of them turns
    interface Thing { isMesh?: boolean; material: { type: string }; clone(): Thing; position: { set(x: number, y: number, z: number): void }; scale: { setScalar(s: number): void }; rotation: { y: number } }
    const { main } = (window.__tab2vr as unknown as { active: { selector: { main: { traverse(f: (o: Thing) => void): void; add(o: Thing): void } } } }).active.selector;
    let one: Thing | null = null;
    main.traverse((o) => { if (o.isMesh && !one) one = o; });
    for (let i = 0; i < 20; i++) {
      const o = one!.clone();
      o.position.set((i % 5) * 0.3 - 0.6, 1.2 + Math.floor(i / 5) * 0.25, 0.4);
      o.scale.setScalar(0.1);
      o.rotation.y = i;
      main.add(o);
    }
  });
  await page.waitForFunction(() => (window.__tab2vr as unknown as { eyePipeline: { second: { tapes: Array<{ items: object[] }> } } }).eyePipeline.second.tapes[0]?.items.some((i) => 'bundle' in i));
  const look = async (name: string) => {
    const things = await page.evaluate(async () => {
      interface Draws { renderObject(o: object, scene: object, ...rest: unknown[]): void }
      const t = window.__tab2vr as unknown as { active: { renderer: Draws; selector: { main: object } }; frameStats: { frames: number } };
      const { renderer: r, selector: { main } } = t.active, own = r.renderObject, from = t.frameStats.frames;
      let n = 0;
      r.renderObject = function (o, scene, ...rest) { if (scene === main) n++; own.call(this, o, scene, ...rest); };
      while (t.frameStats.frames < from + 20) await new Promise((ok) => setTimeout(ok, 5));
      const each = n / (t.frameStats.frames - from);
      delete (r as Partial<Draws>).renderObject;
      return each;
    });
    await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
    return { things, red: await eyes(page, 'red') };
  };
  const once = await look('once');
  await page.evaluate(() => { (window.__tab2vr as unknown as { eyePipeline: { second: { able: boolean } } }).eyePipeline.second.able = false; });
  await page.waitForTimeout(500);
  const twice = await look('twice');
  info.annotations.push({ type: 'numbers', description: JSON.stringify({ once, twice }) });
  expect(once.things).toBeLessThan(twice.things * 0.8);
  for (const side of ['left', 'right'] as const) {
    expect(twice.red[side].count).toBeGreaterThan(100);
    expect(Math.abs(once.red[side].count - twice.red[side].count)).toBeLessThan(twice.red[side].count * 0.03);
    expect(Math.abs(once.red[side].x - twice.red[side].x)).toBeLessThan(1);
  }
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pipeline for each eye: in a fight, where who is hit gets another material again and again, nobody is missing from either eye while its shader is built', async ({ page }, info) => {
  test.setTimeout(180_000); // a dozen pictures, and the processor may draw them with other tests beside
  const errors = await open(page, 'mode=pipeline&lights');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await page.evaluate(() => { // from here on a shader takes a while on every computer: some of them always wait for theirs
    const device = globalThis.GPUDevice.prototype, build = device.createRenderPipelineAsync;
    device.createRenderPipelineAsync = async function (what) { const made = await build.call(this, what); await new Promise((r) => setTimeout(r, 300)); return made; };
  });
  await page.evaluate(() => (window.__tab2vr as unknown as { say(text: string, ms: number): void }).say('', 0)); // the tip about the menu would lie over the wall, and go in the middle of this
  await page.waitForTimeout(1500);
  const crowd = (visible: boolean) => page.evaluate((visible) => {
    interface Coat { clone(): Coat; stencilWriteMask: number; color: { set(c: number): void } }
    interface Thing { isMesh?: boolean; visible: boolean; material: Coat; clone(): Thing; position: { set(x: number, y: number, z: number): void }; scale: { setScalar(s: number): void } }
    const w = window as unknown as { __crowd?: Thing[]; __shots?: Thing[]; __fight?: { hits: number; stop(): void } };
    if (!w.__crowd) {
      const { main } = (window.__tab2vr as unknown as { active: { selector: { main: { traverse(f: (o: Thing) => void): void; add(o: Thing): void } } } }).active.selector;
      let one: Thing | null = null;
      main.traverse((o) => { if (o.isMesh && !one) one = o; });
      const make = (i: number, z: number, y: number) => { const o = one!.clone(); o.material = o.material.clone(); o.position.set((i % 4) * 0.4 - 0.6, y + Math.floor(i / 4) * 0.35, z); o.scale.setScalar(0.18); main.add(o); return o; };
      w.__crowd = Array.from({ length: 12 }, (_, i) => make(i, 0.4, 2.65)); // on the dark wall above the lamps: the glow of a lamp would wash out who stands before it
      w.__shots = Array.from({ length: 4 }, (_, i) => make(i, 0.4, 0.3));
      for (const o of w.__crowd) o.material.color.set(0x00a000); // neither the wall nor its lights are green
      for (const o of w.__shots) { o.material.color.set(0x0000ff); o.visible = false; }
    }
    for (const o of w.__crowd) o.visible = visible;
  }, visible);
  /** Every hit is a material that the card has never drawn with. */
  const fight = (on: boolean) => page.evaluate((on) => {
    interface Coat { clone(): Coat; stencilWriteMask: number }
    interface Thing { visible: boolean; material: Coat }
    const w = window as unknown as { __crowd: Thing[]; __shots: Thing[]; __fight?: { hits: number; timer: number } };
    if (!on) { clearInterval(w.__fight!.timer); return w.__fight!.hits; }
    const other = (o: Thing, n: number) => { o.material = o.material.clone(); o.material.stencilWriteMask = n; };
    const f = w.__fight = { hits: 0, timer: 0 };
    f.timer = window.setInterval(() => {
      const n = ++f.hits, shot = w.__shots[n % 4]!;
      other(w.__crowd[(n * 5) % 12]!, n % 250);
      shot.visible = !shot.visible;
      if (shot.visible) other(shot, (n + 100) % 250);
    }, 120);
    return 0;
  }, on);
  const late = () => page.evaluate(() => { const { late } = window.__tab2vr as unknown as { late: { told: { late: number; before: number; longest: number } } | null }; return { ...late!.told }; });
  await crowd(false);
  await putCardsAway(page);
  // Our own buttons go a while after VR has begun, later on a busy computer: in the first picture only, they would count as somebody who is there.
  await expect.poll(() => page.evaluate(() => !!(window.__tab2vr as unknown as { ui: { visible: unknown } }).ui.visible), { message: 'our buttons have gone from VR', timeout: 30_000 }).toBe(false);
  await page.waitForTimeout(800);
  const none = (await page.screenshot()).toString('base64');
  await crowd(true);
  await page.waitForTimeout(1500);
  const calm = (await page.screenshot()).toString('base64'), before = await late();
  /** Where they stand, twelve for each eye: what the picture has with them and not without them. Not a count of the colors: the shots and the glow of the page change that too. */
  const places = await page.evaluate(async (pictures) => {
    const [none, calm] = await Promise.all(pictures.map(async (data) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height);
    })) as [ImageData, ImageData];
    const { width: w, height: h } = none, differs = new Uint8Array(w * h), found: Array<{ x: number; y: number; size: number }> = [];
    for (let i = 80 * w; i < w * h; i++) differs[i] = +([0, 1, 2].some((k) => Math.abs(none.data[i * 4 + k]! - calm.data[i * 4 + k]!) > 80)); // below the panel
    for (let i = 0; i < w * h; i++) {
      if (!differs[i]) continue;
      const todo = [i], sum = { x: 0, y: 0, size: 0 };
      differs[i] = 0;
      for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
        sum.x += at % w; sum.y += Math.floor(at / w); sum.size++;
        for (const next of [at - 1, at + 1, at - w, at + w]) if (differs[next]) { differs[next] = 0; todo.push(next); }
      }
      if (sum.size > 40) found.push({ x: (sum.x / sum.size + 0.5) / w, y: (sum.y / sum.size + 0.5) / h, size: sum.size });
    }
    return found;
  }, [none, calm]);
  const stand = await colorsAt(page, places);
  await fight(true);
  const during: number[][][] = [];
  for (let i = 0; i < 10; i++) { during.push(await colorsAt(page, places)); if (i === 5) await info.attach('fight', { body: await page.screenshot(), contentType: 'image/png' }); }
  const hits = await fight(false), told = await late();
  await page.waitForTimeout(1500);
  const over = await colorsAt(page, places);
  /** Who has another color than before the fight: the wall is seen there. */
  const missing = [...during, over].map((now) => now.flatMap((c, i) => c.some((v, k) => Math.abs(v - stand[i]![k]!) > 40) ? [i] : []));
  info.annotations.push({ type: 'numbers', description: JSON.stringify({ places, stand, missing, hits, before, told }) });
  expect([places.filter((p) => p.x < 0.5).length, places.filter((p) => p.x > 0.5).length]).toEqual([12, 12]);
  expect(told.late - before.late).toBeGreaterThan(5);
  expect(missing).toEqual(missing.map(() => []));
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pipeline for each eye: things that read what the page draws before it are gone through once, and have the picture of their own eye', async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&hardware&lights&early&shaded');
  await headsetLenses(page);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(3000);
  const look = async (once: boolean) => {
    const things = await page.evaluate(async (able) => { // by eye, and by which of its draws of the world that is
      interface Draws { renderObject(o: object, scene: object, ...rest: unknown[]): void }
      const t = window.__tab2vr as unknown as { active: { renderer: Draws; selector: { main: object } }; frameStats: { frames: number }; eyePipeline: { second: { able: boolean; eye: number; turn: number } } };
      t.eyePipeline.second.able = able;
      await new Promise((ok) => setTimeout(ok, 500));
      const { renderer: r, selector: { main } } = t.active, own = r.renderObject, from = t.frameStats.frames, seen: Record<string, number> = {};
      let eye = 0, begin = -1;
      const second = t.eyePipeline.second as unknown as { begin(i: number, ...rest: unknown[]): void }, was = second.begin;
      second.begin = function (i, ...rest) { eye = i; begin++; was.call(this, i, ...rest); };
      r.renderObject = function (o, scene, ...rest) { if (scene === main && begin >= 0) seen[eye] = (seen[eye] ?? 0) + 1; own.call(this, o, scene, ...rest); };
      while (t.frameStats.frames < from + 20) await new Promise((ok) => setTimeout(ok, 5));
      delete (r as Partial<Draws>).renderObject;
      delete (second as Partial<typeof second>).begin;
      return seen[1]! / (t.frameStats.frames - from);
    }, once);
    await info.attach(once ? 'once' : 'twice', { body: await page.screenshot(), contentType: 'image/png' });
    return { things, red: await eyes(page, 'red') };
  };
  const once = await look(true), twice = await look(false);
  info.annotations.push({ type: 'numbers', description: JSON.stringify({ once, twice }) });
  expect(once.things).toBeLessThan(twice.things * 0.75);
  for (const side of ['left', 'right'] as const) {
    expect(twice.red[side].count, side).toBeGreaterThan(100);
    expect(Math.abs(once.red[side].count - twice.red[side].count), side).toBeLessThan(twice.red[side].count * 0.03);
    expect(Math.abs(once.red[side].x - twice.red[side].x), side).toBeLessThan(0.01); // the eyes are 0.08 apart, and the page moves
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pipeline for each eye: what the page draws itself right before the pass of its world ends is there for each eye, and the page goes on', async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&hardware&late');
  await headsetLenses(page);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(1500);
  expect((await report(page)).log.filter((l) => /error/i.test(l)), 'the pass ends as it should').toEqual([]);
  const look = async (once: boolean) => {
    await page.evaluate((able) => { (window.__tab2vr as unknown as { eyePipeline: { second: { able: boolean } } }).eyePipeline.second.able = able; }, once);
    const from = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { message: 'the page goes on', timeout: 15_000 }).toBeGreaterThan(from + 10);
    return { late: await eyes(page, 'magenta'), red: await eyes(page, 'red') };
  };
  const once = await look(true);
  await info.attach('once', { body: await page.screenshot(), contentType: 'image/png' });
  expect(await page.evaluate(() => (window.__tab2vr as unknown as { eyePipeline: { second: { tapes: Array<{ broken: boolean; items: object[] }> } } }).eyePipeline.second.tapes.some((t) => !t.broken && t.items.some((i) => 'bundle' in i))), 'the world is gone through once').toBe(true);
  const twice = await look(false);
  info.annotations.push({ type: 'numbers', description: JSON.stringify({ once, twice }) });
  for (const what of ['late', 'red'] as const) for (const side of ['left', 'right'] as const) {
    expect(twice[what][side].count, `${what}, ${side}`).toBeGreaterThan(200);
    expect(Math.abs(once[what][side].count - twice[what][side].count), `${what}, ${side}`).toBeLessThan(twice[what][side].count * 0.05);
    expect(Math.abs(once[what][side].x - twice[what][side].x), `${what}, ${side}`).toBeLessThan(0.005);
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

for (const three of ['r187', 'now']) test(`a pipeline for each eye, three.js ${three}: a mirror in the world has the same in it for the second eye, whether that is gone through again or not`, async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&pixels&mirror=' + three);
  await headsetLenses(page);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(1500);
  const look = async (once: boolean) => { // yellow stands behind the player: only its reflection is seen
    await page.evaluate((able) => { (window.__tab2vr as unknown as { eyePipeline: { second: { able: boolean } } }).eyePipeline.second.able = able; }, once);
    await page.waitForTimeout(500);
    return eyes(page, 'yellow');
  };
  await expect.poll(async () => {
    const [twice, once] = [await look(false), await look(true)];
    info.annotations.push({ type: 'numbers', description: JSON.stringify({ once, twice }) });
    return (['left', 'right'] as const).every((side) => twice[side].count > 300 && Math.abs(once[side].count - twice[side].count) <= twice[side].count * 0.05 && Math.abs(once[side].x - twice[side].x) < 0.005);
  }, { timeout: 15_000 }).toBe(true);
  await info.attach('once', { body: await page.screenshot(), contentType: 'image/png' });
  const there = await page.evaluate(() => {
    const { mirrors } = (window.__tab2vr as unknown as { eyePipeline: { second: { mirrors: Map<object, { tape: { items: object[]; broken: boolean } }> } } }).eyePipeline.second;
    return [...mirrors.values()].map(({ tape }) => ({ broken: tape.broken, bundled: tape.items.some((i) => 'bundle' in i) }));
  });
  expect(there, 'what the mirror shows is gone through once, too').toEqual([{ broken: false, bundled: true }]);
  expect(errors).toEqual([]);
});

test('a pipeline for each eye: now and then the page draws with its pass before the pipeline, too, and the sharpness changes: the graphics card refuses nothing', async ({ page }, info) => {
  test.setTimeout(60_000);
  const errors = await open(page, 'mode=pipeline&hardware&lights&early&shaded&seldom');
  await headsetLenses(page);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(3000); // the boxes are gone through once by then
  for (const scale of [0.6, 1.2, 1]) {
    await page.evaluate((scale) => { (window.__tab2vr as unknown as { detail: { told: object } }).detail.told = { scale, free: false }; }, scale);
    const from = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { timeout: 15_000 }).toBeGreaterThan(from + 45); // two of the page's steps at least
    const red = await eyes(page, 'red');
    info.annotations.push({ type: 'numbers', description: JSON.stringify({ scale, red, errors: errors.length }) });
    await info.attach('at ' + scale, { body: await page.screenshot(), contentType: 'image/png' });
    for (const side of ['left', 'right'] as const) expect.soft(red[side].count, `${side} at ${scale}`).toBeGreaterThan(300);
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pipeline for each eye: what the page draws before it from its world, like the shade in corners, is in its place for each eye', async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&hardware&early');
  await headsetLenses(page);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(1500);
  const red = await eyes(page, 'red'), wrong = await eyes(page, 'magenta');
  info.annotations.push({ type: 'numbers', description: JSON.stringify({ red, wrong }) });
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  for (const side of ['left', 'right'] as const) {
    expect(red[side].count, side).toBeGreaterThan(300);
    expect(wrong[side].count, side + ': only along the edges, where the page has fewer points').toBeLessThan(red[side].count * 0.1);
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test("a pipeline for each eye: what the page works out before it from its camera's matrices alone, like clouds, is in its place for each eye", async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&hardware&clouds');
  await headsetLenses(page);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  // The ball is right above the red box.
  const apart = async () => {
    const box = await eyes(page, 'red'), ball = await eyes(page, 'magenta');
    info.annotations.push({ type: 'numbers', description: JSON.stringify({ box, ball }) });
    return Math.min(box.left.count, box.right.count, ball.left.count, ball.right.count) < 100 ? 1 : Math.max(Math.abs(box.left.x - ball.left.x), Math.abs(box.right.x - ball.right.x));
  };
  await expect.poll(apart, { timeout: 20_000 }).toBeLessThan(0.01);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [how, query] of [['', ''], [', with a reversed depth buffer and the lenses of a headset', '&reversed']] as const) test(`a pipeline for each eye: what a page draws for its wet table before that, and what it makes of it, are as far away as the thing they show${how}`, async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&pixels&table' + query);
  if (query) await headsetLenses(page);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await zeroSettled(page);
  // However slow the computer is: frames, not time.
  const settled = async () => { const from = await xrFrames(page); await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(from + 10); };
  await page.evaluate(() => { window.__xrDevice.quaternion.set(-0.17, 0, 0.09, 0.98); });
  await settled();
  const shown = await eyes(page, 'magenta');
  await info.attach('on the table', { body: await page.screenshot(), contentType: 'image/png' });
  await page.evaluate(() => { (window as unknown as { __real(): void }).__real(); });
  await settled();
  const real = await eyes(page, 'magenta');
  await info.attach('in its place', { body: await page.screenshot(), contentType: 'image/png' });
  info.annotations.push({ type: 'numbers', description: JSON.stringify({ shown, real }) });
  expect(real.left.x - real.right.x, 'it is near').toBeGreaterThan(0.01);
  for (const side of ['left', 'right'] as const) {
    expect(real[side].count, side).toBeGreaterThan(300);
    expect(Math.abs(shown[side].x - real[side].x), side).toBeLessThan(0.004);
    expect(shown[side].count / real[side].count, side).toBeGreaterThan(0.85);
    expect(shown[side].count / real[side].count, side).toBeLessThan(1.15);
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pipeline for each eye: numbers that hang on the eye are right for the second one, also those that a thing has as its own', async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&pixels&told');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  interface Tape { items: object[]; eyed: object[] }
  await page.waitForFunction(() => (window.__tab2vr as unknown as { eyePipeline: { second: { tapes: Tape[] } } }).eyePipeline.second.tapes[0]?.eyed.length === 8, null, { timeout: 20_000 });
  for (const x of [0, 0.15, 0.3]) {
    await page.evaluate((to) => { window.__xrDevice.position.set(to, 1.6, 0); }, x);
    await page.waitForTimeout(400);
    const red = await eyes(page, 'red'), wrong = await eyes(page, 'magenta');
    info.annotations.push({ type: 'numbers', description: JSON.stringify({ x, red, wrong }) });
    await info.attach('x' + x, { body: await page.screenshot(), contentType: 'image/png' });
    expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(1000);
    expect(wrong.left.count + wrong.right.count).toBe(0);
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pipeline knows what has moved: the head is still, and so is a near thing, for each eye', async ({ page }, info) => {
  const errors = await open(page, 'mode=motion');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await page.waitForTimeout(1500);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count), 'nothing has moved from one eye to the other').toBeGreaterThan(100);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pipeline that keeps its last picture has one for each eye', async ({ page }, info) => {
  const errors = await open(page, 'mode=trail');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  const before = await xrFrames(page); // what the page showed before VR fades frame by frame, however slow the computer is
  await expect.poll(() => xrFrames(page), { timeout: 40_000 }).toBeGreaterThan(before + 200);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  await page.evaluate(() => (window.__tab2vr as unknown as { say(text: string, ms: number): void }).say('', 0)); // on a fast computer the tip about the menu still lies over the red
  await page.waitForTimeout(500);
  const kept = await eyes(page, 'red');
  await page.evaluate(() => { window.__fixture!.trail!(0); });
  await page.waitForTimeout(700);
  const plain = await eyes(page, 'red');
  expect(plain.left.count).toBeGreaterThan(100);
  for (const side of ['left', 'right'] as const) expect(Math.abs(kept[side].count - plain[side].count), 'no second box from the other eye').toBeLessThan(plain[side].count * 0.05);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [how, query] of [['', ''], [', shown one frame later', '&pairs'], [', all on one quad', '&sheet'], [", its world in three.js's own buffer", '&inner']] as const) test(`a page that draws its picture step by step${how}: every step for each eye, with a memory of its own`, async ({ page }, info) => {
  const errors = await open(page, 'mode=steps' + query);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], frameSteps: true }; });
  let flat = await eyes(page, 'red');
  // Its picture grows out of the frames before: until it stays the same.
  await expect.poll(async () => { const { left } = flat; flat = await eyes(page, 'red'); return left.count > 100 && flat.left.count === left.count; }, { message: 'the page before VR', timeout: 20_000 }).toBe(true);
  await enterVr(page);
  await page.waitForTimeout(1500);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  expect(Math.abs(red.left.count - red.right.count), 'whole in both eyes').toBeLessThan(red.left.count * 0.2);
  expect(red.left.x - red.right.x, 'a near object is further right for the left eye').toBeGreaterThan(0.01);
  await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
  await expect.poll(async () => (await eyes(page, 'red')).left.x, 'the head moves the camera').toBeLessThan(red.left.x - 0.05);
  await page.evaluate(() => { window.__xrDevice.position.set(0, 1.6, 0); window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'the head turns the camera').toBeGreaterThan(2000);
  const r = await report(page);
  expect((r.passes['main'] ?? 0) + (r.passes['repeated'] ?? 0)).toBeGreaterThanOrEqual(r.frames.count - 2);
  expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);

  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 0, 0, 1); window.__fixture!.loading = true; });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__fixture!.loading = false; });
  await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }, { message: 'back after a pause', timeout: 20_000 }).toBeGreaterThan(100);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'red'); return Math.abs(left.count + right.count - flat.left.count - flat.right.count); }, { message: 'the page looks as before', timeout: 20_000 })
    .toBeLessThan(flat.left.count * 0.05);
  await page.evaluate(() => { void window.__tab2vr.enter(); });
  await expect.poll(async () => (await eyes(page, 'red')).right.count, 'a second entry works too').toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

for (const [when, query] of [['', ''], [', before the player has moved', '&start']] as const) test(`a world that the page draws with a flat camera, over a deep one${when}: a window, with the player in it`, async ({ page }, info) => {
  const errors = await open(page, 'mode=window' + query);
  await page.evaluate(() => { const told: number[][] = (window as unknown as { __told: number[][] }).__told = []; addEventListener('resize', () => { told.push([innerWidth, innerHeight, devicePixelRatio]); }); });
  await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'the page before VR', timeout: 20_000 }).toBeGreaterThan(100);
  await enterVr(page);
  await page.waitForTimeout(1500);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const red = await eyes(page, 'red'), yellow = await eyes(page, 'yellow');
  expect(Math.min(red.left.count, red.right.count, yellow.left.count, yellow.right.count)).toBeGreaterThan(100);
  expect((red.left.x - red.right.x) - (yellow.left.x - yellow.right.x), 'the yellow box is far behind the red one').toBeGreaterThan(0.005);
  await page.evaluate(() => { window.__xrDevice.position.set(0.4, 1.6, 0); });
  await expect.poll(async () => (await eyes(page, 'red')).left.x, 'the head moves before the window').toBeLessThan(red.left.x - 0.03);
  const told = await page.evaluate(() => (window as unknown as { __told: number[][] }).__told);
  expect(told.length).toBeGreaterThan(0);
  expect(told.filter(([w, h]) => w !== 1280 || h !== 720), 'its buttons have not moved, so it is told the size that it has').toEqual([]);
  expect(await page.evaluate(() => devicePixelRatio), 'and has as many pixels to a px afterwards').toBe(told.at(-1)![2]);
  const r = await report(page);
  const seen = await page.evaluate(() => { const f = (window.__tab2vr as unknown as { frameSteps: { seen: number[]; width: number; height: number } }).frameSteps; return [f.seen, [f.width, f.height]]; });
  expect(seen[0], 'as sharp as the world in the window, not as the smaller one behind it').toEqual(seen[1]);
  expect(r.log.join('\n')).toContain('a window');
  expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect(await page.evaluate(() => devicePixelRatio)).toBe(1);
  await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'the page after VR', timeout: 20_000 }).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('from a world behind a window to the next level, made in the middle of VR and with a camera of its own, and on to one more', async ({ page }, info) => {
  const errors = await open(page, 'mode=window&start');
  await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'the page before VR', timeout: 20_000 }).toBeGreaterThan(100);
  await enterVr(page);
  await page.waitForTimeout(1000);
  const next = (color: number, x: number) => page.evaluate(([c, x]) => { (window as unknown as { __next(c: number, x: number): void }).__next(c!, x!); }, [color, x]); // between two frames
  for (const [color, name, x] of [[0xa0a000, 'yellow', 0], [0xa00000, 'red', 40]] as const) {
    await next(color, x);
    await expect.poll(async () => { const e = await eyes(page, name); return Math.min(e.left.count, e.right.count); }, { message: `the ${name} level is there`, timeout: 15_000 }).toBeGreaterThan(100);
    await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
    // The first pictures of it may still be those in the window.
    await expect.poll(async () => { const e = await eyes(page, name); return e.left.x - e.right.x; }, 'each eye sees it from its own place').toBeGreaterThan(0.008);
    const at = await eyes(page, name);
    await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
    await expect.poll(async () => (await eyes(page, name)).left.x, 'the head moves in it').toBeLessThan(at.left.x - 0.03);
    await page.evaluate(() => { window.__xrDevice.position.set(0, 1.6, 0); });
  }
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a menu laid out under its words stops, and the next level loads: the picture stays the full one until the page draws again', async ({ page }) => {
  const errors = await open(page, 'mode=cards&ui=menu');
  await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'the page before VR', timeout: 20_000 }).toBeGreaterThan(100);
  await enterVr(page);
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const v = (window.__tab2vr as unknown as { active: { renderer: { render(): void }; window: { at: number }; drawnAt: number } }).active, { render } = v.renderer;
    v.renderer.render = () => {};
    v.drawnAt = v.window.at + 60; // a last frame that took its time
    setTimeout(() => { v.renderer.render = render; }, 1500);
  });
  await page.waitForTimeout(2500);
  const { log } = await report(page);
  expect(log.filter((l) => /picture: /.test(l) && !/picture: full/.test(l))).toEqual([]);
  expect(Math.min(...await eyes(page, 'red').then((e) => [e.left.count, e.right.count])), 'the menu is back').toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

for (const [menu, query] of [['laid out under its words', 'mode=cards&ui=menu'], ['drawn straight to the screen', 'mode=raf']] as const) for (const how of ['steps', 'pipeline'] as const) {
  test(`VR begins in a menu ${menu}, and the player goes on to a level that the page finishes itself (${how}): it is seen finished`, async ({ page }, info) => {
    const errors = await open(page, query);
    await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'the page before VR', timeout: 20_000 }).toBeGreaterThan(100);
    await enterVr(page);
    await page.waitForTimeout(1000);
    await page.evaluate((h) => { (window as unknown as { __level(h: string): void }).__level(h); }, how); // between two frames
    await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, { message: 'the finished level', timeout: 20_000 }).toBeGreaterThan(100);
    await info.attach('level', { body: await page.screenshot(), contentType: 'image/png' });
    await expect.poll(async () => { const e = await eyes(page, 'yellow'); return e.left.x - e.right.x; }, 'each eye sees it from its own place').toBeGreaterThan(0.008);
    expect((await report(page) as Report & { picture: { mode: string } }).picture.mode).toBe('full');
    const at = await eyes(page, 'yellow');
    await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
    await expect.poll(async () => (await eyes(page, 'yellow')).left.x, 'the head moves in it').toBeLessThan(at.left.x - 0.03);
    expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
    expect(errors).toEqual([]);
  });
}

for (const [how, query] of [['its camera carries', ''], ['stand before its camera', '&still']] as const) test(`pictures of a menu that ${how}, laid out by the px of its words: they stay at them in VR`, async ({ page }, info) => {
  const errors = await open(page, 'mode=cards&ui=menu' + query);
  await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'the page before VR', timeout: 20_000 }).toBeGreaterThan(100);
  /** How high the words are over the red picture. One: as far as the magenta picture is below it. */
  const high = async () => {
    const [words, red, below] = [await eyes(page, 'cyan'), await eyes(page, 'red'), await eyes(page, 'magenta')];
    return (red.left.y - words.left.y) / (below.left.y - red.left.y);
  };
  const onPage = await high();
  await enterVr(page);
  /** How far the red picture is from being right under the cyan words, for the worse eye. */
  const off = async () => {
    const red = await eyes(page, 'red'), words = await eyes(page, 'cyan');
    if (Math.min(red.left.count, red.right.count, words.left.count, words.right.count) < 50) return 1;
    return Math.max(Math.abs(red.left.x - words.left.x), Math.abs(red.right.x - words.right.x));
  };
  await expect.poll(off, { timeout: 20_000 }).toBeLessThan(0.006);
  await expect.poll(async () => Math.abs(await high() - onPage), 'as high as on the page').toBeLessThan(0.03);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const red = await eyes(page, 'red'), yellow = await eyes(page, 'yellow');
  expect((red.left.x - red.right.x) - (yellow.left.x - yellow.right.x), 'the yellow box is far behind the red one').toBeGreaterThan(0.005);
  await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.5, 0.2); window.__xrDevice.quaternion.set(0, 0.05, 0, 0.99875); });
  await page.waitForTimeout(1500);
  await expect.poll(off, 'the head has moved').toBeLessThan(0.006);
  const r = await report(page);
  expect(r.log.join('\n')).toContain('under its own buttons: a window');
  expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'the page after VR', timeout: 20_000 }).toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

for (const [mode, how] of [['steps', { frameSteps: true }], ['pipeline', { eyePipeline: true }]] as const) test(`sunlight that a page finds from its own camera falls on the same place for both eyes: ${mode}`, async ({ page }, info) => {
  const errors = await open(page, `mode=${mode}&sun`);
  await page.evaluate((how) => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], ...how }; }, how);
  await enterVr(page);
  // The patch is right above the red box, at the distance of its front.
  const apart = async () => {
    const box = await eyes(page, 'red'), sun = await eyes(page, 'magenta');
    if (Math.min(box.left.count, box.right.count, sun.left.count, sun.right.count) < 100) return 1;
    return Math.max(Math.abs(box.left.x - sun.left.x), Math.abs(box.right.x - sun.right.x));
  };
  await page.waitForTimeout(1500);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  await expect.poll(apart).toBeLessThan(0.01);
  const sun = await eyes(page, 'magenta');
  expect(sun.left.x - sun.right.x, 'and has depth').toBeGreaterThan(0.01);
  expect(Math.abs(sun.left.count - sun.right.count), 'as large in both').toBeLessThan(sun.left.count * 0.1);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect(errors).toEqual([]);
});

test('what a page blurs is as wide against the things in its world as on the flat screen', async ({ page }, info) => {
  const errors = await open(page, 'mode=pipeline&blurred');
  /** Along a line through the red box: from where it begins to be red to where it is, as a part of its width. */
  const soft = async (part: number) => {
    const shot = await page.screenshot();
    return page.evaluate(async ([data, part]) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }), ctx = c.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      const w = Math.round(image.width * (part as number)), px = ctx.getImageData(0, 0, w, image.height).data;
      const red = (x: number, y: number) => px[(y * w + x) * 4]! - px[(y * w + x) * 4 + 1]!;
      let best = { x: 0, y: 0, v: 0 };
      for (let y = 0; y < image.height; y += 4) for (let x = 0; x < w; x += 4) if (red(x, y) > best.v) best = { x, y, v: red(x, y) };
      let at = best.x, low = 0, high = 0, end = best.x;
      while (at > 0 && red(at, best.y) > best.v * 0.1) { if (red(at, best.y) > best.v * 0.9) high = at; at--; }
      low = at;
      while (end < w - 1 && red(end, best.y) > best.v * 0.5) end++;
      return (high - low) / (end - (high + low) / 2);
    }, [shot.toString('base64'), part] as const);
  };
  const flat = await soft(1);
  await info.attach('flat', { body: await page.screenshot(), contentType: 'image/png' });
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true, headCamera: true }; });
  await enterVr(page);
  await keepSize(page);
  await putCardsAway(page);
  await page.waitForTimeout(1500);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const vr = await soft(0.5);
  info.annotations.push({ type: 'soft', description: `${flat} ${vr}` });
  expect(flat).toBeGreaterThan(0.03);
  expect(vr / flat).toBeGreaterThan(0.6);
  expect(vr / flat).toBeLessThan(1.6);
  expect(errors).toEqual([]);
});

interface Tuned { card(ms: number): void; frame(size: number, shape: number, period: number, now: number): boolean }
interface Vr { detail: Tuned | null; mainDrawn: boolean; frameStats: { end(now: number): void }; plain(): void; report(): { frames: { play: { gpuMs: number | null } | null; menu: { gpuMs: number | null } | null } } }
/** The card seems to need this many ms for a world as sharp as the eye. Counts the frames without a picture. */
const card = (page: Page, full: number, eye: number) => page.evaluate(([full, eye]) => {
  const w = window as unknown as { __world(): number[]; __black: number }, vr = window.__tab2vr as unknown as Vr, all = Object.getPrototypeOf(vr.detail) as Tuned, { card, frame } = all, { end } = vr.frameStats;
  const ms = () => { const [x, y] = w.__world(); return (full! * x! * y!) / eye!; };
  vr.plain(); // what the real card has done so far doesn't count
  let t = performance.now();
  all.card = () => {};
  all.frame = function (size, shape) { const n = ms(); card.call(this, n); return frame.call(this, size, shape, 14, t += 14 * Math.max(1, Math.ceil(n / 14))); };
  w.__black = 0;
  vr.frameStats.end = function (now) { if (!vr.mainDrawn) w.__black++; end.call(this, now); };
}, [full, eye]);
const world = (page: Page) => page.evaluate(() => (window as unknown as { __world(): number[] }).__world());
const EYE = 640 * 720;

for (const [how, query] of [['', ''], [', shown one frame later', '&pairs']] as const) test(`a page that limits the pixels of its world draws it as sharp as the eye when the card is quick${how}`, async ({ page }, info) => {
  const errors = await open(page, 'mode=steps&limit=130000' + query);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], frameSteps: true }; });
  await enterVr(page);
  await expect.poll(async () => (await world(page))[1]).toBe(382);
  await card(page, 2, EYE);
  await expect.poll(async () => (await world(page))[1], { timeout: 40_000 }).toBeGreaterThan(720 * 1.1);
  await page.waitForTimeout(1500);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  expect(red.left.x - red.right.x, 'depth').toBeGreaterThan(0.01);
  expect(await page.evaluate(() => (window as unknown as { __black: number }).__black), 'frames without a picture').toBe(0);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  await page.evaluate(() => { (window.__tab2vr as unknown as { change(s: object): void }).change({ autoSharp: false }); });
  await expect.poll(() => world(page), { message: 'as the page draws by itself', timeout: 20_000 }).toEqual([340, 382, 640, 720]);
  expect(errors).toEqual([]);
});

test('a page that limits the pixels of its world: on a usual card only the world gets sharper', async ({ page }) => {
  await open(page, 'mode=steps&limit=130000');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], frameSteps: true }; });
  await enterVr(page);
  await card(page, 16, EYE);
  await expect.poll(async () => (await world(page))[1], { timeout: 40_000 }).toBeGreaterThan(500);
  const [, high, , rest] = await world(page);
  expect(high).toBeLessThan(680);
  expect(Math.abs(rest! - 720)).toBeLessThan(5);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
});

test('the time that the graphics card needs is known with WebGPU too', async ({ page }) => {
  await open(page, 'mode=pipeline');
  await enterVr(page);
  await expect.poll(() => page.evaluate(() => { const { play, menu } = (window.__tab2vr as unknown as Vr).report().frames; return play?.gpuMs ?? menu?.gpuMs ?? 0; }), { timeout: 30_000 }).toBeGreaterThan(0);
});

test('a page with its own pipeline is drawn sharper by a quick card and less sharp by a slow one', async ({ page }) => {
  const errors = await open(page, 'mode=closed');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  const feed = (ms: number) => page.evaluate((ms) => {
    const vr = window.__tab2vr as unknown as Vr, own = vr.detail!, { card, frame } = Object.getPrototypeOf(own) as Tuned, w = window as unknown as { __t?: number };
    own.card = () => {};
    own.frame = (size, shape) => { card.call(own, ms * size ** 2); return frame.call(own, size, shape, 14, w.__t = (w.__t ?? performance.now()) + 14 * Math.max(1, Math.ceil(ms / 14))); };
  }, ms);
  const told = () => page.evaluate(() => (window.__tab2vr as unknown as { detail: { told: { scale: number } } }).detail.told.scale);
  await feed(2);
  await expect.poll(told, { timeout: 30_000 }).toBeCloseTo(1.2, 2);
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  await feed(60);
  await expect.poll(told, { timeout: 40_000 }).toBeLessThan(0.7);
  expect(errors).toEqual([]);
});

for (const [mode, picture] of [['raf', 'simple'], ['pipeline', 'full'], ['steps', 'full']] as const) test(`${mode}, without a profile: ${picture} picture`, async ({ page }) => {
  const errors = await open(page, 'mode=' + mode);
  await enterVr(page);
  await keepSize(page); // in a small picture the glow is wider, and tints the red
  await page.waitForTimeout(800);
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);
  expect(await report(page)).toMatchObject({ profile: null, picture: { mode: picture } });
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'red'); return e.left.count + e.right.count; }, 'the head turns the view').toBe(0);
  expect(errors).toEqual([]);
});

for (const mode of ['pipeline', 'steps']) test(`${mode}: a last step that takes its picture pixel by pixel fills the eye, however large the picture is`, async ({ page }) => {
  const errors = await open(page, `mode=${mode}&pixels`);
  await enterVr(page);
  const at = async (scale: number) => {
    await page.evaluate((scale) => {
      const { detail } = window.__tab2vr as unknown as { detail: { frame(): boolean; told: { scale: number; free: boolean } } };
      detail.frame = () => false;
      detail.told = { scale, free: false };
    }, scale);
    const before = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(before + 3);
    return eyes(page, 'red');
  };
  const own = await at(1);
  expect(Math.min(own.left.count, own.right.count)).toBeGreaterThan(100);
  for (const scale of [0.6, 1.2]) {
    const red = await at(scale);
    for (const e of ['left', 'right'] as const) {
      expect(Math.abs(red[e].x - own[e].x), `${e} at ${scale}: x`).toBeLessThan(0.02);
      expect(Math.abs(red[e].y - own[e].y), `${e} at ${scale}: y`).toBeLessThan(0.02);
      expect(red[e].count / own[e].count, `${e} at ${scale}: as large`).toBeGreaterThan(0.6);
    }
  }
  expect(errors).toEqual([]);
});

test('steps: a page that works out its size again in the middle of a frame, from its window, fills the eye all the same', async ({ page }) => {
  const errors = await open(page, 'mode=steps&pixels&tunes');
  await enterVr(page);
  const made = () => page.evaluate(() => (window as unknown as { __world(): number[] }).__world());
  // This page mixes each picture with the ones before, and those are gone with every new size: for three frames it is still dark.
  const shown = async () => {
    let red = await eyes(page, 'red');
    await expect.poll(async () => {
      if (Math.min(red.left.count, red.right.count) <= 100) red = await eyes(page, 'red');
      return Math.min(red.left.count, red.right.count);
    }, { timeout: 20_000 }).toBeGreaterThan(100);
    return red;
  };
  const own = await shown(), [width, height] = await made();
  const same = (red: typeof own, when: string) => {
    for (const e of ['left', 'right'] as const) {
      expect(Math.abs(red[e].x - own[e].x), `${e} ${when}: x`).toBeLessThan(0.02);
      expect(Math.abs(red[e].y - own[e].y), `${e} ${when}: y`).toBeLessThan(0.02);
      expect(red[e].count / own[e].count, `${e} ${when}: as large`).toBeGreaterThan(0.6);
    }
  };
  for (const sharp of [0.6, 0.8]) {
    await page.waitForTimeout(1100); // it is told again once a second at most
    await page.evaluate((n) => { (window as unknown as { __tune: number }).__tune = n; }, sharp);
    // The page takes its size from the eye again. How large that is depends on the card: the headset may be told more to make up for it.
    await expect.poll(() => page.evaluate(() => (window as unknown as { __tune: number }).__tune)).toBe(0);
    await expect.poll(async () => { const [w, h] = await made(); return Math.abs((w! / h!) * (height! / width!) - 1); }, { timeout: 20_000 }).toBeLessThan(0.02);
    same(await shown(), `at ${sharp}`);
  }
  // Right after one of those, it keeps the size of its window for a while: that picture is whole too.
  await page.evaluate(() => { const w = window as unknown as { __tune: number }, again = () => { w.__tune = 0.7; requestAnimationFrame(again); }; again(); });
  const before = await xrFrames(page);
  await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(before + 5);
  same(await shown(), 'in every frame');
  expect(errors).toEqual([]);
});

for (const mode of ['pipeline', 'steps']) for (const three of ['r187', 'now']) test(`${mode}, three.js ${three}: what a mirror shows is in its place with the lenses of a headset`, async ({ page }, info) => {
  const errors = await open(page, `mode=${mode}&pixels&mirror=${three}`);
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(1500);
  const even = await eyes(page, 'yellow'); // it stands behind the player: only its reflection is seen
  await info.attach('even', { body: await page.screenshot(), contentType: 'image/png' });
  await headsetLenses(page);
  await page.waitForTimeout(1500);
  const uneven = await eyes(page, 'yellow');
  await info.attach('uneven', { body: await page.screenshot(), contentType: 'image/png' });
  info.annotations.push({ type: 'numbers', description: JSON.stringify({ even, uneven }) });
  for (const [e, lean] of [['left', 0.1212], ['right', -0.1212]] as const) {
    expect(even[e].count, e).toBeGreaterThan(300);
    expect(Math.abs(uneven[e].x - even[e].x - lean), `${e}: as far to the side as everything else`).toBeLessThan(0.02);
  }
  expect(errors).toEqual([]);
});

test('a page that works out by hand where each point looks to, and only knows lenses that look straight ahead: what it draws so is in its place for each eye', async ({ page }, info) => {
  const errors = await open(page, 'mode=steps&ray');
  await headsetLenses(page);
  await enterVr(page);
  await keepSize(page);
  // The ball is right above the red box.
  const places = async () => {
    const box = await eyes(page, 'red'), ball = await eyes(page, 'magenta');
    return Math.min(box.left.count, box.right.count, ball.left.count, ball.right.count) < 100 ? null : { box, ball };
  };
  await expect.poll(async () => { const p = await places(); return p ? Math.max(Math.abs(p.box.left.x - p.ball.left.x), Math.abs(p.box.right.x - p.ball.right.x)) : 1; }, { timeout: 20_000 }).toBeLessThan(0.01);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const { box } = (await places())!;
  expect(box.left.x - box.right.x, 'the lenses of the headset still look to the sides').toBeGreaterThan(0.1);
  expect(errors).toEqual([]);
});

test('steps: a page that takes another size between two frames, as for its menu, fills the eye, also right after another such change', async ({ page }) => {
  await sameSharpness(page); // the measured sharpness would take its own size of the picture in between
  const errors = await open(page, 'mode=steps&pixels&tunes');
  await enterVr(page);
  await keepSize(page);
  const made = () => page.evaluate(() => (window as unknown as { __world(): number[] }).__world());
  await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }, { message: 'the picture is there', timeout: 20_000 }).toBeGreaterThan(1000);
  const own = await eyes(page, 'red'), [width, height] = await made();
  await page.waitForTimeout(1100); // it is told again once a second at most
  const retune = (n: number) => page.evaluate((n) => (window as unknown as { __retune(n: number): void }).__retune(n), n);
  await retune(0.8);
  await expect.poll(async () => Math.abs((await made())[0]! / (width! * 0.8) - 1) < 0.02, { timeout: 20_000 }).toBe(true);
  await retune(0.6);
  await expect.poll(async () => { const [w, h] = await made(); return Math.abs(w! / (width! * 0.6) - 1) < 0.02 && Math.abs(h! / (height! * 0.6) - 1) < 0.02; }, { timeout: 20_000 }).toBe(true);
  await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }, { message: 'the picture is back', timeout: 20_000 }).toBeGreaterThan(1000);
  const red = await eyes(page, 'red');
  for (const e of ['left', 'right'] as const) {
    expect(Math.abs(red[e].x - own[e].x), `${e}: x`).toBeLessThan(0.02);
    expect(Math.abs(red[e].y - own[e].y), `${e}: y`).toBeLessThan(0.02);
    expect(red[e].count / own[e].count, `${e}: as large`).toBeGreaterThan(0.6);
  }
  expect(errors).toEqual([]);
});

for (const mode of ['pipeline', 'steps']) test(`${mode}: lights that three.js sorts by parts of the picture reach as far as others, with the lenses of a headset`, async ({ page: plain, context }) => {
  const seen: Array<Awaited<ReturnType<typeof eyes>>> = [];
  for (const lights of ['plain', 'clustered']) {
    const page = lights === 'plain' ? plain : await context.newPage();
    const errors = await open(page, `mode=${mode}&lights=${lights}`);
    await headsetLenses(page);
    await enterVr(page);
    await keepSize(page);
    const before = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(before + 3);
    await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }, { timeout: 20_000 }).toBeGreaterThan(1000);
    seen.push(await eyes(page, 'red'));
    expect(errors).toEqual([]);
    await page.close();
  }
  const [plainly, sorted] = seen as [typeof seen[0], typeof seen[0]];
  for (const e of ['left', 'right'] as const) {
    expect(sorted[e].count / plainly[e].count, `${e}: as much light`).toBeGreaterThan(0.95);
    expect(sorted[e].count / plainly[e].count, `${e}: as much light`).toBeLessThan(1.05);
  }
});

test('a page that copies one camera to another in every frame: both eyes have the lens of the headset', async ({ page }) => {
  const errors = await open(page, 'mode=pipeline&camera=copied');
  await enterVr(page);
  await keepSize(page);
  await page.waitForTimeout(800);
  const { left, right } = await eyes(page, 'red');
  expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
  expect(Math.abs(left.count - right.count), 'as large in both').toBeLessThan(left.count * 0.15);
  expect(await report(page)).toMatchObject({ picture: { mode: 'full' } });
  expect(errors).toEqual([]);
});

test('a page that tells by itself what is in the picture, from its planes: goes on in VR, and both eyes have it', async ({ page }) => {
  const errors = await open(page, 'mode=raf&planes');
  await enterVr(page);
  const before = await frames(page);
  await expect.poll(() => frames(page), 'page logic runs in VR').toBeGreaterThan(before + 5);
  const red = await eyes(page, 'red');
  expect(red.left.count).toBeGreaterThan(100);
  expect(red.right.count).toBeGreaterThan(100);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('fire that leaves the picture transparent is not black', async ({ page }, info) => {
  const errors = await open(page, 'mode=raf&fire');
  await enterVr(page);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => (await eyes(page, 'yellow')).left.count, 'the rest looks as usual').toBeGreaterThan(2000);
  expect(errors).toEqual([]);
});

for (const warm of ['target', 'screen']) test(`VR begins while a page gets its shaders ready (${warm}): its pipeline is found when it comes, both eyes have depth`, async ({ page }) => {
  const errors = await open(page, 'mode=pipeline&warm=' + warm);
  await enterVr(page);
  await page.waitForTimeout(500);
  const why = async () => ((await report(page)) as unknown as { picture: { why: string } }).picture.why;
  expect(await why()).not.toBe('the page has a pipeline');
  await page.evaluate(() => { window.__fixture!.warming = false; });
  await expect.poll(why).toBe('the page has a pipeline');
  await keepSize(page);
  await page.waitForTimeout(800);
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  expect(red.left.x - red.right.x, 'stereo').toBeGreaterThan(0.01);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'red'); return e.left.count + e.right.count; }, 'the head turns the view').toBe(0);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [mode, how] of [['steps', { frameSteps: true }], ['closed', { eyePipeline: true }]] as const) test(`a page that still loads as the player enters VR: its own words about that are seen, and then its world (${mode})`, async ({ page }) => {
  const errors = await open(page, 'mode=' + mode);
  await page.evaluate((how) => {
    (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], ...how };
    window.__fixture!.loading = true;
    document.body.insertAdjacentHTML('beforeend', '<div id="status" style="position:fixed;left:390px;top:260px;width:500px;height:200px;background:#0ff;color:#000">compiling shaders 40%</div>');
  }, how);
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'cyan'); return Math.min(e.left.count, e.right.count); }, 'what the page says').toBeGreaterThan(1000);
  expect((await eyes(page, 'red')).right.count, 'no world yet').toBe(0);
  await page.evaluate(() => { window.__fixture!.loading = false; document.getElementById('status')!.remove(); });
  await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }, 'the world').toBeGreaterThan(100);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a page that draws what a wet street shows, and stands still for a moment: the world stays the world, both eyes have depth', async ({ page }) => {
  const errors = await open(page, 'mode=pipeline&wet');
  const rest = async () => { await page.evaluate(async () => { window.__fixture!.loading = true; await new Promise((r) => setTimeout(r, 900)); window.__fixture!.loading = false; }); };
  await rest();
  const n = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(n + 5);
  await enterVr(page);
  await keepSize(page); // in a smaller picture its glow is wider, and tints the red
  const apart = async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count) > 100 ? e.left.x - e.right.x : 0; };
  await expect.poll(apart, 'both eyes have a view of their own').toBeGreaterThan(0.01);
  expect((await page.evaluate(() => window.__tab2vr.report()) as { picture?: object }).picture).toMatchObject({ mode: 'full', why: 'the page has a pipeline' });
  await rest();
  const x = await xrFrames(page);
  await expect.poll(() => xrFrames(page)).toBeGreaterThan(x + 10);
  await expect.poll(apart, 'after a pause in VR').toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
});

for (const mode of ['pipeline', 'closed']) test(`a page that draws the world above the player for its puddles, larger than its window: the eyes are the player's (${mode})`, async ({ page }) => {
  const errors = await open(page, `mode=${mode}&puddles`);
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count) > 100 ? e.left.x - e.right.x : 0; }, { message: 'both eyes have a view of their own', timeout: 60_000 }).toBeGreaterThan(0.01);
  const lens = () => page.evaluate(() => (window.__tab2vr as unknown as { active: { camera: { fov: number } } }).active.camera.fov);
  for (let i = 0; i < 10; i++) { expect(await lens()).not.toBe(142); await page.waitForTimeout(200); }
  expect(errors).toEqual([]);
});

for (const mode of ['pipeline', 'steps']) test(`a headset whose format is not the one three.js gives its own pictures (${mode}): what is one kind of target to three.js is of one format, also when the sharpness changes`, async ({ page }) => {
  await page.addInitScript(() => { GPU.prototype.getPreferredCanvasFormat = () => 'bgra8unorm'; });
  const errors = await open(page, `mode=${mode}&pixels`);
  if (mode === 'steps') await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], frameSteps: true }; });
  await expect.poll(async () => (await eyes(page, 'red')).left.count, 'the page without VR').toBeGreaterThan(100);
  await page.evaluate(() => {
    type Drawn = { object: { isQuadMesh?: boolean }; context: { textures: object[] | null } };
    type Backend = { draw(o: Drawn, ...rest: unknown[]): void; get(of: object): { texture?: GPUTexture } };
    const { backend } = (window.__tab2vr as unknown as { views: Array<{ renderer: { backend: Backend } }> }).views[0]!.renderer, { draw } = backend, kinds = new Map<object, Set<string>>();
    backend.draw = function (o, ...rest) {
      if (o.object.isQuadMesh && o.context.textures) (kinds.get(o.context) ?? kinds.set(o.context, new Set()).get(o.context)!).add(o.context.textures.map((t) => this.get(t).texture?.format).join());
      draw.call(this, o, ...rest);
    };
    (window as unknown as { formats(): string[] }).formats = () => [...kinds.values()].map((k) => [...k].join(' and '));
  });
  await enterVr(page);
  for (const scale of [1, 0.8, 0.5]) {
    await page.evaluate((k) => {
      const { detail } = window.__tab2vr as unknown as { detail: { frame(): boolean; told: { scale: number; free: boolean } } };
      detail.frame = () => false; detail.told = { scale: k, free: false };
    }, scale);
    await page.waitForTimeout(700);
  }
  const formats = await page.evaluate(() => (window as unknown as { formats(): string[] }).formats());
  expect(formats).toContain('bgra8unorm');
  expect(formats.filter((f) => f.includes(' and '))).toEqual([]);
  expect(errors).toEqual([]);
});

for (const [mode, aside] of [['pipeline', 'aside'], ['pipeline', 'aside=always'], ['steps', 'aside'], ['steps', 'aside=always']] as const) test(`a page that has its shaders built aside (${mode}, ${aside}), and leaves out what waits for its own: its picture is there at once in VR, not when the last of a long row is done`, async ({ page }, info) => {
  const errors = await open(page, `mode=${mode}&${aside}`);
  if (mode === 'steps') await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], frameSteps: true }; });
  await expect.poll(async () => (await eyes(page, 'red')).left.count, 'the page without VR').toBeGreaterThan(100);
  await page.evaluate(() => {
    const { prototype: p } = GPUDevice, build = p.createRenderPipelineAsync;
    p.createRenderPipelineAsync = async function (d) { const made = await build.call(this, d); await new Promise((r) => setTimeout(r, 20_000)); return made; };
  });
  await enterVr(page);
  // The glow of the page lies over the red, more of it in a smaller picture: any red will do here, it need not be a pure one.
  const seen = async () => {
    await putCardsAway(page);
    const png = (await page.screenshot()).toString('base64');
    return page.evaluate(async (data) => {
      const img = new Image(), c = document.createElement('canvas'), count = [0, 0];
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const { data: px } = ctx.getImageData(0, 0, c.width, c.height);
      for (let i = 80 * c.width * 4; i < px.length; i += 4) if (px[i]! > 110 && px[i]! > 1.4 * Math.max(px[i + 1]!, px[i + 2]!)) count[(i / 4) % c.width < c.width / 2 ? 0 : 1]!++;
      return Math.min(...count);
    }, png);
  };
  const counts: string[] = [];
  for (const scale of [1, 0.8, 0.65, 0.5]) {
    await page.evaluate((k) => {
      const { detail } = window.__tab2vr as unknown as { detail: { frame(): boolean; told: { scale: number; free: boolean } } };
      detail.frame = () => false; detail.told = { scale: k, free: false };
    }, scale);
    await page.waitForTimeout(300);
    await expect.poll(seen, { message: `the whole picture, ${scale} of its size`, timeout: 8000 }).toBeGreaterThan(100);
    counts.push(`${scale}: ${await seen()}`);
  }
  info.annotations.push({ type: 'red', description: counts.join(', ') });
  expect(errors).toEqual([]);
});

test('a page that loads in VR: darkness instead of its half-ready scene, and its preparations go through', async ({ page }, info) => {
  const errors = await open(page, 'mode=closed');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await expect.poll(async () => (await eyes(page, 'red')).right.count).toBeGreaterThan(100);
  await page.evaluate(() => { window.__fixture!.loading = true; });
  await page.waitForTimeout(1500);
  expect((await eyes(page, 'red')).right.count, 'a page that only rests is still seen').toBeGreaterThan(100);
  await page.evaluate(() => { const { active } = window.__tab2vr as unknown as { active: { selector: { main: { children: Array<{ clone(): unknown }>; add(o: unknown): void } } } }, { main } = active.selector; main.add(main.children.find((c) => 'geometry' in c)!.clone()); });
  await expect.poll(async () => (await eyes(page, 'red')).right.count, 'the old scene is gone').toBe(0);
  await info.attach('loading', { body: await page.screenshot(), contentType: 'image/png' });
  const worlds = () => page.evaluate(() => window.__fixture!.worlds!);
  const before = await worlds(), shown = await xrFrames(page);
  await expect.poll(() => xrFrames(page), 'the headset still gets frames').toBeGreaterThan(shown + 5);
  expect(await worlds(), 'nobody draws the scene meanwhile').toBe(before);
  await page.evaluate(() => { window.__fixture!.prepare!(); });
  expect(await worlds(), 'the page itself can, between frames').toBeGreaterThan(before);
  await page.evaluate(() => { window.__fixture!.loading = false; });
  await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }, 'and then the picture is back').toBeGreaterThan(100);
  expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a portrait drawn beside the world does not take its place: what is new in the world while it loads stays dark', async ({ page }) => {
  const errors = await open(page, 'mode=closed&portrait');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await expect.poll(async () => (await eyes(page, 'red')).right.count).toBeGreaterThan(100);
  await page.evaluate(() => { window.__fixture!.portrait = true; });
  await page.waitForTimeout(1500);
  const main = () => page.evaluate(() => { type Node = { children: Node[]; constructor: new () => Node; add(o: Node): void }; return (window.__tab2vr as unknown as { active: { selector: { main: Node } } }).active.selector.main.children.length; });
  expect(await main(), 'the world, and not the portrait').toBeGreaterThan(1);
  await page.evaluate(() => { window.__fixture!.loading = true; });
  await page.waitForTimeout(1000);
  expect((await eyes(page, 'red')).right.count, 'at rest it stays in view').toBeGreaterThan(100);
  await page.evaluate(() => { type Node = { children: Node[]; constructor: new () => Node; add(o: Node): void }; const w = (window.__tab2vr as unknown as { active: { selector: { main: Node } } }).active.selector.main; w.add(new w.children[0]!.constructor()); });
  await expect.poll(async () => (await eyes(page, 'red')).right.count, 'the next level is not ready').toBe(0);
  expect(errors).toEqual([]);
});

for (const mode of ['raf', 'closed', 'steps', 'window']) {
  test(`a page that draws small pictures on its canvas and copies them into flat ones has them in VR too (${mode})`, async ({ page }) => {
    const errors = await open(page, `mode=${mode}&icon`);
    if (mode === 'closed') await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
    const pixels = () => page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('#icon')!, x = c.getContext('2d')!;
      const kind = (px: number, py: number) => { const [r, g, b, a] = x.getImageData(px, py, 1, 1).data; return !a ? 'empty' : r! < 60 && g! > 180 ? (b! > 180 ? 'cyan' : b! < 60 ? 'green' : 'else') : 'else'; };
      return [kind(3, 3), kind(28, 28), kind(40, 4), kind(4, 28), kind(51, 3), kind(78, 28)].join(' '); // the square is 32 x 32, and then 16 x 16
    });
    await expect.poll(pixels, 'on the flat page').toBe('cyan cyan green cyan cyan green');
    await enterVr(page);
    await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('#icon')!; c.getContext('2d')!.clearRect(0, 0, 96, 32); });
    await expect.poll(pixels, 'in VR').toBe('cyan cyan green cyan cyan green');
    const whole = () => page.evaluate(() => document.querySelector<HTMLCanvasElement>('#whole')!.getContext('2d')!.getImageData(5, 5, 1, 1).data[3]);
    expect(await whole(), 'the whole picture would hide the world').toBe(0);
    if (mode !== 'window') await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }, 'the world is still there').toBeGreaterThan(100);
    expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
    await page.evaluate(() => { window.__tab2vr.exit(); });
    await page.waitForTimeout(800);
    await expect.poll(pixels, 'and after VR').toBe('cyan cyan green cyan cyan green');
    expect(errors).toEqual([]);
  });
}

for (const mode of ['raf', 'steps', 'window&start']) {
  test(`a page that covers its canvas and shows its world on a flat one has the world in VR (${mode})`, async ({ page }, info) => {
    const errors = await open(page, `mode=${mode}&studio&ui=menu`);
    const least = async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); };
    await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'on the flat page', timeout: 20_000 }).toBeGreaterThan(100);
    await enterVr(page);
    await page.waitForTimeout(1500);
    await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
    await expect.poll(least, 'in VR').toBeGreaterThan(100);
    if (mode === 'window&start') { // a click on a thing of the world has to be one on the page where that thing is
      const words = await page.evaluate(() => { const b = document.querySelector('.selected')!.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
      const slope = async () => { const red = (await eyes(page, 'red')).left, cyan = (await eyes(page, 'cyan')).left; return ((red.y - cyan.y) * 720) / ((cyan.x - red.x) * 640); };
      await expect.poll(async () => Math.abs(await slope() - (360 - words.y) / (words.x - 440)), 'the red box is as far from the words as on the page').toBeLessThan(0.05);
      const told = await page.evaluate(async () => { // by a card whose speed is not measured, so that nothing but the page itself is a reason
        const { frameSteps } = window.__tab2vr as unknown as { frameSteps: { detail: { frame(): void } | null } };
        if (frameSteps.detail) frameSteps.detail.frame = () => {};
        await new Promise((r) => setTimeout(r, 1500));
        let n = 0;
        addEventListener('resize', () => { n++; });
        await new Promise((r) => setTimeout(r, 4500));
        return n;
      });
      expect(told, 'it sets its size in every frame, and is not told again and again').toBeLessThan(2);
    }
    expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
    await page.evaluate(() => { window.__tab2vr.exit(); });
    await page.waitForTimeout(800);
    await expect.poll(async () => (await eyes(page, 'red')).left.count, { message: 'and after VR', timeout: 20_000 }).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
}

for (const resize of ['setPixelRatio', 'canvas size']) {
  test(`a page that resizes its canvas in VR and then prepares its next scene (${resize})`, async ({ page }) => {
    const errors = await open(page, 'mode=closed');
    await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
    const canvas = () => page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.width, c.height, c.clientWidth, c.clientHeight]; });
    const flat = await canvas(), before = await eyes(page, 'red');
    await enterVr(page);
    await page.evaluate(async (how) => {
      const { renderer } = (window.__tab2vr as unknown as { views: Array<{ renderer: { setPixelRatio(n: number): void; getCanvasTarget(): { setSize(w: number, h: number, style: boolean): void } } }> }).views[0]!;
      if (how === 'setPixelRatio') renderer.setPixelRatio(1.5); // three.js ignores its own setSize in VR, but not these two
      else renderer.getCanvasTarget().setSize(1100, 650, false);
      for (let i = 0; i < 3; i++) { window.__fixture!.prepare!(); await new Promise((r) => setTimeout(r, 200)); }
    }, resize);
    await expect.poll(async () => { const e = await eyes(page, 'red'); return Math.min(e.left.count, e.right.count); }).toBeGreaterThan(100);
    expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);

    await page.evaluate(() => window.__tab2vr.exit());
    await expect.poll(() => page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
    await page.waitForTimeout(500);
    expect(await canvas(), 'the size it had before').toEqual(flat);
    const back = await eyes(page, 'red');
    expect(Math.abs(back.left.count + back.right.count - before.left.count - before.right.count), 'the page looks as before').toBeLessThan(before.left.count * 0.05);
    expect((await report(page)).log.filter((l) => /error/i.test(l))).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('a game that opens another page stays in VR with WebGPU too, also when that one opens the next', async ({ page }) => {
  const errors = await open(page, 'mode=steps');
  await enterVr(page);
  const own = await eyes(page, 'red'), inside = () => page.frames().find((f) => f.parentFrame() === page.mainFrame());
  const shown = () => inside()?.evaluate(() => (window.__tab2vr?.presenting ? window.__tab2vr.frameStats.frames : 0)).catch(() => 0) ?? 0;
  for (const race of [1, 2]) {
    await (inside() ?? page.mainFrame()).evaluate((n) => { location.href = `/?three=webgpu&mode=steps&race=${n}`; }, race).catch(() => {});
    await expect.poll(() => inside()?.url() ?? '').toContain(`race=${race}`);
    await expect.poll(shown, { timeout: 40_000 }).toBeGreaterThan(5);
  }
  await page.evaluate(() => document.querySelector('iframe')!.style.setProperty('visibility', 'hidden', 'important')); // the emulator shows the eyes on the page around
  await expect.poll(async () => { const r = await eyes(page, 'red'); return Math.min(r.left.count / own.left.count, r.right.count / own.right.count); }, { timeout: 20_000 }).toBeGreaterThan(0.6);
  expect(errors).toEqual([]);
});

test('the graphics device is lost in VR: out of VR, and it says to reload', async ({ page }) => {
  await open(page, 'mode=pipeline');
  await enterVr(page);
  await page.evaluate(() => { (window.__tab2vr as unknown as { views: Array<{ device: GPUDevice }> }).views[0]!.device.destroy(); });
  await expect(enter(page)).toBeVisible();
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('reload the page');
  expect(await page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
});

test('the graphics device breaks down: the panel tells about the memory, also before VR', async ({ page }) => {
  await page.addInitScript(() => {
    const own = Object.getOwnPropertyDescriptor(GPUDevice.prototype, 'lost')!;
    const broken = new Promise((r) => { (window as unknown as { __break: () => void }).__break = () => r({ reason: 'unknown', message: 'Instance dropped' }); });
    Object.defineProperty(GPUDevice.prototype, 'lost', { ...own, get(this: GPUDevice) { return Promise.race([own.get!.call(this), broken]); } });
  });
  await open(page, 'mode=pipeline');
  await page.evaluate(() => (window as unknown as { __break: () => void }).__break());
  await expect.poll(() => status(page)).toContain('paging file');
  await enter(page).click();
  expect(await page.evaluate(() => window.__tab2vr.presenting)).toBe(false);
  expect(await status(page)).toContain('paging file');
});

test('in and out ten times', async ({ page }) => {
  test.setTimeout(180_000);
  const errors = await open(page, 'mode=closed');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  const canvas = () => page.evaluate(() => { const c = document.querySelector('canvas')!; return [c.width, c.height]; });
  const flat = await canvas();
  for (let i = 1; i <= 10; i++) {
    await enter(page).click();
    await expect.poll(() => xrFrames(page)).toBeGreaterThan(3);
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(enter(page)).toBeVisible();
  }
  expect(await canvas()).toEqual(flat);
  expect((await report(page)).log.filter((l) => /error|leaving VR/i.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test("resolution: the page's own buffers change at once, the headset's buffer never", async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('tab2vr.settings', JSON.stringify({ framebufferScale: 0.5 })));
  await page.addInitScript(() => {
    const sizes = ((window as unknown as { __sizes: Set<string> }).__sizes = new Set());
    const { createTexture } = GPUDevice.prototype;
    GPUDevice.prototype.createTexture = function (d) { const t = createTexture.call(this, d); sizes.add(t.width + 'x' + t.height); return t; };
  });
  const sizes = () => page.evaluate(() => [...(window as unknown as { __sizes: Set<string> }).__sizes]);
  const errors = await open(page, 'mode=closed');
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], eyePipeline: true }; });
  await enterVr(page);
  await keepSize(page);
  await expect.poll(sizes).toContain('320x360');
  const red = await eyes(page, 'red');
  expect(Math.min(red.left.count, red.right.count)).toBeGreaterThan(100);
  expect(Math.abs(red.left.count - red.right.count), 'whole in both eyes').toBeLessThan(red.left.count * 0.2);
  expect(red.left.x - red.right.x, 'depth').toBeGreaterThan(0.01);
  expect(red.left.x - red.right.x, 'and no more than that').toBeLessThan(0.2);
  await info.attach('vr', { body: await page.screenshot(), contentType: 'image/png' });
  await page.evaluate(() => window.__tab2vr.change({ framebufferScale: 0.75 }));
  await expect.poll(sizes).toContain('480x540');
  expect(await page.evaluate(() => (window as unknown as Gpu).__xrGpu.layers)).toEqual([{ width: 640, height: 720 }]);
  expect(errors).toEqual([]);
});

test('resolution, menu and settings from the controllers', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('tab2vr.settings', JSON.stringify({ framebufferScale: 0.5 })));
  const errors = await open(page, 'mode=pipeline&ui=form');
  await enterVr(page);
  expect(await page.evaluate(() => (window as unknown as Gpu).__xrGpu.layers)).toEqual([{ width: 640, height: 720 }]);
  expect((await report(page)).xr.width).toBe(640);

  await page.waitForTimeout(1000);
  await aimAt(page, page.locator('#start'));
  await info.attach('menu', { body: await page.screenshot(), contentType: 'image/png' });
  await pull(page);
  await expect.poll(() => page.evaluate(() => window.__fixture!.events)).toContain('click start');

  await button(page, 'thumbstick', 1);
  await expect(page.locator('input[data-key=shadows]')).toBeVisible();
  await button(page, 'thumbstick', 0);
  await expect(page.locator('input[data-key=filmColors]'), 'WebGL only').toBeHidden();
  await expect(page.locator('input[data-key=steadyAim]'), 'only where the hand is the mouse').toBeHidden();
  await page.waitForTimeout(1000);
  await aimAt(page, page.locator('input[data-key=shadows]'));
  await info.attach('settings', { body: await page.screenshot(), contentType: 'image/png' });
  await pull(page);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.settings.shadows)).toBe(false);
  await page.waitForTimeout(500);
  await info.attach('no shadows', { body: await page.screenshot(), contentType: 'image/png' });
  expect(errors).toEqual([]);
});

const status = (page: Page) => page.locator('.bar span').innerText();

test('no flag: says what to do, the page keeps running', async ({ page }) => {
  const errors = await open(page, 'mode=raf', false);
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('chrome://flags/#webxr-webgpu-binding');
  expect(await report(page)).toMatchObject({ api: 'WebGPU', xrGpuBinding: false, webGpuSession: false });
  const n = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(n + 5);
  expect(errors).toEqual([]);
});

test('a three.js too old to be taught: says which one is needed', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __THREE__: string }).__THREE__ = '184'; });
  await open(page, 'mode=raf');
  await page.evaluate(() => { (window.__tab2vr as unknown as { views: Array<{ renderer: { xr: { updateCamera: unknown } } }> }).views[0]!.renderer.xr.updateCamera = undefined; }); // so old that it can't be taught
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('needs r185');
});

test('no headset: the page still gets its WebGPU, and an explanation', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __noXrAdapter: boolean }).__noXrAdapter = true; });
  const errors = await open(page, 'mode=raf');
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('connect it and reload');
  const n = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(n + 5);
  expect(errors).toEqual([]);
});

test('the headset refuses WebGPU: an explanation, the page keeps running', async ({ page }) => {
  await open(page, 'mode=pipeline');
  await page.evaluate(() => { navigator.xr!.requestSession = () => Promise.reject(new DOMException('no', 'NotSupportedError')); });
  await enter(page).click();
  await expect.poll(() => status(page)).toContain('the headset did not let the page in');
  expect(await status(page), 'the flag is on: nothing to do there').not.toContain('chrome://flags');
  const n = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(n + 5);
});

test('the first menu in VR needs no new shader', async ({ page }) => {
  await noteShaders(page);
  await open(page, '');
  await enterVr(page);
  await expectReadyMenu(page);
});

for (const three of ['webgpu', 'webgpu-r185']) test(`a shader that asks where the camera is gets the place of each eye (${three})`, async ({ page }, info) => {
  const errors = await open(page, 'placed', true, three); // r185 breaks by itself there
  for (const time of ['first', 'second']) {
    await enterVr(page);
    const from = (await xrFrames(page)) + 5;
    await expect.poll(() => xrFrames(page)).toBeGreaterThan(from);
    await info.attach(time, { body: await page.screenshot(), contentType: 'image/png' });
    const [left, right] = await colorsAt(page, [{ x: 0.25, y: 0.3 }, { x: 0.75, y: 0.3 }]);
    expect(left![2]! - left![0]!, `the left eye, ${time} time`).toBeGreaterThan(100);
    expect(right![0]! - right![2]!, `the right eye, ${time} time`).toBeGreaterThan(100);
    expect(right![1]!, `the right eye, ${time} time`).toBeGreaterThan(100);
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(enter(page)).toBeVisible();
  }
  expect(errors).toEqual([]);
});

for (const three of ['webgpu', 'webgpu-r185']) for (const by of ['group', 'page']) test(`a still thing that is recorded once and played again is there for both eyes (${three}, by ${by === 'group' ? 'three.js' : 'the page itself'})`, async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('tab2vr.settings', JSON.stringify({ fullPicture: false })); });
  const errors = await open(page, `mode=animloop&recorded=${by}&through`, true, three);
  await enterVr(page);
  const from = (await xrFrames(page)) + 10;
  await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(from);
  const red = await eyes(page, 'red');
  expect(red.left.count).toBeGreaterThan(100);
  expect(red.right.count).toBeGreaterThan(100);
  expect(red.left.x - red.right.x, 'a near object is further right for the left eye').toBeGreaterThan(0.01);
  await page.evaluate(() => { window.__xrDevice.position.set(0.3, 1.6, 0); });
  await expect.poll(async () => (await eyes(page, 'red')).left.x, 'the head moves the camera').toBeLessThan(red.left.x - 0.05);
  const r = await report(page);
  expect(r.log.filter((l) => /error/i.test(l))).toEqual([]);
  expect(r.passes['repeated']).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('a page that teaches all its materials to draw more than colours: our menu is seen all the same', async ({ page }) => {
  await noteShaders(page);
  const errors = await open(page, 'taught', true, 'webgpu-r185'); // r188 mends such a material by itself
  await enterVr(page);
  await expectReadyMenu(page);
  const from = (await xrFrames(page)) + 5;
  await expect.poll(() => xrFrames(page)).toBeGreaterThan(from);
  expect(errors).toEqual([]);
});

test('a mark that the page draws on a far thing with WebGPU itself stands on that thing for both eyes, and an instrument at the edge stays on the screen', async ({ page }) => {
  test.setTimeout(180_000); // on the processor a canvas takes seconds to read
  const errors = await open(page, 'mode=raf&instruments=mark');
  await enterVr(page);
  await expect.poll(() => page.evaluate(() => window.__tab2vr.log.lines.some((l: string) => l.includes('marks things of its world'))), { timeout: 120_000 }).toBe(true);
  await page.evaluate(() => (window as unknown as { __still(): void }).__still());
  await page.waitForTimeout(20_000);
  const thing = await eyes(page, 'red', true), mark = await eyes(page, 'magenta', true), bar = await eyes(page, 'cyan', true);
  for (const eye of ['left', 'right'] as const) {
    expect(thing[eye].count).toBeGreaterThan(50);
    expect(mark[eye].count).toBeGreaterThan(5);
    expect(Math.abs(mark[eye].x - thing[eye].x)).toBeLessThan(0.006);
    expect(Math.abs(mark[eye].y - thing[eye].y)).toBeLessThan(0.006);
    expect(bar[eye].count).toBeGreaterThan(20);
  }
  expect(errors).toEqual([]);
});

for (const [mode, sent] of [['pipeline', ''], ['pipeline', 'late'], ['raf', ''], ['steps', '']]) test(`${mode}: what the page lays over its finished picture with WebGPU itself, such as its instruments, is there in VR, and on its canvas again after it${sent && ', sent late'}`, async ({ page }) => {
  const errors = await open(page, `mode=${mode}&instruments=${sent}`), canvases = () => page.evaluate(() => document.querySelectorAll('canvas').length), before = await canvases();
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'magenta', true); return Math.min(left.count, right.count); }, { timeout: 40_000 }).toBeGreaterThan(50);
  if (!sent) for (const gone of [true, false]) { // as behind a list of results, and in the next round
    await page.evaluate((gone) => { Object.assign(window, { __noInstruments: gone }); }, gone);
    const count = expect.poll(async () => { const { left, right } = await eyes(page, 'magenta', true); return Math.max(left.count, right.count); }, { message: gone ? 'gone' : 'there again', timeout: 40_000 });
    if (gone) await count.toBe(0); else await count.toBeGreaterThan(50);
  }
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(canvases).toBe(before);
  const shown = await xrFrames(page);
  await page.waitForTimeout(500);
  expect(await xrFrames(page)).toBe(shown);
  expect(errors).toEqual([]);
});

for (const often of [false, true]) test(`the graphics card refuses ${often ? 'something in every frame: the simple picture' : 'much at once, as when a new part of the world comes: the full picture stays'}`, async ({ page }) => {
  await page.addInitScript(() => {
    const ask = GPUAdapter.prototype.requestDevice;
    GPUAdapter.prototype.requestDevice = async function (...a) { return ((window as unknown as { __device: GPUDevice }).__device = await ask.apply(this, a)); };
  });
  await open(page, 'mode=pipeline');
  await enterVr(page);
  const mode = async () => (await report(page) as Report & { picture: { mode: string } }).picture.mode;
  expect(await mode()).toBe('full');
  await page.evaluate((often) => {
    const { __device } = window as unknown as { __device: GPUDevice }, wrong = () => __device.createBuffer({ size: 4, usage: 0 });
    if (often) setInterval(wrong, 20); else for (let i = 0; i < 60; i++) wrong();
  }, often);
  if (often) { await expect.poll(mode, { timeout: 60_000 }).toBe('simple'); return; }
  const before = await xrFrames(page);
  await expect.poll(() => xrFrames(page), { timeout: 30_000 }).toBeGreaterThan(before + 10);
  await expect.poll(async () => (await report(page)).log.join()).toContain('WebGPU error');
  expect(await mode()).toBe('full');
});

for (const gain of ['1', '40']) test(`a page that darkens one side of its picture, as behind a list of results: what stands there is as bright for one eye as for the other, exposure ${gain}`, async ({ page }) => {
  const errors = await open(page, `mode=pipeline&dusk=${gain}`), said = async () => (await report(page)).log.join();
  await headsetLenses(page);
  await enterVr(page);
  await zeroSettled(page);
  await expect.poll(said, { timeout: 40_000 }).toContain('darkens one side of it');
  const before = await xrFrames(page);
  await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(before + 3);
  if (gain === '1') { // with the strong exposure the box is white, not red
    const { left, right } = await eyes(page, 'red');
    expect(Math.min(left.count, right.count)).toBeGreaterThan(50);
    expect(Math.max(left.count, right.count) / Math.min(left.count, right.count), 'the box').toBeLessThan(1.25);
  }
  await page.evaluate(() => {
    (window as unknown as { __dusk: (v: number) => void }).__dusk(0);
    (window.__tab2vr as unknown as { eyePipeline: { lensAgain(): void } }).eyePipeline.lensAgain(); // the menu has gone
  });
  await expect.poll(said, { timeout: 40_000 }).toContain('does not bend it any more');
  expect(errors).toEqual([]);
});

test('steps: a drop on the glass, in the middle of the page\'s pixels, is straight ahead of each eye, and the world stays where it was', async ({ context }) => {
  const seen: Array<Awaited<ReturnType<typeof eyes>>> = [];
  for (const drop of ['', '&drop']) {
    const page = await context.newPage(), errors = await open(page, `mode=steps${drop}`);
    await headsetLenses(page);
    await enterVr(page);
    await zeroSettled(page);
    const before = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(before + 3);
    if (drop) await expect.poll(async () => (await eyes(page, 'cyan')).left.x, { timeout: 20_000 }).toBeCloseTo(0.5 + 0.2424 / 2, 1);
    await expect.poll(async () => (await eyes(page, 'red')).left.count, { timeout: 20_000 }).toBeGreaterThan(50); // on a slow computer the first frames have no box yet
    seen.push(await eyes(page, 'red'));
    if (!drop) continue;
    const { left, right } = await eyes(page, 'cyan');
    expect(left.x).toBeCloseTo(0.5 + 0.2424 / 2, 1.7);
    expect(right.x).toBeCloseTo(0.5 - 0.2424 / 2, 1.7);
    expect(Math.abs(left.y - right.y)).toBeLessThan(0.01);
    expect(errors).toEqual([]);
  }
  for (const e of ['left', 'right'] as const) {
    expect(Math.abs(seen[0]![e].x - seen[1]![e].x), e).toBeLessThan(0.01);
    expect(Math.abs(seen[0]![e].y - seen[1]![e].y), e).toBeLessThan(0.01);
  }
});

test('steps: a page that finds its place in the picture by a size of its own, and bends the picture like a lens: it fills both eyes, and everything is where it is without that', async ({ context }, info) => {
  const seen: Array<Awaited<ReturnType<typeof eyes>>> = [];
  for (const bend of ['', '&bend=0.3']) {
    const page = await context.newPage(), errors = await open(page, `mode=glass${bend}`);
    await headsetLenses(page);
    await enterVr(page);
    await zeroSettled(page);
    if (bend) await expect.poll(async () => (await report(page)).log.join(), { timeout: 30_000 }).toContain('bends it like a lens');
    const before = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(before + 3);
    await expect.poll(async () => (await eyes(page, 'red')).left.count, { timeout: 20_000 }).toBeGreaterThan(50);
    seen.push(await eyes(page, 'red'));
    await info.attach(`glass${bend}`, { body: await page.screenshot(), contentType: 'image/png' });
    if (!bend) expect((await report(page)).log.join()).not.toContain('bends it');
    expect(errors).toEqual([]);
    await page.close();
  }
  info.annotations.push({ type: 'numbers', description: JSON.stringify(seen) });
  // The box is straight ahead: its middle is that of each lens, and a little to the side because it is near.
  expect(Math.abs((seen[0]!.left.x + seen[0]!.right.x) / 2 - 0.5), 'the whole picture, not a corner of it').toBeLessThan(0.02);
  for (const s of seen) expect(Math.abs(s.left.y - s.right.y)).toBeLessThan(0.005);
  for (const e of ['left', 'right'] as const) {
    expect(Math.abs(seen[0]![e].x - seen[1]![e].x), e).toBeLessThan(0.01);
    expect(Math.abs(seen[0]![e].y - seen[1]![e].y), e).toBeLessThan(0.01);
  }
});

test('steps: what is behind water, drawn before with a copy of the camera that sees more, is there up to the edges for both eyes, and where it stands', async ({ context }, info) => {
  const seen: Array<Awaited<ReturnType<typeof eyes>>> = [];
  for (const wide of [0, 1.45]) {
    const page = await context.newPage(), errors = await open(page, `mode=glass&wide=${wide}`);
    await headsetLenses(page);
    await enterVr(page);
    await zeroSettled(page);
    const before = await xrFrames(page);
    await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(before + 3);
    await expect.poll(async () => (await eyes(page, 'cyan')).left.count, { timeout: 20_000 }).toBeGreaterThan(20);
    seen.push(await eyes(page, 'cyan'));
    await info.attach(`wide${wide}`, { body: await page.screenshot(), contentType: 'image/png' });
    const out = await eyes(page, 'magenta');
    expect(out.left.count + out.right.count, 'nothing from beyond the picture').toBe(0);
    expect(errors).toEqual([]);
    await page.close();
  }
  info.annotations.push({ type: 'numbers', description: JSON.stringify(seen) });
  for (const e of ['left', 'right'] as const) for (const k of ['x', 'y'] as const) expect(Math.abs(seen[0]![e][k] - seen[1]![e][k]), e + k).toBeLessThan(0.01);
});
