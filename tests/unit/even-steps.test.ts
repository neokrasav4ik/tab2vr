import { Object3D, PerspectiveCamera, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { EvenSteps, findSteps } from '../../src/core/even-steps';

const HZ = 1000 / 72, SPEED = 0.03; // 30 m/s

/** A car with the camera behind it, both in steps of `rate` a second (0: with the clock), a bird that flies with the clock, and a house. */
function drive(rate: number, frames: number, path: (t: number) => number = (t) => t * SPEED, shake: (n: number) => number = () => 0) {
  const scene = new Scene(), car = new Object3D(), bird = new Object3D(), house = new Object3D(), camera = new PerspectiveCamera(), s = new EvenSteps();
  scene.add(car, bird, house); house.position.x = 5;
  const shown: { t: number; car: number; cam: number; bird: number; moved: boolean }[] = [];
  let left = 0, done = 0;
  for (let n = 0; n < frames; n++) {
    const t = n * HZ + shake(n);
    left = rate ? t - done : 0;
    while (rate && left >= 1000 / rate) { done += 1000 / rate; left -= 1000 / rate; }
    const at = path(rate ? done : t);
    car.position.z = at; camera.position.z = at + 4; bird.position.z = t * SPEED;
    const f = { t, car: 0, cam: 0, bird: 0, moved: false };
    f.moved = s.draw(scene, camera, t, () => {
      scene.updateMatrixWorld(); camera.updateWorldMatrix(true, false);
      f.car = car.matrixWorld.elements[14]!; f.cam = camera.matrixWorld.elements[14]!; f.bird = bird.matrixWorld.elements[14]!;
    });
    shown.push(f);
    if (f.moved) expect(car.matrixWorld.elements[14]).toBeCloseTo(at, 9);
  }
  return shown;
}
/** The largest change of the speed from one frame to the next, as a part of the speed. */
const worst = (f: ReturnType<typeof drive>, what: 'car' | 'cam' | 'bird') => {
  const v = f.slice(1).map((x, i) => (x[what] - f[i]![what]) / (x.t - f[i]!.t));
  return Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i]!))) / SPEED;
};

describe('a page that moves its world in steps', () => {
  for (const rate of [30, 50, 60, 100, 120]) it(`${rate} a second: the world goes evenly`, () => {
    const f = drive(rate, 400), late = f.slice(200);
    expect(worst(f.slice(0, 50), 'cam')).toBeGreaterThan(0.4);
    expect(late.every((x) => x.moved)).toBe(true);
    for (const what of ['car', 'cam', 'bird'] as const) expect(worst(late, what), what).toBeLessThan(0.02);
  });
  it('goes evenly when it speeds up, and with a clock that shakes a little', () => {
    const f = drive(100, 400, (t) => t * SPEED + t * t * 0.000004, (n) => Math.sin(n * 7) * 0.4).slice(200);
    expect(f.filter((x) => x.moved).length).toBeGreaterThan(195);
    expect(worst(f, 'cam')).toBeLessThan(0.1);
  });
  it('leaves a page alone that goes with the clock, or whose speed is wild', () => {
    expect(drive(0, 300).some((x) => x.moved)).toBe(false);
    expect(drive(72, 300).some((x) => x.moved)).toBe(false);
    let at = 0, seed = 1;
    const wild = () => { seed = (seed * 16807) % 2147483647; return (at += (seed / 2147483647) * 0.8); };
    expect(drive(0, 600, wild).some((x) => x.moved)).toBe(false);
    expect(findSteps([0, 1, 2], [0, 0])).toBeNull();
  });
  it('does not fly on after a cut or in a pause', () => {
    const cut = 300 * HZ, f = drive(100, 420, (t) => (t > cut + 700 ? (cut + 700) * SPEED : t * SPEED) + (t > cut ? 500 : 0));
    const i = f.findIndex((x) => x.cam > 500);
    expect(f[i]!.moved).toBe(false);
    expect(f[i + 10]!.moved).toBe(true);
    expect(f.slice(-20).some((x) => x.moved)).toBe(false);
    expect(new Set(f.slice(-20).map((x) => x.cam)).size).toBe(1);
  });
});
