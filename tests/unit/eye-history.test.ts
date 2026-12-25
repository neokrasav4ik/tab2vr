import { expect, it } from 'vitest';
import { Matrix4, Vector3 } from 'three';
import { EyeHistory } from '../../src/core/eye-history';

it('a number that the page sets once per frame is the same for both eyes, one that an effect sets while an eye is drawn is kept for each', () => {
  const nothing = (..._: unknown[]): void => {}, backend = { draw: nothing, finishRender: nothing, compute: nothing, copyTextureToTexture: nothing, get: () => ({}) };
  const history = new EyeHistory({ backend } as never), camera = new Vector3(), view = new Matrix4(), before = new Vector3();
  const quad = { object: { isQuadMesh: true }, getBindings: () => [{ bindings: [{ uniforms: [camera, view, before].map((value) => ({ nodeUniform: { node: { value } } })) }] }] };
  const seen: Array<{ camera: number; view: number; before: number }> = [];
  for (let frame = 1; frame <= 5; frame++) {
    const at = Math.min(frame, 4); // it walks, then stands
    camera.set(at, 0, 0);
    view.makeTranslation(at, 0, 0);
    for (const eye of [0, 1]) {
      history.begin(eye, frame);
      backend.draw.call(backend, quad, null);
      seen.push({ camera: camera.x, view: view.elements[12]!, before: before.x });
      before.set(at * 10 + eye, 0, 0); // what this eye has seen, for its next picture
      history.end();
    }
  }
  expect(seen.map((s) => s.camera)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 4, 4]);
  expect(seen.map((s) => s.view)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 4, 4]);
  expect(seen.slice(6).map((s) => s.before)).toEqual([30, 31, 40, 41]);
  history.dispose();
});
