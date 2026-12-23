import { describe, expect, it } from 'vitest';
import type { WebGLRenderTarget } from '../../src/core/three';
import { SmoothEdges } from '../../src/core/smooth-edges';

const make = (o: object = {}) => { const t = { width: 100, height: 100, samples: 0, texture: { type: 1016 }, made: 0, dispose() { t.made++; }, ...o }; return t as unknown as WebGLRenderTarget & { made: number }; };
const frames = (e: SmoothEdges, draws: Array<[WebGLRenderTarget, boolean]>, n = 40) => { for (let i = 0; i < n; i++) { for (const d of draws) e.note(...d); e.endEye(); } };

describe('smooth edges', () => {
  it('for the buffer of the world, and back', () => {
    const e = new SmoothEdges(), world = make(), glow = make({ width: 50 });
    frames(e, [[world, true], [glow, false]]);
    expect(e.possible).toBe(true);
    e.turn(true);
    expect([world.samples, glow.samples, world.made]).toEqual([4, 0, 1]);
    e.dispose();
    expect([world.samples, world.made]).toEqual([0, 2]);
  });
  it('not for one that is drawn to twice, has samples already, or cannot have them', () => {
    const twice = make(), own = make({ samples: 2 }), exact = make({ texture: { type: 1015 } }), many = make({ textures: [1, 2] });
    for (const draws of [[[twice, true], [twice, false]], [[own, true]], [[exact, true]], [[many, true]]] as Array<Array<[WebGLRenderTarget, boolean]>>) {
      const e = new SmoothEdges();
      frames(e, draws);
      e.turn(true);
      expect(e.possible).toBe(false);
    }
    expect([twice.samples, own.samples, exact.samples]).toEqual([0, 2, 0]);
  });
  it('gone at once when the page begins to add something to it', () => {
    const e = new SmoothEdges(), world = make();
    frames(e, [[world, true]]);
    e.turn(true);
    frames(e, [[world, true], [world, false]], 1);
    expect(world.samples).toBe(0);
  });
  it('go along when the page makes a new buffer', () => {
    const e = new SmoothEdges(), next = make();
    frames(e, [[make(), true]]);
    e.turn(true);
    frames(e, [[next, true]]);
    expect(next.samples).toBe(4);
  });
});
