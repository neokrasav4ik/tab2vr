import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { HeadCamera } from '../../src/core/head-camera';

const TURNED = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5);

function setUp() {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), base = new Vector3();
  let follows = 0;
  const rig = {
    follow: (c: PerspectiveCamera) => { follows++; base.copy(c.position); },
    headInPage: (p: Vector3, q: Quaternion) => { p.copy(base).add(new Vector3(0, 0.1, 0)); q.copy(TURNED); },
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

  it('a page that notes the place of its camera after the update, and goes on from there in the next frame: the head is never added to it', () => {
    const { camera, base, head } = setUp(), noted = { p: new Vector3(), q: new Quaternion() }, own: number[][] = [], seen: Quaternion[] = [];
    let t = 0;
    for (let n = 0; n < 4; n++) {
      head.beginFrame();
      if (n) { camera.position.copy(noted.p); camera.quaternion.copy(noted.q); camera.updateMatrixWorld(); }
      for (let step = 1; step < 3; step++) { // behind its hero
        t++;
        camera.position.set(t, 0, 0);
        camera.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.01 * t);
        camera.updateMatrixWorld();
      }
      noted.p.copy(camera.position); noted.q.copy(camera.quaternion);
      own.push([base.x, noted.q.angleTo(new Quaternion())]);
      seen.push(new Quaternion().setFromRotationMatrix(camera.matrixWorld));
      head.endFrame();
    }
    expect(head.apart).toBe(true);
    expect(own[3]![1]! - own[2]![1]!, 'only its own turns').toBeCloseTo(0.02);
    expect(own[3]![1]).toBeLessThan(0.1);
    expect(own[3]![0]! - own[2]![0]!).toBeCloseTo(2);
    for (const q of seen) expect(q.angleTo(TURNED), 'its matrices have the head').toBeLessThan(0.03);
    expect(camera.quaternion.angleTo(noted.q)).toBeLessThan(1e-6);
  });
});
