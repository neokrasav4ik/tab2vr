import { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { Rig } from '../../src/core/rig';

const SETTINGS = { levelHorizon: true, up: 0, chase: false, chaseUp: 0, chaseBack: 0, forward: 0, drawDistance: 0 };

it('goes back to where the page drew its world last, until the player looks for a new place', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 100), rig = new Rig(camera as never);
  const at = (x: number) => { camera.position.x = x; rig.follow(camera as never, SETTINGS as never); return rig.world.elements[12]; };
  expect(rig.stay()).toBe(false);
  expect(at(1)).toBe(1);
  rig.keep();
  expect(at(2)).toBe(2);
  expect(rig.stay()).toBe(true);
  expect(rig.world.elements[12]).toBe(1);
  rig.recenter();
  expect(rig.stay()).toBe(false);
});
