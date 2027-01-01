import { describe, expect, it } from 'vitest';
import { bands, enlarge, glowsOf, hangs, Letters, onSheet, overlap, piecesOf, place, soften, sumOf, keepWhole } from '../../src/core/hud-pieces';
import { halves } from '../../src/core/small-copy';
import { sameness } from '../../src/core/ui-mirror';

const eye = { w: 2150, h: 2304 }, page = { w: 1280, h: 720 }, now = 720 / 2304;
const map = { x: 60, y: 1950, w: 230, h: 260 }, speed = { x: 1820, y: 1950, w: 270, h: 280 }, title = { x: 50, y: 50, w: 420, h: 80 };

describe('what is on a canvas', () => {
  const grid = (...boxes: number[][]) => { const g = new Uint8Array(400); for (const [l, t, r, b] of boxes as [number, number, number, number][]) for (let y = t; y < b; y++) for (let x = l; x < r; x++) g[y * 20 + x] = 1; return g; };
  it('two corners are two pieces, letters next to each other are one', () => {
    expect(piecesOf(grid([0, 0, 2, 2], [4, 0, 5, 1], [15, 15, 20, 20]), 20)).toEqual([{ x: 0, y: 0, w: 5, h: 2 }, { x: 15, y: 15, w: 5, h: 5 }]);
  });
  it('something inside a frame belongs to it', () => {
    expect(piecesOf(grid([0, 0, 20, 1], [0, 19, 20, 20], [0, 0, 1, 20], [19, 0, 20, 20], [9, 9, 11, 11]), 20)).toHaveLength(1);
  });
  it('nothing', () => { expect(piecesOf(grid(), 20)).toEqual([]); });
});

describe('a HUD made for an eye', () => {
  it('its letters get large enough to read', () => {
    const k = enlarge([map, speed, title], eye, page, now, 13);
    expect(13 * now * k).toBeCloseTo(14);
  });
  it('each piece stays at its edge, and they are apart', () => {
    const k = enlarge([map, speed, title], eye, page, now, 13), [m, s, t] = [map, speed, title].map((p) => place(p, eye, page, now * k));
    expect(m!.x).toBeLessThan(100);
    expect(s!.x + s!.w).toBeGreaterThan(1180);
    expect(m!.y + m!.h).toBeGreaterThan(600);
    expect(t!.y).toBeLessThan(100);
    expect(overlap(m!, t!) || overlap(m!, s!)).toBe(false);
  });
  it('only as large as there is room', () => {
    const wide = { ...map, w: 900 }, k = enlarge([wide], eye, page, now, 5);
    expect(k).toBeGreaterThan(1);
    expect(wide.w * now * k).toBeLessThanOrEqual(1280 * 0.36);
    expect(enlarge([map], eye, page, now, 13, [{ x: 100, y: 500, w: 900, h: 200 }]), 'a text of the page is there').toBeLessThan(enlarge([map], eye, page, now, 13));
  });
  it('stays as it is: letters that can be read, a frame around everything', () => {
    expect(enlarge([map], eye, page, now, 60)).toBe(1);
    expect(enlarge([{ x: 1, y: 1, w: 2148, h: 2302 }], eye, page, now, 13)).toBe(1);
  });
  it('a mark in the middle of the view hangs on no edge', () => {
    expect(hangs({ x: 1000, y: 1100, w: 100, h: 100 }, eye)).toBe(false);
    expect(hangs({ x: 900, y: 40, w: 300, h: 60 }, eye)).toBe(true);
  });
});

it('how large the letters on a canvas are', () => {
  let at = 0;
  const ctx = { font: '700 20px Arial', globalAlpha: 1, scale: 1.25, drawn: 0, getTransform() { return { c: 0, d: this.scale }; }, fillText() { this.drawn++; } };
  const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement, letters = new Letters(canvas, () => at), draw = (font: string, text: string) => { ctx.font = font; (ctx.fillText as unknown as (t: string, x: number, y: number) => void)(text, 0, 0); };
  expect(letters.smallest).toBe(0);
  draw('700 20px Arial', 'KM/H');
  draw('800 10px Arial', '7');
  expect(letters.smallest, 'marks on a dial are not for reading').toBe(25);
  at = 10_000;
  draw('800 10px Arial', '7');
  expect(letters.smallest).toBe(12.5);
  expect(ctx.drawn).toBe(3);
  letters.dispose();
  draw('800 4px Arial', 'small');
  expect(letters.smallest).toBe(12.5);
});

it('a picture that leads back to itself, as React makes them, can be compared', () => {
  const canvas: Record<string, unknown> = {};
  canvas['__reactFiber$x'] = { stateNode: canvas };
  const at = (x: number) => sameness({ pictures: [{ canvas, x, src: 'a.png' }] });
  expect(at(1)).toBe(at(1));
  expect(at(1)).not.toBe(at(2));
});

it('pieces on one sheet do not touch each other, and it is not much larger than they are', () => {
  const sizes = [{ w: 300, h: 40 }, { w: 250, h: 220 }, { w: 220, h: 255 }, { w: 700, h: 48 }], { at, sheet } = onSheet(sizes);
  const placed = sizes.map((s, i) => ({ ...s, ...at[i]! }));
  placed.forEach((a, i) => placed.forEach((b, k) => { if (k > i) expect(overlap(a, b)).toBe(false); }));
  for (const p of placed) { expect(p.x + p.w).toBeLessThanOrEqual(sheet.w); expect(p.y + p.h).toBeLessThanOrEqual(sheet.h); }
  expect(sheet.w * sheet.h).toBeLessThan(700 * 400);
});

