import { describe, expect, it } from 'vitest';
import { Matrix4, OrthographicCamera, Vector4 } from 'three';
import { apart, WorldMaps } from '../../src/core/world-maps';

const setup = () => {
  const wiped: string[] = [];
  const target = { viewport: new Vector4(0, 0, 64, 64) };
  const renderer = { clear: () => { wiped.push('clear'); }, getRenderTarget: () => target };
  const maps = new WorldMaps(renderer as never);
  const cam = new OrthographicCamera(-10, 10, 10, -10, 0, 100);
  const drawn: number[] = [], seen: number[] = [];
  /** the page fits its shadow map around `x`, and keeps the matrix for its shaders */
  const shadow = (x: number, camera = cam, to = target) => {
    camera.position.set(x, 50, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    seen.push(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements[12]!);
    maps.draw(camera, to as never, () => { drawn.push(x); renderer.clear(); });
  };
  return { maps, cam, target, renderer, drawn, seen, shadow, wiped };
};

describe('WorldMaps', () => {
  it('a shadow map is drawn for the first eye only, and the page works with the camera that has drawn it', () => {
    const { maps, drawn, seen, shadow, cam } = setup();
    for (const x of [0, 1, 2]) {
      maps.begin(true); shadow(x);
      maps.begin(false); shadow(x + 0.065);
    }
    expect(drawn).toEqual([0, 1, 2]);
    expect(seen[1]).toBe(seen[0]);
    expect(seen[5]).toBe(seen[4]);
    expect(seen[4]).not.toBe(seen[2]);
    expect(maps.spared).toBe(3);
    maps.dispose();
    expect(cam.matrixWorld.elements[12], 'the page has its own place back').toBeCloseTo(2.065);
    expect(Object.hasOwn(cam, 'updateMatrixWorld')).toBe(false);
  });

  it('is drawn for both when the eyes need different ones', () => {
    const { maps, drawn, shadow } = setup();
    maps.begin(true); shadow(0);
    maps.begin(false); shadow(3);
    expect(drawn).toEqual([0, 3]);
  });

  it('a page that renews a far map in every other frame of its own does so in every other frame of the headset', () => {
    const { maps, drawn, shadow } = setup();
    for (let run = 0; run < 40; run++) {
      maps.begin(run % 2 === 0);
      if (run % 2 === 0) shadow(run / 100);
    }
    expect(drawn.length).toBeLessThan(14);
    expect(drawn.length).toBeGreaterThanOrEqual(10);
    maps.begin(true); shadow(5); // the player has turned
    expect(drawn.at(-1)).toBe(5);
  });

  it('a map that is drawn now and then is never left out', () => {
    const { maps, drawn, shadow } = setup();
    for (const [x, pause] of [[0, 9], [0.01, 3], [0.02, 12], [0.03, 5]] as const) {
      maps.begin(true); shadow(x);
      for (let i = 0; i < pause; i++) maps.begin(i % 2 === 1);
    }
    expect(drawn).toEqual([0, 0.01, 0.02, 0.03]);
  });

  it('stays away from pages that use one camera or one target for several things', () => {
    const a = setup();
    a.maps.begin(true); a.shadow(0); a.shadow(0);
    a.maps.begin(false); a.shadow(0); a.shadow(0);
    expect(a.drawn.length).toBe(4);
    const b = setup();
    for (const first of [true, false]) { b.maps.begin(first); b.renderer.clear(); b.shadow(0); }
    expect(b.drawn.length, 'the page wipes it itself').toBe(2);
    b.maps.dispose();
    b.renderer.clear();
    expect(b.wiped.length).toBe(5);
  });
});

it('how far apart two boxes are, in halves of the first one', () => {
  const at = (x: number, half = 10) => { const c = new OrthographicCamera(-half, half, half, -half, 0, 100); c.position.x = x; c.updateMatrixWorld(); return c; };
  expect(apart(at(0), at(0))).toBeCloseTo(0);
  expect(apart(at(0), at(1))).toBeCloseTo(0.1);
  expect(apart(at(0), at(0, 11))).toBeCloseTo(0.1);
});
