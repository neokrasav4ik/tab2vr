import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames } from './helpers';

// Pages without a profile: tab2vr looks at how they draw and chooses how to get their picture into the headset.
interface Report { picture: { mode: string; why: string } | null; profile: string | null; passes: Record<string, number>; log: string[] }
const report = (page: Page) => page.evaluate(() => window.__tab2vr.report() as unknown as Report);
async function open(page: Page, query: string, settings: object = {}): Promise<string[]> {
  await page.addInitScript((s) => { if (!localStorage.getItem('tab2vr.settings')) localStorage.setItem('tab2vr.settings', JSON.stringify(s)); }, settings);
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?' + query);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  return errors;
}
async function stereo(page: Page): Promise<void> {
  await expect.poll(async () => { const { left, right } = await eyes(page, 'red'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'red');
  expect(left.x - right.x, 'stereo').toBeGreaterThan(0.01);
}

for (const three of ['three', 'three-r150']) {
  for (const [mode, picture] of [['raf', 'simple'], ['composer', 'full'], ['hdr', 'full'], ['water', 'full']] as const) {
    test(`${three}, ${mode}: ${picture} picture`, async ({ page }) => {
      const errors = await open(page, `three=${three}&mode=${mode}`);
      await enterVr(page);
      await page.waitForTimeout(400);
      await stereo(page);
      const r = await report(page);
      expect(r).toMatchObject({ profile: null, picture: { mode: picture } });
      expect(r.log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
      await page.evaluate(() => window.__xrDevice.quaternion.set(0, 1, 0, 0));
      await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
      await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 0, 0, 1); window.__tab2vr.exit(); });
      await page.waitForTimeout(500);
      await enterVr(page);
      await stereo(page);
      expect(errors).toEqual([]);
    });
  }
}

for (const query of ['three=three&mode=raf', 'three=three-r150&mode=raf', 'three=three-r128&mode=raf', 'three=three&mode=composer']) test(`${query}: a page that finishes its picture on another canvas`, async ({ page }) => {
  const errors = await open(page, query + '&finish=canvas');
  const flat = await eyes(page, 'red');
  expect(flat.left.count + flat.right.count, 'bright on the page').toBeGreaterThan(100);
  for (let k = 0; k < 2; k++) {
    await enterVr(page);
    await page.waitForTimeout(400);
    await stereo(page); // the raw red is too dark to be counted
    const r = await report(page);
    expect(r.picture).toMatchObject({ mode: 'full', why: expect.stringContaining('another canvas') });
    expect(r.log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
    await page.evaluate(() => window.__tab2vr.exit());
    await page.waitForTimeout(500);
  }
  expect((await eyes(page, 'red')).left.count, 'the page goes on as before').toBeGreaterThan(flat.left.count * 0.8);
  expect(errors).toEqual([]);
});

for (const mode of ['raf', 'composer']) test(`${mode}: with a reversed depth buffer the near still covers the far`, async ({ page: first, context }) => {
  const count = async (query: string, page: Page) => {
    const errors = await open(page, `mode=${mode}${query}`);
    await enterVr(page);
    await page.waitForTimeout(400);
    await stereo(page);
    expect(errors).toEqual([]);
    return (await eyes(page, 'red')).left.count;
  };
  const usual = await count('', first), page = await context.newPage(), reversed = await count('&reversed', page);
  expect(await page.evaluate(() => { const v = (window.__tab2vr as unknown as { active: { renderer: { capabilities: { reversedDepthBuffer?: boolean } } } }).active; return v.renderer.capabilities.reversedDepthBuffer; }), 'the browser can do it').toBe(true);
  expect(reversed / usual).toBeGreaterThan(0.95);
  expect(reversed / usual).toBeLessThan(1.05);
});

for (const mode of ['raf', 'composer']) test(`${mode}: a page that turns its depth round for its own draws only has the near before the far`, async ({ page: first, context }) => {
  const count = async (query: string, page: Page) => {
    const errors = await open(page, `mode=${mode}${query}`);
    await enterVr(page);
    await page.evaluate(() => (window.__tab2vr as unknown as { ui: { say(text: string, ms: number): void } }).ui.say('', 0)); // the hint about the stick goes after some seconds, and it is over the red box
    await page.waitForTimeout(400);
    await stereo(page);
    expect(errors).toEqual([]);
    const seen = await eyes(page, 'red');
    return [seen.left.count, seen.right.count];
  };
  const usual = await count('', first), turned = await count('&reversed=draw', await context.newPage());
  for (const eye of [0, 1]) {
    expect(turned[eye]! / usual[eye]!).toBeGreaterThan(0.95);
    expect(turned[eye]! / usual[eye]!).toBeLessThan(1.05);
  }
});

for (const mode of ['raf', 'composer']) test(`${mode}: a page that stops for a headset goes on`, async ({ page }) => {
  const errors = await open(page, `mode=${mode}&stops`);
  await enterVr(page);
  await expect.poll(async () => (await report(page)).log.join(), { timeout: 15_000 }).toContain('stops drawing for a headset');
  const before = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(before + 5);
  await stereo(page);
  await page.evaluate(() => window.__tab2vr.exit());
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => { const v = (window.__tab2vr as unknown as { views: Array<{ renderer: { xr: { isPresenting: boolean } } }> }).views[0]!; return v.renderer.xr.isPresenting; })).toBe(false);
  await enterVr(page);
  await stereo(page);
  expect(errors).toEqual([]);
});

/** ms: a canvas is brought over in many small steps, and a busy computer takes its time for them. */
const SLOW = 20_000;
test('a HUD that the page draws on a canvas is on the screen in VR, its background is not', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await open(page, 'mode=composer&ui=canvas');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, { message: 'both eyes', timeout: SLOW }).toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'magenta');
  expect(left.count + right.count, 'the picture behind the page').toBeLessThan(20_000);
  await page.waitForTimeout(3000);
  expect((await eyes(page, 'cyan')).left.count, 'it stays').toBeGreaterThan(100);
  await stereo(page);
  expect(errors).toEqual([]);
});

test('what a second renderer of the page draws on a canvas over the game is on the screen in VR', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await open(page, 'mode=composer&ui=beside');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, { message: 'both eyes', timeout: SLOW }).toBeGreaterThan(100);
  // The canvas over the game has more pixels, and is still not where the world is.
  expect(await page.evaluate(() => (window.__tab2vr as unknown as { active: { renderer: { domElement: HTMLCanvasElement } } }).active.renderer.domElement.style.pointerEvents)).toBe('');
  await expect.poll(() => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { pictures?: unknown[] } } }).ui.last.pictures?.length ?? 0), { timeout: SLOW }).toBe(1);
  await page.waitForTimeout(3000);
  expect((await eyes(page, 'cyan')).left.count, 'it stays').toBeGreaterThan(100);
  await stereo(page);
  expect(errors).toEqual([]);
});

