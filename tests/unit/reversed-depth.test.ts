import { Matrix4, PerspectiveCamera, Vector3, WebGPUCoordinateSystem, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { reverseEyes, reverseLens } from '../../src/core/reversed-depth';

const lens = () => new Matrix4().makePerspective(-0.12, 0.08, 0.1, -0.11, 0.1, 1000);
const depth = (m: Matrix4, z: number) => new Vector3(0, 0, z).applyMatrix4(m).z;

describe('reversed depth', () => {
  it('has the near at 1 and the far at 0, and leaves places in the picture alone', () => {
    const usual = lens(), turned = reverseLens(lens()), at = new Vector3(1, 2, -5);
    expect(depth(turned, -0.1)).toBeCloseTo(1, 5);
    expect(depth(turned, -1000)).toBeCloseTo(0, 5);
    const [a, b] = [at.clone().applyMatrix4(usual), at.clone().applyMatrix4(turned)];
    expect([b.x, b.y]).toEqual([a.x, a.y]);
  });

  it('WebGPU counts from 0 to 1, and shaders get the way back', () => {
    const e = new PerspectiveCamera();
    e.projectionMatrix.makePerspective(-0.12, 0.08, 0.1, -0.11, 0.1, 1000, WebGPUCoordinateSystem);
    const xr = { getCamera: () => ({ cameras: [e] }), updateCamera: () => {} }, camera = new PerspectiveCamera();
    const restore = reverseEyes({ xr, isWebGPURenderer: true, reversedDepthBuffer: true } as unknown as WebGLRenderer, camera);
    (xr.updateCamera as (c: PerspectiveCamera) => void)(camera);
    expect(depth(e.projectionMatrix, -0.1)).toBeCloseTo(1, 5);
    expect(depth(e.projectionMatrix, -1000)).toBeCloseTo(0, 5);
    expect(new Vector3(1, 2, -5).applyMatrix4(e.projectionMatrix).applyMatrix4(e.projectionMatrixInverse).z).toBeCloseTo(-5, 3);
    restore();
    expect(depth(e.projectionMatrix, -0.1)).toBeCloseTo(0, 5);
  });

  it('three.js reads the usual lenses before each draw, and draws with the turned ones', () => {
    const eyes = [new PerspectiveCamera(), new PerspectiveCamera()], read: number[] = [];
    for (const e of eyes) e.projectionMatrix.copy(lens());
    const xr = { getCamera: () => ({ cameras: eyes }), updateCamera: () => { read.push(depth(eyes[0]!.projectionMatrix, -0.1)); } };
    const camera = new PerspectiveCamera(), before = xr.updateCamera;
    const restore = reverseEyes({ xr, capabilities: { reversedDepthBuffer: true } } as unknown as WebGLRenderer, camera);
    for (let i = 0; i < 3; i++) {
      if (i === 2) for (const e of eyes) e.projectionMatrix.copy(lens()); // the next frame of the headset
      (xr.updateCamera as (c: PerspectiveCamera) => void)(camera);
      for (const e of eyes) { expect(depth(e.projectionMatrix, -0.1)).toBeCloseTo(1, 5); expect(e.reversedDepth).toBe(true); }
    }
    for (const n of read) expect(n).toBeCloseTo(-1, 5);
    restore();
    expect(xr.updateCamera).toBe(before);
    expect(depth(eyes[1]!.projectionMatrix, -0.1)).toBeCloseTo(-1, 5);
  });
});
