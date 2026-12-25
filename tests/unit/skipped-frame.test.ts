import { Mesh, Object3D, PerspectiveCamera, Scene } from 'three';
// @ts-expect-error an older three.js has no types here
import * as Old from 'three-r150';
import { describe, expect, it } from 'vitest';
import { SkippedFrame } from '../../src/core/skipped-frame';

const HZ = 1000 / 72;

/** A car at 30 m/s with the camera behind it, a wheel that turns fast and a house. `skips(n)`: the page leaves this frame out. */
function drive(skips: (n: number) => boolean, frames: number, at: (t: number) => number = (t) => t * 0.03) {
  const scene = new Scene(), car = new Object3D(), wheel = new Mesh(), house = new Mesh(), camera = new PerspectiveCamera(), s = new SkippedFrame();
  car.add(wheel); scene.add(car, house); house.position.x = 5;
  const shown: { n: number; car: number; cam: number; moved: boolean }[] = [];
  for (let n = 0; n < frames; n++) {
    const t = n * HZ, look = (moved: boolean) => { scene.updateMatrixWorld(); camera.updateWorldMatrix(true, false); shown.push({ n, car: wheel.matrixWorld.elements[14]!, cam: camera.matrixWorld.elements[14]!, moved }); };
    if (skips(n)) { let k = shown.length; const m = s.skipped(scene, camera, t, () => { look(false); }); shown[k]!.moved = m; continue; }
    car.position.z = at(t); wheel.rotation.x = n * 1.3; camera.position.z = at(t) + 4;
    look(false); s.drawn(scene, camera, t);
  }
  return { shown, scene, car, wheel, house, camera };
}

describe('a frame that the page leaves out', () => {
  it('shows the world where it would be by now, and gives everything back', () => {
    const { shown, scene, car, wheel, house, camera } = drive((n) => n % 6 === 5, 120);
    const late = shown.filter((f) => f.n > 40);
    for (const f of late) { expect(f.car).toBeCloseTo(f.n * HZ * 0.03, 5); expect(f.cam).toBeCloseTo(f.n * HZ * 0.03 + 4, 5); expect(f.moved).toBe(f.n % 6 === 5); }
    for (const o of [car, wheel, house, camera]) { expect(o.matrixWorldAutoUpdate).toBe(true); expect(Object.hasOwn(o, 'updateWorldMatrix')).toBe(false); }
    expect(Object.hasOwn(scene, 'updateMatrixWorld')).toBe(false);
    expect(car.matrixWorld.elements[14]).toBeCloseTo(118 * HZ * 0.03, 5);
  });
  it('leaves a pause alone', () => {
    const { shown } = drive((n) => n > 60 || n % 6 === 5, 120);
    expect(shown.filter((f) => f.n > 61).some((f) => f.moved)).toBe(false);
  });
  it('leaves a page that draws every other frame alone', () => { expect(drive((n) => n % 2 === 1, 120).shown.some((f) => f.moved)).toBe(false); });
  it('does not fly on after a cut to another camera', () => {
    const { shown } = drive((n) => n % 6 === 5, 80, (t) => t * 0.03 + (t >= 64 * HZ ? 500 : 0)); // the frame before the one left out
    expect(shown[65]!.moved).toBe(false);
    expect(shown[77]!.moved).toBe(true);
  });
  it('moves things on under an older three.js, too, and a body with bones once', () => {
    const scene = new Old.Scene(), box = new Old.Mesh(), camera = new Old.PerspectiveCamera(), s = new SkippedFrame();
    const bone = new Old.Bone(), body = new Old.SkinnedMesh(new Old.BufferGeometry(), new Old.MeshBasicMaterial());
    body.add(bone); body.bind(new Old.Skeleton([bone])); scene.add(box, body);
    let seen = 0;
    for (let n = 0; n < 60; n++) {
      const t = n * HZ, draw = () => { scene.updateMatrixWorld(); };
      if (n % 6 !== 5) { box.position.x = body.position.x = t; draw(); camera.updateMatrixWorld(); s.drawn(scene as never, camera as never, t); continue; }
      if (s.skipped(scene as never, camera as never, t, () => {
        draw(); if (n < 30) return; seen++;
        for (const o of [box, body, bone]) expect(o.matrixWorld.elements[12]).toBeCloseTo(t, 5);
        expect(body.bindMatrixInverse.elements[12]).toBeCloseTo(-t, 5);
      }) && n > 30) expect(box.matrixWorld.elements[12]).toBeCloseTo((n - 1) * HZ, 5);
    }
    expect(seen).toBeGreaterThan(3);
  });
});
