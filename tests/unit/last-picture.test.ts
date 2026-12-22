import { describe, expect, it } from 'vitest';
import { Matrix4, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry, ShaderMaterial, Texture, Vector3, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { LastPicture, viewIn } from '../../src/core/last-picture';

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

describe('a step drawn again', () => {
  it('reads what it read the first time, also when that was nothing yet', () => {
    const seen: unknown[] = [];
    let target: unknown = null;
    const past = { value: null as Texture | null }, quad = new Mesh(new PlaneGeometry(), new ShaderMaterial({ uniforms: { past } }));
    const renderer = {
      clear() {}, render() { seen.push(past.value); }, getRenderTarget: () => target, setRenderTarget(t: unknown) { target = t; },
      getClearAlpha: () => 1, getClearColor() {}, setClearColor() {}, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    } as unknown as WebGLRenderer;
    const last = new LastPicture(renderer as never, new PerspectiveCamera(), () => false), buffer = new WebGLRenderTarget(4, 4);
    target = buffer;
    last.begin();
    last.note([quad, new OrthographicCamera()] as never, false);
    past.value = buffer.texture; // from now on it reads what this very step has drawn
    last.end(true);
    last.play((_, draw) => draw());
    expect(seen).toEqual([null]);
    expect(past.value).toBe(buffer.texture);
  });
});
