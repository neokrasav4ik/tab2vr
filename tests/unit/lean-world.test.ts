import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LeanWorld } from '../../src/core/lean-world';
import type { Object3D, Scene } from '../../src/core/three';

/** How three.js goes through the world: what it finds, with the order that groups give it. */
function seen(o: THREE.Object3D, order = 0, found: Array<[string, number]> = []): Array<[string, number]> {
  if (!o.visible) return found;
  if ((o as THREE.Group).isGroup) order = o.renderOrder;
  else if ((o as THREE.LOD).isLOD) found.push(['lod ' + o.name, order]);
  else if ((o as THREE.Mesh).isMesh || (o as THREE.Light).isLight || (o as THREE.Sprite).isSprite) found.push([o.name, order]);
  for (const c of o.children) seen(c, order, found);
  return found;
}

function street(people = 60): { scene: THREE.Scene; persons: THREE.Group[]; hands: THREE.Bone[] } {
  const scene = new THREE.Scene(), persons: THREE.Group[] = [], hands: THREE.Bone[] = [];
  scene.add(Object.assign(new THREE.DirectionalLight(), { name: 'sun' }));
  for (let i = 0; i < people; i++) {
    const person = new THREE.Group(), body = Object.assign(new THREE.Mesh(), { name: 'body' + i });
    let bone: THREE.Object3D = person;
    for (let k = 0; k < 20; k++) { const b = new THREE.Bone(); bone.add(b); bone = b; }
    hands.push(bone as THREE.Bone);
    person.add(body);
    if (i % 5 === 0) body.add(Object.assign(new THREE.Mesh(), { name: 'hat' + i }));
    if (i % 7 === 0) { person.renderOrder = 3; }
    if (i % 11 === 0) { const lod = Object.assign(new THREE.LOD(), { name: 'far' + i }); lod.addLevel(Object.assign(new THREE.Mesh(), { name: 'near' + i })); person.add(lod); }
    scene.add(person);
    persons.push(person);
  }
  return { scene, persons, hands };
}

function run(lean: LeanWorld, scene: THREE.Scene, once: object | null = null): { found: Array<[string, number]>; walked: number } {
  let found: Array<[string, number]> = [], walked = 0;
  lean.draw(scene as unknown as Scene, once, () => { found = seen(scene); scene.traverseVisible(() => { walked++; }); });
  return { found, walked };
}

describe('the world as a list', () => {
  it('is the same things in the same order, without the bones', () => {
    const { scene } = street(), lean = new LeanWorld(), children = scene.children, hat = (children[1] as Object3D).children;
    const own = seen(scene);
    for (let i = 0; i < 3; i++) {
      const { found, walked } = run(lean, scene);
      expect(found).toEqual(own);
      expect(walked).toBeLessThan(400);
    }
    expect(scene.children).toBe(children);
    expect(children[1]!.children).toBe(hat);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
  });

  it('follows what the page hides, adds, takes away and orders', () => {
    const { scene, persons, hands } = street(), lean = new LeanWorld(), same = () => expect(run(lean, scene).found).toEqual(seen(scene));
    for (let i = 0; i < 6; i++) same();
    persons[3]!.visible = false; same();
    persons[3]!.visible = true; same();
    persons[4]!.renderOrder = 2; same();
    persons[4]!.renderOrder = 0; same();
    for (let i = 0; i < 6; i++) same();
    hands[2]!.add(Object.assign(new THREE.Mesh(), { name: 'umbrella' })); same();
    expect(run(lean, scene).found.map(([n]) => n)).toContain('umbrella');
    for (let i = 0; i < 6; i++) same();
    scene.remove(persons[8]!); same();
    hands[5]!.attach(hands[2]!.children[0]!); same();
    persons[9]!.children.length = 0; same(); // by hand
    scene.children = scene.children.filter((o) => o !== persons[10]); same();
  });

  it('is right in a world that changes in every frame', () => {
    const { scene, persons } = street(), lean = new LeanWorld();
    for (let i = 0; i < 80; i++) {
      const spark = Object.assign(new THREE.Mesh(), { name: 'spark' + i });
      persons[i % 60]!.add(spark);
      if (i > 3) for (const p of persons) { const old = p.children.find((c) => c.name === 'spark' + (i - 3)); if (old) p.remove(old); }
      expect(run(lean, scene).found).toEqual(seen(scene));
    }
  });

  it('updates the places of everything once, bones too, and not again for the second eye', () => {
    const { scene, hands } = street(), lean = new LeanWorld(), draw = {};
    hands[0]!.position.x = 5;
    run(lean, scene, draw);
    expect(hands[0]!.matrixWorld.elements[12]).toBe(5);
    let asked: unknown;
    lean.draw(scene as unknown as Scene, draw, () => { asked = scene.matrixWorldAutoUpdate; });
    expect(asked).toBe(false);
  });

  it('is the list of the first eye for the second, unless the page has taken something away', () => {
    const { scene, persons } = street(), lean = new LeanWorld(), draw = {}, first = run(lean, scene, draw).found;
    persons[1]!.visible = false;
    expect(run(lean, scene, draw).found).toEqual(first);
    scene.remove(persons[2]!);
    expect(run(lean, scene, draw).found).toEqual(seen(scene));
  });

  it('gives the page its world back when it changes it, or draws it, from inside of the draw', () => {
    const { scene, persons } = street(), lean = new LeanWorld(), { children } = scene, own = seen(scene), late = Object.assign(new THREE.Mesh(), { name: 'late' });
    lean.draw(scene as unknown as Scene, null, () => {
      lean.draw(scene as unknown as Scene, null, () => { expect(scene.children).toBe(children); expect(seen(scene)).toEqual(own); });
    });
    lean.draw(scene as unknown as Scene, null, () => { persons[1]!.children[1]!.add(late); scene.remove(persons[2]!); });
    expect(late.parent).toBe(persons[1]!.children[1]);
    expect(scene.children).toBe(children);
    expect(children).not.toContain(persons[2]);
    expect(run(lean, scene).found).toEqual(seen(scene));
  });

  it('leaves small worlds alone, and three.js as it was', () => {
    const { add } = THREE.Object3D.prototype, { scene } = street(3), lean = new LeanWorld();
    lean.draw(scene as unknown as Scene, null, () => { expect(scene.children.length).toBe(4); });
    expect(() => lean.draw(scene as unknown as Scene, null, () => { throw new Error('lost'); })).toThrow('lost');
    lean.dispose();
    expect(THREE.Object3D.prototype.add).toBe(add);
  });

  it('leaves a world alone in which it can\'t find its way', () => {
    const { scene, persons } = street(), lean = new LeanWorld();
    (persons[5] as unknown as { children: unknown }).children = null;
    let drawn = 0;
    const real = scene.updateMatrixWorld;
    scene.updateMatrixWorld = () => {};
    for (let i = 0; i < 3; i++) lean.draw(scene as unknown as Scene, null, () => { drawn++; expect(scene.children).toContain(persons[5]); });
    scene.updateMatrixWorld = real;
    expect(drawn).toBe(3);
    lean.dispose();
  });

  it('comes back after an error', () => {
    const { scene } = street(), lean = new LeanWorld(), { children } = scene;
    expect(() => lean.draw(scene as unknown as Scene, null, () => { throw new Error('lost'); })).toThrow('lost');
    expect(scene.children).toBe(children);
    expect(scene.matrixWorldAutoUpdate).toBe(true);
    lean.dispose();
  });
});
