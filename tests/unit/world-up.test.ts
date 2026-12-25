import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Rig } from '../../src/core/rig';
import { placeOf, WorldUp } from '../../src/core/world-up';

const SETTINGS = { levelHorizon: true, up: 0, chase: false, chaseUp: 0, chaseBack: 0, forward: 0, drawDistance: 0 };
const looks = (up: [number, number, number], from: [number, number, number], to: [number, number, number]) => {
  const c = new PerspectiveCamera(); c.up.set(...up); c.position.set(...from); c.lookAt(...to); return c;
};
const sees = (c: PerspectiveCamera, world = new Scene()) => new WorldUp().see(c as never, world as never);

describe('which way is up', () => {
  it('z, when the camera says so and looks along the ground', () => {
    expect(sees(looks([0, 0, 1], [0, 0, 6], [5, 1, 6]))).toBe(true);
    expect(sees(looks([0, 1, 0], [0, 6, 0], [5, 6, 1]))).toBe(false);
  });
  it('y, when a camera with up along z only looks from above', () => {
    for (const z of [1, -1]) expect(sees(looks([0, 0, z], [0, 40, 0], [0, 0, 0]))).toBe(false);
  });
  it('z, when the whole world says so, wherever the camera looks', () => {
    const world = new Scene(); world.up.set(0, 0, 1);
    expect(sees(looks([0, 0, 1], [0, 0, 6], [0, 5, 6]), world)).toBe(true);
  });
  it('stays with it when the player looks straight to the north, and leaves it with the camera', () => {
    const up = new WorldUp(), c = looks([0, 0, 1], [0, 0, 6], [5, 0, 6]);
    expect(up.see(c as never)).toBe(true);
    c.lookAt(0, 5, 6);
    expect(up.see(c as never)).toBe(true);
    c.up.set(0, 1, 0);
    expect(up.see(c as never)).toBe(false);
  });
});

describe('a world with z up', () => {
  const camera = looks([0, 0, 1], [3, 4, 6], [8, 4, 5]), rig = new Rig(camera as never);
  const axis = (i: number) => new Vector3().setFromMatrixColumn(rig.world as never, i);
  rig.zUp = true;

  it('the player stands straight where the camera is and looks the same way', () => {
    rig.follow(camera as never, SETTINGS as never);
    expect(axis(1).distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-6);
    expect(axis(2).distanceTo(new Vector3(-1, 0, 0))).toBeLessThan(1e-6);
    expect(axis(3).distanceTo(new Vector3(3, 4, 6))).toBeLessThan(1e-6);
  });
  it('goes up along z, and back to where the page drew its world', () => {
    rig.keep();
    rig.follow(camera as never, { ...SETTINGS, up: 2 } as never);
    expect(axis(3).distanceTo(new Vector3(3, 4, 8))).toBeLessThan(1e-6);
    rig.stay();
    expect(axis(3).distanceTo(new Vector3(3, 4, 6))).toBeLessThan(1e-6);
    expect(axis(1).z).toBeCloseTo(1);
  });
  it('walks over the ground', () => {
    rig.go([0, 0, -2], 0);
    rig.follow(camera as never, SETTINGS as never);
    expect(axis(3).distanceTo(new Vector3(3, 6, 6))).toBeLessThan(1e-6);
    rig.goBack();
  });
  it("puts the page's own camera where the head is, standing straight", () => {
    rig.follow(camera as never, SETTINGS as never);
    const c = looks([0, 0, 1], [0, 0, 0], [1, 0, 0]);
    rig.headInPage(c.position as never, c.quaternion as never);
    expect(c.position.distanceTo(new Vector3(3, 4, 6))).toBeLessThan(1e-6);
    expect(new Vector3(0, 0, -1).applyQuaternion(c.quaternion).distanceTo(new Vector3(1, 0, 0))).toBeLessThan(1e-6);
    expect(new Vector3(0, 1, 0).applyQuaternion(c.quaternion).distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-6);
  });
  it('is asked about by whoever moves the body, not only once a frame', () => {
    const other = new Rig(camera as never), up = new WorldUp();
    other.up = (c) => up.see(c);
    other.follow(camera as never, SETTINGS as never);
    expect(other.zUp).toBe(true);
    expect(new Vector3().setFromMatrixColumn(other.world as never, 1).distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-6);
  });
  it('the place of the camera is told with y up, also inside a group', () => {
    const group = new Group(); group.position.set(1, 1, 1); group.add(camera); group.updateMatrixWorld(true);
    const { pos, dir, roll } = placeOf(camera as never, true);
    expect(pos).toEqual([4, 7, -5]);
    expect(dir[1]).toBeLessThan(0);
    expect(roll).toBeCloseTo(0);
    group.remove(camera);
  });
});
