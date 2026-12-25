import { describe, expect, it, vi } from 'vitest';
import { Matrix4, Object3D, PerspectiveCamera, Scene, Vector2 } from 'three';
import { profiles } from '../../profiles';
import { lookThrough, solidColor, standStill, withSize } from '../../src/core/eye-pipeline';
import { findProfile } from '../../src/core/profile';
import { takeXrLoop } from '../../src/core/session';

it('the page background counts only when it is solid', () => {
  expect(solidColor('rgb(255, 0, 51)')).toEqual({ r: 1, g: 0, b: 0.2 });
  expect(solidColor('rgba(0, 0, 0, 0)')).toBeNull();
  expect(solidColor('rgba(0, 0, 0, 0.5)')).toBeNull();
  expect(solidColor('oklch(1 0 0)')).toBeNull();
});

describe('the camera looks through an eye', () => {
  it('and then is exactly as the page left it', () => {
    const cam = new PerspectiveCamera(70, 1.5, 0.1, 100);
    cam.position.set(1, 2, 3);
    cam.updateMatrixWorld(true);
    const before = [cam.matrixWorld, cam.matrixWorldInverse, cam.projectionMatrix, cam.projectionMatrixInverse].map((m) => m.toArray());
    const eye = { matrixWorld: new Matrix4().makeTranslation(5, 6, 7), projectionMatrix: new Matrix4().makeScale(2, 3, 1) };
    const back = lookThrough(cam, eye);
    cam.updateMatrixWorld(true); // the scene does it when it is drawn
    expect(cam.matrixWorld.elements.slice(12, 15)).toEqual([5, 6, 7]);
    expect(cam.matrixWorldInverse.elements.slice(12, 15)).toEqual([-5, -6, -7]);
    expect(cam.projectionMatrix.elements[0]).toBe(2);
    back();
    expect([cam.matrixWorld, cam.matrixWorldInverse, cam.projectionMatrix, cam.projectionMatrixInverse].map((m) => m.toArray())).toEqual(before);
    expect(Object.hasOwn(cam, 'updateMatrixWorld')).toBe(false);
  });
});

it('three.js makes the lens anew in the middle of a draw: the eye keeps its own, and the page gets what it would have got', () => {
  const cam = new PerspectiveCamera(70, 1.5, 0.1, 100), plain = cam.clone();
  const back = lookThrough(cam, { matrixWorld: new Matrix4(), projectionMatrix: new Matrix4().makeScale(2, 3, 1) });
  cam.coordinateSystem = 2001;
  cam.updateProjectionMatrix();
  expect([cam.projectionMatrix.elements[0], cam.projectionMatrixInverse.elements[0]]).toEqual([2, 0.5]);
  back();
  plain.coordinateSystem = 2001;
  plain.updateProjectionMatrix();
  expect(cam.projectionMatrix.toArray()).toEqual(plain.projectionMatrix.toArray());
  expect(Object.hasOwn(cam, 'updateProjectionMatrix')).toBe(false);
});

it('the renderer has the size of an eye only while drawing', () => {
  class Renderer {
    getDrawingBufferSize(v: Vector2) { return v.set(10, 10); }
    getSize(v: Vector2) { return v.set(5, 5); }
    getPixelRatio() { return 2; }
  }
  const r = new Renderer();
  withSize(r, 300, 400, () => {
    expect(r.getDrawingBufferSize(new Vector2()).toArray()).toEqual([300, 400]);
    expect(r.getPixelRatio()).toBe(1);
  });
  expect(() => withSize(r, 1, 1, () => { throw new Error('x'); })).toThrow();
  expect(r.getSize(new Vector2()).toArray()).toEqual([5, 5]);
  expect(Object.keys(r)).toEqual([]);
});

it('takes the loop that the page gives to renderer.xr, with or without such a method', () => {
  for (const xr of [{}, { setAnimationLoop: vi.fn() }] as Array<{ setAnimationLoop?: (f: unknown) => void }>) {
    const original = xr.setAnimationLoop, got = vi.fn(), loop = () => {};
    const back = takeXrLoop({ xr } as never, got);
    xr.setAnimationLoop!(loop);
    expect(got).toHaveBeenCalledWith(loop);
    back();
    expect(xr.setAnimationLoop).toBe(original);
  }
});

it('BFCM has a profile, on the globe and in the game', () => {
  for (const path of ['', 'skate']) expect(findProfile(profiles, 'https://bfcm.shopify.com/' + path)).toMatchObject({ id: 'bfcm', eyePipeline: true });
});

it('for the second eye the world stands still, and what the player holds goes with the eye', () => {
  const world = new Scene(), cam = new PerspectiveCamera(), held = new Object3D(), rock = new Object3D();
  held.position.z = -1;
  world.add(cam.add(held), rock);
  world.updateMatrixWorld();
  const back = lookThrough(cam, { matrixWorld: new Matrix4().makeTranslation(5, 0, 0), projectionMatrix: new Matrix4() }), move = standStill(world, cam)!;
  rock.position.x = 3;
  if (world.matrixWorldAutoUpdate) world.updateMatrixWorld(); // as three.js does it when it draws
  expect(held.matrixWorld.elements.slice(12, 15)).toEqual([5, 0, -1]);
  expect(rock.matrixWorld.elements[12]).toBe(0);
  move();
  back();
  expect(world.matrixWorldAutoUpdate).toBe(true);
  world.matrixWorldAutoUpdate = false; // the page's own wish
  expect(standStill(world, cam)).toBeNull();
});
