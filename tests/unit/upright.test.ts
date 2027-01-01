import { describe, expect, it } from 'vitest';
import { Upright } from '../../src/core/upright';

/** A page with this lens, by the shape that it is told; how often it is told one. */
const play = (lens: (shape: number, frame: number) => number, size: [number, number] = [1000, 1070], frames = 600) => {
  const u = new Upright(lens(16 / 9, 0));
  let told = 1;
  for (let i = 0; i < frames; i++) { const [w, h] = u.shape(...size); if (u.see(lens(w / h, i), size[0] / size[1])) told++; }
  return { on: u.on, told };
};

describe('a page that takes an eye for a phone held upright', () => {
  it('is told a square, and keeps it', () => { expect(play((s) => (1 / s > 1.05 ? 86 : 74))).toEqual({ on: true, told: 2 }); });
  it('also one whose lens goes there slowly', () => {
    let now = 74;
    expect(play((s) => (now += ((1 / s > 1.05 ? 86 : 74) - now) * 0.15))).toEqual({ on: true, told: 2 });
  });
  it('one with the same lens everywhere is left alone', () => { expect(play(() => 60)).toEqual({ on: false, told: 1 }); });
  it('one that always sees as much to the sides gets the shape of the eye back', () => { expect(play((s) => (2 * Math.atan(0.6 / s) * 180) / Math.PI)).toEqual({ on: false, told: 3 }); });
  it('one that changes its lens by itself gets it back', () => { expect(play((_, i) => (i ? 40 : 60))).toEqual({ on: false, told: 3 }); });
  it('a lens that changes long after is no matter', () => { expect(play((_, i) => (i > 200 ? 40 : 60))).toEqual({ on: false, told: 1 }); });
  it('an eye that is wider than high, or much higher, is told as it is', () => {
    expect(play((s) => (s < 1.2 ? 86 : 74), [1100, 1000])).toEqual({ on: false, told: 1 });
    expect(play((s) => (s < 1 ? 86 : 74), [1000, 1500])).toEqual({ on: false, told: 1 });
  });
  it('keeps as many pixels', () => {
    const u = new Upright(74);
    u.on = true;
    const [w, h] = u.shape(1000, 1070);
    expect(w * h).toBeCloseTo(1_070_000);
    expect(w).toBe(h);
  });
});
