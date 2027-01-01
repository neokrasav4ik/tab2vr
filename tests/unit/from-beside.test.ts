import { BoxGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FromBeside } from '../../src/core/from-beside';

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial()); m.position.set(x, y, z); return m; };
/** A camera 15 away from somebody at z 0, beside him. */
function stage(fov = 29) {
  const scene = new Scene(), hero = box(1.2, 1.6, 1, -2, 0.8, 0), hill = box(20, 5, 1, 0, 2, -60), sky = new Mesh(new PlaneGeometry(900, 300), new MeshBasicMaterial()), tree = box(1, 3, 1, 9, 1.5, -6);
  sky.position.z = -90; scene.add(hero, hill, sky, tree);
  const cam = new PerspectiveCamera(fov, 1.78, 0.1, 300); cam.position.set(0, 1.9, 15);
  let now = 0, may = true;
  const beside = new FromBeside(() => scene as never, () => may, Vector3 as never);
  const run = (ms: number, step: (dt: number) => void = () => {}) => { let off = 0; for (const end = now + ms; now < end; now += 14) { step(0.014); scene.updateMatrixWorld(true); cam.updateMatrixWorld(true); off = beside.poll(cam as never, 1, now); } return off; };
  const along = (dt: number) => { cam.position.x += 5 * dt; hero.position.x += 5 * dt; sky.position.x += 5 * dt; };
  return { scene, cam, hero, beside, run, along, forbid: () => { may = false; } };
}

describe('a page that goes along beside somebody who runs', () => {
  it('has the player closer to him, as far as its lens is narrow', () => {
    const s = stage(), off = s.run(6000, s.along), reach = 15 * Math.tan(14.5 * Math.PI / 180) / Math.tan(25 * Math.PI / 180);
    expect(s.beside.found!.far).toBeCloseTo(15, 1);
    expect(off).toBeCloseTo(15 - reach, 1);
  });

  it('knows him while he jumps', () => {
    const s = stage(); let t = 0;
    s.run(6000, (dt) => { s.along(dt); s.hero.position.y = 0.8 + 2 * Math.abs(Math.sin((t += dt) * 4)); });
    expect(s.beside.found!.far).toBeCloseTo(15, 1);
  });

  it('goes there in one smooth way, stays there when he rests, and goes back when it may not', () => {
    const s = stage(); let was = 0, most = 0;
    for (let i = 0; i < 400; i++) { const off = s.run(14, s.along); most = Math.max(most, Math.abs(off - was)); was = off; }
    expect(most).toBeLessThan(0.15);
    expect(s.run(5000)).toBeCloseTo(was, 5);
    s.forbid();
    expect(s.run(2000)).toBe(0);
  });

  it('leaves the player where he is while nothing moves, and where nobody goes along', () => {
    const s = stage();
    expect(s.run(4000)).toBe(0);
    expect(s.run(4000, (dt) => { s.cam.position.x += 5 * dt; })).toBe(0);
  });

  it('leaves alone who is followed from behind, a wide lens, a look from above', () => {
    const behind = stage(), wide = stage(50), high = stage();
    expect(behind.run(6000, (dt) => { behind.cam.position.z -= 5 * dt; behind.hero.position.z -= 5 * dt; })).toBe(0);
    expect(wide.run(6000, wide.along)).toBe(0);
    high.cam.position.y = 12; high.cam.rotation.x = -0.65;
    expect(high.run(6000, high.along)).toBe(0);
  });

  it('does not go back and forth when the page widens its lens a little with the speed', () => {
    const s = stage(33); let t = 0;
    const off = s.run(6000, s.along);
    expect(off).toBeGreaterThan(4);
    const sway = (dt: number) => { s.along(dt); s.cam.fov = 35 + 3 * Math.sin((t += dt) * 2); s.cam.updateProjectionMatrix(); };
    for (let i = 0; i < 300; i++) expect(Math.abs(s.run(14, sway) - off)).toBeLessThan(0.01);
    s.cam.fov = 50; s.cam.updateProjectionMatrix();
    expect(s.run(2000)).toBe(0);
  });

  it('keeps his share of the way when the camera comes nearer and goes away again, without a jump', () => {
    const s = stage(); let was = s.run(6000, s.along), most = 0;
    const share = was / 15;
    for (let i = 0; i < 200; i++) { const off = s.run(14, (dt) => { s.along(dt); if (s.cam.position.z > 6) s.cam.position.z -= 5 * dt; }); most = Math.max(most, Math.abs(off - was)); was = off; }
    expect(was / s.cam.position.z).toBeCloseTo(share, 1);
    expect(s.cam.position.z - was, 'not into him').toBeGreaterThan(3);
    expect(most).toBeLessThan(0.1);
  });

  it('goes by the lens of the page, also where the matrix of its camera is that of an eye', () => {
    const s = stage();
    const off = s.run(6000, (dt) => { s.along(dt); s.cam.projectionMatrix.makePerspective(-0.1, 0.1, 0.1, -0.1, 0.1, 300); });
    expect(off).toBeGreaterThan(5);
  });

  it('does not put him into a wall on the way', () => {
    const s = stage(), wall = box(400, 8, 0.5, 0, 2, 10);
    s.scene.add(wall);
    expect(s.run(6000, s.along)).toBe(0);
  });
});
