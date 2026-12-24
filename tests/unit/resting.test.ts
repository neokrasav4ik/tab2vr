import { BoxGeometry, Group, LOD, Mesh, MeshBasicMaterial, Scene } from 'three';
import { expect, it } from 'vitest';
import { Resting } from '../../src/core/resting';

const box = () => new Mesh(new BoxGeometry(), new MeshBasicMaterial());
const world = () => { const scene = new Scene(), a = box(), hidden = box(), lod = new LOD(); hidden.visible = false; lod.addLevel(box(), 0); lod.addLevel(box(), 10); lod.levels[1]!.object.visible = false; scene.add(a, new Group().add(hidden), lod); const r = new Resting(); r.note(scene); return { scene, a, hidden, lod, r }; };

it('a scene that stays as it was drawn is at rest, whatever moves in it', () => {
  const { scene, a, lod, r } = world();
  a.position.x = 5;
  a.visible = false;
  lod.levels[1]!.object.visible = true; // the player's head came closer
  expect(r.same(scene)).toBe(true);
});
it('anything new in it means that the page loads, until it draws again', () => {
  const { scene, a, hidden, r } = world(), more = box();
  scene.add(more);
  expect(r.same(scene)).toBe(false);
  scene.remove(more);
  expect(r.same(scene), 'it goes on loading').toBe(false);
  r.note(scene);
  expect(r.same(scene)).toBe(true);
  a.material = new MeshBasicMaterial();
  expect(r.same(scene), 'another material').toBe(false);
  r.note(scene);
  hidden.visible = true;
  expect(r.same(scene), 'never drawn before').toBe(false);
  r.note(scene);
  scene.remove(a);
  expect(r.same(scene), 'the old level goes').toBe(false);
});
it('nothing is known before the first note', () => { expect(new Resting().same(new Scene())).toBe(false); });
