import { expect, test, type Page } from '@playwright/test';
import type { Depth, LiveDepth } from './depth-probe';
import { enterVr as enter, eyes, frames, putCardsAway, sameSharpness } from './helpers';

/** The lenses of a real headset look outwards and down. With even ones, two equal pictures look like a faraway scene, not like two pictures. */
const unevenLenses = (): void => {
  const own = Object.getOwnPropertyDescriptor(XRView.prototype, 'projectionMatrix')!;
  Object.defineProperty(XRView.prototype, 'projectionMatrix', { configurable: true, get(this: XRView) {
    const m = new Float32Array(own.get!.call(this) as Float32Array);
    m[0] = 0.903; m[5] = 0.8354; m[8] = this.eye === 'left' ? -0.2424 : 0.2424; m[9] = -0.193;
    return m;
  } });
};

/** For its first seconds the player has pictures of the controllers in front of the car: a dot behind one is not seen, or by one eye only. */
async function enterVr(page: Page): Promise<void> {
  await enter(page);
  await putCardsAway(page);
}

async function open(page: Page, address: string): Promise<string[]> {
  for (const f of ['emulator', 'depth-probe']) await page.addInitScript({ path: `dist/test/${f}.js` });
  await page.addInitScript({ path: 'dist/tab2vr.user.js' });
  await page.addInitScript(unevenLenses);
  await sameSharpness(page); // on a slow card a dot would get too small to be found
  await page.addInitScript(() => { window.__xrDevice.ipd = 0.0651; });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(address);
  await expect.poll(() => frames(page)).toBeGreaterThan(20);
  return errors;
}
const measure = (page: Page): Promise<Depth> => page.evaluate(() => (window as never as { __depth(o: object): Promise<Depth> }).__depth({ places: [[0, 0], [-15, 4], [15, 4]] }));
const log = (page: Page) => page.evaluate(() => (window.__tab2vr.report() as { log: string[] }).log.join('\n'));

test.setTimeout(90_000);
for (const three of ['three', 'three-r150']) for (const [name, address] of [['one world', 'mode=hdr'], ['steps on the picture', 'mode=composer'], ['steps drawn with the camera of the world', 'mode=hdr&steps=camera'], ['a cockpit', 'mode=cockpit'], ['a cockpit, bent like a lens', 'mode=cockpit&bend=0.17']] as const) {
  test(`${three}: each eye sees everything where it is: ${name}`, async ({ page }) => {
    const errors = await open(page, `/?three=${three}&${address}`);
    await enterVr(page);
    if (address.includes('bend')) await expect.poll(() => log(page), { timeout: 20_000 }).toContain('bends it like a lens');
    else await page.waitForTimeout(1500);
    const depth = await measure(page), main = depth.worlds.find((w) => w.main)!;
    expect(depth.worlds.filter((w) => !w.ok), JSON.stringify(depth.worlds.map((w) => [w.name, w.why, w.dots]))).toEqual([]);
    expect(depth.eyes.apart).toBeCloseTo(0.0651, 4);
    expect(main.dots.length).toBeGreaterThan(5);
    if (address.includes('cockpit')) expect(depth.worlds.filter((w) => w.around && w.dots.length > 5), 'the car too').toHaveLength(1);
    if (address === 'mode=cockpit') {
      expect(await log(page)).not.toContain('bends it');
      const size = await page.evaluate(() => { const { outside: { width, height } } = (window.__fixture as never as { cabin: { outside: { width: number; height: number } } }).cabin; return [width, height]; });
      expect(size[0]! / size[1]!, 'a page that waits before it takes its new size gets the shape of an eye').toBeLessThan(1);
    }
    expect(errors).toEqual([]);
  });
}

for (const steps of [100, 0]) test(`each eye sees everything where it is at speed, too: ${steps ? 'in steps of a hundredth of a second' : 'with the clock'}`, async ({ page }) => {
  const errors = await open(page, `/?mode=composer&matrices=ahead&pace=10&steps=${steps}`);
  await enterVr(page);
  await page.waitForTimeout(2500);
  for (let k = 0; k < 2; k++) {
    const depth = await measure(page), main = depth.worlds.find((w) => w.main)!;
    expect(depth.worlds.filter((w) => !w.ok), JSON.stringify(main.dots)).toEqual([]);
    expect(main.dots.length).toBeGreaterThan(5);
    expect(main.dots.filter((d) => Math.abs(d.across) > 0.2 || d.off > 0.5).length, JSON.stringify(main.dots)).toBeLessThan(2);
  }
  expect(errors).toEqual([]);
});

