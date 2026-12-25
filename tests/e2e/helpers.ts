import { expect, type Locator, type Page } from '@playwright/test';
import type { XRDevice } from 'iwer';
import type { Tab2VR } from '../../src/core';

declare global {
  interface Window {
    __tab2vr: Tab2VR;
    __xrDevice: XRDevice;
    __fixture?: { frames: number; connected: number; pressed: number[]; axes: number[]; events: string[]; loading?: boolean; portrait?: boolean; warming?: boolean; astray?: boolean; waits?: boolean; worlds?: number; prepare?: () => void; trail?: (much: number) => void; close?: () => void };
  }
}

export const frames = (page: Page) => page.evaluate(() => window.__fixture?.frames ?? 0);
export const xrFrames = (page: Page) => page.evaluate(() => window.__tab2vr.frameStats.frames);

/** Before the page opens: the picture keeps the size of the eye, however quick the graphics card is. */
export const sameSharpness = (page: Page) => page.addInitScript(() => localStorage.setItem('tab2vr.settings', JSON.stringify({ autoSharp: false })));

export async function enterVr(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Enter VR' }).click();
  await expect.poll(() => xrFrames(page)).toBeGreaterThan(10);
}

export interface Blob { count: number; x: number; y: number }

/** The pictures of the controllers have letters and icons in all colours. They are tested in buttons.spec.ts, everywhere else they are in the way. */
export async function putCardsAway(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const t = window.__tab2vr as unknown as { help: { draw(): void; drawDirect(): null } | null; presenting: boolean; frameStats: { frames: number } };
    if (!t.help || !t.presenting || Object.hasOwn(t.help, 'draw')) return;
    t.help.draw = () => {};
    t.help.drawDirect = () => null;
    for (const end = t.frameStats.frames + 2, last = performance.now() + 2000; t.presenting && t.frameStats.frames < end && performance.now() < last;) await new Promise((r) => setTimeout(r, 10));
  });
}

/** Where a colour is in each half of the screen: x and y are the average position within the half, 0…1; y grows downwards. */
export async function eyes(page: Page, color: 'red' | 'yellow' | 'magenta' | 'cyan' | 'white', cards = false): Promise<{ left: Blob; right: Blob }> {
  if (!cards) await putCardsAway(page);
  const png = (await page.screenshot()).toString('base64');
  return page.evaluate(async ([data, name]) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const { data: px } = ctx.getImageData(0, 0, c.width, c.height);
    const half = c.width / 2;
    const out = [{ count: 0, x: 0, y: 0 }, { count: 0, x: 0, y: 0 }];
    for (let y = 80; y < c.height; y++) { // below the panel
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const [r, g, b] = [px[i]! > 110, px[i + 1]! > 110, px[i + 2]! > 110];
        const low = (v: number) => v < 60;
        const hit = name === 'red' ? r && low(px[i + 1]!) && low(px[i + 2]!)
          : name === 'yellow' ? r && g && low(px[i + 2]!)
          : name === 'cyan' ? px[i + 1]! > 180 && px[i + 2]! > 180 && low(px[i]!) // not the panel's blue
          : name === 'white' ? Math.min(px[i]!, px[i + 1]!, px[i + 2]!) > 245
          : r && b && low(px[i + 1]!);
        if (!hit) continue;
        const o = out[x < half ? 0 : 1]!;
        o.count++;
        o.x += (x % half) / half;
        o.y += y / c.height;
      }
    }
    for (const o of out) if (o.count) { o.x /= o.count; o.y /= o.count; }
    return { left: out[0]!, right: out[1]! };
  }, [png, color] as const);
}