test('a larger canvas in a closed dialog, drawn once in advance, is not where the world is', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=closed');
  await expect.poll(() => page.evaluate(() => (window.__tab2vr as unknown as { views: unknown[] }).views.length), { timeout: SLOW }).toBe(2);
  await page.waitForTimeout(1500);
  await enterVr(page);
  expect(await page.evaluate(() => (window.__tab2vr as unknown as { active: { renderer: { domElement: HTMLCanvasElement } } }).active.renderer.domElement.id)).not.toBe('globe');
  await stereo(page);
  expect(errors).toEqual([]);
});

test('a story that the page draws over its game without three.js is on the screen in VR, and gone when it is over', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = await open(page, 'mode=composer');
  await enterVr(page);
  await stereo(page);
  await page.waitForTimeout(1500); // the game has been seen without it
  const story = (on: boolean) => page.evaluate((on) => (window.__fixture as unknown as { story(on: boolean): void }).story(on), on);
  // The emulator shows the eyes in a layer over the whole page, the game's canvas in it. The story stays under it, or it would be on the
  // screenshot without being in the eyes; but as in a headset, nothing lies over it for who asks what is at a point of the page.
  await page.addStyleTag({ content: 'canvas, div:has(> canvas) { pointer-events: none !important } #film, #film canvas { pointer-events: auto !important }' });
  await story(true);
  const seen = async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); };
  await expect.poll(seen, { message: 'both eyes', timeout: SLOW }).toBeGreaterThan(2000);
  await page.waitForTimeout(3000);
  expect(await seen(), 'it stays').toBeGreaterThan(2000);
  await story(false);
  await expect.poll(seen, { timeout: SLOW }).toBeLessThan(50);
  await stereo(page);
  expect(errors).toEqual([]);
});

test('a dashboard that is a picture is on the screen in VR with its hand, one under the game is not', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=dash');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, { message: 'both eyes', timeout: SLOW }).toBeGreaterThan(300);
  // For a moment after the click on Enter VR the mouse is in use, and the page counts as a menu.
  await expect.poll(() => page.evaluate(() => {
    const { last } = (window.__tab2vr as unknown as { ui: { last: { pictures?: Array<{ x: number; w: number }>; drawings?: Array<{ w: number; h: number; shapes: Array<{ m: number[]; fill: string }> }> } } }).ui;
    return { pictures: last.pictures?.map((p) => [p.x, p.w]), hands: last.drawings?.map(({ w, h, shapes }) => [w > h, shapes[0]!.fill, shapes[0]!.m.slice(0, 4)]) };
  }), { timeout: SLOW }).toEqual({ pictures: [[440, 400]], hands: [[true, 'rgb(255, 255, 0)', [0.5, 0.87, -0.87, 0.5]]] });
  const { left, right } = await eyes(page, 'magenta');
  expect(Math.max(left.count, right.count), 'under the game: only the small badge that the page draws itself').toBeLessThan(3000);
  await stereo(page);
  expect(errors).toEqual([]);
});

test('a ring that the page draws with SVG and a bar that is only a colour are on the screen in VR, a shade over the window is not', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=drawings');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  const content = () => page.evaluate(() => {
    const { last } = (window.__tab2vr as unknown as { ui: { last: { drawings?: Array<{ x: number; shapes: Array<{ line?: string; fill?: string }> }>; boxes: Array<{ kind: string; own: boolean; x: number; w: number }> } } }).ui;
    return { drawings: last.drawings?.map((d) => ({ x: d.x, shapes: d.shapes.map((s) => [s.line, s.fill]) })), plates: last.boxes.filter((b) => b.kind === 'plate' && !b.own).map((b) => [b.x, b.w]) };
  });
  expect(await content()).toEqual({ drawings: [{ x: 300, shapes: [['rgb(0, 255, 255)', undefined]] }], plates: [[800, 100]] });
  const { left, right } = await eyes(page, 'magenta');
  expect(left.count + right.count).toBeLessThan(20_000);
  // Somebody shouts across the window, in two lines: that is still no menu.
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="shout" style="position:fixed;left:340px;top:200px;width:600px;font-size:90px;pointer-events:none">Do not tell me how I have to drive</div>'));
  await expect.poll(() => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { items: Array<{ text: string }> } } }).ui.last.items.some((i) => i.text === 'drive'))).toBe(true);
  // For a moment after the click on Enter VR the mouse is in use, and then the page counts as a menu, whatever is on it.
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as unknown as { menuScreen: { state: string } }).menuScreen.state), 'no menu').toBe('hud');
  await page.evaluate(() => { document.querySelector<SVGElement>('.gauge')!.style.display = 'none'; });
  await expect.poll(async () => (await content()).drawings, 'gone with the page').toBeUndefined();
  expect(errors).toEqual([]);
});

for (const px of ['window', 'eye'] as const) test(`a ring that the page draws around something in its world is around it for each eye, placed by px of the ${px}`, async ({ page }) => {
  const errors = await open(page, `mode=game&ring=${px}`);
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  for (const x of [0, 0.25, -0.2]) {
    await page.evaluate((x) => { const { red } = window.__fixture as unknown as { red: { position: { x: number } } }; red.position.x = x; }, x);
    await expect.poll(async () => {
      const ring = await eyes(page, 'cyan'), box = await eyes(page, 'red'), off = (e: 'left' | 'right') => ring[e].x - box[e].x;
      // Its middle is behind the face that is seen, so the ring is not quite in the middle of that; but as far as the box for both eyes.
      return Math.max(Math.abs(off('left') + off('right')) / 5, Math.abs(ring.left.y - box.left.y), Math.abs(off('left') - off('right')));
    }, `the box at ${x}`).toBeLessThan(0.012);
  }
  expect(errors).toEqual([]);
});

test('a name that the page puts over something in its world with HTML is on it for each eye, and no menu', async ({ page }) => {
  const errors = await open(page, 'mode=game&tags');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  for (const x of [0.15, -0.2, 0.1]) {
    await page.evaluate((x) => { const { red } = window.__fixture as unknown as { red: { position: { x: number } } }; red.position.x = x; }, x);
    await expect.poll(async () => {
      const name = await eyes(page, 'cyan'), box = await eyes(page, 'red'), off = (e: 'left' | 'right') => name[e].x - box[e].x;
      return Math.max(Math.abs(off('left') + off('right')) / 5, Math.abs(off('left') - off('right')));
    }, { message: `the box at ${x}`, timeout: 10_000 }).toBeLessThan(0.012);
  }
  expect(errors).toEqual([]);
});

for (const three of ['three', 'three-r150']) test(`${three}: a page that asks the camera of an eye where it looks: both eyes stay with the player`, async ({ page }) => {
  const errors = await open(page, `three=${three}&mode=raf&asks=eye`);
  await enterVr(page);
  for (let i = 0; i < 4; i++) {
    const { left, right } = await eyes(page, 'red');
    expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
    expect(Math.abs(left.count / right.count - 1), 'as near for both').toBeLessThan(0.15);
    expect(left.x - right.x, 'stereo').toBeGreaterThan(0.01);
  }
  expect(errors).toEqual([]);
});

