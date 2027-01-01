import { describe, expect, it } from 'vitest';
import { Matrix4 } from 'three';
import { growOf, LensNews, reachOf, shaded, straightAhead } from '../../src/core/gpu-lens';
import { partOf } from '../../src/core/gpu-canvas';
import { SPOTS } from '../../src/core/lens-check';

const eye = (m: number) => { const p = new Matrix4().makePerspective(-1, 1, 1, -1, 0.1, 100); p.elements[8] = m; p.elements[9] = -0.2; return { matrixWorld: new Matrix4(), projectionMatrix: p }; };
const bulge = { strength: 1.4, bend: { a: 0.7, x: 0.2, y: 0.1 } }, none = { strength: 0, bend: { a: 1, x: 0, y: 0 } };

describe('a page on WebGPU that bends its picture', () => {
  it('draws so much more of the world that its edges are not empty', () => {
    expect(reachOf(bulge.bend)).toBeCloseTo(0.8);
    expect(reachOf({ a: 1.1, x: 0.1, y: 0.1 })).toBe(1);
    expect(reachOf({ a: 1, x: -0.1, y: -0.2 })).toBeCloseTo(0.7);
  });

  it('what the eye sees is a part of a picture that looks straight ahead', () => {
    for (const m of [-0.25, 0.25]) {
      const e = eye(m), k = 0.8, wide = straightAhead(e, k), [left, top, w, h] = partOf(e.projectionMatrix);
      for (const [x, y] of [[0, 0], [1, -0.4], [-0.6, 0.7]] as const) { // tangents
        const own = [(x * e.projectionMatrix.elements[0]! - m + 1) / 2, (1 - (y * e.projectionMatrix.elements[5]! + 0.2)) / 2] as const;
        const shown = [left + own[0] * w, top + own[1] * h] as const, drawn = [(shown[0] * 2 - 1) * k, (1 - shown[1] * 2) * k] as const;
        expect(drawn[0]).toBeCloseTo(x * wide.projectionMatrix.elements[0]!);
        expect(drawn[1]).toBeCloseTo(y * wide.projectionMatrix.elements[5]!);
      }
      expect(wide.projectionMatrix.elements.slice(8, 10)).toEqual([0, 0]);
    }
    const [x, y] = growOf([eye(-0.25), eye(0.25)], 0.8, 2000, 2000);
    expect(x).toBeCloseTo(1.25 / 0.8);
    expect(y).toBeCloseTo(1.2 / 0.8);
    expect(growOf([eye(0.25)], 0.4, 4000, 4000)[0] * 4000).toBeLessThanOrEqual(8192);
  });

  it('is believed when two looks show the same, and a blow is not a lens', () => {
    const news = new LensNews();
    expect([news.due(), news.due(), news.due()]).toEqual([false, false, true]);
    news.sent();
    expect(news.due()).toBe(false);
    expect(news.take(bulge)).toBe(false);
    expect(news.take(none)).toBe(false); // gone again
    expect(news.bend).toBeNull();
    news.take(bulge);
    expect(news.take(bulge)).toBe(true);
    expect(news.bend).toEqual(bulge.bend);
    news.take(null); // a dark picture says nothing
    expect(news.bend).toEqual(bulge.bend);
    news.take(none);
    expect(news.take(none)).toBe(true);
    expect(news.bend).toBeNull();
  });

  it('is not looked for again and again where there is none', () => {
    const news = new LensNews(), looks = (frames: number, shown: typeof none | null) => { let n = 0; for (let i = 0; i < frames; i++) if (news.due()) { n++; news.sent(); news.take(shown); } return n; };
    expect(looks(10_000, none)).toBe(1);
    news.changed();
    expect(looks(10_000, none)).toBe(1);
    news.again(); // its menu has been open: what comes with one may come slowly
    expect(looks(10_000, none)).toBe(3);
    news.again();
    expect(looks(100_000, null)).toBeLessThan(9);
    news.again();
    expect(looks(100, bulge)).toBe(4); // two to believe it, one with the new lenses, and one for what comes slowly
    expect(looks(10_000, bulge)).toBeGreaterThan(3); // the page may set it otherwise
  });

  it('a page that darkens one side of its picture gets even lenses too, as long as it does', () => {
    const news = new LensNews();
    expect([news.take(none, true), news.take(null, true)]).toEqual([false, true]);
    expect([news.bend, reachOf(news.bend!)]).toEqual([{ a: 1, x: 0, y: 0 }, 1]);
    expect(news.take(none, true)).toBe(false);
    expect([news.take(none), news.take(none), news.bend]).toEqual([false, true, null]);
    news.take(bulge, true); news.take(bulge, true);
    expect(news.bend, 'a lens stays one').toEqual(bulge.bend);
  });

  it('one side is darker: steadily across the picture, and not by a hand, a glow or dark corners', () => {
    const side = 256, dark = new Uint8Array(side * side * 4).fill(10);
    const see = (light: (x: number, y: number) => number) => {
      const lit = dark.slice();
      for (const [x, y] of SPOTS) for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) {
        const k = ((Math.round((y + 1) * side / 2) + j) * side + Math.round((x + 1) * side / 2) + i) * 4;
        lit.fill(10 + 200 * light(x, y), k, k + 3);
      }
      return shaded(lit, dark);
    };
    expect(see((x) => Math.min(1, 0.15 + Math.max(0, x + 0.6) * 1.2)), 'from the left').toBe(true);
    expect(see((x) => Math.min(1, 0.15 + Math.max(0, 0.6 - x) * 1.2)), 'from the right').toBe(true);
    expect(see(() => 1)).toBe(false);
    expect(see((x, y) => 1 / (1 + x * x + y * y) ** 2), 'corners').toBe(false);
    expect(see((x) => (x < -0.5 ? 0.1 : 1)), 'a hand').toBe(false);
    expect(see((x) => 0.9 + x * 0.1), 'hardly').toBe(false);
    expect(see(() => 0), 'nothing to be seen: brighter').toBe(4);
    expect(see(() => 1.2), 'white, whatever the shade: darker').toBe(0.25);
  });
});
