import { expect, test, type Page } from '@playwright/test';
import { enterVr, eyes, frames, xrFrames } from './helpers';

// How sharp a page draws its picture for each eye, and what the graphics card has to do with it.
interface Inside { cabin: { outside: { width: number; height: number; samples: number }; fit(): void } }
interface Card { card(ms: number): void; frame(size: number, shape: number, period: number, now: number): boolean }
interface Vr { detail: Card | null; eyeFrames: { width: number; height: number } | null; report(): { sharpness: object | null; log: string[] } }

/** The buffer of a real headset has a size of its own. That of the emulator is the canvas, whatever size that gets. */
const ownBuffer = (page: Page, part = 1) => page.addInitScript((part) => {
  const all = XRWebGLLayer.prototype, sizes = new WeakMap<XRWebGLLayer, [number, number]>();
  const size = (i: 0 | 1) => function (this: XRWebGLLayer) {
    if (!sizes.has(this)) sizes.set(this, [Math.round(width.call(this) * part), Math.round(height.call(this) * part)]);
    return sizes.get(this)![i];
  };
  const width = Object.getOwnPropertyDescriptor(all, 'framebufferWidth')!.get!, height = Object.getOwnPropertyDescriptor(all, 'framebufferHeight')!.get!;
  Object.defineProperty(all, 'framebufferWidth', { get: size(0) });
  Object.defineProperty(all, 'framebufferHeight', { get: size(1) });
  all.getViewport = function (view) { const w = this.framebufferWidth / 2; return { x: view.eye === 'right' ? w : 0, y: 0, width: w, height: this.framebufferHeight } as XRViewport; };
}, part);

async function open(page: Page, query: string, mode = 'cockpit', part = 1): Promise<void> {
  await page.addInitScript({ path: 'dist/test/emulator.js' });
  if (/copy=|puts=canvas/.test(query)) await ownBuffer(page, part);
  if (query === 'bend=0') await page.addInitScript(() => { // the lenses of a real headset look outwards and down: even ones for the page have to be wider
    const own = Object.getOwnPropertyDescriptor(XRView.prototype, 'projectionMatrix')!;
    Object.defineProperty(XRView.prototype, 'projectionMatrix', { configurable: true, get(this: XRView) {
      const m = new Float32Array(own.get!.call(this) as Float32Array);
      m[8] = this.eye === 'left' ? -0.2424 : 0.2424; m[9] = -0.193;
      return m;
    } });
  });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.goto(`/?three=three&mode=${mode}&${query}`);
  await expect.poll(() => frames(page)).toBeGreaterThan(5);
  await enterVr(page);
}
/** The card seems to need this many ms for a picture as sharp as the eye. */
const card = (page: Page, full: number) => page.evaluate((full) => {
  const vr = window.__tab2vr as unknown as Vr, all = Object.getPrototypeOf(vr.detail) as Card, { card, frame } = all;
  const { cabin } = (window as unknown as { __fixture: Inside }).__fixture;
  const ms = () => (full * cabin.outside.width * cabin.outside.height) / (vr.eyeFrames!.width * vr.eyeFrames!.height);
  (vr as unknown as { plain(): void }).plain(); // what the real card has done so far doesn't count
  let t = performance.now();
  all.card = () => {};
  all.frame = function (size, shape) { return frame.call(this, size, shape, 14, t += 14 * Math.max(1, Math.ceil(ms() / 14))); }; // late frames for a slow card
  setInterval(() => { if (vr.detail && vr.eyeFrames) card.call(vr.detail, ms()); }, 20);
}, full);
const sharp = (page: Page) => page.evaluate(() => {
  const { width, height } = (window as unknown as { __fixture: Inside }).__fixture.cabin.outside, eye = (window.__tab2vr as unknown as Vr).eyeFrames!;
  return { x: width / eye.width, y: height / eye.height };
});

/** For its first 150 frames a page whose lens has changed may be told a square, to see whether it takes an eye for a phone held upright. */
const expectShape = (page: Page) => expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { message: 'the shape of the eye', timeout: 20_000 }).toBeLessThan(0.02);

