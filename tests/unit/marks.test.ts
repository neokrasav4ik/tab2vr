import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { evenLens, EyeFrames, lensOf, viewOf, withDepthRange } from '../../src/core/eye-frames';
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
  withDepthRange(headset.projectionMatrix, { near: 1, far: 15000 });
  const p = new Vector3(3, 4, -200);
  expect(p.clone().applyMatrix4(headset.projectionMatrix).z).toBeCloseTo(p.clone().applyMatrix4(page.projectionMatrix).z, 6);
});

it('what an eye sees, as the view of a usual camera', () => {
  const c = new PerspectiveCamera(70, 1.25, 0.1, 100);
  const same = lensOf(c.projectionMatrix);
  expect(same.fov).toBeCloseTo(70);
  expect(same.aspect).toBeCloseTo(1.25);
  c.zoom = 2;
  c.updateProjectionMatrix();
  expect(lensOf(c.projectionMatrix, 2).fov).toBeCloseTo(70);

  // The lenses of a headset see further to one side: the view holds that side, too.
  const eye = new PerspectiveCamera().projectionMatrix.makePerspective(-0.14, 0.09, 0.1, -0.11, 0.1, 100);
  const { fov, aspect } = lensOf(eye), up = Math.tan((fov * Math.PI) / 360);
  expect(up).toBeCloseTo(1.1);
  expect(up * aspect).toBeCloseTo(1.4);
  // Its part for this eye gives the same projection to a camera that the page makes for itself.
  for (const zoom of [1, 1.5]) for (const p of [eye, new PerspectiveCamera().projectionMatrix.makePerspective(-0.09, 0.14, 0.12, -0.1, 0.1, 100)]) {
    const copy = new PerspectiveCamera(50, 1, 0.1, 100);
    Object.assign(copy, lensOf(p, zoom), { zoom, view: viewOf(p) });
    copy.updateProjectionMatrix();
    copy.projectionMatrix.elements.forEach((n, i) => expect(n).toBeCloseTo(p.elements[i]!));
  }
});

it('a mirror of the page holds what both eyes see', () => {
  const camera = new PerspectiveCamera(70, 1, 0.1, 100), own = camera.projectionMatrix.clone();
  const win = { addEventListener() {}, removeEventListener() {} } as unknown as Window & typeof globalThis;
  const frames = new EyeFrames(win, { domElement: {} } as never, camera, {} as never, {} as never, []);
  camera.projectionMatrix.makePerspective(-0.14, 0.09, 0.1, -0.11, 0.1, 100);
  Object.assign(frames, { eye: camera, applied: true });

  const mirror = new PerspectiveCamera(), other = new PerspectiveCamera(30);
  mirror.position.y = -2;
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  frames.mirror(mirror);
  frames.mirror(other); // sees something else
  expect(Object.hasOwn(other.projectionMatrix, 'copy')).toBe(false);
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  const { fov, aspect } = lensOf(camera.projectionMatrix), even = lensOf(mirror.projectionMatrix);
  expect(mirror.projectionMatrix.elements[8]).toBe(0);
  expect(even.fov).toBeCloseTo(fov);
  expect(even.aspect).toBeCloseTo(aspect);
  expect(evenLens(own.clone(), own)).toEqual(own);

  Object.assign(frames, { eye: null, applied: false });
  mirror.projectionMatrix.copy(own); // out of the headset nothing changes
  expect(mirror.projectionMatrix).toEqual(expect.objectContaining({ elements: own.elements }));
  frames.dispose();
  expect(Object.hasOwn(mirror.projectionMatrix, 'copy')).toBe(false);
});

it("directions from the page's copy of its camera's rotation are the eye's while it draws", () => {
  const camera = new PerspectiveCamera(), Y = new Vector3(0, 1, 0);
  const own = Vector3.prototype.applyQuaternion;
  const win = { addEventListener() {}, removeEventListener() {} } as unknown as Window & typeof globalThis;
  const page = new Quaternion().setFromAxisAngle(Y, 0.5), other = new Quaternion().setFromAxisAngle(Y, 0.6);
  camera.quaternion.copy(page);
  const frames = new EyeFrames(win, { domElement: {} } as never, camera, {} as never, {} as never, [], 1, false, false, true);
  const yaw = (q: Quaternion) => { const v = new Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-v.x, -v.z); };
  expect(yaw(page), 'before the camera is placed: shots').toBeCloseTo(0.5);

  camera.quaternion.setFromAxisAngle(Y, -1); // the head looks elsewhere
  Object.assign(frames, { applied: true });
  expect(yaw(page)).toBeCloseTo(-1);
  expect(yaw(other), 'something else').toBeCloseTo(0.6);

  Object.assign(frames, { applied: false });
  expect(yaw(page)).toBeCloseTo(0.5);
  frames.dispose();
  expect(Vector3.prototype.applyQuaternion).toBe(own);
});
