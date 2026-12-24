import { expect, test } from 'vitest';
import { ArrayCamera, Frustum, FrustumArray, Mesh, PerspectiveCamera, Scene, Vector3 } from 'three';
import { CullPlanes, givePlanes } from '../../src/core/cull-planes';

const eyesAt = (x: number) => {
  const eye = (off: number) => { const c = new PerspectiveCamera(90, 1, 0.1, 100); c.position.x = x + off; c.updateMatrixWorld(); return c; };
  const both = new ArrayCamera([eye(-0.03), eye(0.03)]);
  // As three.js does for a headset: a little back, so that it holds both eyes.
  both.projectionMatrix.copy(both.cameras[0]!.projectionMatrix);
  both.position.set(x, 0, 0.03);
  both.updateMatrixWorld();
  return both;
};
const sees = (f: { planes?: Frustum['planes'] }, x: number, z: number) => f.planes!.every((p) => p.distanceToPoint(new Vector3(x, 0, z)) >= 0);

test('a pair of pictures gets the planes of one that holds both eyes, and they follow the camera', () => {
  const pair = new FrustumArray() as FrustumArray & { planes?: Frustum['planes'] };
  pair.setFromArrayCamera(eyesAt(0));
  expect(pair.planes).toBeUndefined();
  expect(givePlanes(pair)).toBe(true);
  expect(givePlanes(pair)).toBe(false);
  pair.setFromArrayCamera(eyesAt(0));
  expect(pair.planes).toHaveLength(6);
  expect(sees(pair, 0, -5)).toBe(true);
  expect(sees(pair, 5.02, -5), 'only the right eye has it').toBe(true);
  expect(sees(pair, 20, -5)).toBe(false);
  pair.setFromArrayCamera(eyesAt(20));
  expect(sees(pair, 20, -5)).toBe(true);
  expect(sees(pair, 0, -5)).toBe(false);
  const other = new FrustumArray() as typeof pair;
  other.setFromArrayCamera(eyesAt(0));
  expect(sees(other, 0, -5), 'each pair has its own').toBe(true);
  expect(sees(pair, 0, -5)).toBe(false);
});

test('before the headset has said where it is, no object of the page is asked; from the next frame on it gets planes', () => {
  const scene = new Scene(), mesh = new Mesh(), asked: unknown[] = [], pair = new FrustumArray();
  mesh.intersectsFrustum = (f) => { asked.push((f as unknown as Frustum).planes); return true; };
  scene.add(mesh);
  // What three.js does in a frame.
  const frame = (camera: ArrayCamera) => new CullPlanes().draw(scene, () => camera, 1, () => {
    pair.setFromArrayCamera(camera);
    if (scene.visible) for (const o of [...scene.children]) o.intersectsFrustum(pair as never);
  });
  frame(new ArrayCamera([]));
  expect(asked).toEqual([]);
  expect(scene.visible).toBe(true);
  frame(eyesAt(0));
  expect(asked).toHaveLength(1);
  expect(asked[0]).toHaveLength(6);
  expect(scene.children).toEqual([mesh]);
});

test('a mirror is drawn with a copy of the camera that has no eyes: the page gets planes there too', () => {
  const main = new FrustumArray() as FrustumArray & { planes?: Frustum['planes'] }, mirror = new FrustumArray() as typeof main;
  givePlanes(main);
  const camera = eyesAt(0), copy = camera.clone();
  expect(copy.cameras).toEqual([]);
  copy.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  copy.updateMatrixWorld();
  main.setFromArrayCamera(camera);
  mirror.setFromArrayCamera(copy);
  expect(mirror.planes).toHaveLength(6);
  expect(sees(mirror, 0, -5)).toBe(true);
  expect(sees(mirror, 20, -5)).toBe(false);
});
