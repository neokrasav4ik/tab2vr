import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, Matrix4, Vector3 } from 'three';
import { viewIn } from '../../src/core/last-picture';

describe('what a full-screen step has copied from the camera', () => {
  const at = (x: number) => { const c = new PerspectiveCamera(70, 1, 0.1, 100); c.position.set(x, 1.6, 3); c.updateMatrixWorld(); return c; };
  const left = at(-0.03), right = at(0.03);
  const both = (c: PerspectiveCamera) => new Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  it.each([
    ['its place in the world', (c: PerspectiveCamera) => c.matrixWorld.clone()],
    ['the way back', (c: PerspectiveCamera) => c.matrixWorldInverse.clone()],
    ['both together', both],
    ['both, back', (c: PerspectiveCamera) => both(c).invert()],
  ])('%s: the other eye gets its own', (_, of) => {
    const now = viewIn(of(left), left)!(right) as Matrix4;
    of(right).elements.forEach((n, i) => expect(now.elements[i]).toBeCloseTo(n, 5));
  });
  it('a point: where the camera is', () => {
    expect((viewIn(left.position.clone(), left)!(right) as Vector3).toArray()).toEqual(right.position.toArray());
  });
  it('anything else stays as it is', () => {
    expect(viewIn(new Matrix4().makeRotationX(1), left)).toBeNull();
    expect(viewIn(new Vector3(1, 2, 3), left)).toBeNull();
    expect(viewIn(0.5, left)).toBeNull();
  });
});
