import { expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { differing, forget, wideLens } from '../../src/core/second-eye';

const NEAR = 0.1;
/** An eye of a headset: its lens is uneven, and it is turned outwards. */
function eye(x: number, turn: number, tangents: [left: number, right: number, top: number, bottom: number]): PerspectiveCamera {
  const c = new PerspectiveCamera(), [l, r, t, b] = tangents.map((v) => v * NEAR) as typeof tangents;
  c.projectionMatrix.makePerspective(l, r, t, b, NEAR, 1000);
  c.position.set(x, 1.6, 3);
  c.rotation.set(0.2, 0.7 + turn, 0.1);
  c.updateMatrixWorld();
  return c;
}

it('a picture that holds both eyes has in it all that one of them sees, and little more', () => {
  const eyes = [eye(-0.03, 0.08, [-1.3, 0.9, 1, -1.2]), eye(0.03, -0.08, [-0.9, 1.3, 1, -1.2])];
  const inside = (m: Matrix4, p: Vector3): boolean => { const q = p.clone().applyMatrix4(m); return Math.abs(q.x) <= 1.0001 && Math.abs(q.y) <= 1.0001; };
  let missed = 0, extra = 0, all = 0;
  for (const [i, own] of eyes.entries()) {
    const wide = wideLens(new Matrix4(), eyes, i, NEAR).multiply(own.matrixWorldInverse);
    for (const from of eyes) for (const x of [-1, -0.5, 0, 1]) for (const y of [-1, 0, 1]) for (const far of [NEAR, 0.5, 5, 900]) {
      const p = new Vector3(x, y, 0.5).applyMatrix4(from.projectionMatrix.clone().invert());
      p.multiplyScalar(-far / p.z).applyMatrix4(from.matrixWorld);
      if (!inside(wide, p)) missed++;
    }
    for (let a = 0; a < 360; a += 5) { // far things all around at the height of the eyes
      const p = new Vector3(100 * Math.sin((a * Math.PI) / 180), 1.6, 100 * Math.cos((a * Math.PI) / 180));
      const ahead = p.clone().applyMatrix4(own.matrixWorldInverse).z < 0, seen = eyes.some((e) => inside(new Matrix4().multiplyMatrices(e.projectionMatrix, e.matrixWorldInverse), p));
      if (!ahead) continue;
      all++;
      if (inside(wide, p) && !seen) extra++;
    }
  }
  expect(missed).toBe(0);
  expect(extra / all).toBeLessThan(0.12);
});

it('tells whose numbers differ', () => {
  const at = (...offsets: number[]) => offsets.map((offset) => ({ offset })), uniforms = at(4, 0, 20);
  const a = new Float32Array(24), b = new Float32Array(24), of = (x: Float32Array) => new Uint8Array(x.buffer);
  expect(differing(uniforms, of(a), of(b))!.size).toBe(0);
  b[19] = 1;
  b[21] = 2;
  expect([...differing(uniforms, of(a), of(b))!]).toEqual([uniforms[0], uniforms[2]]);
  expect(differing(at(4, 20), of(new Float32Array([1])), of(new Float32Array(1)))).toBe(null);
  expect(differing([...uniforms, {}], of(a), of(b)), 'one is nowhere').toBe(null);
});

it('numbers to set again are forgotten, but never a list of the page\'s own', () => {
  const values = [1, 2], buffer = new Float32Array([1, 2]), old = new Float32Array([1, 2]), list = new Float32Array([1, 2]);
  forget({ uniforms: [], values, buffer });
  forget({ uniforms: [], buffer: old }); // an older three.js compares with the buffer itself
  forget({ buffer: list });
  expect(values).toEqual([NaN, NaN]);
  expect([...buffer]).toEqual([1, 2]);
  expect([...old]).toEqual([NaN, NaN]);
  expect([...list]).toEqual([1, 2]);
});