test('a canvas is read without waiting for the graphics card, and what is read is the same', async ({ page }) => {
  await open(page, 'mode=composer&ui=canvas');
  await enterVr(page);
  await expect.poll(async () => (await eyes(page, 'cyan')).left.count, { timeout: 20_000 }).toBeGreaterThan(100);
  const r = await page.evaluate(async () => {
    type Way = Generator<true, Uint8ClampedArray | null>;
    const { reader } = (window.__tab2vr as unknown as { ui: { reader: { broken: boolean; small(c: HTMLCanvasElement, w: number, h: number): Way; part(c: HTMLCanvasElement, w: number, h: number): Way } } }).ui, used = !reader.broken;
    window.__tab2vr!.exit();
    await new Promise((done) => setTimeout(done, 500));
    const c = document.createElement('canvas'), ctx = c.getContext('2d')!;
    [c.width, c.height] = [1100, 900];
    for (const [i, color] of ['#ff2000', '#20ff0080', '#0040ff30'].entries()) { ctx.fillStyle = color; ctx.fillRect(40 + i * 330, 100 + i * 200, 250, 300); }
    const get = async (g: Way) => { for (let s = g.next(); ; s = g.next()) { if (s.done) return s.value!; await new Promise((done) => setTimeout(done, 4)); } };
    const all = async () => [await get(reader.small(c, 96, 96)), await get(reader.part(c, 700, 500))];
    const quick = await all(), still = !reader.broken;
    reader.broken = true;
    const usual = await all();
    // Pixels that let little through have hardly any colour left to compare: with their alpha, as they are shown.
    const off = quick.map((q, k) => { let most = 0, wrong = 0; for (let i = 0; i < q.length; i++) { const at = i | 3, d = Math.abs(q[i]! * (i === at ? 1 : q[at]! / 255) - usual[k]![i]! * (i === at ? 1 : usual[k]![at]! / 255)); most = Math.max(most, d); if (d > 3) wrong++; } return { most, wrong: wrong / q.length }; });
    return { used, still, off, sizes: quick.map((q) => q.length), empty: quick.map((q) => !q.some((n) => n > 0)) };
  });
  expect(r).toMatchObject({ used: true, still: true, sizes: [96 * 96 * 4, 700 * 500 * 4], empty: [false, false] });
  expect(r.off[1]!.most, 'as it is').toBeLessThanOrEqual(2);
  expect(r.off[0]!.wrong, 'made small: only the edges may differ').toBeLessThan(0.05);
});

test('a page that updates its camera before it places it: the head turns the view of both eyes', async ({ page }) => {
  await open(page, 'mode=composer&matrices=late');
  await enterVr(page);
  await stereo(page);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'yellow');
  expect(Math.abs(left.count - right.count), 'the same in both').toBeLessThan(left.count * 0.2);
});

test('a page that writes the places of both its cameras itself: the world and what the player holds turn away in both eyes', async ({ page }) => {
  await open(page, 'mode=shooter&matrices=world&hud=off'); // the mark of the HUD has the same colour, and comes after the player
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'magenta'); return Math.min(e.left.count, e.right.count); }, 'what it holds').toBeGreaterThan(100);
  const held = await eyes(page, 'magenta');
  expect(Math.abs(held.left.count - held.right.count), 'the same in both').toBeLessThan(held.left.count * 0.2);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
  for (let k = 0; k < 6; k++) {
    const e = await eyes(page, 'magenta');
    expect(e.left.count + e.right.count, 'what it holds, in every frame').toBe(0);
  }
});

for (const three of ['three', 'three-r150']) {
  test(`${three}: what the player holds is a second scene over the world, with no buffer: it is there in both eyes, and so is the world`, async ({ page }) => {
    const errors = await open(page, `three=${three}&mode=raf&hand=over&hud=off`);
    await enterVr(page);
    await expect.poll(async () => { const e = await eyes(page, 'magenta'); return Math.min(e.left.count, e.right.count); }, 'what it holds').toBeGreaterThan(100);
    await stereo(page);
    const { left, right } = await eyes(page, 'magenta');
    expect(left.x - right.x, 'stereo').toBeGreaterThan(0.01);
    expect((await report(page)).picture).toMatchObject({ mode: 'full', why: expect.stringContaining('several scenes') });
    expect(errors).toEqual([]);
  });
}

test('what the player holds has a part of the depth for itself: the world does not hide it in either eye', async ({ page }) => {
  await open(page, 'mode=raf&hand=range&hud=off');
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'magenta'); return Math.max(e.left.count, e.right.count); }, 'what it holds').toBeGreaterThan(100);
  await stereo(page);
  const { left, right } = await eyes(page, 'magenta');
  expect(Math.min(left.count, right.count), 'the same in both').toBeGreaterThan(Math.max(left.count, right.count) * 0.8);
});

test('the same while the page walks: a step that ends near an eye does not take the turn of the head away', async ({ page }) => {
  await open(page, 'mode=composer&matrices=walk');
  await enterVr(page);
  await stereo(page);
  await page.evaluate(() => { window.__xrDevice.quaternion.set(0, 1, 0, 0); });
  await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
  for (let k = 0; k < 8; k++) {
    const { left, right } = await eyes(page, 'yellow');
    expect(Math.min(left.count, right.count), 'in every frame').toBeGreaterThan(100);
    expect(Math.abs(left.count - right.count), 'the same in both').toBeLessThan(left.count * 0.2);
  }
});

test('a game that moves on with each of its frames is not twice as fast', async ({ page }) => {
  await open(page, 'mode=composer');
  await enterVr(page);
  const [a, xrA] = [await frames(page), await xrFrames(page)];
  await page.waitForTimeout(1000);
  const [b, xrB] = [await frames(page), await xrFrames(page)];
  expect(Math.abs(b - a - (xrB - xrA)), 'one frame of the page for one of the headset').toBeLessThanOrEqual(3);
});

test('the simple picture can be chosen, and is remembered', async ({ page }) => {
  await open(page, 'mode=composer');
  await enterVr(page);
  expect((await report(page)).picture!.mode).toBe('full');
  await page.evaluate(() => { const t = window.__tab2vr as unknown as { change(s: object): void; restart(): void }; t.change({ fullPicture: false }); t.restart(); });
  await expect.poll(async () => (await report(page)).picture).toEqual({ mode: 'simple', why: 'chosen in the settings' });
  await stereo(page);
  await page.reload();
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  expect((await report(page)).picture!.mode).toBe('simple');
});

test('a page that waits for its start and draws only a map keeps the full picture', async ({ page }) => {
  await open(page, 'mode=composer');
  await page.evaluate(() => { window.__fixture!.waits = true; });
  await enterVr(page);
  await page.waitForTimeout(6000); // longer than a full picture that never comes is waited for
  expect((await report(page)).passes.aux, 'the page has drawn its map').toBeGreaterThan(100);
  expect((await report(page)).picture!.mode).toBe('full');
  await page.evaluate(() => { window.__fixture!.waits = false; });
  await page.waitForTimeout(1000);
  expect((await report(page)).picture!.mode).toBe('full');
  await stereo(page);
});