for (const [puts, what] of [['frame', 'only in the next frame'], ['note', 'in its own next frame, of which nobody hears when it is told']] as const) test(`a page that takes the size of its window ${what} gets that of the eye, too`, async ({ page }) => {
  await open(page, `limit=500&puts=${puts}`);
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 12_000 }).toBeGreaterThan(1.1);
  await expectShape(page);
  const { left, right } = await eyes(page, 'red');
  expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => { const { width, height } = (window as unknown as { __fixture: Inside }).__fixture.cabin.outside; return width / height; }), 'the page has its window again').toBeCloseTo(1280 / 720, 1);
});

test('a page that asks for its window in every frame and never hears of a new one draws as sharp as the eye, and its words stay where they belong', async ({ page }) => {
  test.setTimeout(60_000); // a slow computer takes its time for a few dozen frames
  await open(page, 'puts=always');
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 30_000 }).toBeGreaterThan(1.1);
  await expectShape(page);
  const { left, right } = await eyes(page, 'red');
  expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('i[data-at]')!.dataset['at']), 'the window for all the rest').toBe('640 360');
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => { const { width, height } = (window as unknown as { __fixture: Inside }).__fixture.cabin.outside; return `${width} ${height} ${innerWidth}`; }), 'the page has its window again').toBe('1280 720 1280');
});

for (const [puts, when] of [['canvas', 'in every frame'], ['now', 'whenever its window changes']] as const) test(`a page that makes its picture as large as its canvas ${when} gets the size of the eye, too`, async ({ page }) => {
  test.setTimeout(90_000);
  const complaints: string[] = [];
  page.on('console', (m) => { if (/change size while/i.test(m.text())) complaints.push(m.text()); });
  await open(page, `puts=${puts}`, 'cockpit', 2);
  // Before the card comes: it begins anew, and then the page has 90 frames to get used to that. A slow computer takes 20 s for them.
  await expect.poll(async () => (await sharp(page)).y, { timeout: 40_000, intervals: [100] }).toBeGreaterThan(0.95);
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 20_000 }).toBeGreaterThan(0.95);
  await expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { message: 'the shape of the eye', timeout: 30_000 }).toBeLessThan(0.02);
  const { left, right } = await eyes(page, 'red');
  expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
  // A few while it is found out who asks for the window, one for each who does, and none after that.
  const early = complaints.length;
  expect(early, 'three.js is not asked for another canvas in every frame').toBeLessThan(10);
  const from = await xrFrames(page);
  await expect.poll(() => xrFrames(page), { timeout: 20_000 }).toBeGreaterThan(from + 20);
  expect(complaints.length, 'nor from time to time').toBe(early);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => { const { width, height } = (window as unknown as { __fixture: Inside }).__fixture.cabin.outside; return width / height; }), 'the page has its window again').toBeCloseTo(1280 / 720, 1);
});

test('a page that takes the size of what its canvas is in just now gets that of the eye, too, wherever the canvas has gone', async ({ page }) => {
  await open(page, 'holder');
  await card(page, 2);
  await page.evaluate(() => {
    const canvas = document.querySelector('canvas')!, box = document.createElement('div');
    box.style.cssText = 'width: 100vw; height: 100vh';
    canvas.before(box);
    box.append(canvas);
  });
  await expect.poll(async () => (await sharp(page)).y, { timeout: 20_000 }).toBeGreaterThan(1.1);
  await expectShape(page);
});

for (const [query, what] of [['', ''], ['&kept', ', also when it has kept a function of Math since its start']] as const) test(`a page with a limit for a monitor draws as sharp as the eye when the card is quick${what}`, async ({ page }) => {
  await open(page, 'limit=500' + query);
  await page.waitForTimeout(300);
  expect((await sharp(page)).y).toBeLessThan(0.75);
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 12_000 }).toBeGreaterThan(1.1);
  await expectShape(page);
  const { left, right } = await eyes(page, 'red');
  expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fixture: Inside }).__fixture.cabin.outside.samples), { message: 'smooth edges', timeout: 12_000 }).toBe(4);
  const { log } = await page.evaluate(() => (window.__tab2vr as unknown as Vr).report());
  expect(log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(() => page.evaluate(() => { const { width, height } = (window as unknown as { __fixture: Inside }).__fixture.cabin.outside; return width / height; }), 'the page has its window again').toBeCloseTo(1280 / 720, 1);
});

