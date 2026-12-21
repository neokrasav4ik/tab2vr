import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { withDepthRange } from '../../src/core/eye-frames';
import { clip, placeOf, strokes } from '../../src/core/marks';

describe('marks', () => {
  it('finds where the page has put an element', () => {
    expect(placeOf('translate3d(12.5px, -3px, 0px) rotate(45deg)')).toEqual({ x: 12.5, y: -3 });
    expect(placeOf('translate(7px, 8px)')).toEqual({ x: 7, y: 8 });
    expect(placeOf('')).toBeNull();
    expect(placeOf('rotate(45deg)')).toBeNull();
  });

  it('draws every shape around its middle', () => {
    for (const [shape, n] of [['plus', 2], ['box', 4], ['corners', 8]] as const) {
      const all = strokes(shape, 100, 50, 40, 2);
      expect(all).toHaveLength(n);
      expect([Math.min(...all.map((r) => r.x)), Math.max(...all.map((r) => r.x + r.w))], shape).toEqual([80, 120]);
      expect([Math.min(...all.map((r) => r.y)), Math.max(...all.map((r) => r.y + r.h))], shape).toEqual([30, 70]);
    }
  });

  it('stays inside the picture of its eye', () => {
    expect(clip({ x: -5, y: 10, w: 10, h: 2 }, 100, 100)).toEqual({ x: 0, y: 10, w: 5, h: 2 });
    expect(clip({ x: 95, y: 99, w: 10, h: 2 }, 100, 100)).toEqual({ x: 95, y: 99, w: 5, h: 1 });
    expect(clip({ x: 120, y: 10, w: 10, h: 2 }, 100, 100)).toBeNull();
  });
});

it("a headset's projection gets the page's near and far", () => {
  const headset = new PerspectiveCamera(90, 1, 0.1, 1000), page = new PerspectiveCamera(90, 1, 1, 15000);
  withDepthRange(headset.projectionMatrix, 1, 15000);
  const p = new Vector3(3, 4, -200);
  expect(p.clone().applyMatrix4(headset.projectionMatrix).z).toBeCloseTo(p.clone().applyMatrix4(page.projectionMatrix).z, 6);
});
