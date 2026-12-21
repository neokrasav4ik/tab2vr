import { expect, type Page } from '@playwright/test';
import type { XRDevice } from 'iwer';
import type { Tab2VR } from '../../src/core';

declare global {
  interface Window {
    __tab2vr: Tab2VR;
    __xrDevice: XRDevice;
    __fixture?: { frames: number; connected: number; pressed: number[]; axes: number[] };
  }
}

export const frames = (page: Page) => page.evaluate(() => window.__fixture?.frames ?? 0);
export const xrFrames = (page: Page) => page.evaluate(() => window.__tab2vr.frameStats.frames);

export async function enterVr(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Enter VR' }).click();
  await expect.poll(() => xrFrames(page)).toBeGreaterThan(10);
}

export interface Blob { count: number; x: number }

/** Where a colour is in each half of the screen: x is the average position within the half, 0…1. */
export async function eyes(page: Page, color: 'red' | 'yellow' | 'magenta' | 'cyan'): Promise<{ left: Blob; right: Blob }> {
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
    const out = [{ count: 0, x: 0 }, { count: 0, x: 0 }];
    for (let y = 60; y < c.height; y++) { // below the panel
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const [r, g, b] = [px[i]! > 110, px[i + 1]! > 110, px[i + 2]! > 110];
        const low = (v: number) => v < 60;
        const hit = name === 'red' ? r && low(px[i + 1]!) && low(px[i + 2]!)
          : name === 'yellow' ? r && g && low(px[i + 2]!)
          : name === 'cyan' ? px[i + 1]! > 180 && px[i + 2]! > 180 && low(px[i]!) // not the panel's blue
          : r && b && low(px[i + 1]!);
        if (!hit) continue;
        const o = out[x < half ? 0 : 1]!;
        o.count++;
        o.x += (x % half) / half;
      }
    }
    for (const o of out) if (o.count) o.x /= o.count;
    return { left: out[0]!, right: out[1]! };
  }, [png, color] as const);
}
