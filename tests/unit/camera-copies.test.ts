import { afterEach, beforeEach, expect, it } from 'vitest';
import { DirectionalLight, Matrix4, Object3D, PerspectiveCamera, Scene, Vector2, Vector3 } from 'three';
import { CameraCopies } from '../../src/core/camera-copies';
import { lookThrough } from '../../src/core/eye-pipeline';

const originals = [Matrix4.prototype.copy, Matrix4.prototype.multiplyMatrices, Matrix4.prototype.invert, Matrix4.prototype.makeTranslation, Vector3.prototype.setFromMatrixPosition, Vector3.prototype.project, Vector2.prototype.set];
let camera: PerspectiveCamera, scene: Scene, copies: CameraCopies;
const eye = (x: number) => ({ matrixWorld: new Matrix4().makeTranslation(x, 0, 0), projectionMatrix: new Matrix4().makeScale(2, 2, 1) });

beforeEach(() => {
  camera = new PerspectiveCamera(70, 1.5, 0.1, 100);
  camera.position.set(1, 2, 3);
  camera.updateMatrixWorld(true);
  scene = new Scene();
  copies = new CameraCopies(camera);
});
afterEach(() => { copies.dispose(); });

/** One frame of the page, then what `look` sees in each eye. */
function frame<T>(page: () => void, look: () => T): T[] {
  copies.watch(camera);
  page();
  const seen = [-1, 1].map((x, i) => {
    const back = lookThrough(camera, eye(x)), copiesBack = copies.toEye(camera, scene, i);
    const s = look();
    copiesBack(); back();
    return s;
  });
  copies.pause();
  return seen;
}

it('copies of the camera hold the eye while it is drawn, and then the page\'s numbers', () => {
  const world = new Matrix4(), inverse = new Matrix4(), both = new Matrix4(), place = new Vector3();
  const page = () => {
    world.copy(camera.matrixWorld);
    inverse.copy(camera.projectionMatrixInverse);
    both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    camera.getWorldPosition(place);
  };
  const look = () => [world.elements[12], inverse.elements[0], both.elements[12], place.x];
  frame(page, look);
  expect(frame(page, look)).toEqual([[-1, 0.5, 2, -1], [1, 0.5, -2, 1]]);
  expect(world.toArray()).toEqual(camera.matrixWorld.toArray());
  expect(place.toArray()).toEqual([1, 2, 3]);
});

it('the previous view is the one that this eye saw last', () => {
  const current = new Matrix4(), previous = new Matrix4(), uniform = new Matrix4();
  const page = () => {
    previous.copy(current);
    current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    uniform.copy(previous);
  };
  const look = () => uniform.elements[12];
  frame(page, look); frame(page, look);
  expect(frame(page, look)).toEqual([2, -2]);
});

it('a view turned round in place, and what the page multiplies with it, are the eye\'s too', () => {
  const back = new Matrix4(), last = new Matrix4(), previous = new Matrix4(), kept = new Matrix4();
  const page = () => {
    back.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    previous.copy(last);
    last.copy(back);
    back.invert();
    kept.multiplyMatrices(camera.matrixWorldInverse, back);
  };
  const look = () => {
    const same = new Matrix4().multiplyMatrices(previous, back).elements; // the head rests: nothing has moved on the picture
    return [back.elements[12], back.elements[0], ...[0, 5, 10, 12, 15].map((i) => +same[i]!.toFixed(9)), kept.elements[0]];
  };
  frame(page, look); frame(page, look);
  const own = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
  expect(frame(page, look)).toEqual([[-1, 0.5, 1, 1, 1, 0, 1, 0.5], [1, 0.5, 1, 1, 1, 0, 1, 0.5]]);
  expect(back.toArray()).toEqual(own.toArray());
});

