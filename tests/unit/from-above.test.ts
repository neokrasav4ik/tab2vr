import { Bone, BoxGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FromAbove } from '../../src/core/from-above';
import { Rig } from '../../src/core/rig';

const SETTINGS = { levelHorizon: true, up: 0, chase: false, chaseUp: 0, chaseBack: 0, forward: 0, drawDistance: 0 };
const stage = (down: number, height: number, ...more: Mesh[]) => lensed(50, down, height, ...more);
const lensed = (lens: number, down: number, height: number, ...more: Mesh[]) => {
  const scene = new Scene(), ground = new Mesh(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new MeshBasicMaterial());
  scene.add(ground, ...more); scene.updateMatrixWorld(true);
  const cam = new PerspectiveCamera(lens, 1.6, 0.1, 1000), rad = down * Math.PI / 180;
  cam.rotation.order = 'YXZ'; cam.position.set(0, height, height / Math.tan(rad)); cam.rotation.set(-rad, 0, 0); cam.updateMatrixWorld(true);
  const rig = new Rig(cam as never); let may = true, nobody = false, now = 0;
  const above = new FromAbove(() => scene as never, () => may, () => nobody);
  rig.above = (pos, d, ahead, meter, view) => above.place(pos, d, ahead, meter, view, now);
  const run = (ms = 2000) => { for (const end = now + ms; now < end; now += 14) rig.follow(cam as never, SETTINGS as never); const at = new Vector3().setFromMatrixPosition(rig.world as never), l = Math.hypot(at.x, at.y, at.z); return { at, far: l, down: Math.asin(at.y / l) * 180 / Math.PI }; };
  return { cam, rig, above, run, ground, scene, stop: () => { may = false; }, still: () => { nobody = true; } };
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial()); m.position.set(x, y, z); return m; };

