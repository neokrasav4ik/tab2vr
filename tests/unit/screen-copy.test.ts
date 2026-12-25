import { describe, expect, it } from 'vitest';
import { CopyHabit, movedCopy, ScreenCopy, takesScreen } from '../../src/core/screen-copy';
import type { WebGLRenderer, WebGLRenderTarget } from '../../src/core/three';

const texture = (width: number) => ({ isTexture: true, image: { width, height: 100 } }), eye = { x: 960, y: 0 };

describe('a copy of the screen', () => {
  it('is taken from where the eye is, in old and new versions of three.js', () => {
    const t = texture(960);
    expect(movedCopy([t], eye)).toEqual([t, { x: 960, y: 0 }]);
    expect(movedCopy([t, null, 0], eye)).toEqual([t, { x: 960, y: 0 }, 0]);
    expect(movedCopy([{ x: 5, y: 7 }, t, 1], eye)).toEqual([{ x: 965, y: 7 }, t, 1]);
  });
  it('is not the few points that a flare looks at', () => {
    expect(takesScreen([texture(16), { x: 1, y: 2 }], 1920)).toBe(false);
    expect(takesScreen([texture(1920)], 1920)).toBe(true);
    expect(takesScreen([], 1920)).toBe(false);
  });
  for (const samples of [0, 4]) it(`works from a buffer with ${samples} samples, and leaves everything bound as it was`, () => {
    const headset = {}, own = {}; let bound: unknown = headset; const log: string[] = [];
    const gl = new Proxy({ FRAMEBUFFER_BINDING: 1, SAMPLES: 2, FRAMEBUFFER: 3, DRAW_FRAMEBUFFER: 4, getParameter: (n: number) => n === 1 ? bound : n === 2 ? samples : null, bindFramebuffer: (to: number, f: unknown) => { if (to === 3) bound = f; }, createFramebuffer: () => own, blitFramebuffer: () => log.push('one pixel') } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? (() => undefined) });
    const r = { getContext: () => gl } as unknown as WebGLRenderer;
    new ScreenCopy().run(r, { width: 1920, height: 1080, viewport: eye } as unknown as WebGLRenderTarget, () => log.push('from ' + (bound === own ? 'own' : 'headset')), [texture(960)]);
    expect(log).toEqual(samples ? ['one pixel', 'from own'] : ['from headset']);
    expect(bound).toBe(headset);
  });
});

it('one copy, for the change of a menu, is no habit', () => {
  const menu = new CopyHabit(), road = new CopyHabit();
  expect([0, 5000, 5016, 9000, 12000].map((t) => menu.seen(t))).not.toContain(true);
  expect([0, 16, 32, 48].map((t) => road.seen(t))).toEqual([false, false, false, true]);
});