it('a canvas is made small by half at a time', () => {
  expect(halves(2150, 2304, 96, 96)).toEqual([[1075, 1152], [538, 576], [269, 288], [135, 144], [96, 96]]);
  expect(halves(100, 50, 96, 96)).toEqual([[96, 96]]);
});

it('a changed pixel is a changed picture, but not one next to it', () => {
  const pixels = new Uint32Array(100), part = { x: 2, y: 2, w: 4, h: 4 }, was = sumOf(pixels, 10, part);
  pixels[9] = 5;
  expect(sumOf(pixels, 10, part)).toBe(was);
  pixels[33] = 5;
  expect(sumOf(pixels, 10, part)).not.toBe(was);
});

it('a large picture is looked at in steps, and its number is the same', () => {
  const width = 2048, part = { x: 3, y: 1, w: 2000, h: 1100 }, pixels = Uint32Array.from({ length: width * 1152 }, (_, i) => i * 31);
  const steps = bands(part);
  expect(steps.length).toBeGreaterThan(4);
  expect(steps.reduce((n, b) => n + b.h, 0)).toBe(part.h);
  let sum: number | undefined;
  for (const { y, h } of steps) sum = sumOf(pixels, width, { ...part, y: part.y + y, h }, sum);
  expect(sum).toBe(sumOf(pixels, width, part));
});

describe('a light that shines in over the edge of the canvas', () => {
  const wound = (x: number, y: number) => (y >= 40 && y < 70 ? Math.max(0, 180 - x * 14) : 0);
  it('is found at the edge where it is', () => {
    expect(glowsOf(wound, 96, 96)).toEqual([{ side: 'left', at: 40, end: 70 }]);
    expect(glowsOf((x, y) => wound(89 - x, y), 90, 96)).toEqual([{ side: 'right', at: 40, end: 70 }]);
    expect(glowsOf((x, y) => wound(95 - y, x), 96, 96)).toEqual([{ side: 'bottom', at: 40, end: 70 }]);
  });
  it('plates, letters, and what covers all of it are none', () => {
    expect(glowsOf((x, y) => (x < 8 && y < 30 ? 180 : 0), 96, 96)).toEqual([]);
    expect(glowsOf((x, y) => (y < 30 ? [180, 180, 90][x] ?? 0 : 0), 96, 96)).toEqual([]);
    expect(glowsOf((x) => (x > 1 && x < 9 ? 255 : 0), 96, 96)).toEqual([]);
    expect(glowsOf(() => 120, 96, 96)).toEqual([]);
  });
  it('ends softly there, and a letter in front of it stays', () => {
    const w = 120, pixels = new Uint8ClampedArray(w * 100 * 4).fill(150);
    pixels[(50 * w + 21) * 4 + 3] = 255; // a letter
    soften(pixels, w, { x: 20, y: 0, w: 100, h: 100 }, { x: 0, y: 0, w: 200, h: 200 }, { w: 1000, h: 200 }, [{ side: 'left', at: 40, end: 160 }]);
    const alpha = (x: number, y: number) => pixels[(y * w + x) * 4 + 3];
    expect(alpha(20, 60)).toBe(0);
    expect(alpha(28, 60)).toBeGreaterThan(50);
    expect(alpha(28, 60)).toBeLessThan(80);
    expect([alpha(50, 60), alpha(20, 10), alpha(19, 60), alpha(21, 50)]).toEqual([150, 150, 150, 255]);
    expect(pixels[(60 * w + 20) * 4]).toBe(150);
    for (let y = 1; y < 100; y++) expect(Math.abs(alpha(20, y)! - alpha(20, y - 1)!)).toBeLessThan(25); // no line where it begins
  });
});

describe('a canvas with marks on things of the world', () => {
  const GRID = 96, cells = (...rects: Array<[number, number, number, number]>) => { const c = new Uint8Array(GRID * GRID); for (const [x, y, w, h] of rects) for (let v = y; v < y + h; v++) c.fill(1, v * GRID + x, v * GRID + x + w); return c; };
  const box: [number, number, number, number] = [60, 42, 12, 8], mark: [number, number, number, number] = [73, 44, 6, 6];
  const count = (c: Uint8Array) => c.reduce((n, v) => n + v, 0);
  it('a readout stays when a mark comes up to it', () => {
    const alone = cells(box), stood = keepWhole(alone.slice(), alone, [{ x: 60, y: 42, w: 12, h: 8 }], []), steady = cells(box);
    expect(stood).toHaveLength(1);
    expect(keepWhole(steady, cells(box, mark), [{ x: 60, y: 42, w: 19, h: 8 }], stood)).toEqual(stood);
    expect(steady).toEqual(cells(box));
  });
  it('a name that has gone less far than it is wide is a mark, all of it', () => {
    const steady = cells([48, 58, 3, 6]);
    expect(keepWhole(steady, cells([45, 58, 6, 6]), [{ x: 45, y: 58, w: 6, h: 6 }], [])).toEqual([]);
    expect(count(steady)).toBe(0);
  });
  it('a panel on the edge that gets larger stays one', () => {
    const steady = cells([1, 2, 20, 20]), now = cells([1, 2, 30, 25]);
    keepWhole(steady, now, [{ x: 1, y: 2, w: 30, h: 25 }], []);
    expect(steady).toEqual(now);
  });
});
