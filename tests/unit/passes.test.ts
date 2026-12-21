import { describe, expect, it } from 'vitest';
import { classifyPass, isViewSized, SceneSelector, type PassInfo } from '../../src/core/passes';

const pass = (p: Partial<PassInfo>): PassInfo => ({
  isScene: true, isPerspective: true, isMainScene: false, nested: false, toScreen: false, viewSized: true, afterMain: false, ...p,
});

describe('classifyPass', () => {
  it.each([
    ['the world drawn to the screen', { isMainScene: true, toScreen: true }, 'main'],
    ['the world drawn into a composer buffer', { isMainScene: true }, 'main'],
    ['a mirror rendering the world from inside', { isMainScene: true, nested: true }, 'aux'],
    ['a minimap of the world', { isMainScene: true, viewSized: false }, 'aux'],
    ['a top-down map with an orthographic camera', { isMainScene: true, isPerspective: false }, 'aux'],
    ['the final full-screen quad', { isScene: false, isPerspective: false, toScreen: true, afterMain: true }, 'post'],
    ['an intermediate blur', { isScene: false, isPerspective: false, afterMain: true }, 'post'],
    ['a GPU simulation before the world', { isScene: false, isPerspective: false }, 'aux'],
    ['a flat HUD scene', { isPerspective: false, toScreen: true, afterMain: true }, 'post'],
    ['another scene in its own buffer', {}, 'aux'],
  ] as const)('%s', (_name, p, kind) => expect(classifyPass(pass(p))).toBe(kind));
});

it('isViewSized', () => {
  expect(isViewSized(null, 1000)).toBe(true);
  expect(isViewSized({ width: 500, height: 300 }, 1000)).toBe(true);
  expect(isViewSized({ width: 256, height: 256 }, 1000)).toBe(false);
  expect(isViewSized({ width: 1024, height: 1024, isWebGLCubeRenderTarget: true }, 1000)).toBe(false);
});

describe('SceneSelector', () => {
  const a = { a: 1 }, b = { b: 1 };
  it('keeps the first scene while it is being drawn', () => {
    const s = new SceneSelector<object>();
    expect(s.seen(a, 0, 100)).toBe(true);
    for (let t = 1; t < 100; t++) { s.seen(a, t * 16, 100); expect(s.seen(b, t * 16, 100)).toBe(false); }
  });
  it('switches when the old scene is no longer drawn, in VR too', () => {
    const s = new SceneSelector<object>();
    s.seen(a, 0, null);
    expect(s.seen(b, 400, null)).toBe(false);
    expect(s.seen(b, 600, null)).toBe(true);
  });
  it('switches to a much heavier scene (first one was a skybox), but not in VR', () => {
    const run = (weight: number | null) => {
      const s = new SceneSelector<object>();
      for (let t = 0; t < 60; t++) { s.seen(a, t * 16, weight && 12); s.seen(b, t * 16, weight); }
      return s.main;
    };
    expect(run(50_000)).toBe(b);
    expect(run(null)).toBe(a);
  });
});