test('what looks like a menu in the middle of the game does not keep the picture from getting sharp', async ({ page }) => {
  await open(page, 'limit=500');
  const menu = () => page.evaluate(() => (window.__tab2vr as unknown as { frameStats: { menu: boolean } }).frameStats.menu);
  await expect.poll(menu).toBe(false);
  await page.evaluate(() => {
    const d = document.createElement('dialog');
    d.textContent = 'Buy a lamp?';
    d.style.cssText = 'position:fixed;left:30%;top:30%;width:40%;height:40%;z-index:2147483647;background:#222;color:#fff'; // over the emulator too
    document.body.append(d);
    d.show();
  });
  await expect.poll(menu).toBe(true);
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 12_000 }).toBeGreaterThan(1.1);
  expect(await menu()).toBe(true);
});

test('smooth edges for a page that draws its world in several parts, and copies the first one for the next', async ({ page }) => {
  await open(page, 'later=on');
  const gl = () => page.evaluate(() => { const { renderer } = (window.__tab2vr as unknown as { active: { renderer: { getContext(): WebGLRenderingContext } } }).active; return renderer.getContext().getError(); });
  const seen = async () => { const [box, red] = [await eyes(page, 'magenta'), await eyes(page, 'red')]; return [box.left.count, box.right.count, red.left.count, red.right.count]; };
  await page.waitForTimeout(500);
  const before = await seen();
  expect(Math.min(...before)).toBeGreaterThan(100);
  await gl();
  await card(page, 2);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fixture: Inside }).__fixture.cabin.outside.samples), { timeout: 12_000 }).toBe(4);
  await page.waitForTimeout(500);
  const after = await seen();
  after.forEach((n, i) => { expect(Math.abs(n / before[i]! - 1), 'all parts are still there').toBeLessThan(0.15); });
  expect(await gl(), 'GL error').toBe(0);
});

test('smooth edges for a page whose shaders fail on them, and that spreads its light over the picture: no black rectangles', async ({ page }) => {
  await open(page, 'glow=on');
  // Points of the finished world that are no numbers, and the black part of what is seen in the headset, %.
  const spoiled = () => page.evaluate(() => {
    type Reads = { readRenderTargetPixels(t: object, x: number, y: number, w: number, h: number, to: Uint16Array): void };
    const { renderer } = (window.__tab2vr as unknown as { active: { renderer: Reads } }).active, { outside: t } = (window as unknown as { __fixture: Inside }).__fixture.cabin;
    const all = new Uint16Array(t.width * t.height * 4);
    renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, all);
    return all.filter((n) => (n & 0x7fff) > 0x7c00).length;
  });
  /** The glow takes a little more than there is, and the page keeps that: points below zero. */
  const below = () => page.evaluate(() => {
    type Reads = { readRenderTargetPixels(t: object, x: number, y: number, w: number, h: number, to: Uint16Array): void };
    const { renderer } = (window.__tab2vr as unknown as { active: { renderer: Reads } }).active, { outside: t } = (window as unknown as { __fixture: Inside }).__fixture.cabin;
    const all = new Uint16Array(t.width * t.height * 4);
    renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, all);
    return all.filter((n) => n > 0x8000 && n < 0xfc00).length / all.length;
  });
  const black = async () => {
    const png = (await page.screenshot()).toString('base64');
    return page.evaluate(async (data) => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + data;
      await img.decode();
      const ctx = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const { data: px } = ctx.getImageData(0, 0, img.width, img.height);
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (Math.max(px[i]!, px[i + 1]!, px[i + 2]!) < 6) n++;
      return Math.round((n * 400) / px.length);
    }, png);
  };
  await page.waitForTimeout(500);
  expect(await spoiled(), 'without samples').toBe(0);
  const less = await below();
  expect(less).toBeGreaterThan(0.01);
  const before = await black();
  await card(page, 2);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fixture: Inside }).__fixture.cabin.outside.samples), { timeout: 12_000 }).toBe(4);
  await page.waitForTimeout(500);
  const after = await black();
  expect(after - before, `black, %: ${before}, then ${after}`).toBeLessThan(2);
  expect(await spoiled(), 'with samples').toBe(0);
  expect(Math.abs(await below() / less - 1), 'the page keeps its colours below zero').toBeLessThan(0.1);
});