/** At least so long, and at least so many frames of the headset: on a busy machine a frame may take longer than a press. */
async function pass(page: Page, ms: number, count: number): Promise<void> {
  const session = () => page.evaluate(() => { const t = window.__tab2vr; return { on: t.presenting, frames: t.frameStats.frames }; });
  const from = await session();
  await page.waitForTimeout(ms);
  for (const end = Date.now() + 5000; from.on && Date.now() < end;) {
    const now = await session();
    if (!now.on || now.frames < from.frames || now.frames >= from.frames + count) return; // or the press has ended VR
    await page.waitForTimeout(20);
  }
}

type Hand = 'left' | 'right';
export const button = (page: Page, id: string, value: number, hand: Hand = 'right') =>
  page.evaluate(([h, i, v]) => window.__xrDevice.controllers[h]!.updateButtonValue(i, v), [hand, id, value] as const);

/** Aims a controller at a point of the page, as it is shown on the screen in VR. The head must look straight ahead; it may stand anywhere. */
export async function aim(page: Page, x: number, y: number, hand: Hand = 'right'): Promise<void> {
  await page.evaluate(([h, px, py]) => {
    const c = window.__xrDevice.controllers[h]!;
    const head = window.__xrDevice.position;
    const side = h === 'left' ? -0.2 : 0.2;
    // three.js reports the head where the left eye is, and the screen hangs in front of that point.
    const { ui: { screen } } = window.__tab2vr as unknown as { ui: { screen: { pos: { x: number }; point(x: number, y: number): [number, number, number] } } };
    const p = screen.point(px / innerWidth, py / innerHeight);
    const d = [p[0] + screen.pos.x - head.x - side, p[1] + 0.3, p[2]] as const;
    c.position.set(head.x + side, head.y - 0.3, head.z);
    const yaw = Math.atan2(-d[0], -d[2]), pitch = Math.atan2(d[1], Math.hypot(d[0], d[2]));
    const [sy, cy, sp, cp] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(pitch / 2), Math.cos(pitch / 2)];
    c.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp);
  }, [hand, x, y] as const);
  await pass(page, 400, 12); // the ray is smoothed
}

export async function aimAt(page: Page, target: Locator, hand: Hand = 'right'): Promise<void> {
  await target.evaluate((e) => { if (e.closest('.rows')) e.scrollIntoView({ block: 'nearest' }); }); // our settings are a long list
  const b = (await target.boundingBox())!;
  await aim(page, b.x + b.width / 2, b.y + b.height / 2, hand);
}

export async function pull(page: Page, hand: Hand = 'right'): Promise<void> {
  await button(page, 'trigger', 1, hand);
  await pass(page, 100, 2);
  await button(page, 'trigger', 0, hand);
  await pass(page, 100, 2);
}

/** Before the page opens: who has asked for each shader. */
export const noteShaders = (page: Page) => page.addInitScript(() => {
  Error.stackTraceLimit = 80;
  const made: string[] = Object.assign(window, { __made: [] as string[] }).__made, note = () => { made.push(new Error().stack ?? ''); };
  const { linkProgram } = WebGL2RenderingContext.prototype;
  WebGL2RenderingContext.prototype.linkProgram = function (p) { note(); linkProgram.call(this, p); };
  if (!('GPUDevice' in window)) return;
  const { createRenderPipeline } = GPUDevice.prototype;
  GPUDevice.prototype.createRenderPipeline = function (d) { note(); return createRenderPipeline.call(this, d); };
});

/** The screen with the menu is shown, and its shader has been made in the first frame in VR. After `noteShaders`. */
export async function expectReadyMenu(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => !!(window.__tab2vr as unknown as { ui: { visible: unknown } }).ui.visible), 'the screen is there').toBe(true);
  await page.waitForTimeout(300);
  const made = (await page.evaluate(() => (window as unknown as { __made: string[] }).__made)).filter((s) => /VrScreen|OverPictures/.test(s));
  expect(made.filter((s) => /\.prepare/.test(s)).length, 'made in the first frame').toBeGreaterThan(0);
  expect(made.filter((s) => !/\.prepare/.test(s))).toEqual([]);
}
