import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { HeadCamera } from '../../src/core/head-camera';

const TURNED = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5);

function setUp() {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), base = new Vector3();
  let follows = 0;
  const rig = {
    follow: (c: PerspectiveCamera) => { follows++; base.copy(c.position); },
    headInWorld: (p: Vector3, q: Quaternion) => { p.copy(base).add(new Vector3(0, 0.1, 0)); q.copy(TURNED); },
  };
  const head = new HeadCamera(camera as never, rig as never, {} as never, () => [new Matrix4().makePerspective(-1, 1, 1, -1, 0.1, 100)] as never);
  return { camera, base, head, follows: () => follows };
}

describe('HeadCamera', () => {
  it('goes along when the page asks for the place of its camera first and moves it afterwards', () => {
    const { camera, base, head, follows } = setUp();
    camera.position.set(1, 0, 0);
    head.beginFrame();
    camera.updateMatrixWorld();
    camera.position.set(2, 0, 0);
    camera.quaternion.set(0, 0, 0, 1);
    camera.updateMatrixWorld();
    camera.updateMatrixWorld();
    expect(follows()).toBe(2);
    expect(base.x).toBe(2);
    expect(camera.position.toArray()).toEqual([2, 0.1, 0]);
    head.endFrame();
    expect(camera.position.toArray()).toEqual([2, 0, 0]);
    expect(camera.zoom).toBe(1);
  });

  it('leaves a page alone that only shifts its camera from where the head is', () => {
    const { camera, head, follows } = setUp();
    head.beginFrame();
    camera.updateMatrixWorld();
    camera.position.x += 0.01;
    camera.updateMatrixWorld();
    expect(follows()).toBe(1);
  });

  it("knows the page's own lens while its camera sees as much as the headset", () => {
    const { camera, head } = setUp(), own = camera.projectionMatrix.elements[5]!;
    head.beginFrame();
    camera.updateMatrixWorld();
    expect(camera.projectionMatrix.elements[5]).toBeLessThan(own * 0.8);
    expect(head.ownLens(camera as never)).toBeCloseTo(own);
    camera.fov = 30; // the page zooms in within its frame
    camera.updateProjectionMatrix();
    expect(head.ownLens(camera as never)).toBeCloseTo(1 / Math.tan(Math.PI / 12));
    head.endFrame();
    expect(head.ownLens(camera as never)).toBeCloseTo(1 / Math.tan(Math.PI / 12));
  });
});
