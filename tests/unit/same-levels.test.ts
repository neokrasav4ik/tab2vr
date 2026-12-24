import { BoxGeometry, LOD, Mesh, PerspectiveCamera, Scene } from 'three';
import { expect, it } from 'vitest';
import { SameLevels } from '../../src/core/same-levels';

const make = () => {
  const scene = new Scene(), camera = new PerspectiveCamera(), lod = new LOD();
  for (const d of [0, 10]) lod.addLevel(new Mesh(new BoxGeometry()), d);
  scene.add(lod);
  const eye = { now: null as number | null }, levels = new SameLevels(camera, () => eye.now);
  const see = (index: number | null, z: number, by = camera) => { eye.now = index; by.position.z = z; by.updateMatrixWorld(); lod.update(by); return lod.levels.findIndex((l) => l.object.visible); };
  return { scene, camera, levels, see };
};

it('the second eye sees the level of the first one, and stays where it is', () => {
  const { scene, camera, levels, see } = make();
  expect([see(0, 9.97), see(1, 10.03)], 'without us').toEqual([0, 1]);
  levels.look(scene);
  levels.begin();
  expect([see(0, 9.97), see(1, 10.03)]).toEqual([0, 0]);
  expect(camera.matrixWorld.elements[14]).toBe(10.03);
  levels.begin();
  expect([see(0, 10.03), see(1, 9.97)], 'a frame later').toEqual([1, 1]);
});

it('the view of the page and other cameras choose for themselves', () => {
  const { scene, levels, see } = make();
  levels.look(scene);
  levels.begin();
  see(0, 9);
  expect(see(null, 11)).toBe(1);
  expect(see(1, 11, new PerspectiveCamera()), 'a mirror').toBe(1);
  expect(see(1, 11)).toBe(0);
});

it('a page that draws only for the second eye in a frame gets its level', () => {
  const { scene, levels, see } = make();
  levels.look(scene);
  levels.begin();
  see(0, 9);
  levels.begin();
  expect(see(1, 11)).toBe(1);
});

it('three.js has its method back in the end', () => {
  const { update } = LOD.prototype, { scene, levels } = make();
  levels.look(scene);
  expect(LOD.prototype.update).not.toBe(update);
  levels.dispose();
  expect(LOD.prototype.update).toBe(update);
});
