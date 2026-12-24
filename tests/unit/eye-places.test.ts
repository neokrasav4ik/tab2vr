import { Euler, Matrix4, Object3D, PerspectiveCamera, Vector3, type WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { placeEyesInWorld } from '../../src/core/eye-places';

it('an eye that works out its place itself stays with the player, and three.js finds the place in the room', () => {
  const player = new Object3D(), page = new PerspectiveCamera(), eyes = [0, 1, 2].map(() => new PerspectiveCamera());
  player.position.set(500, 40, -300);
  player.rotation.set(0.3, 1, -0.1);
  player.updateMatrixWorld();
  player.add(page);
  const room = (x: number) => new Matrix4().makeRotationFromEuler(new Euler(x, -2 * x, x / 3)).setPosition(x, 1.6, 0); // the head is turned, too
  const xr = { getCamera: () => Object.assign(eyes[0]!, { cameras: eyes.slice(1) }), updateCamera: () => { for (const e of eyes) { e.matrixWorld.multiplyMatrices(player.matrixWorld, e.matrix); e.matrixWorldInverse.copy(e.matrixWorld).invert(); } } };
  const before = xr.updateCamera, restore = placeEyesInWorld({ xr } as unknown as WebGLRenderer), update = () => (xr.updateCamera as (c: PerspectiveCamera) => void)(page);
  for (const at of [0.03, 0.03, 0.5, 0.7, 1.1]) {
    for (const e of eyes) { e.matrix.copy(room(at)); e.matrixAutoUpdate = false; }
    for (let draws = 0; draws < 3; draws++) {
      update();
      const right = player.matrixWorld.clone().multiply(room(at));
      for (const e of eyes) {
        e.getWorldDirection(new Vector3());
        e.updateMatrix();
        e.updateMatrixWorld(true);
        e.matrixWorld.elements.forEach((n, i) => expect(n).toBeCloseTo(right.elements[i]!, 3));
        expect(e.position.x).toBeCloseTo(right.elements[12]!, 3);
      }
    }
  }
  update();
  restore();
  expect(xr.updateCamera).toBe(before);
  eyes[1]!.matrix.elements.forEach((n, i) => expect(n).toBeCloseTo(room(1.1).elements[i]!, 6));
});