test('the last step of a page draws a pixel for each one of its picture, however large that is', async ({ page }) => {
  await open(page, 'limit=500&exact=1');
  // The page waits for its window to come to rest. Until then it draws the picture it had on the monitor, in the shape of that.
  await expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { message: 'the page has taken the shape of the eye' }).toBeLessThan(0.02);
  const drawn = await frames(page);
  await expect.poll(() => frames(page)).toBeGreaterThan(drawn + 2);
  const wrong = async () => { const [red, cyan] = [await eyes(page, 'red'), await eyes(page, 'cyan')]; return [red.left.count, red.right.count, +(Math.min(cyan.left.count, cyan.right.count) > 10_000)]; };
  expect(await wrong(), 'smaller than the eye').toEqual([0, 0, 1]);
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 12_000 }).toBeGreaterThan(1.1);
  await page.waitForTimeout(500);
  expect(await wrong(), 'larger').toEqual([0, 0, 1]);
});

test('each eye gets the whole picture of a page whose last step divides the place of a pixel by the size that WebGL tells', async ({ page }) => {
  await open(page, 'exact=ray');
  await expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { message: 'the page has taken the shape of the eye' }).toBeLessThan(0.02);
  await page.waitForTimeout(500);
  const [red, cyan] = [await eyes(page, 'red'), await eyes(page, 'cyan')];
  expect([red.left.count, red.right.count], 'pixels from another place').toEqual([0, 0]);
  expect(Math.min(cyan.left.count, cyan.right.count)).toBeGreaterThan(10_000);
});

test('the last step of a page keeps the size of its picture when the main scene is switched, though the page does not ask for it again', async ({ page }) => {
  await open(page, 'limit=500&exact=1&same=skip');
  await expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { message: 'the page has taken the shape of the eye' }).toBeLessThan(0.02);
  await expect.poll(async () => (await log(page)).some((l) => l.includes('main scene switched')), 'what draws for the eyes begins anew').toBe(true);
  await page.waitForTimeout(500);
  const [red, cyan] = [await eyes(page, 'red'), await eyes(page, 'cyan')];
  expect([red.left.count, red.right.count]).toEqual([0, 0]);
  expect(Math.min(cyan.left.count, cyan.right.count)).toBeGreaterThan(10_000);
});

const log = (page: Page) => page.evaluate(() => (window.__tab2vr as unknown as Vr).report().log);
const goesOn = async (page: Page) => { const n = await frames(page); await expect.poll(() => frames(page), { message: 'the page goes on drawing', timeout: 15_000 }).toBeGreaterThan(n + 15); };

test('a page that copies as many pixels from its canvas as it has asked for gets sharper without a hitch', async ({ page }) => {
  await open(page, 'limit=500&finish=canvas&copy=canvas');
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 12_000 }).toBeGreaterThan(1.1);
  await goesOn(page);
  expect((await log(page)).filter((l) => /page frame error|stopped drawing|does not get over/.test(l))).toEqual([]);
});

test('a page that copies from its canvas goes on in a headset whose buffer is smaller than the window', async ({ page }) => {
  await open(page, 'limit=500&finish=canvas&copy=canvas', 'cockpit', 0.6);
  await goesOn(page);
});

