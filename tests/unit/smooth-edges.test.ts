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
  it('not for one that is drawn to again and again, has samples already, or cannot have them', () => {
    const often = make(), own = make({ samples: 2 }), exact = make({ texture: { type: 1015 } }), many = make({ textures: [1, 2] });
    for (const draws of [Array.from({ length: 12 }, () => [often, true]), [[own, true]], [[exact, true]], [[many, true]]] as Array<Array<[WebGLRenderTarget, boolean]>>) {
      const e = new SmoothEdges();
      frames(e, draws);
      e.turn(true);
      expect(e.possible).toBe(false);
    }
    expect([often.samples, own.samples, exact.samples]).toEqual([0, 2, 0]);
  });
  it('also when the page draws its world in several parts', () => {
    const e = new SmoothEdges(), world = make();
    frames(e, [[world, true], [world, false], [world, true]]);
    e.turn(true);
    frames(e, [[world, true]], 1);
    expect([world.samples, world.made]).toEqual([4, 1]);
  });
  it('but not in the browser of a standalone headset, where the samples of one draw are gone before the next', () => {
    const e = new SmoothEdges('Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/33.0'), world = make();
    frames(e, [[world, true], [world, false]]);
    expect(e.possible).toBe(false);
  });
  it('a page that copies what is there so far gets the finished picture', () => {
    const e = new SmoothEdges(), world = make(), log: string[] = [];
    let bound: WebGLRenderTarget | null = null;
    const r = { getRenderTarget: () => bound, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget(t: WebGLRenderTarget) { bound = t; log.push('bind ' + t.samples); }, copyFramebufferToTexture: () => { log.push('copy ' + bound!.samples); } }, own = r.copyFramebufferToTexture;
    e.watch(r as never);
    frames(e, [[world, true]]);
    e.turn(true);
    r.setRenderTarget(world);
    r.copyFramebufferToTexture();
    expect(log).toEqual(['bind 4', 'bind 0', 'copy 0', 'bind 4']);
    e.dispose();
    expect(r.copyFramebufferToTexture).toBe(own);
  });
  it('go along when the page makes a new buffer', () => {
    const e = new SmoothEdges(), next = make();
    frames(e, [[make(), true]]);
    e.turn(true);
    frames(e, [[next, true]]);
    expect(next.samples).toBe(4);
  });
});
