// Hooks on three.js's own matrix functions: tell what a page calculates from what.
import type { Camera, Matrix4, Vector3 } from 'three';
import type { Object3D } from './three';

/** Does the calculation itself, with the function it is given, and notes what it needs. */
export interface MathWatcher {
  copy(own: Matrix4['copy'], to: Matrix4, from: Matrix4): Matrix4;
  clone(own: Matrix4['clone'], from: Matrix4): Matrix4;
  product(own: Matrix4['multiplyMatrices'], to: Matrix4, a: Matrix4, b: Matrix4): Matrix4;
  inverse(own: Matrix4['invert'], m: Matrix4): Matrix4;
  turn(own: Matrix4['extractRotation'], to: Matrix4, from: Matrix4): Matrix4;
  placeOf(own: Vector3['setFromMatrixPosition'], to: Vector3, m: Matrix4): Vector3;
  project(own: Vector3['project'], v: Vector3, camera: Camera): Vector3;
  direct(own: Vector3['transformDirection'], v: Vector3, m: Matrix4): Vector3;
}
/** `sight`: camera → world for a ray through a place of its picture (-1..1), if that is another than the camera's own. */
export interface MathHooks { watcher: MathWatcher | null; sight: ((camera: Object3D, x: number, y: number) => Matrix4 | null) | null }

const installed = new WeakMap<object, MathHooks>();

/**
 * To be put in place as early as the page's three.js can be found, and they stay: once the browser has compiled the page's code
 * for these classes, any change to them makes it slower for good (a game with many objects: 2 ms in every frame). Before that they
 * cost nothing. `object`: any object of the page's three.js.
 */
export function hookMath(object: Pick<Object3D, 'matrixWorld' | 'position'>): MathHooks {
  const matrix = Object.getPrototypeOf(object.matrixWorld) as Matrix4, vector = Object.getPrototypeOf(object.position) as Vector3;
  const known = installed.get(matrix);
  if (known) return known;
  const hooks: MathHooks = { watcher: null, sight: null };
  installed.set(matrix, hooks);
  const { clone, copy, multiplyMatrices, invert, extractRotation } = matrix, { setFromMatrixPosition, unproject, project, transformDirection } = vector;
  let start: Vector3 | null = null, of: Matrix4 | null = null; // where the last ray begins
  matrix.copy = function (this: Matrix4, m) { return (hooks.watcher ? hooks.watcher.copy(copy, this, m) : copy.call(this, m)) as typeof this; };
  matrix.clone = function (this: Matrix4) { return (hooks.watcher ? hooks.watcher.clone(clone, this) : clone.call(this)) as typeof this; };
  matrix.multiplyMatrices = function (this: Matrix4, a, b) {
    return (hooks.watcher ? hooks.watcher.product(multiplyMatrices, this, a, b) : multiplyMatrices.call(this, a, b)) as typeof this;
  };
  // Very old versions have none.
  if (invert) matrix.invert = function (this: Matrix4) { return (hooks.watcher ? hooks.watcher.inverse(invert, this) : invert.call(this)) as typeof this; };
  matrix.extractRotation = function (this: Matrix4, m) {
    return (hooks.watcher ? hooks.watcher.turn(extractRotation, this, m) : extractRotation.call(this, m)) as typeof this;
  };
  vector.setFromMatrixPosition = function (this: Vector3, m) {
    if (hooks.sight) { start = this; of = m; }
    return (hooks.watcher ? hooks.watcher.placeOf(setFromMatrixPosition, this, m) : setFromMatrixPosition.call(this, m)) as typeof this;
  };
  if (project) vector.project = function (this: Vector3, camera) { return (hooks.watcher ? hooks.watcher.project(project, this, camera) : project.call(this, camera)) as typeof this; };
  if (transformDirection) vector.transformDirection = function (this: Vector3, m) { return (hooks.watcher ? hooks.watcher.direct(transformDirection, this, m) : transformDirection.call(this, m)) as typeof this; };
  // Raycaster.setFromCamera: the ray begins where the camera is, and then a place of its picture says where to.
  if (unproject) vector.unproject = function (this: Vector3, camera) {
    const at = hooks.sight?.(camera, this.x, this.y);
    if (!at) return unproject.call(this, camera) as typeof this;
    if (start && start !== this && of === camera.matrixWorld) setFromMatrixPosition.call(start, at);
    start = of = null;
    return this.applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(at);
  };
  return hooks;
}
