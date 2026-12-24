import * as THREE from 'three';
// @ts-expect-error: it has no types of its own
import * as OLD from 'three-r150';
import { describe, expect, it } from 'vitest';
import { LeanWorld } from '../../src/core/lean-world';
import { boxesOf, movesByBones, Unseen } from '../../src/core/unseen';
import type { Object3D, Scene, WebGLRenderer } from '../../src/core/three';

const full = (chunks: Record<string, string>, text: string): string => text.replace(/^[ \t]*#include +<([\w./]+)>/gm, (_, k: string) => full(chunks, chunks[k]!));
const own = full(THREE.ShaderChunk, THREE.ShaderLib.standard.vertexShader);

let seed = 7;
const rnd = (a = -1, b = 1): number => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

/** A body of 12 bones in a chain, in a pose of its own, somewhere in the world. */
function person(material: THREE.Material = new THREE.MeshStandardMaterial()): THREE.SkinnedMesh {
  const g = new THREE.CapsuleGeometry(0.3, 1.6, 4, 8), n = g.attributes.position!.count, index: number[] = [], weight: number[] = [];
  for (let i = 0; i < n; i++) {
    const h = (g.attributes.position!.getY(i) + 1.1) / 2.2 * 11, a = Math.max(0, Math.min(10, Math.floor(h))), w = Math.max(0, Math.min(1, h - a));
    index.push(a, a + 1, 0, 0); weight.push(1 - w, w, 0, 0);
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  const mesh = new THREE.SkinnedMesh(g, material), bones: THREE.Bone[] = [];
  for (let i = 0; i < 12; i++) { const b = new THREE.Bone(); b.position.y = i ? 0.2 : -1.1; bones[i - 1]?.add(b); bones.push(b); }
  mesh.add(bones[0]!);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.frustumCulled = false;
  mesh.computeBoundingSphere();
  pose(mesh);
  return mesh;
}
function pose(mesh: THREE.SkinnedMesh): void {
  mesh.position.set(rnd(-20, 20), rnd(-3, 3), rnd(-20, 20));
  mesh.rotation.set(rnd(), rnd(-3, 3), rnd());
  mesh.scale.setScalar(rnd(0.3, 3));
  for (const b of mesh.skeleton.bones) b.rotation.set(rnd(), rnd(), rnd());
  mesh.skeleton.bones[0]!.position.set(rnd(-4, 4), rnd(-4, 4), rnd(-4, 4));
  mesh.updateMatrixWorld(true);
}
const renderer = (shader = own): WebGLRenderer => ({ properties: { get: (m: object) => m }, getContext: () => ({ getShaderSource: () => shader }) }) as unknown as WebGLRenderer;
const drawn = (m: THREE.Mesh): THREE.Mesh => { (m.material as unknown as { currentProgram: object }).currentProgram = { vertexShader: {} }; return m; };
const look = (u: Unseen, ...m: THREE.Object3D[]): ReturnType<Unseen['look']> => u.look(m as unknown as Object3D[]);
/** Points of the body as the graphics card puts them. */
const points = (m: THREE.SkinnedMesh): THREE.Vector3[] => Array.from({ length: m.geometry.attributes.position!.count }, (_, i) => m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld));

describe('bodies outside of the picture', () => {
  it('the ball holds every point of the body, in any pose', () => {
    const u = new Unseen(renderer()), m = person();
    drawn(m);
    let loose = 0;
    for (let k = 0; k < 300; k++) {
      pose(m);
      const [c] = look(u, m), ball = new THREE.Sphere().copy(c!.ball as never).applyMatrix4(m.matrixWorld);
      const far = Math.max(...points(m).map((p) => p.distanceTo(ball.center)));
      expect(far).toBeLessThanOrEqual(ball.radius);
      loose += ball.radius / far / 300;
    }
    expect(loose).toBeLessThan(1.6);
  });

  it('three.js leaves out only those with no point in the picture, and afterwards all is as the page left it', () => {
    const u = new Unseen(renderer()), all = Array.from({ length: 150 }, () => person()), cam = new THREE.PerspectiveCamera(100, 1, 0.1, 60);
    all.forEach(drawn);
    cam.updateMatrixWorld();
    const f = new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse));
    const before = all.map((m) => m.boundingSphere), found = look(u, ...all), back = u.check(found);
    expect(found.length).toBe(150);
    const out = all.filter((m) => m.frustumCulled && !f.intersectsObject(m));
    for (const m of out) expect(points(m).some((p) => f.containsPoint(p))).toBe(false);
    expect(out.length).toBeGreaterThan(60);
    expect(all.map((m) => m.boundingSphere!.center)).toEqual(before.map((b) => b!.center)); // the order is sorted by it
    back();
    expect(all.every((m, i) => !m.frustumCulled && m.boundingSphere === before[i])).toBe(true);
  });

  it('knows the shaders of three.js, and those of a page that only colours', () => {
    for (const k of ['standard', 'physical', 'lambert', 'phong', 'toon', 'basic', 'depth', 'normal'] as const) {
      expect(movesByBones(full(THREE.ShaderChunk, THREE.ShaderLib[k].vertexShader)), k).toBe(true);
      expect(movesByBones(full(OLD.ShaderChunk, OLD.ShaderLib[k].vertexShader)), 'r150 ' + k).toBe(true);
    }
    expect(movesByBones(own.replace('vec3 transformed = vec3( position );', 'vec3 transformed = vec3( position );\nvSlot = _slot;'))).toBe(true);
  });

  it('leaves alone what a page moves by itself', () => {
    for (const more of ['transformed.y += sin( time );', 'transformed *= 2.0;', 'bend( transformed );', 'mvPosition.xyz += wind;', 'gl_Position.xy += shake;', 'gl_Position = vec4( position.xy, 0.0, 1.0 );', 'skinned.y -= curve( skinned.z );']) {
      expect(movesByBones(own.replace(/gl_Position = projectionMatrix \* mvPosition;/, (s) => `${s}\n${more}`)), more).toBe(false);
    }
    expect(movesByBones('void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }')).toBe(false);
  });

  it('leaves alone those it cannot be sure of', () => {
    const u = new Unseen(renderer()), odd: Array<(m: THREE.SkinnedMesh) => void> = [
      (m) => { m.frustumCulled = true; }, (m) => { m.onBeforeRender = () => {}; }, (m) => { m.customDepthMaterial = new THREE.MeshDepthMaterial(); }, (m) => { m.bindMode = 'detached'; },
      (m) => { m.boundingSphere = null as never; }, (m) => { (m.material as THREE.MeshStandardMaterial).displacementMap = new THREE.Texture(); }, (m) => { m.material = [m.material as THREE.Material]; },
      (m) => { m.geometry.morphAttributes.position = [m.geometry.attributes.position as THREE.BufferAttribute]; }, (m) => { m.geometry.attributes.skinWeight!.setX(3, 2); }, (m) => { m.matrixWorld.elements[0]! *= 2; },
    ];
    for (const change of odd) { const m = person(); drawn(m); change(m); expect(look(u, m), String(change)).toEqual([]); }
    expect(look(u, person())).toEqual([]); // not drawn yet
    expect(boxesOf(new THREE.BoxGeometry())).toBeNull();
  });

  it('a new shape or new first places of the bones make a new ball', () => {
    const u = new Unseen(renderer()), m = person();
    drawn(m);
    const was = look(u, m)[0]!.ball.radius;
    m.geometry.attributes.position!.setY(0, 50); m.geometry.attributes.position!.needsUpdate = true;
    const now = look(u, m)[0]!.ball.radius;
    expect(now).toBeGreaterThan(was + 20);
  });

  it('the parts of one person, on the same bones, are each held by a ball of their own', () => {
    const u = new Unseen(renderer()), m = person(), parts = [m];
    for (let k = 1; k < 4; k++) {
      const part = new THREE.SkinnedMesh(m.geometry.clone().scale(1 + k / 5, 1, 1 + k / 9).translate(k / 20, 0, 0), new THREE.MeshStandardMaterial());
      part.frustumCulled = false;
      m.add(part); part.bind(new THREE.Skeleton(m.skeleton.bones, m.skeleton.boneInverses.map((b) => b.clone())), m.bindMatrix);
      part.computeBoundingSphere(); parts.push(part);
    }
    parts.forEach(drawn);
    for (let k = 0; k < 100; k++) {
      pose(m);
      const found = look(u, ...parts);
      expect(found.length).toBe(4);
      found.forEach(({ ball }, i) => {
        const b = new THREE.Sphere().copy(ball as never).applyMatrix4(parts[i]!.matrixWorld), far = Math.max(...points(parts[i]!).map((p) => p.distanceTo(b.center)));
        expect(far).toBeLessThanOrEqual(b.radius);
        expect(b.radius / far).toBeLessThan(2.5);
      });
    }
  });

  it('a bone put in the place of another is followed, and one that is nowhere leaves the body as it was', () => {
    const u = new Unseen(renderer()), m = person();
    drawn(m); look(u, m);
    const bone = new THREE.Bone();
    bone.matrixWorld.makeTranslation(500, 0, 0); m.skeleton.bones[10] = bone;
    expect(look(u, m)).toEqual([]);
    expect(look(u, m)[0]!.ball.radius * m.scale.x).toBeGreaterThan(400);
    bone.matrixWorld.elements[12] = NaN;
    expect(look(u, m)).toEqual([]);
  });

  it('works while the world is drawn as a list, for both eyes', () => {
    const scene = new THREE.Scene(), all = Array.from({ length: 100 }, () => person());
    scene.add(...all); all.forEach(drawn);
    const lean = new LeanWorld(new Unseen(renderer())), once = {}, seen: number[] = [];
    for (let eye = 0; eye < 2; eye++) lean.draw(scene as unknown as Scene, once, () => { seen.push(all.filter((m) => m.frustumCulled).length); });
    expect(seen).toEqual([100, 100]);
    expect(all.some((m) => m.frustumCulled)).toBe(false);
    lean.dispose();
  });
});