test('a full picture that never comes: back to the simple one, with the reason', async ({ page }) => {
  await open(page, 'mode=composer');
  // The page takes its finished picture elsewhere: nothing of it goes to the screen.
  await page.evaluate(() => { window.__fixture!.astray = true; });
  await enterVr(page);
  await expect.poll(async () => (await report(page)).picture, { timeout: 20_000 }).toEqual({ mode: 'simple', why: 'the full picture stayed empty' });
  await stereo(page);
});

test('a HUD with small letters, made for the shape of an eye, is shown larger and stays in its corner', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=eye-hud');
  await enterVr(page);
  await expect.poll(() => page.evaluate(() => (window.__tab2vr.report() as { menuScreen: { state: string } }).menuScreen.state), { timeout: 10_000 }).toBe('hud');
  const shown = () => page.evaluate(() => {
    const { pictures = [] } = (window.__tab2vr as unknown as { ui: { last: { pictures?: Array<{ x: number; y: number; w: number; h: number }> } } }).ui.last;
    return pictures.map(({ x, y, w, h }) => ({ x, bottom: y + h, w }));
  });
  await expect.poll(async () => (await shown())[0]?.w ?? 0, 'the page has made it about 75 wide').toBeGreaterThan(110);
  const [hud, ...rest] = await shown();
  expect(rest).toEqual([]);
  expect(hud!.x).toBeLessThan(60);
  expect(hud!.bottom).toBeGreaterThan(640);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('a HUD that goes by the window, on a canvas made for the shape of an eye, fills the screen: its pieces are in their corners', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=window-hud');
  // The window that the page is told of when it sizes its canvas. A narrower one than the real one is made as wide as that later.
  await page.evaluate(() => addEventListener('resize', () => { document.documentElement.dataset.told = `${innerWidth / innerHeight < 1.5 ? 'eye' : 'window'}`; }));
  await enterVr(page);
  const shown = () => page.evaluate(() => {
    const { pictures = [] } = (window.__tab2vr as unknown as { ui: { last?: { pictures?: Array<{ x: number; y: number; w: number; h: number }> } } }).ui.last ?? {};
    return { told: document.documentElement.dataset.told, places: pictures.map(({ x, y, w, h }) => `${x < innerWidth * 0.2 ? 'left' : x + w > innerWidth * 0.8 ? 'right' : 'middle'} ${y < innerHeight * 0.2 ? 'top' : y + h > innerHeight * 0.8 ? 'bottom' : 'middle'} ${w < innerWidth * 0.3 ? 'small' : 'large'}`).sort() };
  });
  await expect.poll(shown, { timeout: 20_000 }).toEqual({ told: 'eye', places: ['left bottom small', 'right top small'] });
  await page.waitForTimeout(1500);
  expect(await shown(), 'it stays so').toEqual({ told: 'eye', places: ['left bottom small', 'right top small'] });
  expect(errors).toEqual([]);
});

test('letters that show their background have no plate behind them, and a texture on a button keeps its colour', async ({ page }) => {
  const errors = await open(page, 'mode=composer');
  await page.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 64, 64);
    const art = `url(${c.toDataURL()})`;
    document.body.insertAdjacentHTML('beforeend', `<dialog open style="position:fixed;inset:0;box-sizing:border-box;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:0;z-index:1000;background:#000c"><h1 style="position:absolute;left:300px;top:150px;font-size:60px;margin:0;color:transparent;background:#eeede3 ${art};background-clip:text">PAUSED</h1>
      <button style="position:absolute;left:300px;top:300px;width:300px;height:80px;border:0;font-size:30px;color:#fff;background:#0ff ${art};background-blend-mode:multiply">Resume</button></dialog>`);
  });
  await enterVr(page);
  const last = () => page.evaluate(() => {
    const { items = [], pictures = [], boxes = [] } = (window.__tab2vr as unknown as { ui: { last: { items: Array<{ text: string; color: string }>; pictures?: Array<{ y: number; tint?: { blend: string } }>; boxes: Array<{ kind: string; x: number; y: number; w: number; h: number }> } | null } }).ui.last ?? {};
    return { title: items.find((i) => i.text === 'PAUSED')?.color, pictures: pictures.map((p) => [Math.round(p.y), p.tint?.blend]), plates: boxes.filter((b) => b.kind === 'plate' && b.x >= 290 && b.y > 100 && b.y < 250 && b.w < 600).length };
  });
  await expect.poll(last, { timeout: 10_000 }).toEqual({ title: 'rgb(238, 237, 227)', pictures: [[300, 'multiply']], plates: 0 });
  // The menu of the page lies over the picture of the eyes: that comes on top for the look at it, and lets the pointer through.
  await page.evaluate(() => { let e: HTMLElement = [...document.querySelectorAll('canvas')].at(-1)!; while (e.parentElement !== document.body) e = e.parentElement!; e.style.cssText += ';z-index:2000 !important;pointer-events:none !important'; e.querySelectorAll('*').forEach((k) => { (k as HTMLElement).style.pointerEvents = 'none'; }); });
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'the button is not white, in both eyes').toBeGreaterThan(100);
  expect(errors).toEqual([]);
});

