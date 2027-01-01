import { describe, expect, it } from 'vitest';
import { markNow } from '../../src/core/far-glass';
import { wentTo, type Through } from '../../src/core/tied-canvas';

const turned = (yaw: number): Through => ({ world: [Math.cos(yaw), 0, -Math.sin(yaw), 0, 0, 1, 0, 0, Math.sin(yaw), 0, Math.cos(yaw), 0, 5, 6, 7, 1], lens: [0.34, 0, 0, 0, 0, 0.6, 0, 0, 0, 0, -1, -1, 0, 0, -0.2, 0], own: 1.8 });

describe('a mark out in the world', () => {
  const found = { x: 620, y: 340, w: 40, h: 40 };
  it('stays where it was found, a little room around it', () => {
    expect(markNow(found, turned(0), turned(0), 1280, 720)).toEqual({ x: 607, y: 327, w: 66, h: 66 });
  });
  it('goes with its thing when the view has turned since', () => {
    const r = markNow(found, turned(0), turned(0.3), 1280, 720)!, [x, y] = wentTo([0.5, 0.5], turned(0), turned(0.3))!;
    expect(r.x + r.w / 2).toBeCloseTo(x * 1280, -0.5);
    expect(r.y + r.h / 2).toBeCloseTo(y * 720, -0.5);
  });
  it('is gone behind the player', () => { expect(markNow(found, turned(0), turned(Math.PI), 1280, 720)).toBeNull(); });
});
