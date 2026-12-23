import { expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Scene } from 'three';
import { EyeNumbers } from '../../src/core/eye-numbers';
import { hookMath } from '../../src/core/math-hooks';

it('three.js is changed once, before the page is compiled, and never again: not for VR, and not after it', () => {
  const hooks = hookMath(new Scene()), own = () => Object.values(Object.getOwnPropertyDescriptors(Matrix4.prototype)).map((d) => d.value as unknown);
  const early = own(), camera = new PerspectiveCamera();
  expect(hookMath(camera)).toBe(hooks);
  const numbers = new EyeNumbers(camera, true);
  numbers.watch(true);
  expect(hooks.watcher).toBeTruthy();
  numbers.toEye(0, null)();
  expect(hooks.watcher, 'the page goes on after its draw').toBeTruthy();
  numbers.pause();
  expect(hooks.watcher, 'nobody listens between two frames of the page').toBe(null);
  expect(own()).toEqual(early);
  const next = new EyeNumbers(camera, true);
  next.watch(true);
  numbers.dispose();
  expect(hooks.watcher, 'the one that has come after it goes on').toBeTruthy();
  next.dispose();
  expect(hooks.watcher).toBe(null);
  expect(own()).toEqual(early);
});

it('with nobody watching, matrices are what they are', () => {
  hookMath(new Scene());
  const a = new Matrix4().makeTranslation(1, 2, 3), b = new Matrix4().makeScale(2, 2, 2), to = new Matrix4();
  expect(to.multiplyMatrices(a, b)).toBe(to);
  expect(to.elements.slice(12, 15)).toEqual([1, 2, 3]);
  expect(to.clone().invert().multiply(to).elements).toEqual(new Matrix4().elements);
  expect(new Matrix4().copy(a).elements).toEqual(a.elements);
});