test('what a filled panel of the page hides is not on the screen in VR, what stands over the panel is', async ({ page }) => {
  const errors = await open(page, 'mode=composer');
  await page.evaluate(() => {
    const at = 'position:absolute;pointer-events:none;left:400px;font-size:30px';
    document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;z-index:30;display:grid;place-items:center"><div style="width:600px;height:400px;background:#fed;color:#000"><button style="font-size:30px">Resume</button></div></div>
      <div style="position:fixed;inset:0;pointer-events:none"><b style="${at};top:300px;z-index:99">Title of the game</b><svg style="position:absolute;left:600px;top:320px" width="80" height="80"><circle cx="40" cy="40" r="30" stroke="#0ff" fill="none" stroke-width="3"/></svg></div>
      <b style="${at};top:400px;z-index:31">Saved</b><b style="${at};top:20px">Score</b>`);
  });
  await enterVr(page);
  const texts = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { items: Array<{ text: string; own: boolean }> } | null } }).ui.last?.items.filter((i) => !i.own).map((i) => i.text));
  await expect.poll(texts).toEqual(expect.arrayContaining(['Resume', 'Saved', 'Score']));
  expect(await texts()).not.toContain('Title of the game');
  expect(await page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { drawings?: unknown[] } } }).ui.last.drawings ?? [])).toEqual([]);
  expect(errors).toEqual([]);
});

test('a pause menu over most of the window hides the HUD behind it, filled or of frosted glass; a sight with a clear middle hides nothing', async ({ page }) => {
  await open(page, 'mode=composer');
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', `<b style="position:fixed;left:500px;top:300px;font-size:30px;z-index:10">Ammo</b>
    <div id="over" style="position:fixed;left:100px;top:60px;width:1080px;height:600px;z-index:20"><b style="position:absolute;left:300px;top:300px;font-size:30px">Resume</b></div>`));
  await enterVr(page);
  const texts = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { items: Array<{ text: string; own: boolean }> } | null } }).ui.last?.items.filter((i) => !i.own).map((i) => i.text).filter((t) => /Ammo|Resume/.test(t)).sort());
  const style = (css: string) => page.evaluate((css) => { const s = document.getElementById('over')!.style; s.background = s.backdropFilter = ''; s.cssText += css; }, css);
  for (const [css, seen] of [['', ['Ammo', 'Resume']], ['background:rgba(14,22,34,.9)', ['Resume']], ['background:rgba(14,22,34,.6)', ['Ammo', 'Resume']], ['background:linear-gradient(rgba(8,14,24,.82), rgba(8,14,24,.62) 40%, rgba(8,14,24,.8))', ['Resume']], ['background:rgba(14,22,34,.3)', ['Ammo', 'Resume']], ['backdrop-filter:blur(6px)', ['Resume']], ['background:radial-gradient(transparent 40%, #000 41%, #000 60%, #000)', ['Ammo', 'Resume']]] as const) {
    await style(css);
    await expect.poll(texts, css).toEqual(seen);
  }
  // Two thin layers, as the menu of a frame around a game lays its own over the game's.
  await style('background:rgba(8,14,24,.5)');
  await expect.poll(texts, 'one thin layer').toEqual(['Ammo', 'Resume']);
  await page.evaluate(() => document.getElementById('over')!.insertAdjacentHTML('beforebegin', '<div style="position:fixed;inset:0;z-index:15;background:rgba(8,14,24,.5)"></div>'));
  await expect.poll(texts, 'two of them').toEqual(['Resume']);
});

test('a menu lies on its own panel in VR, however large: filled, thin or of frosted glass; what is under the canvas of the game and a clear middle stay out of it', async ({ page }) => {
  await open(page, 'mode=composer');
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;z-index:-1;background:#a00"></div>
    <div id="over" style="position:fixed;left:100px;top:60px;width:1080px;height:600px;z-index:1000"><h1>Paused</h1><button>Resume</button><button>Settings</button><button>Quit</button></div>`));
  await enterVr(page); // the emulator lifts the canvas to 999
  const wide = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { wide?: Array<{ x: number; y: number; w: number; h: number; thick: number }> } | null } }).ui.last?.wide?.map(({ x, y, w, h, thick }) => [x, y, w, h, thick]) ?? []);
  const at = [100, 60, 1080, 600];
  for (const [css, seen] of [['background:rgba(14,22,34,.9)', [[...at, 0.9]]], ['background:rgba(14,22,34,.5)', [[...at, 0.5]]], ['background:rgba(255,255,255,.2);backdrop-filter:blur(12px)', [[...at, 0.85], [...at, 0.2]]],
    ['background:radial-gradient(transparent 40%, #000 41%)', []], ['background:#123;z-index:-2', []]] as const) {
    await page.evaluate((css) => { const s = document.getElementById('over')!.style; s.background = s.backdropFilter = ''; s.zIndex = '1000'; s.cssText += css; }, css);
    await expect.poll(wide, css).toEqual(seen);
  }
  // It is there where the menu has no words too: the picture is drawn in parts.
  await page.evaluate(() => { document.getElementById('over')!.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(200,20,20,.9)'; });
  const bare = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { screen: { tiles: Array<{ ctx: CanvasRenderingContext2D; part: { w: number; h: number } }> } } }).ui.screen.tiles
    .filter(({ ctx, part: { w, h } }) => ctx.getImageData(w - 9, h - 9, 1, 1).data[3]! < 200).length);
  await expect.poll(bare).toBe(0);
});

test('a shadow that fades away in a corner and a corner that is turned over are no filled rectangles', async ({ page }) => {
  await open(page, 'mode=composer');
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;left:0;bottom:0;width:600px;height:280px;background:radial-gradient(at 0 100%, rgba(0,0,0,.55), rgba(0,0,0,0) 65%)"></div>'
    + '<button style="position:fixed;right:0;top:300px;width:167px;height:106px;border:0;background:#000;clip-path:polygon(100% 0, 40% 0, 15% 40%, 90% 100%, 100% 100%)"></button>'
    + '<button style="position:fixed;left:700px;top:300px;width:170px;height:60px;border:0;background:#123456">Go</button>'));
  await enterVr(page);
  const boxes = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { boxes: Array<{ w: number; own: boolean }> } | null } }).ui.last?.boxes.filter((b) => !b.own).map((b) => b.w) ?? []);
  await expect.poll(boxes, { timeout: 10_000 }).toContain(170);
  expect((await boxes()).filter((w) => w === 600 || w === 167)).toEqual([]);
});

test('a gradient over the whole window is a pane where a menu stands on its dense side, and nothing without the menu', async ({ page }) => {
  await open(page, 'mode=composer');
  await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;background:linear-gradient(270deg, rgba(6,17,29,.98), rgba(9,23,35,.8) 400px, rgba(7,21,35,.1) 80%)"></div>'
    + `<div id="menu" style="position:fixed;right:20px;top:60px;width:340px">${['Resume', 'Restart', 'Settings', 'Quit'].map((t) => `<button style="display:block;width:300px;height:50px;border:0;background:none;color:#fff">${t}</button>`).join('')}</div>`); });
  await enterVr(page);
  const panes = () => page.evaluate(() => (window.__tab2vr as unknown as { ui: { last: { boxes: Array<{ x: number; w: number; h: number; own: boolean }> } | null } }).ui.last?.boxes.filter((b) => !b.own && b.h === innerHeight).map((b) => [innerWidth - b.x - b.w, b.w > 400 && b.w < innerWidth * 0.6]) ?? []);
  await expect.poll(panes, { timeout: 10_000 }).toEqual([[0, true]]);
  await page.evaluate(() => { document.getElementById('menu')!.style.display = 'none'; });
  await expect.poll(panes).toEqual([]);
});

test('a colour that a page cuts out with a picture keeps that shape: a blot of paint on the screen is no square', async ({ page }) => {
  const errors = await open(page, 'mode=composer');
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="blot" style="position:fixed;left:480px;top:200px;width:300px;height:300px;background-color:#0ff"></div><p style="position:fixed;left:40px;top:400px;color:#fff">Score 12</p>'));
  await enterVr(page);
  const seen = async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); };
  await expect.poll(seen, 'a square without the picture').toBeGreaterThan(1000);
  const whole = await seen(), left = async () => (await seen()) / whole;
  await page.evaluate(() => { // the picture: only its upper left quarter is there
    const paint = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), c = paint.getContext('2d')!;
    c.fillRect(0, 0, 32, 32);
    document.getElementById('blot')!.style.cssText += `;mask:url("${paint.toDataURL()}") center / contain no-repeat;transform:rotate(180deg)`;
  });
  await expect.poll(left, 'a quarter of it').toBeLessThan(0.35);
  await expect.poll(left).toBeGreaterThan(0.15);
  const { x, y } = await page.evaluate(() => { const b = (window.__tab2vr as unknown as { ui: { last: { boxes: Array<{ cut?: { x: number; y: number; turn: number[] } }> } } }).ui.last.boxes.find((o) => o.cut)!.cut!; return { x: b.x, y: b.turn[0]! }; });
  expect([Math.round(x), Math.round(y)], 'turned as on the page').toEqual([150, -1]);
  await page.evaluate(() => { document.getElementById('blot')!.style.maskImage = 'url("/nothing-here.png")'; });
  await expect.poll(left, 'nothing while the picture is not there, as on the page').toBeLessThan(0.02);
  expect(errors.filter((e) => !/404/.test(e))).toEqual([]);
});

