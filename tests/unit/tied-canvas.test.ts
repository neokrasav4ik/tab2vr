import { describe, expect, it } from 'vitest';
import { TiedCanvases, wentTo, type Through } from '../../src/core/tied-canvas';

const LENS = [1, 0, 0, 0, 0, 1.8, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0];
const turned = (yaw: number): Through => ({ world: [Math.cos(yaw), 0, -Math.sin(yaw), 0, 0, 1, 0, 0, Math.sin(yaw), 0, Math.cos(yaw), 0, 5, 6, 7, 1], lens: LENS });
const SIZE = 96, canvas = {} as HTMLCanvasElement;
type Box = { x: number; y: number; w: number; h: number };
const fill = (all: readonly Box[]) => { const f = new Uint8Array(SIZE * SIZE); for (const b of all) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (x >= 0 && x < SIZE) f[y * SIZE + x] = 1; return f; };
const SPEED: Box = { x: 4, y: 80, w: 10, h: 6 }, MESSAGE: Box = { x: 40, y: 20, w: 16, h: 3 };
/** A ring on something straight ahead of the first look. */
const ring = (yaw: number): Box => { const [x, y] = wentTo([0.5, 0.5], turned(0), turned(yaw))!; return { x: Math.round(x * SIZE) - 2, y: Math.round(y * SIZE) - 2, w: 4, h: 4 }; };
const play = (pieces: (yaw: number, i: number) => Box[], yaws: readonly number[]) => {
  const t = new TiedCanvases(SIZE);
  yaws.forEach((yaw, i) => { const all = pieces(yaw, i); t.note(canvas, fill(all), all, turned(yaw), i * 200); });
  return t;
};
const SWEEP = Array.from({ length: 20 }, (_, i) => 0.35 * Math.sin(i / 3));

describe('a canvas with marks on things of the world', () => {
  it('a far thing goes the other way when the view turns', () => {
    const [x, y] = wentTo([0.5, 0.5], turned(0), turned(0.2))!; // to the left: it is on the right now
    expect(x).toBeCloseTo(0.5 + Math.tan(0.2) / 2);
    expect(y).toBeCloseTo(0.5);
    expect(wentTo([0.5, 0.5], turned(0), turned(Math.PI))).toBeNull();
  });
  it('is known by a mark that goes with the world', () => {
    expect(play((yaw) => [SPEED, ring(yaw)], SWEEP).is(canvas)).toBe(true);
  });
  it('instruments, a message, and what moves on its own are none', () => {
    expect(play(() => [SPEED, MESSAGE], SWEEP).is(canvas)).toBe(false);
    expect(play((_, i) => [SPEED, { x: 10 + i * 3, y: 40, w: 4, h: 4 }], SWEEP).is(canvas)).toBe(false);
    expect(play((yaw) => [SPEED, ring(yaw)], SWEEP.map(() => 0)).is(canvas)).toBe(false); // the view has not turned yet
  });
  it('only what stays in its place is an instrument, also while a mark passes over the edge', () => {
    const t = play((yaw) => [SPEED, ring(yaw)], SWEEP), edge: Box = { x: 2, y: 40, w: 4, h: 4 }, now = fill([SPEED, edge]);
    const steady = t.steady(canvas, now);
    expect(steady[82 * SIZE + 8]).toBe(1);
    expect(steady[41 * SIZE + 3]).toBe(0);
  });
  it('a wider lens for those who place the marks shows in how far they go to the side', () => {
    const t = new TiedCanvases(SIZE), wide = { ...turned(0), lens: LENS.map((v, i) => (i === 0 || i === 5 ? v / 2 : v)) }, before = { through: turned(0), pieces: [{ x: 64, y: 56, w: 8, h: 4 }] };
    expect(t.moved(before, wide, [{ x: 54, y: 56, w: 8, h: 4 }])).toBe(true); // a name below its thing: that one is as high as the middle
    expect(t.moved(before, wide, before.pieces)).toBe(false);
    expect(t.moved({ ...before, pieces: [{ x: 45, y: 56, w: 8, h: 4 }] }, wide, [{ x: 45, y: 56, w: 8, h: 4 }])).toBeNull(); // it would not go to the side anyway
  });
});
