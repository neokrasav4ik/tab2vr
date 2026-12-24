import { describe, expect, it } from 'vitest';
import { hudPlace, hudSize } from '../../src/core/drawn-hud';

describe('a HUD drawn with three.js', () => {
  it('has the shape that the page lays it out for, and no more pixels than are seen', () => {
    expect(hudSize({ w: 1344, h: 1440 })).toEqual({ w: 1344, h: 1440 });
    expect(hudSize({ w: 2688, h: 2880 })).toEqual({ w: 1344, h: 1440 });
  });
  it('keeps its shape, is larger than as tall as the screen, and never wider', () => {
    const screen = { width: 3.2, height: 1.8 }, shape = ({ w, h }: { w: number; h: number }) => (w * screen.width) / (h * screen.height);
    expect(hudPlace(1, screen).h).toBe(1.3);
    for (const s of [0.9, 1, 16 / 9, 32 / 9]) { const at = hudPlace(s, screen); expect(shape(at)).toBeCloseTo(s, 5); expect(at.w).toBeLessThanOrEqual(1); }
    expect(hudPlace(32 / 9, screen).h).toBeCloseTo(0.5, 5);
  });
});