test('a button that a page fills with a gradient is filled in VR too: dark letters on a dark panel are not all there is', async ({ page }) => {
  const errors = await open(page, 'mode=composer');
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;left:300px;top:200px;width:600px;height:300px;background:#112"><button style="position:absolute;left:150px;top:100px;width:300px;height:100px;border:0;color:#112;background:linear-gradient(110deg,#0ff,#0ef)">NEW GAME</button></div>'));
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

for (const kind of ['picture', 'button'] as const) test(`a window that a page opens over a part of a ${kind} covers that part in VR too`, async ({ page }) => {
  const errors = await open(page, 'mode=composer');
  await page.evaluate((kind) => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d')!;
    c.fillStyle = '#0ff'; c.fillRect(0, 0, 64, 64);
    const card = kind === 'picture' ? `<div style="position:fixed;left:360px;top:200px;width:400px;height:300px;background:url('${c.canvas.toDataURL()}') center/cover"></div>` : '<button style="position:fixed;left:360px;top:200px;width:400px;height:300px;border:0;background:#0ff"></button>';
    document.body.insertAdjacentHTML('beforeend', `${card}<button style="position:fixed;left:360px;top:600px;width:200px;height:50px">Play</button><div id="news" hidden style="position:fixed;left:520px;top:150px;width:500px;height:400px;background:#112"><button style="position:absolute;left:180px;top:300px;width:140px;height:50px">Later</button></div>`);
  }, kind);
  await enterVr(page);
  // Here the eyes are drawn on the canvas of the game, and it has to be on top for a screenshot: for whoever asks what is where it is not.
  await page.evaluate(() => { document.querySelector<HTMLElement>('canvas[data-engine]')!.style.pointerEvents = 'none'; });
  const seen = async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); };
  await expect.poll(seen, 'the whole of it').toBeGreaterThan(5000);
  await page.waitForTimeout(500);
  const whole = await seen(), left = async () => (await seen()) / whole;
  await page.evaluate(() => { document.getElementById('news')!.hidden = false; });
  await expect.poll(async () => { const n = await left(); return n > 0.3 && n < 0.5; }, 'what the window leaves of it: 160 of 400').toBe(true);
  await page.evaluate(() => { document.getElementById('news')!.hidden = true; });
  await expect.poll(left, 'the window is closed').toBeGreaterThan(0.9);
});

test('a page that switches its shadows off and on again while it runs keeps its world', async ({ page }) => {
  const errors = await open(page, 'mode=raf&shadows=switch');
  await enterVr(page);
  const red = async () => { const { left, right } = await eyes(page, 'red'); return Math.min(left.count, right.count); };
  await expect.poll(red, 'with shadows').toBeGreaterThan(100);
  for (const name of ['shadows-off', 'shadows-on']) {
    await page.evaluate((n) => dispatchEvent(new Event(n)), name);
    await page.waitForTimeout(500);
    await expect.poll(red, name).toBeGreaterThan(100);
  }
  expect(errors).toEqual([]);
});

test('a page that switched its shadows off before VR gets no new shaders for its world', async ({ page }) => {
  const errors = await open(page, 'mode=raf&shadows=switch');
  await page.waitForTimeout(500);
  const versions = () => page.evaluate(() => {
    const t = (window as unknown as { __tab2vr: { views: { selector: { main: { traverse(f: (o: { material?: { version: number } }) => void): void } } }[] } }).__tab2vr, all: number[] = [];
    t.views[0].selector.main.traverse((o) => { if (o.material) all.push(o.material.version); });
    return all;
  });
  const before = await versions();
  await page.evaluate(() => dispatchEvent(new Event('shadows-rest')));
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'red'); return Math.min(left.count, right.count); }, 'the world is there').toBeGreaterThan(100);
  expect((await versions()).slice(0, before.length)).toEqual(before);
  expect(errors).toEqual([]);
});

test('the picture behind a menu is behind it in VR too', async ({ page }) => {
  const errors = await open(page, 'mode=composer&ui=picture');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'cyan'); return Math.min(left.count, right.count); }, 'both eyes').toBeGreaterThan(10_000);
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('the picture that a page has behind its canvas is not in the menu: nobody sees it there', async ({ page }) => {
  const errors = await open(page, 'mode=composer');
  await page.evaluate(() => {
    const art = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="36"><rect width="64" height="36" fill="#0ff"/></svg>')}")`;
    document.querySelector('canvas')!.parentElement!.style.background = `${art} 0 0/cover`;
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;left:400px;top:200px;width:480px;height:300px;background:#112;color:#f0f;font:700 60px Arial">PAUSED<br><button>RESUME</button></div>');
  });
  await enterVr(page);
  const both = async (color: Parameters<typeof eyes>[1]) => { const { left, right } = await eyes(page, color); return Math.min(left.count, right.count); };
  await expect.poll(() => both('magenta'), 'the menu is there').toBeGreaterThan(100);
  await page.waitForTimeout(2500); // the pictures are searched for again every 2 s
  expect(await both('cyan'), 'the picture behind the game').toBe(0);
  expect(errors).toEqual([]);
});

test('a canvas that moves behind a menu is shown, and is brought over from the graphics card once, not for each part of our screen', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __pageCanvas?: unknown; __direct: number }, P = CanvasRenderingContext2D.prototype, draw = P.drawImage;
    w.__direct = 0;
    P.drawImage = function (this: CanvasRenderingContext2D, ...a: unknown[]) {
      if (a[0] === w.__pageCanvas && this.getContextAttributes().willReadFrequently) w.__direct++;
      return (draw as (...a: unknown[]) => void).apply(this, a);
    } as typeof draw;
  });
  test.setTimeout(60_000);
  const errors = await open(page, 'mode=composer&ui=sparks');
  await enterVr(page);
  const both = async (color: Parameters<typeof eyes>[1]) => { const { left, right } = await eyes(page, color); return Math.min(left.count, right.count); };
  await expect.poll(() => both('cyan'), { message: 'both eyes', timeout: SLOW }).toBeGreaterThan(100);
  await page.evaluate(() => { (window as unknown as { __color: string }).__color = '#f0f'; });
  await expect.poll(() => both('cyan'), 'the old one is gone').toBe(0);
  expect(await both('magenta'), 'and the new one is there').toBeGreaterThan(100);
  expect(await page.evaluate(() => (window as unknown as { __direct: number }).__direct)).toBe(0);
  expect(errors).toEqual([]);
});

