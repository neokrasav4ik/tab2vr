import { describe, expect, it } from 'vitest';
import { BackSide, BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, PlaneGeometry, Scene, SphereGeometry, Vector3 } from 'three';
import { heldBy, moveHeld } from '../../src/core/held';

describe('what hangs on the camera of the page', () => {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const m = new Mesh(new BoxGeometry(w, h, d)); m.position.set(x, y, z); return m; };
  const camera = (...hung: Object3D[]) => {
    const c = new PerspectiveCamera(75, 1.8, 0.1, 100);
    c.position.set(5, 2, 7); c.rotation.set(0.2, 1, 0);
    new Scene().add(c.add(...hung)).updateMatrixWorld(true);
    return c;
  };
  const held = (...hung: Object3D[]) => heldBy(camera(...hung), 75, 1.8);
  const gun = () => new Group().add(box(0.05, 0.1, 0.5, 0.25, -0.2, -0.5), box(0.05, 0.2, 0.05, 0.25, -0.3, -0.3));

  it('a weapon', () => {
    const g = gun();
    expect(held(g)).toEqual([{ object: g, around: false }]);
  });
  it('a shade over the whole view is not held, alone or next to a weapon', () => {
    const shade = new Mesh(new PlaneGeometry(2, 2)); shade.position.z = -0.5;
    const g = gun(), all = new Group().add(g, shade.clone());
    expect(held(shade)).toEqual([]);
    expect(held(all).map((h) => h.object)).toEqual([g]);
  });
  it('a cockpit is all around the player', () => {
    expect(held(box(1.6, 1, 2.4, 0, -0.6, -0.6))).toMatchObject([{ around: true }]);
  });
  it('a sky, and what is hidden or draws nothing', () => {
    const hidden = gun(); hidden.visible = false;
    expect(held(new Mesh(new SphereGeometry(500), new MeshBasicMaterial({ side: BackSide })), box(1, 1, 1, 0, 0, -80), hidden, new Object3D())).toEqual([]);
  });
  it('on a camera that is there for just that, a long spear is held, and a shade is not', () => {
    const spear = box(0.04, 0.04, 4, 0.3, -0.2, -1), shade = new Mesh(new PlaneGeometry(2, 2)), c = camera(spear, shade), still = c.matrixWorld.clone();
    shade.position.z = -0.5; c.updateMatrixWorld(true);
    expect(heldBy(c, 75, 1.8)).toEqual([]);
    c.matrixWorld.identity(); // an eye is drawn with it
    expect(heldBy(c, 75, 1.8, 1, still).map((h) => h.object)).toEqual([spear]);
  });
  it('is moved from where it hangs, however often', () => {
    const g = gun(), c = camera(g), [h] = heldBy(c, 75, 1.8), at = () => new Vector3().setFromMatrixPosition(g.children[0]!.matrixWorld), before = at(), own = c.matrixWorld.clone();
    const move = new Matrix4().makeTranslation(1, 2, 3);
    moveHeld(h!, move); moveHeld(h!, move);
    expect(at().distanceTo(before.add(new Vector3(1, 2, 3)))).toBeLessThan(1e-6);
    expect(c.matrixWorld.equals(own)).toBe(true);
  });
});
