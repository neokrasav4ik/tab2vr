import { expect, test, type Page } from '@playwright/test';
import type { Depth, LiveDepth } from './depth-probe';
import { enterVr as enter, frames, putCardsAway, sameSharpness } from './helpers';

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
for (const three of ['three', 'three-r150']) for (const [name, address] of [['one world', 'mode=hdr'], ['steps on the picture', 'mode=composer'], ['a cockpit', 'mode=cockpit'], ['a cockpit, bent like a lens', 'mode=cockpit&bend=0.17']] as const) {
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