for (const trail of ['off', 'on']) test(`a page that smears its picture by its own movement: ${trail === 'on' ? 'it keeps its last picture too, and each eye is compared with its own, or nothing smears' : 'the head turns, and nothing smears'}`, async ({ page }) => {
  await open(page, `mode=composer&blur=on&trail=${trail}`);
  await enterVr(page);
  await page.waitForTimeout(400);
  const smears = await page.evaluate(async () => {
    const { __smears: smears } = window as unknown as { __smears: Array<{ off: number; moved: number; smear: number }> };
    for (let i = 0; i < 40; i++) {
      window.__xrDevice.quaternion.set(0, Math.sin(i * 0.02), 0, Math.cos(i * 0.02));
      const { frames } = window.__tab2vr.frameStats;
      while (window.__tab2vr.frameStats.frames < frames + 1) await new Promise((r) => setTimeout(r, 2));
      if (i === 5) smears.length = 0;
    }
    return smears;
  });
  expect(smears.length).toBeGreaterThan(40);
  expect(Math.max(...smears.map((s) => s.moved)), 'the head turns').toBeGreaterThan(0.02);
  // With the trail the page's step may still tell a later one where things were, until its picture has been looked at a few times and tells nothing:
  // up to then it gets the whole way of its own eye, and from then on no turn of the head. Anything between the two is wrong.
  expect(Math.max(...smears.map((s) => (trail === 'on' ? Math.min(s.off, s.smear) : s.smear)))).toBeLessThan(0.001);
});

for (const three of ['three', 'three-r150']) test(`${three}: a page that keeps some of its last picture: neither eye sees what the other one has seen`, async ({ page }) => {
  test.setTimeout(90_000); // two pages, and many frames of each
  const seen: Array<Awaited<ReturnType<typeof eyes>>> = [];
  for (const trail of ['off', 'on']) {
    const query = `three=${three}&mode=composer&trail=${trail}`;
    if (trail === 'off') await open(page, query); else { await page.goto('/?' + query); await expect.poll(() => frames(page)).toBeGreaterThan(5); }
    await enterVr(page);
    const from = await xrFrames(page); // what was seen before VR has to fade first
    await expect.poll(() => xrFrames(page), { timeout: 30_000 }).toBeGreaterThan(from + 45);
    seen.push(await eyes(page, 'red'));
  }
  const [plain, kept] = seen as [typeof seen[0], typeof seen[0]];
  for (const eye of ['left', 'right'] as const) {
    expect(plain[eye].count).toBeGreaterThan(100);
    expect(kept[eye].x, eye).toBeCloseTo(plain[eye].x, 2);
  }
});