test('a page that copies from its canvas goes on when it takes the size of its window by itself, every time', async ({ page }) => {
  await open(page, 'limit=500&finish=canvas&copy=canvas', 'cockpit', 0.6);
  for (let i = 0; i < 2; i++) {
    await goesOn(page);
    // Right after a new size it is on trial, and gives way to the old one.
    await expect.poll(() => page.evaluate(() => (window.__tab2vr as unknown as { eyeFrames: { trial: object | null } }).eyeFrames.trial), { timeout: 15_000 }).toBeNull();
    // three.js gives the canvas the size of the headset's buffer, the emulator that of the window.
    await page.evaluate(() => {
      Object.assign((window.__tab2vr as unknown as { eyeFrames: { renderer: { domElement: HTMLCanvasElement } } }).eyeFrames.renderer.domElement, { width: 768, height: 432 });
      (window as unknown as { __fixture: Inside }).__fixture.cabin.fit();
    });
  }
  await goesOn(page);
  await expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { timeout: 8000 }).toBeLessThan(0.02);
});

test('a page whose frame fails at another size gets the old one back, keeps it, and goes on', async ({ page }) => {
  await open(page, 'limit=500&finish=canvas&copy=725');
  // The page waits for its window to come to rest. Until then its picture has the shape of the monitor, and that is not the size it gets back.
  await expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { message: 'the page has taken the shape of the eye' }).toBeLessThan(0.02);
  const before = await sharp(page);
  await card(page, 2);
  await expect.poll(async () => (await log(page)).some((l) => l.includes('the page does not get over another size')), { timeout: 12_000 }).toBe(true);
  await goesOn(page);
  await page.waitForTimeout(3000);
  await goesOn(page);
  expect((await sharp(page)).y).toBeCloseTo(before.y, 1);
  expect((await log(page)).filter((l) => l.includes('page frame error')).length, 'it is not tried again').toBeLessThan(2);
});

test('a page that fails now and then by itself gets sharper all the same', async ({ page }) => {
  await open(page, 'limit=500&finish=canvas&copy=canvas');
  await page.evaluate(() => {
    const ask = window.requestAnimationFrame.bind(window);
    let n = 0;
    window.requestAnimationFrame = (cb) => ask((t) => { cb(t); if (++n % 25 === 0) throw new Error(`arc: the radius (-0.${n}) is negative`); });
  });
  await card(page, 2);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 25_000 }).toBeGreaterThan(1.1);
  await goesOn(page);
  await page.waitForTimeout(3000);
  expect((await sharp(page)).y, 'and stays so').toBeGreaterThan(1.1);
});

test('a page that begins to bend its picture gets the size for it once, whatever it draws until its buffers are ready', async ({ page }) => {
  test.setTimeout(180_000); // on a slow processor
  await open(page, 'bend=0');
  await card(page, 10); // in time, with no room for more
  const seen = () => page.evaluate(() => (window.__tab2vr as unknown as { eyeFrames: { sizes: { frames: number } } }).eyeFrames.sizes.frames);
  await expect.poll(seen, { timeout: 60_000 }).toBeGreaterThan(130); // long enough for a number of the page to count as steady
  const told = await page.evaluate(() => {
    const all: string[] = (window as unknown as { __told: string[] }).__told = [];
    addEventListener('resize', () => all.push(`${innerWidth}x${innerHeight}`));
    (window as unknown as { __fixture: { cabin: { bend: { value: number } } } }).__fixture.cabin.bend.value = 0.17;
    (window.__tab2vr as unknown as { eyeFrames: { sizes: { frames: number } } }).eyeFrames.sizes.frames = 0; // the player has just come in: later on a wider lens has to last first
    const { width, height } = (window.__tab2vr as unknown as Vr).eyeFrames!;
    return `${width}x${height}`;
  });
  await expect.poll(() => page.evaluate(() => (window.__tab2vr as unknown as Vr).report().log.join('\n')), { timeout: 20_000 }).toContain('bends it like a lens');
  const from = await seen();
  await expect.poll(seen, { timeout: 60_000 }).toBeGreaterThan(from + 120);
  const { all, size } = await page.evaluate(() => { const { width, height } = (window.__tab2vr as unknown as Vr).eyeFrames!; return { all: (window as unknown as { __told: string[] }).__told, size: `${width}x${height}` }; });
  expect(size, 'the lens for it is wider').not.toBe(told);
  expect(all).toEqual([size]);
  expect(await sharp(page)).toEqual({ x: 1, y: 1 });
});