for (const three of ['three', 'three-r150', 'three-r128']) test(`${three}: what the page draws about the middle of its picture is straight ahead of each eye, and gone from there on the page again`, async ({ page }) => {
  const errors = await open(page, `/?three=${three}&mode=composer&spot=on`), flat = await eyes(page, 'magenta');
  await enterVr(page);
  await expect.poll(async () => { const { left, right } = await eyes(page, 'magenta'); return Math.min(left.count, right.count) < 100 ? 0 : +(left.x - right.x).toFixed(2); }, { timeout: 20_000 }).toBeCloseTo(0.24, 1);
  await page.evaluate(() => window.__tab2vr.exit());
  await expect.poll(async () => { const { left, right } = await eyes(page, 'magenta'); return Math.abs(left.x - flat.left.x) + Math.abs(right.x - flat.right.x); }).toBeLessThan(0.02);
  expect(errors).toEqual([]);
});

for (const [name, address] of [['a cockpit', 'mode=cockpit&hands=move'], ['a cockpit, bent like a lens', 'mode=cockpit&bend=0.17&hands=move'], ['steps on the picture', 'mode=composer']] as const) {
  test(`seen right in every frame while the head moves: ${name}`, async ({ page }) => {
    const errors = await open(page, `/?${address}`);
    await enterVr(page);
    await page.waitForTimeout(2500);
    const look = (seconds: number) => page.evaluate((s) => (window as never as { __depthLive(s: number, o: object): Promise<LiveDepth> }).__depthLive(s, { dots: [[-6, 4, 6]], sides: [[-4, -9, 1], [12, -10, 1.4]] }), seconds);
    let depth = await look(14);
    if (depth.why.some((w) => w.includes('not seen'))) depth = await look(40); // a busy machine draws a few frames in a second
    expect(depth.why, JSON.stringify([depth.frames, depth.strands.map((s) => [s.world, s.distance, s.looks.length, s.single, s.hidden]), depth.notes])).toEqual([]);
    if (address.includes('cockpit')) expect(depth.strands.filter((s) => s.around && s.looks.length > 4).length, 'the car too').toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
}

// One dot alone is up to a pixel off in this small picture, and that is a quarter of a degree: the mean of several tells.
for (const [three, where, places] of [['three', 'at the side', [[25, -8], [26.3, -7], [27.6, -8], [28.9, -7], [30.2, -8]]], ['three-r150', 'above', [[-7.3, 25], [-4.1, 25], [-1.7, 25], [1.2, 25], [3.6, 25], [6.9, 25]]]] as const) {
  test(`${three}: what is near is as deep ${where} as in the middle of a picture that the page bends`, async ({ page }) => {
    const errors = await open(page, `/?three=${three}&mode=cockpit&bend=0.17`);
    await enterVr(page);
    await expect.poll(() => log(page), { timeout: 20_000 }).toContain('bends it like a lens');
    await page.waitForTimeout(3000);
    const depth = await page.evaluate((p) => (window as never as { __depth(o: object): Promise<Depth> }).__depth({ distances: [1], places: p }), places as never);
    const worlds = depth.worlds.filter((w) => w.dots.length);
    expect(worlds.map((w) => w.main || w.around), 'the world and the car').toEqual([true, true]);
    for (const { name, dots } of worlds) {
      expect(dots.length, name).toBeGreaterThan(3);
      for (const k of ['across', 'up'] as const) expect(Math.abs(dots.reduce((sum, d) => sum + d[k], 0) / dots.length), JSON.stringify([name, k, dots])).toBeLessThan(0.1);
    }
    expect(errors).toEqual([]);
  });
}

test('the slider of the page\'s lens is followed in VR, however soon it is moved again', async ({ page }) => {
  const errors = await open(page, '/?mode=cockpit&bend=0.17&hands=move');
  await enterVr(page);
  const strength = () => page.evaluate(() => Number(/x([\d.]+): both|picture: the page no longer/.exec((window.__tab2vr.report() as { log: string[] }).log.filter((l) => l.includes('picture: the page')).at(-1) ?? '')?.[1] ?? 0));
  const bend = (to: number) => page.evaluate((v) => { (window.__fixture as never as { cabin: { bend: { value: number } } }).cabin.bend.value = v; }, to);
  await expect.poll(strength, { timeout: 20_000 }).toBeGreaterThan(0.7);
  const first = await strength();
  await page.waitForTimeout(3000);
  await bend(0.3);
  await expect.poll(async () => Math.abs(await strength() - first), { timeout: 40_000 }).toBeGreaterThan(0.05);
  await bend(0); // at once, not after a while
  await expect.poll(strength, { timeout: 20_000 }).toBe(0);
  await bend(0.17);
  await expect.poll(async () => Math.abs(await strength() - first), { timeout: 20_000 }).toBeLessThan(0.03);
  expect(errors).toEqual([]);
});

for (const inside of [false, true]) test(`from a menu that goes through buffers to a game that is drawn straight to the screen, ${inside ? 'in' : 'before'} VR`, async ({ page }) => {
  const errors = await open(page, '/?mode=composer');
  const race = () => page.evaluate(() => { (window.__fixture as never as { race: boolean }).race = true; });
  if (!inside) { await race(); await page.waitForTimeout(300); }
  await enterVr(page);
  if (inside) { await page.waitForTimeout(1000); await race(); }
  await page.waitForTimeout(2500);
  const depth = await measure(page), main = depth.worlds.find((w) => w.main)!;
  expect(depth.worlds.filter((w) => !w.ok), JSON.stringify(depth.worlds.map((w) => [w.name, w.why, w.dots]))).toEqual([]);
  expect(main.dots.length).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

for (const [three, sun] of [['three', 'angle'], ['three', 'project'], ['three-r150', 'angle']] as const) {
  test(`${three}: a glare that the page draws around its sun (${sun}) is where each eye has the sun`, async ({ page }) => {
    const errors = await open(page, `/?three=${three}&mode=composer&sun=${sun}`);
    await enterVr(page);
    // Found out by the numbers changing: the head has to move.
    await page.evaluate(() => { let n = 0; setInterval(() => { const a = Math.sin(n++ / 20) * 0.1; window.__xrDevice.quaternion.set(0, Math.sin(a), 0, Math.cos(a)); }, 30); });
    await expect.poll(() => page.evaluate(() => Math.max(...(window as never as { __sunOff: number[] }).__sunOff)), { timeout: 20_000 }).toBeLessThan(0.002);
    expect(errors).toEqual([]);
  });
}

for (const three of ['three', 'three-r150']) {
  test(`${three}: what the water shows is taken from where the player looks in VR, not from where the page turns its camera`, async ({ page }) => {
    const errors = await open(page, `/?three=${three}&mode=hdr&mirror=looks`);
    const up = () => page.evaluate(() => (window.__fixture as never as { mirror: number[] }).mirror[1]!);
    expect(await up(), 'on the page').toBeCloseTo(-Math.sin(0.5), 2);
    await enterVr(page);
    await expect.poll(up, { message: 'level, as his head is' }).toBeCloseTo(0, 1);
    await page.evaluate(() => { (window as never as { __xrDevice: { quaternion: { set(...q: number[]): void } } }).__xrDevice.quaternion.set(Math.sin(0.15), 0, 0, Math.cos(0.15)); });
    await expect.poll(up, { message: 'and with it' }).toBeCloseTo(-Math.sin(0.3), 1);
    // The eye sees further down than up, and at his feet the water shows what is as high above him.
    const { lens, mirrorLens } = await page.evaluate(() => window.__fixture as never as { lens: number[]; mirrorLens: number[] });
    const top = (m: number[]) => (1 + m[9]!) / m[5]!, bottom = (m: number[]) => (1 - m[9]!) / m[5]!;
    expect(bottom(lens), 'uneven').toBeGreaterThan(top(lens) * 1.2);
    expect(top(mirrorLens), 'nothing is missing at his feet').toBeGreaterThan(bottom(lens) * 0.999);
    expect(errors).toEqual([]);
  });
}

for (const three of ['three', 'three-r150']) {
  test(`${three}: a page that asks where its player looks, for the water, does not turn him once more by his own turn`, async ({ page }) => {
    const errors = await open(page, `/?three=${three}&mode=hdr&mirror=looks`);
    const way = () => page.evaluate(() => (window.__fixture as never as { mirror: number[] }).mirror);
    await enterVr(page);
    await expect.poll(async () => (await way())[1]!, { message: 'the water is his by now' }).toBeCloseTo(0, 1);
    await page.evaluate(() => {
      const { rig } = window.__tab2vr as never as { rig: { follow(...a: unknown[]): void; world: { elements: number[] } } }, { follow } = rig, places: number[][] = [];
      rig.follow = function (...a) { follow.apply(this, a); places.push(rig.world.elements.slice()); };
      Object.assign(window, { __places: places });
      const d = window.__xrDevice;
      d.position.x += 0.3;
      d.quaternion.set(0, Math.sin(0.15), 0, Math.cos(0.15));
    });
    await expect.poll(async () => (await way())[0]!, { message: 'as far as his head' }).toBeCloseTo(-Math.sin(0.3), 2);
    // The page's camera stands still: so does the ground under him, however often he is placed on it in a frame.
    await page.waitForFunction(() => (window as never as { __places: number[][] }).__places.length > 20);
    const far = await page.evaluate(() => {
      const all = (window as never as { __places: number[][] }).__places, first = all[0]!;
      return { times: all.length, most: Math.max(...all.map((m) => Math.max(...m.map((v, i) => Math.abs(v - first[i]!))))) };
    });
    expect(far.times).toBeGreaterThan(10);
    expect(far.most, 'nobody has moved the ground').toBeLessThan(0.001);
    const ahead = await page.evaluate(() => (window.__fixture as never as { ahead: number[] }).ahead[0]!);
    expect(ahead, 'where the page is to steer him is its own matter').toBeCloseTo(0, 3);
    expect(errors).toEqual([]);
  });
}