test('finished pictures go to a buffer without samples, a world of its own gets them back', async ({ page }) => {
  const smooth = () => page.evaluate(() => window.__tab2vr.session?.renderState.baseLayer?.antialias);
  const errors = await open(page, 'three=three&mode=composer');
  await enterVr(page);
  await stereo(page);
  expect(await smooth()).toBe(false);
  await page.evaluate(() => {
    interface Active { renderer: { setRenderTarget(t: null): void; render(s: unknown, c: unknown): void }; selector: { main: unknown }; camera: unknown }
    const { renderer: r, selector, camera } = (window.__tab2vr as unknown as { active: Active }).active;
    const draw = () => { r.setRenderTarget(null); r.render(selector.main, camera); requestAnimationFrame(draw); };
    requestAnimationFrame(draw);
  });
  await expect.poll(smooth).toBe(true);
  const n = await xrFrames(page);
  await expect.poll(() => xrFrames(page)).toBeGreaterThan(n + 10);
  await stereo(page);
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a world that is drawn straight into the headset\'s buffer keeps its samples', async ({ page }) => {
  await open(page, 'three=three&mode=raf');
  await enterVr(page);
  expect(await page.evaluate(() => window.__tab2vr.session?.renderState.baseLayer?.antialias)).toBe(true);
});

for (const [ui, is] of [['list', 'menu'], ['column', 'menu'], ['tools', 'hud'], ['named', 'menu'], ['broad', 'menu'], ['icons', 'empty']] as const) test(`${{ named: 'large buttons that only a label names are a menu', broad: 'two very large buttons are a menu, wherever they stand', icons: 'small buttons with labels are no menu', list: 'a sheet over the game with things to choose from at its side is a menu', column: 'a list of large buttons at the side is a menu, without a sheet over the game too', tools: 'a sheet over the game with a row of small buttons is no menu' }[ui]}`, async ({ page }) => {
  await open(page, 'mode=composer&ui=' + ui);
  await enterVr(page);
  await page.waitForTimeout(4000); // the mouse has just been used
  expect((await page.evaluate(() => window.__tab2vr.report() as unknown as { menuScreen: { state: string } })).menuScreen.state).toBe(is);
});

test('the result of a run in a corner is a menu, the buttons during play are none', async ({ page }) => {
  await open(page, 'mode=composer&ui=result');
  await enterVr(page);
  await page.waitForTimeout(4000); // the mouse has just been used
  const state = () => page.evaluate(() => (window.__tab2vr.report() as unknown as { menuScreen: { state: string } }).menuScreen.state);
  expect(await state()).toBe('hud');
  await page.evaluate(() => { document.getElementById('result')!.hidden = false; });
  await expect.poll(state).toBe('menu');
  await page.evaluate(() => { document.getElementById('result')!.hidden = true; });
  await expect.poll(state).toBe('hud');
});

for (const mode of ['composer', 'hdr', 'raf']) test(`${mode}: a profile about the controls leaves the picture to be found out`, async ({ page }) => {
  const errors = await open(page, `three=three&mode=${mode}`);
  await page.evaluate(() => { (window.__tab2vr as { profile: unknown }).profile = { id: 'test', match: [], autoPicture: true, keys: { a: 'Space' } }; });
  for (let k = 0; k < 2; k++) {
    await enterVr(page);
    await page.waitForTimeout(400);
    await stereo(page);
    expect(await report(page)).toMatchObject({ profile: 'test', picture: { mode: mode === 'raf' ? 'simple' : 'full' } });
    const own = await page.evaluate(() => (window.__tab2vr as unknown as { profile: { keys?: object; eyeFrames?: boolean } }).profile);
    expect(own.keys, 'its keys stay').toEqual({ a: 'Space' });
    expect(!!own.eyeFrames).toBe(mode !== 'raf');
    await page.evaluate(() => window.__tab2vr.exit());
    await page.waitForTimeout(500);
  }
  expect(errors).toEqual([]);
});

test('a profile about the controls: a camera that follows a step at a time gets where the page wants it, and both eyes are there', async ({ page }) => {
  const errors = await open(page, 'mode=composer&matrices=chase');
  await page.evaluate(() => { const t = window.__tab2vr as unknown as { profile: unknown; controls: unknown }; t.controls = null; t.profile = { id: 'test', match: [], autoPicture: true, keys: { a: 'Space' } }; });
  await enterVr(page);
  await page.waitForTimeout(400);
  await stereo(page);
  const before = await eyes(page, 'red');
  await page.evaluate(() => { (window.__fixture as unknown as { goal: { x: number } }).goal.x = 0.6; });
  const at = () => page.evaluate(() => (window.__tab2vr as unknown as { active: { camera: { position: { x: number } } } }).active.camera.position.x);
  await expect.poll(at, { message: 'the camera of the page', timeout: 15_000 }).toBeGreaterThan(0.55);
  await page.waitForTimeout(400);
  const after = await eyes(page, 'red'), apart = (e: typeof before) => e.left.x - e.right.x;
  expect(after.left.x, 'the first eye went along').toBeLessThan(before.left.x - 0.02);
  expect(after.right.x, 'the second one too').toBeLessThan(before.right.x - 0.02);
  expect(Math.abs(apart(after) - apart(before)), 'as far from each other as before').toBeLessThan(0.04);
  expect(errors).toEqual([]);
});

test('many numbers on a HUD are no menu, also when the mouse goes through the picture', async ({ page }) => {
  await open(page, 'mode=composer');
  await page.evaluate(() => {
    document.querySelector('canvas')!.style.pointerEvents = 'none';
    for (let i = 0; i < 14; i++) document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;top:12px;left:${20 + i * 85}px;color:#fff;pointer-events:none">${i} KM</div>`);
  });
  await enterVr(page);
  await expect.poll(() => page.evaluate(() => { const { state, texts } = (window.__tab2vr.report() as unknown as { menuScreen: { state: string; texts: number } }).menuScreen; return state + (texts > 10); }), { timeout: 10_000 }).toBe('hudtrue');
});

test('a message at the side and a button with its keys are no menu, the same words in the middle are one', async ({ page }) => {
  await open(page, 'mode=composer');
  await page.evaluate(() => {
    const W = innerWidth, H = innerHeight;
    document.body.insertAdjacentHTML('beforeend', `<div id="note" role="button" style="position:fixed;left:20px;top:${H * 0.32}px;width:${W * 0.3}px;text-align:right;color:#fff"><p>INCOMING</p><p>NEW</p><p>MESSAGE</p><p>READ</p></div>
      <button style="position:fixed;left:50%;top:60%;transform:translate(-50%);background:#123;color:#fff"><kbd>F</kbd> <kbd>E</kbd> <kbd>U</kbd> <span>DRIVE</span></button>
      <button style="position:fixed;left:50%;top:78%;transform:translate(-50%);background:#123;color:#fff">CLICK TO LOOK AROUND</button>`);
  });
  await enterVr(page);
  await page.waitForTimeout(4000); // the mouse has just been used
  const screen = () => page.evaluate(() => (window.__tab2vr.report() as unknown as { menuScreen: { state: string; texts: number } }).menuScreen);
  expect(await screen()).toEqual(expect.objectContaining({ state: 'hud', texts: 9 }));
  await page.evaluate(() => { const { style } = document.getElementById('note')!; style.left = '35%'; style.pointerEvents = 'none'; document.getElementById('note')!.insertAdjacentHTML('beforeend', '<p>PRESS</p><p>ENTER</p>'); });
  await expect.poll(async () => (await screen()).state).toBe('menu');
});

for (const query of ['mode=game', 'mode=shooter']) {
  test(`a page that looks itself for what is in view, before it places its camera, does so for both eyes: ${query}`, async ({ page }) => {
    const errors = await open(page, query + '&culls=early');
    await enterVr(page);
    await stereo(page);
    await page.evaluate(() => window.__xrDevice.quaternion.set(0, 1, 0, 0));
    await expect.poll(async () => { const e = await eyes(page, 'yellow'); return Math.min(e.left.count, e.right.count); }, 'behind the player').toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
}

for (const three of ['three', 'three-r150']) test(`${three}: a HUD that the game draws with three.js hangs before both eyes, upright and in its colours`, async ({ page }) => {
  const errors = await open(page, `three=${three}&mode=composer`);
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'magenta'); return Math.min(e.left.count, e.right.count); }, 'its badge').toBeGreaterThan(40);
  await stereo(page);
  const { left, right } = await eyes(page, 'magenta'), red = await eyes(page, 'red');
  expect(left.x, 'at the left, as on the page').toBeLessThan(red.left.x);
  expect(left.y, 'at the bottom').toBeGreaterThan(red.left.y);
  expect(Math.abs(left.y - right.y), 'at one height').toBeLessThan(0.01);
  expect(left.x - right.x, 'before the eyes').toBeGreaterThan(0);
  expect((await report(page)).log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
  expect(errors).toEqual([]);
});

for (const query of ['wet', 'wet=after']) test(`a world that shows a copy of the screen, like a wet road, shows each eye what that eye sees: ${query}`, async ({ page }) => {
  const errors = await open(page, '');
  await enterVr(page);
  await stereo(page);
  const bare = await eyes(page, 'red');
  await page.goto('/?' + query); // not `open`: that would load the extension a second time
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
  await expect.poll(async () => { const e = await eyes(page, 'magenta'); return Math.min(e.left.count, e.right.count); }, 'the box in the copy').toBeGreaterThan(100);
  const { left, right } = await eyes(page, 'magenta');
  for (const [name, a, b] of [['left', left, bare.left], ['right', right, bare.right]] as const) {
    expect(Math.abs(a.x - b.x), name + ' eye: where the box itself is').toBeLessThan(0.02);
    expect(a.count / b.count, name + ' eye: as large as the box').toBeGreaterThan(0.8);
  }
  expect(errors).toEqual([]);
});

for (const query of ['three=three&mode=raf', 'three=three&mode=composer', 'three=three-r150&mode=raf']) {
  test(`${query}: the light of the sky of a level that is loaded in VR is as bright as outside, sharp and blurred`, async ({ page }) => {
    await open(page, query);
    const load = () => page.evaluate(() => (window as unknown as { loadSky(): number[] }).loadSky().map((v) => +v.toFixed(2)));
    expect(await load()).toEqual([1, 1]);
    await enterVr(page);
    await stereo(page);
    expect(await load()).toEqual([1, 1]);
    await stereo(page);
  });
}

test('rows of a list at one side, from top to bottom, are a menu though they are no buttons; a narrow list of tasks is none', async ({ page }) => {
  await open(page, 'mode=composer');
  const list = (width: number, rows: number) => page.evaluate(([w, n]) => {
    document.getElementById('list')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div id="list" style="position:fixed;z-index:1000;left:0;top:0;bottom:0;width:${w! * 100}%;background:#eee;color:#111">${['Rally', 'Stage', 'Garage', 'Settings', 'Controls'].slice(0, n).map((t) => `<div style="cursor:pointer;height:16%"><b>${t}</b></div>`).join('')}</div>`);
  }, [width, rows]);
  const state = () => page.evaluate(() => (window.__tab2vr.report() as unknown as { menuScreen: { state: string } }).menuScreen.state);
  await list(0.31, 2);
  await enterVr(page);
  await page.waitForTimeout(4000); // the mouse has just been used
  expect(await state()).toBe('hud');
  await list(0.43, 5);
  await expect.poll(state).toBe('menu');
});