test('a slow card gets a smaller picture', async ({ page }) => {
  await open(page, '');
  await card(page, 40);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 12_000 }).toBeLessThan(0.65);
  expect((await sharp(page)).y).toBeGreaterThan(0.55);
});

for (const fine of [true, false]) test(`a slow card: the page's HUD on a canvas ${fine ? 'stays as large and as clear as in its window' : 'of a page that knows no pixels of a px is left alone, and the world gets smaller'}`, async ({ page }) => {
  test.setTimeout(60_000);
  await open(page, `ui=eye-hud${fine ? '&dpr' : ''}`);
  // How large the canvas is, and the block of 60 x 30 px that the page draws on it.
  const hud = () => page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('#eye-hud')!, { width, height } = c, { data } = c.getContext('2d')!.getImageData(0, 0, width, height);
    let [l, r] = [width, 0];
    for (let y = height - 50; y < height - 22; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3]! > 200) { l = Math.min(l, x); r = Math.max(r, x + 1); }
    return { width, height, wide: r - l, window: innerHeight };
  });
  await card(page, 120);
  await expect.poll(async () => (await sharp(page)).y, { timeout: 30_000 }).toBeLessThan(0.65);
  await page.waitForTimeout(4000);
  const { y } = await sharp(page), now = await hud();
  expect(y).toBeLessThan(0.65);
  expect(y).toBeGreaterThan(0.55);
  if (!fine) return expect(now.height).toBeLessThan(now.window * 0.65);
  expect(now.height).toBeGreaterThan(now.window * 0.97);
  expect(Math.abs(now.wide - 60)).toBeLessThanOrEqual(1);
});

test('a page that takes the size of its window by itself in the middle of the game gets the eye\'s again', async ({ page }) => {
  await open(page, '');
  await card(page, 9);
  await page.waitForTimeout(300);
  await page.evaluate(() => { (window as unknown as { __fixture: Inside }).__fixture.cabin.fit(); });
  await expect.poll(async () => { const { x, y } = await sharp(page); return Math.abs(x / y - 1); }, { timeout: 8000 }).toBeLessThan(0.02);
});

for (const query of ['', 'wet']) test(`a world that is drawn straight into the headset's buffer gets larger on a quick card, smaller on a slow one, and as it was when that is switched off${query && ', also when it shows a copy of the screen'}`, async ({ page }) => {
  await open(page, query, 'raf');
  const layer = () => page.evaluate(() => { const l = window.__tab2vr.session!.renderState.baseLayer!; return { width: l.framebufferWidth, smooth: l.antialias, seen: (window.__tab2vr as unknown as { headsetLayer: { now: { scale: number } } }).headsetLayer.now.scale }; });
  const feed = (ms: number) => page.evaluate((ms) => {
    const w = window as unknown as { __feed?: number; __t?: number; __size?: number }, vr = window.__tab2vr as unknown as Vr, { card, frame } = Object.getPrototypeOf(vr.detail) as Card, own = vr.detail!;
    own.card = () => {};
    own.frame = (size, shape) => frame.call(own, w.__size = size, shape, 14, w.__t = (w.__t ?? performance.now()) + 14 * Math.max(1, Math.ceil(ms / 14)));
    clearInterval(w.__feed);
    w.__feed = window.setInterval(() => { if (vr.detail) card.call(vr.detail, ms * (w.__size ?? 1) ** 2); }, 20);
  }, ms);
  const before = await layer();
  await feed(2);
  await expect.poll(async () => (await layer()).seen, { timeout: 8000 }).toBeCloseTo(1.2, 2);
  const { left, right } = await eyes(page, query ? 'magenta' : 'red');
  expect(Math.min(left.count, right.count)).toBeGreaterThan(100);
  if (query) expect(await page.evaluate(() => (window.__tab2vr as unknown as { auto: { mode: string } }).auto.mode)).toBe('full');
  await feed(60);
  await expect.poll(async () => (await layer()).seen, { timeout: 12_000 }).toBeLessThan(0.7);
  expect((await layer()).smooth, 'the samples that the page has asked for stay').toBe(before.smooth);
  await page.evaluate(() => { (window.__tab2vr as unknown as { change(s: object): void }).change({ autoSharp: false }); });
  await expect.poll(async () => { const { seen, smooth } = await layer(); return [seen, smooth]; }).toEqual([1, before.smooth]);
  const { log } = await page.evaluate(() => (window.__tab2vr as unknown as Vr).report());
  expect(log.filter((l) => /error/i.test(l) && !/GL error: 0/.test(l))).toEqual([]);
});

