import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hull, sidesOf, UnseenShadows, type EyeView } from '../../src/core/unseen-shadows';
import type { Object3D, PerspectiveCamera, Scene, WebGLRenderer } from '../../src/core/three';

let seed = 11;
const rnd = (a = -1, b = 1): number => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

function sun(): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight(), c = light.shadow.camera;
  light.castShadow = true;
  light.position.set(rnd(-80, 80), rnd(20, 120), rnd(-80, 80));
  c.left = c.bottom = -60; c.right = c.top = 60; c.near = 1; c.far = 400; c.updateProjectionMatrix();
  light.updateMatrixWorld(); light.target.updateMatrixWorld();
  return light;
}
function pair(): THREE.PerspectiveCamera[] {
  const at = new THREE.Vector3(rnd(-20, 20), rnd(0, 5), rnd(-20, 20)), turn = new THREE.Euler(rnd(-1.2, 1.2), rnd(-3, 3), 0, 'YXZ');
  return [-0.03, 0.03].map((x, i) => {
    const c = new THREE.PerspectiveCamera();
    c.rotation.copy(turn); c.position.set(x, 0, 0).applyEuler(turn).add(at);
    c.projectionMatrix.makePerspective(i ? -0.08 : -0.12, i ? 0.12 : 0.08, 0.1, -0.12, 0.1, 500); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    c.updateMatrixWorld();
    return c;
  });
}
const maps = (more = {}): WebGLRenderer => ({ shadowMap: { enabled: true, autoUpdate: true, ...more } }) as unknown as WebGLRenderer;
const narrow = (r: WebGLRenderer, light: THREE.Light, camera: THREE.Camera, eyes: THREE.Camera[], scene = new THREE.Scene(), u = new UnseenShadows(r)): (() => void) | null =>
  u.narrow(scene as unknown as Scene, [light] as unknown as Object3D[], camera as unknown as PerspectiveCamera, eyes as unknown as EyeView[]);

describe('shadows that nobody sees', () => {
  it('the border of points', () => {
    expect(hull([[0, 0], [2, 0], [1, 1], [2, 2], [0, 2], [1, 0]])).toEqual([[0, 0], [2, 0], [2, 2], [0, 2]]);
  });

  it('whatever throws a shadow on something that an eye sees stays in the map', () => {
    let out = 0, all = 0;
    for (let k = 0; k < 60; k++) {
      const light = sun(), eyes = pair(), r = maps(), u = new UnseenShadows(r), scene = new THREE.Scene();
      narrow(r, light, eyes[0]!, eyes, scene, u)!(); // the head rests
      const back = narrow(r, light, eyes[0]!, eyes, scene, u)!;
      light.shadow.updateMatrices(light);
      const frustum = light.shadow.getFrustum(), ray = new THREE.Vector3().setFromMatrixPosition(light.matrixWorld).normalize();
      for (let i = 0; i < 100; i++) {
        // a point in the picture, and a ball somewhere on its way to the light
        const eye = eyes[i % 2]!, p = new THREE.Vector3(rnd(), rnd(), rnd(-1, 0.999)).unproject(eye);
        const r = rnd(0.1, 3), ball = new THREE.Sphere(p.clone().addScaledVector(ray, rnd(0, 60)).add(new THREE.Vector3(rnd(), rnd(), rnd()).normalize().multiplyScalar(r * 0.99)), r);
        const c = p.clone().applyMatrix4(light.shadow.camera.matrixWorldInverse).applyMatrix4(light.shadow.camera.projectionMatrix);
        if (Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) > 1) continue; // no shadow there anyway
        const was = Object.getPrototypeOf(frustum) as THREE.Frustum;
        if (was.intersectsSphere(ball)) expect(frustum.intersectsSphere(ball)).toBe(true);
      }
      for (let i = 0; i < 100; i++) { all++; if (!frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(rnd(-60, 60), 0, rnd(-60, 60)), 1))) out++; }
      back();
      expect(Object.hasOwn(light.shadow, 'getFrustum')).toBe(false);
    }
    expect(out / all).toBeGreaterThan(0.3);
  });

  it('a head that turns gets more of the map', () => {
    const light = sun(), eyes = pair(), r = maps(), u = new UnseenShadows(r), scene = new THREE.Scene(), left: number[] = [];
    const balls = Array.from({ length: 500 }, () => new THREE.Sphere(new THREE.Vector3(rnd(-60, 60), 0, rnd(-60, 60)), 1));
    for (const turn of [0, 0, 0.1]) {
      for (const e of eyes) { e.rotation.y += turn; e.updateMatrixWorld(); }
      const back = narrow(r, light, eyes[0]!, eyes, scene, u)!;
      light.shadow.updateMatrices(light);
      const f = light.shadow.getFrustum(); left.push(balls.filter((b) => f.intersectsSphere(b)).length);
      back();
    }
    expect(left[2]).toBeGreaterThan(left[1]!);
  });

  it('works through the check that three.js makes', () => {
    const light = sun(), eyes = pair();
    narrow(maps(), light, eyes[0]!, eyes);
    light.shadow.updateMatrices(light);
    const f = light.shadow.getFrustum(), at = new THREE.Vector3(0, 0, 12).applyMatrix4(eyes[0]!.matrixWorld), m = new THREE.Mesh(new THREE.SphereGeometry(0.1));
    let inside = 0, outside = 0;
    for (let i = 0; i < 300; i++) { m.position.set(at.x + rnd(-40, 40), 0, at.z + rnd(-40, 40)); m.updateMatrixWorld(); if (f.intersectsObject(m)) inside++; else outside++; }
    expect(inside).toBeGreaterThan(0);
    expect(outside).toBeGreaterThan(0);
  });

  it('leaves the map whole when it is not the eyes that look, or it is kept for later', () => {
    const light = sun(), eyes = pair(), whole = (): boolean => { light.shadow.updateMatrices(light); return Object.hasOwn(light.shadow.getFrustum(), 'planes'); };
    const other = pair()[0]!;
    narrow(maps(), light, other, eyes); expect(whole()).toBe(true); // the page looks from elsewhere
    delete (light.shadow as { getFrustum?: unknown }).getFrustum;
    expect(narrow(maps({ autoUpdate: false }), light, eyes[0]!, eyes)).toBeNull();
    light.shadow.autoUpdate = false; expect(narrow(maps(), light, eyes[0]!, eyes)).toBeNull(); light.shadow.autoUpdate = true;
    const spot = new THREE.SpotLight(); spot.castShadow = true; expect(narrow(maps(), spot, eyes[0]!, eyes)).toBeNull();
    const scene = new THREE.Scene(), r = maps(), u = new UnseenShadows(r);
    expect(narrow(r, light, eyes[0]!, eyes, scene, u)).not.toBeNull();
    delete (light.shadow as { getFrustum?: unknown }).getFrustum;
    r.shadowMap.autoUpdate = false; u.noteReuse(scene as unknown as Scene); r.shadowMap.autoUpdate = true;
    expect(narrow(r, light, eyes[0]!, eyes, scene, u)).toBeNull();
    const flat = new THREE.OrthographicCamera(); light.shadow.updateMatrices(light);
    expect(sidesOf(light.shadow as never, [flat])).toBeNull();
  });
});