it('a view from a little behind, in a world counted from the camera, is the eye\'s', () => {
  const behind = new PerspectiveCamera(), previous = new Matrix4();
  const page = () => {
    camera.position.x += 1; // its matrix is still the last frame's
    behind.copy(camera);
    behind.position.z += 0.5;
    behind.updateMatrixWorld(true);
    previous.multiplyMatrices(behind.projectionMatrix, behind.matrixWorldInverse).multiply(new Matrix4().makeTranslation(camera.position.x, camera.position.y, camera.position.z));
  };
  // seen from the eye, the world was half a metre further back; the eyes of this test look with scale 2
  const look = () => [0, 5, 12, 13, 14].map((i) => +previous.elements[i]!.toFixed(9));
  frame(page, look);
  expect(frame(page, look)).toEqual([[2, 2, 0, 0, -0.5], [2, 2, 0, 0, -0.5]]);
});

it('a view that looks elsewhere is not the camera\'s', () => {
  const light = new PerspectiveCamera(), m = new Matrix4();
  light.rotation.y = 1; light.updateMatrixWorld(true);
  const page = () => { m.multiplyMatrices(camera.projectionMatrix, light.matrixWorldInverse); };
  frame(page, () => 0);
  const own = new Matrix4().multiplyMatrices(camera.projectionMatrix, light.matrixWorldInverse).toArray();
  expect(frame(page, () => m.toArray())).toEqual([own, own]);
});

it('where a thing is on the picture is where the eye sees it', () => {
  scene.add(new DirectionalLight());
  const spot = new Vector2(), p = new Vector3();
  const page = () => { camera.updateMatrixWorld(true); p.set(1, 2, -5).project(camera); spot.set(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); };
  const look = () => [spot.x, spot.y];
  frame(page, look);
  expect(frame(page, look)).toEqual([[2.5, -1.5], [0.5, -1.5]]); // eyes at x -1 and 1, scale 2, no perspective
  expect(look()).toEqual([p.x * 0.5 + 0.5, 0.5 - p.y * 0.5]);
});

it('a page without a light and without a bumpy material is heard too, by the size that three.js asks for', () => {
  const spot = new Vector2(), p = new Vector3();
  const page = () => { camera.updateMatrixWorld(true); p.set(1, 2, -5).project(camera); spot.set(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); };
  const look = () => [spot.x, spot.y];
  frame(page, look);
  expect(frame(page, look)).toEqual([[0.5, 0.5], [0.5, 0.5]]); // not heard: the page's own place in both eyes
  copies.hear(new Vector2());
  expect(frame(page, look)).toEqual([[2.5, -1.5], [0.5, -1.5]]);
});

it('a frame that the page skips is drawn from where the head is now', () => {
  const m = new Matrix4();
  const page = () => { m.copy(camera.matrixWorld); };
  frame(page, () => 0); frame(page, () => 0);
  copies.watch(camera); copies.pause(); copies.skipped();
  const back = lookThrough(camera, eye(7)), copiesBack = copies.toEye(camera, scene, 0);
  expect(m.elements[12]).toBe(7);
  copiesBack(); back();
});

it('a matrix the page has gone on calculating with stays as it is', () => {
  const m = new Matrix4();
  const page = () => { m.copy(camera.matrixWorld); m.elements[12]! += 5; };
  frame(page, () => 0);
  expect(frame(page, () => m.elements[12])).toEqual([6, 6]);
});

it('objects that follow the camera stay with the head', () => {
  const cockpit = new Object3D();
  scene.add(cockpit);
  const page = () => { cockpit.matrixWorld.copy(camera.matrixWorld); cockpit.position.setFromMatrixPosition(camera.matrixWorld); };
  frame(page, () => 0);
  expect(frame(page, () => [cockpit.matrixWorld.elements[12], cockpit.position.x])).toEqual([[1, 1], [1, 1]]);
});

it('three.js gets its own methods back', () => {
  expect(Matrix4.prototype.copy).not.toBe(originals[0]);
  copies.dispose();
  expect([Matrix4.prototype.copy, Matrix4.prototype.multiplyMatrices, Matrix4.prototype.invert, Matrix4.prototype.makeTranslation, Vector3.prototype.setFromMatrixPosition, Vector3.prototype.project, Vector2.prototype.set]).toEqual(originals);
});
