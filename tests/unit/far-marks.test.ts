import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MarkPlaces, NONE, over, placeFar, undo, type Flat } from '../../src/core/far-marks';

const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 1000), lens = camera.projectionMatrix.elements;
camera.position.set(3, 5, -2);
camera.rotation.set(-0.3, 1.1, 0.2);
camera.updateMatrixWorld();
const window = { w: 1280, h: 720 }, sight = { world: camera.matrixWorld.elements, lens, own: lens };
const pxOf = (p: Vector3, s = window): Flat => { const v = p.clone().project(camera); return [1, 0, 0, 1, ((v.x + 1) / 2) * s.w, ((1 - v.y) / 2) * s.h]; };

describe('marks out in the world', () => {
  it('undoes and joins what moves a drawing', () => {
    const m: Flat = [2, 0.5, -0.5, 1.5, 30, -7];
    over(m, undo(m)).forEach((v, i) => expect(v).toBeCloseTo(NONE[i]!));
  });

  it('a mark stands before the very thing, as large as on the flat screen', () => {
    const thing = new Vector3(-4, 3.5, -5), at = pxOf(thing), far = -thing.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const m = new Matrix4().fromArray(placeFar(at, { x: -10, y: -10, w: 20, h: 20 }, window, sight, far));
    expect(new Vector3(0.5, 0.5, 0).applyMatrix4(m).distanceTo(thing)).toBeLessThan(1e-3);
    const [l, r] = [0, 1].map((x) => new Vector3(x, 0.5, 0).applyMatrix4(m).project(camera).x);
    expect(((r! - l!) / 2) * window.w).toBeCloseTo(20);
  });

  it('through the wide lens of an eye it keeps the size that it has through the page\'s own', () => {
    const eye = new PerspectiveCamera(95, 0.93), wide = { ...sight, lens: eye.projectionMatrix.elements }, box = { x: -10, y: -10, w: 20, h: 20 };
    const size = (s: typeof sight, axis: 0 | 4) => { const m = placeFar([1, 0, 0, 1, 640, 360], box, window, s, 10); return Math.hypot(m[axis]!, m[axis + 1]!, m[axis + 2]!); };
    for (const axis of [0, 4] as const) expect(size(wide, axis)).toBeCloseTo(size(sight, axis));
  });

  it('tells by the page\'s own calculations how far a thing is, and which px the page goes by; a name is over its owner', () => {
    const thing = new Vector3(-4, 3.5, -5), far = -thing.clone().applyMatrix4(camera.matrixWorldInverse).z, eye = { w: 2150, h: 2304 };
    for (const size of [window, eye]) {
      const places = new MarkPlaces(), run = () => { const at = pxOf(thing, size); return places.poll([at, [1, 0, 0, 1, at[4], at[5] - 40], [1, 0, 0, 1, at[4] + 50, at[5]]], window, eye, lens, camera, camera.position); };
      for (let i = 0; i < 10; i++) run();
      const [at, name, other] = run();
      expect(places.ofEye).toBe(size === eye);
      expect(at).toBeCloseTo(far, 2);
      expect(name).toBeCloseTo(far, 2);
      expect(other).toBe(0);
      places.dispose();
    }
    expect(Object.prototype.hasOwnProperty.call(Vector3.prototype, 'project') && Vector3.prototype.project.name).toBe('project');
  });
});
