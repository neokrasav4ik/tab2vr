import { describe, expect, it } from 'vitest';
import { needsFilm } from '../../src/core/film';
import { CameraSelector, classifyPass, isViewSized, isViewSizedIn, reflectsBelow, SceneSelector, type PassInfo } from '../../src/core/passes';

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

it("a light's map of its shadows is not the player's view, however large it is", () => {
  expect(isViewSized({ width: 2048, height: 1024, depthTexture: { compareFunction: 515 } }, 1280)).toBe(false);
  expect(isViewSized({ width: 1280, height: 720, depthTexture: { compareFunction: null } }, 1280), 'the world with its depth').toBe(true);
});

it('a picture smaller than its window: the world, not a mirror that is now larger than it', () => {
  const picture = { width: 384, height: 432 };
  expect(isViewSizedIn({ width: 384, height: 432 }, picture, false)).toBe(true);
  expect(isViewSizedIn({ width: 192, height: 216 }, picture, false), 'the world at half the size').toBe(true);
  expect(isViewSizedIn({ width: 512, height: 512 }, picture, false), 'a mirror').toBe(false);
  expect(isViewSizedIn({ width: 300, height: 300 }, picture, true), "the player's camera").toBe(true);
  expect(isViewSizedIn({ width: 100, height: 100 }, picture, true)).toBe(false);
  expect(isViewSizedIn(null, picture, false)).toBe(true);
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
  it('what the street reflects does not take over from the world when the page has stood still, and gives way to it', () => {
    const world = a, wet = b, s = new SceneSelector<object>();
    const frame = (t: number, weight: number | null = 100) => { s.seen(wet, t, weight && 80); s.seen(world, t, weight, true); return s.main; };
    expect(frame(0), 'drawn first, before the world is known').toBe(world);
    expect(s.seen(wet, 900, 80), 'after a pause').toBe(false);
    expect(frame(900)).toBe(world);
    expect(frame(2000, null), 'in VR').toBe(world);
    for (let t = 3000; t < 3600; t += 16) s.seen(wet, t, 80);
    expect(s.main, 'the world is gone').toBe(wet);
    expect(frame(3700, null), 'and back').toBe(world);
  });
  it('frames that take long, in a picture that does not say from which scene it is: the world stays the main scene', () => {
    const world = a, wet = b, s = new SceneSelector<object>();
    s.seen(wet, 0, 80); s.seen(world, 0, 100, true);
    for (let t = 650; t < 6000; t += 650) { s.seen(wet, t, null); s.stays(t); expect(s.main).toBe(world); }
  });
  it('a world drawn elsewhere, and heavy, stays before a small one that goes right into the picture', () => {
    const s = new SceneSelector<object>();
    for (let t = 0; t < 60; t++) { s.seen(a, t * 16, 50_000); expect(s.seen(b, t * 16, 12, true)).toBe(false); }
    expect(s.seen(b, 961, null, true), 'in VR').toBe(false);
  });
});

describe('CameraSelector', () => {
  const player = {}, reflection = {}, cutscene = {};
  it('a reflection in a smaller buffer is not the player, even when drawn first', () => {
    const c = new CameraSelector<object>();
    c.seen(reflection, 700, 0);
    expect(c.seen(player, 1000, 1)).toBe(true);
    expect(c.seen(reflection, 700, 16)).toBe(false);
    expect(c.seen(player, 1000, 17)).toBe(true);
  });
  it('follows the page to another camera', () => {
    const c = new CameraSelector<object>();
    c.seen(player, 1000, 0);
    expect(c.seen(cutscene, 1000, 16), 'same size: at once').toBe(true);
    expect(c.seen(player, 500, 100), 'smaller: when the old one is gone').toBe(false);
    expect(c.seen(player, 500, 600)).toBe(true);
  });
  it('is known while the picture on the screen comes from it, and not when it has gone', () => {
    const c = new CameraSelector<object>();
    c.seen(player, 1000, 0);
    expect(c.known(1), 'only the largest so far').toBe(false);
    c.seen(player, 1000, 16, true);
    expect(c.known(100)).toBe(true);
    expect(c.known(1000)).toBe(false);
    expect(c.seen(cutscene, 1000, 1000, true), 'the page has another one now').toBe(true);
  });
  it('the page may lower its resolution', () => {
    const c = new CameraSelector<object>();
    c.seen(player, 1000, 0);
    expect(c.seen(player, 600, 16)).toBe(true);
    expect(c.seen(cutscene, 700, 17)).toBe(true);
  });
});

it('needsFilm: only an HDR buffer the page tone-maps itself', () => {
  const target = (type: number) => ({ texture: { type } }) as never;
  expect(needsFilm(target(1016), 0)).toBe(true);
  expect(needsFilm(target(35899), 0), 'R11F_G11F_B10F').toBe(true);
  expect(needsFilm(target(1009), 0), '8 bits').toBe(false);
  expect(needsFilm(target(1016), 4), 'three.js tone mapping').toBe(false);
  expect(needsFilm(null, 0), 'straight to the screen').toBe(false);
});

it('the camera of the picture on the screen is the player, however large the buffer of another one', () => {
  const player = {}, puddles = {}, cutscene = {}, c = new CameraSelector<object>();
  c.seen(puddles, 1536, 0);
  expect(c.seen(player, 640, 1, true)).toBe(true);
  expect(c.seen(puddles, 1536, 16)).toBe(false);
  expect(c.seen(cutscene, 640, 32, true), 'another one on the screen: at once').toBe(true);
  expect(c.seen(puddles, 1536, 2000), 'the page stood still').toBe(false);
  expect(c.seen(cutscene, 640, 2016, true)).toBe(true);
  expect(c.seen(player, 640, 3000), 'the page draws in another way now').toBe(false);
  expect(c.seen(player, 640, 3600)).toBe(true);
});

describe('reflectsBelow', () => {
  /** A camera at this place that looks down by `pitch`, turned by `yaw`. */
  const at = (x: number, y: number, z: number, yaw: number, pitch: number) => {
    const elements = new Array<number>(16).fill(0);
    [elements[8], elements[9], elements[10]] = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    [elements[12], elements[13], elements[14]] = [x, y, z];
    return { matrixWorld: { elements } };
  };
  const player = at(5, 1.7, -3, 0.6, 0.2);

  it('knows the camera of the water by its place and where it looks', () => {
    expect(reflectsBelow(at(5, -18.1, -3, 0.6, -0.2), player)).toBe(true);
    expect(reflectsBelow(player, at(5, -18.1, -3, 0.6, -0.2))).toBe(false);
  });

  it('takes no other camera for it: a second player, a map from above, the same place', () => {
    expect(reflectsBelow(at(5, 0.7, -3, 0.6, 0.2), player)).toBe(false);
    expect(reflectsBelow(at(9, -2, -3, 0.6, -0.2), player)).toBe(false);
    expect(reflectsBelow(at(5, 30, -3, 0.6, 1.5), player)).toBe(false);
    expect(reflectsBelow(player, player)).toBe(false);
    expect(reflectsBelow(at(5, 0.4, -3, 0.6, 0), at(5, 1.7, -3, 0.6, 0))).toBe(false);
  });
});
