import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { straighten } from '../../src/core/gpu-lights';

const eye = (): PerspectiveCamera => {
  const camera = new PerspectiveCamera(90, 1, 0.1, 100);
  camera.position.set(3, 2, -7);
  camera.rotation.set(0.2, 1, 0);
  camera.updateMatrixWorld();
  camera.projectionMatrix.elements[8] = 0.2424;
  camera.projectionMatrix.elements[9] = -0.193;
  return camera;
};

it('a point is at the same place of the picture, with a lens that looks straight ahead', () => {
  const camera = eye(), lens = straighten(camera)!;
  expect([lens.projectionMatrix.elements[8], lens.projectionMatrix.elements[9]]).toEqual([0, 0]);
  for (const at of [[0, 0, -20], [4, 1, -9], [-6, 5, -30]] as const) {
    const world = new Vector3(...at).applyMatrix4(camera.matrixWorld);
    const place = (l: { projectionMatrix: Matrix4; matrixWorldInverse: Matrix4 }) => world.clone().applyMatrix4(l.matrixWorldInverse).applyMatrix4(l.projectionMatrix);
    expect(place(lens).x).toBeCloseTo(place(camera).x, 5);
    expect(place(lens).y).toBeCloseTo(place(camera).y, 5);
  }
});

it('nothing that a light reaches is left out', () => {
  const camera = eye(), { matrixWorldInverse: view } = straighten(camera)!, center = new Vector3(1, 2, -9).applyMatrix4(camera.matrixWorld);
  const middle = center.clone().applyMatrix4(view);
  for (let i = 0; i < 500; i++) {
    const edge = new Vector3(Math.sin(i), Math.cos(i * 1.7), Math.sin(i * 0.37)).normalize().add(center).applyMatrix4(view);
    expect(edge.distanceTo(middle)).toBeLessThan(1 + 1e-6);
  }
});

it('a lens that looks straight ahead stays as it is', () => { expect(straighten(new PerspectiveCamera())).toBeNull(); });