describe('a page that looks from above', () => {
  it('has its middle before the player, as far away as it was, with a level horizon', () => {
    const s = stage(60, 23), far = 23 / Math.sin(Math.PI / 3), r = s.run();
    expect(r.down).toBeCloseTo(40, 1);
    expect(r.far).toBeCloseTo(far, 1);
    expect(s.rig.world.elements[5]).toBeCloseTo(1, 6); // up is up
  });

  it('is seen from a little lower than the page sees it, and never from too low', () => {
    expect(stage(35, 23).run().down).toBeCloseTo(30, 1);
    expect(stage(55, 23).run().down).toBeCloseTo(35, 1);
  });

  it('comes closer where the page has a narrow lens, and stays on its middle', () => {
    const s = lensed(32, 59, 37), far = 37 / Math.sin(59 * Math.PI / 180), r = s.run();
    expect(r.far).toBeCloseTo(far * Math.tan(16 * Math.PI / 180) / Math.tan(25 * Math.PI / 180), 1);
    expect(r.down).toBeCloseTo(39, 1);
    expect(lensed(8, 59, 37).run().far, 'not into it').toBeCloseTo(far * 0.4, 1);
  });

  it('takes him there in one smooth way', () => {
    const s = stage(60, 23); let was: number | null = null, most = 0;
    for (let i = 0; i < 300; i++) { const y = s.run(14).at.y; if (was !== null) most = Math.max(most, Math.abs(y - was)); was = y; }
    expect(s.above.middle!.map((v) => Math.round(v))).toEqual([0, 0, 0].map((v) => expect.closeTo(v, 5)));
    expect(most).toBeGreaterThan(0); expect(most).toBeLessThan(0.3);
  });

  it('goes back as smoothly when the page brings its camera down to the board', () => {
    const s = lensed(32, 60, 23); let was = s.run().at.clone(), most = 0;
    for (let d = 60; d > 20; d -= 0.25) {
      const rad = d * Math.PI / 180, far = 23 / Math.sin(Math.PI / 3);
      s.cam.position.set(0, far * Math.sin(rad), far * Math.cos(rad)); s.cam.rotation.set(-rad, 0, 0); s.cam.updateMatrixWorld(true);
      const at = s.run(14).at; most = Math.max(most, at.distanceTo(was)); was = at.clone();
    }
    expect(most).toBeLessThan(0.6);
    expect(s.run().at.distanceTo(s.cam.position)).toBeLessThan(0.01);
  });

  it('goes along with a hero that walks', () => {
    const s = stage(60, 23), was = s.run().at;
    s.cam.position.x += 10; s.cam.position.z -= 5; s.cam.updateMatrixWorld(true);
    const at = s.run(14).at;
    expect(at.x - was.x).toBeCloseTo(10, 3); expect(at.z - was.z).toBeCloseTo(-5, 3);
  });

  it('looks over what stands in the way', () => {
    expect(stage(60, 23, box(40, 10, 1, 0, 5, 14)).run().down).toBeGreaterThan(36);
    const trees = new InstancedMesh(new BoxGeometry(2, 14, 2), new MeshBasicMaterial(), 21);
    for (let i = 0; i < 21; i++) trees.setMatrixAt(i, new Matrix4().makeTranslation((i - 10) * 2, 7, 18));
    expect(stage(60, 23, trees).run().down).toBeGreaterThan(36);
  });

  it('asks nothing of what has a skeleton: that goes about, and a ray at it costs a whole frame', () => {
    const shape = new BoxGeometry(200, 12.5, 1), corners = shape.attributes.position!.count, bone = new Bone(), beast = new SkinnedMesh(shape, new MeshBasicMaterial());
    shape.setAttribute('skinIndex', new Uint16BufferAttribute(new Array(corners * 4).fill(0), 4)); shape.setAttribute('skinWeight', new Float32BufferAttribute(Array.from({ length: corners * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
    beast.add(bone); beast.bind(new Skeleton([bone])); beast.position.set(0, 6.25, 8);
    let asked = 0; beast.raycast = () => { asked++; };
    expect(stage(60, 23, beast).run().down).toBeCloseTo(40, 1);
    expect(asked).toBe(0);
  });

  it('stays where the page put it when nothing is clear', () => {
    expect(stage(60, 23, box(200, 12.5, 1, 0, 6.25, 8)).run().down).toBeCloseTo(60, 1);
  });

  it('leaves alone a usual view, somebody who looks at the floor, and a page whose view the mouse turns', () => {
    expect(stage(25, 10).run().down).toBeCloseTo(25, 1);
    expect(stage(60, 1.7).run().down).toBeCloseTo(60, 1);
    const s = stage(60, 23); s.stop(); expect(s.run().down).toBeCloseTo(60, 1);
  });

  it('takes him to a small table where nobody walks, and to none where somebody may look at the floor', () => {
    const table = () => box(1.6, 0.7, 4.8, 0, 0.35, 0), s = stage(40, 2, table());
    s.still(); expect(s.run().down).toBeLessThan(35);
    expect(stage(40, 2, table()).run().down).toBeCloseTo(40, 1);
  });

  it('waits until the page has flown its camera to its place', () => {
    const s = stage(60, 23);
    for (let i = 0; i < 100; i++) { s.cam.position.y += 1; s.cam.updateMatrixWorld(true); s.run(14); expect(s.above.found).toBeNull(); }
    s.run(); expect(s.above.found).not.toBeNull();
  });

  it('knows how far away the ground is under the cursor of the page', () => {
    const s = stage(60, 23); s.run();
    for (const [x, y] of [[0, 0], [0.7, -0.8], [-0.5, 0.6]] as const) {
      const p = new Vector3(x, y, 0.5).unproject(s.cam), dir = p.sub(s.cam.position), hit = s.cam.position.clone().addScaledVector(dir, 23 / -dir.y).applyMatrix4(s.cam.matrixWorldInverse);
      expect(s.above.depth(x, y, s.cam.projectionMatrix.elements, s.cam.matrixWorld.elements)).toBeCloseTo(-hit.z, 2);
    }
  });
});