for (const three of ['three', 'three-r128']) {
  test(`${three}: when the headset's buffer is another one, the world goes on in that, and after VR on the page`, async ({ page }) => {
    // In a headset every layer has a buffer of its own, in the emulator they all are the canvas.
    await page.addInitScript({ path: 'dist/test/emulator.js' });
    await page.addInitScript(() => {
      const all = XRWebGLLayer.prototype, own = new WeakMap<XRWebGLLayer, WebGLFramebuffer>(), Real = XRWebGLLayer;
      Object.defineProperty(all, 'framebuffer', { configurable: true, get(this: XRWebGLLayer) { return own.get(this) ?? null; } });
      (window as unknown as { XRWebGLLayer: typeof Real }).XRWebGLLayer = new Proxy(Real, { construct(_, [session, gl, init]: [XRSession, WebGL2RenderingContext, XRWebGLLayerInit]) {
        const layer = new Real(session, gl, init), buffer = gl.createFramebuffer()!, was = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, held = gl.getParameter(gl.RENDERBUFFER_BINDING) as WebGLRenderbuffer | null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, buffer);
        for (const [at, kind] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_STENCIL_ATTACHMENT, gl.DEPTH24_STENCIL8]] as const) {
          const store = gl.createRenderbuffer();
          gl.bindRenderbuffer(gl.RENDERBUFFER, store);
          gl.renderbufferStorage(gl.RENDERBUFFER, kind, gl.drawingBufferWidth, gl.drawingBufferHeight);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, store);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, was);
        gl.bindRenderbuffer(gl.RENDERBUFFER, held);
        own.set(layer, buffer);
        return layer;
      } });
    });
    await page.addInitScript({ path: 'dist/tab2vr.user.js' });
    await page.goto(`/?three=${three}&mode=raf`);
    await expect.poll(() => frames(page)).toBeGreaterThan(5);
    await enterVr(page);
    interface Inner { headsetLayer: { change(k: { scale: number }): void }; active: { renderer: { getContext(): WebGL2RenderingContext } } }
    /** How many points of the layer that the headset shows have something red. */
    const red = () => page.evaluate(() => {
      const vr = window.__tab2vr, gl = (vr as unknown as Inner).active.renderer.getContext(), was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, vr.session!.renderState.baseLayer!.framebuffer);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
      let n = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i]! > 120 && px[i + 1]! < 80 && px[i + 2]! < 80) n++;
      return n;
    });
    await expect.poll(red).toBeGreaterThan(100);
    await page.evaluate(() => {
      const w = window as unknown as { __tab2vr: Inner; __first: unknown; __drawer: unknown };
      w.__first = window.__tab2vr.session!.renderState.baseLayer;
      w.__drawer = w.__tab2vr.active.renderer;
      w.__tab2vr.headsetLayer.change({ scale: 0.8 });
    });
    await expect.poll(() => page.evaluate(() => window.__tab2vr.session!.renderState.baseLayer !== (window as unknown as { __first: unknown }).__first)).toBe(true);
    await expect.poll(red).toBeGreaterThan(100);
    await page.evaluate(() => { // as a headset does before each frame
      const vr = window.__tab2vr, gl = (vr as unknown as Inner).active.renderer.getContext(), was = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, vr.session!.renderState.baseLayer!.framebuffer);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, was);
    });
    await expect.poll(red, 'in the new buffer, frame after frame').toBeGreaterThan(100);
    await page.getByRole('button', { name: 'Exit VR' }).click();
    await expect(page.getByRole('button', { name: 'Enter VR' })).toBeVisible();
    const target = () => page.evaluate(() => (window as unknown as { __drawer: { getRenderTarget(): object | null } }).__drawer.getRenderTarget() === null);
    expect(await target(), 'the page draws on its canvas again').toBe(true);
  });
}
