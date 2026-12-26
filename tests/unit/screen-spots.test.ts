import { expect, it } from 'vitest';
import { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';
import { EyeNumbers } from '../../src/core/eye-numbers';
import { lensOf } from '../../src/core/eye-frames';

/** Two eyes with lenses that look outwards and down, as in a headset, and the head turned by `yaw`. */
const eyeOf = (i: number, yaw: number) => {
  const [l, r] = i ? [0.84, 1.38] : [1.38, 0.84], world = new Matrix4().makeRotationY(yaw).multiply(new Matrix4().makeTranslation(i ? 0.032 : -0.032, 1.6, 0));
  return { world, projection: new Matrix4().makePerspective(-l * 0.1, r * 0.1, 0.96 * 0.1, -1.2 * 0.1, 0.1, 1000) };
};
const true_ = (p: Vector3, i: number, yaw: number): Vector3 => { const e = eyeOf(i, yaw); return p.clone().applyMatrix4(e.world.clone().invert()).applyMatrix4(e.projection); };
const SUN = new Vector3(-0.5, 0.35, -1).normalize();

/** A page whose camera is the first eye while it calculates. `work`: what it does with that camera. */
function page(value: Vector2 | Vector3, work: (camera: PerspectiveCamera) => void) {
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 1000), numbers = new EyeNumbers(camera, true), uniforms = { uSun: { value } };
  return { numbers, frame(yaw: number, during: (i: number) => void) {
    const e = eyeOf(0, yaw);
    camera.matrixWorld.copy(e.world);
    camera.matrixWorldInverse.copy(e.world).invert();
    camera.projectionMatrix.copy(e.projection);
    Object.assign(camera, lensOf(e.projection));
    numbers.watch(true);
    work(camera);
    numbers.given(uniforms);
    for (const i of [0, 1]) { const v = eyeOf(i, yaw); numbers.look(i, v.world, v.projection); }
    const own = value.clone();
    for (const i of [0, 1]) { const back = numbers.toEye(i, null); during(i); back(); expect(value.equals(own as never), 'the page finds its own again').toBe(true); }
    numbers.pause();
  } };
}

it('where the page puts the sun by the angle of its lens is where each eye has it', () => {
  const uSun = new Vector3(), p = page(uSun, (c) => {
    const d = SUN.clone().transformDirection(c.matrixWorldInverse), up = Math.tan((c.fov * Math.PI) / 360);
    uSun.set((d.x / -d.z / up / c.aspect) * 0.5 + 0.5, (d.y / -d.z / up) * 0.5 + 0.5, 1);
  });
  for (const yaw of [0.1, 0.15]) p.frame(yaw, () => {});
  p.frame(0.2, (i) => {
    const to = true_(SUN.clone().multiplyScalar(1e6), i, 0.2);
    expect(uSun.x).toBeCloseTo(to.x * 0.5 + 0.5, 4);
    expect(uSun.y).toBeCloseTo(to.y * 0.5 + 0.5, 4);
    expect(uSun.z, 'the third number is something else of the page').toBe(1);
  });
});

it('the same for one that asks three.js, also for a thing nearby and with the picture upside down', () => {
  const lamp = new Vector3(-0.6, 1.9, -3), uLamp = new Vector2(), p = page(uLamp, (c) => { const v = lamp.clone().project(c); uLamp.set(v.x * 0.5 + 0.5, 0.5 - v.y * 0.5); });
  for (const yaw of [0.1, 0.15]) p.frame(yaw, () => {});
  p.frame(0.2, (i) => {
    const to = true_(lamp, i, 0.2);
    expect(uLamp.x).toBeCloseTo(to.x * 0.5 + 0.5, 5);
    expect(uLamp.y).toBeCloseTo(0.5 - to.y * 0.5, 5);
  });
});

it('a sun that the page holds at the edge of its picture goes on the same way for both eyes', () => {
  const uSun = new Vector2(), p = page(uSun, (c) => {
    const d = SUN.clone().transformDirection(c.matrixWorldInverse), up = Math.tan((c.fov * Math.PI) / 360), x = d.x / -d.z / up / c.aspect, y = d.y / -d.z / up, k = Math.min(1, 1.28 / Math.max(Math.abs(x), Math.abs(y)));
    uSun.set(x * k * 0.5 + 0.5, y * k * 0.5 + 0.5);
  });
  for (const yaw of [0.1, 0.15]) p.frame(yaw, () => {});
  const at: number[] = [];
  p.frame(-1.0, () => { at.push(uSun.x); });
  const [a, b] = [0, 1].map((i) => { const { projection: { elements: e } } = eyeOf(i, 0); return ((at[i]! - 0.5) * 2 + e[8]!) / e[0]!; });
  expect(a, 'as far to the side').toBeCloseTo(b!, 6);
});

it('numbers that only look like it are left alone', () => {
  const still = new Vector2(0.5, 0.5), p = page(still, (c) => { new Vector3(0, 1.6, -5).project(c); });
  for (const yaw of [0, 0.1, 0.2, 0.3]) p.frame(yaw, () => { expect(still.toArray()).toEqual([0.5, 0.5]); });
  const size = new Vector2(1 / 960, 1 / 514), q = page(size, (c) => { SUN.clone().transformDirection(c.matrixWorldInverse); });
  for (const yaw of [0, 0.1, 0.2, 0.3]) q.frame(yaw, () => { expect(size.x).toBe(1 / 960); });
});

it('a page on WebGPU keeps its own camera, and what its step is given is seen only while that is drawn', () => {
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 1000), numbers = new EyeNumbers(camera), uSun = new Vector2();
  for (const yaw of [0.1, 0.15, 0.2, 0.25]) {
    numbers.watch(true);
    camera.updateMatrixWorld();
    camera.rotation.y = yaw / 10;
    camera.updateMatrixWorld();
    const v = SUN.clone().multiplyScalar(1e5).project(camera);
    uSun.set(v.x * 0.5 + 0.5, 0.5 - v.y * 0.5);
    for (const i of [0, 1]) { const e = eyeOf(i, yaw); numbers.look(i, e.world, e.projection); }
    for (const i of [0, 1]) {
      const back = numbers.toEye(i, null), to = true_(SUN.clone().multiplyScalar(1e5), i, yaw);
      numbers.seen(uSun, true);
      if (yaw > 0.2) { expect(uSun.x).toBeCloseTo(to.x * 0.5 + 0.5, 5); expect(uSun.y).toBeCloseTo(0.5 - to.y * 0.5, 5); }
      back();
    }
    numbers.pause();
  }
  numbers.dispose();
});

it('a sun that comes into the picture late is each eye’s own within a few frames', () => {
  const uSun = new Vector3(), p = page(uSun, (c) => {
    const d = SUN.clone().transformDirection(c.matrixWorldInverse), up = Math.tan((c.fov * Math.PI) / 360), ahead = -d.z;
    // Behind the camera the page holds it at the edge.
    if (ahead <= 0) uSun.set(-0.14, 0.8 + d.y / 100, 0); else uSun.set((d.x / ahead / up / c.aspect) * 0.5 + 0.5, (d.y / ahead / up) * 0.5 + 0.5, 1);
  });
  for (let k = 0; k < 183; k++) p.frame(Math.PI + (k % 7) / 100, () => {}); // so long that steps are seldom looked through
  let wrong = 0;
  for (let k = 0; k < 20; k++) {
    const yaw = 0.1 + k / 200;
    p.frame(yaw, (i) => { if (i && Math.abs(uSun.x - true_(SUN.clone().multiplyScalar(1e6), 1, yaw).x * 0.5 - 0.5) > 1e-3) wrong = k + 1; });
  }
  expect(wrong).toBeLessThan(5);
});

it('labels that come and go all the time, and numbers near them, are not taken for a sun', () => {
  const labels = Array.from({ length: 100 }, (_, i) => new Vector3(Math.sin(i) * 9, (i % 9) - 3, Math.cos(i) * 9)), mouse = new Vector2(), wave = new Vector2(), other = { uWave: { value: wave } };
  const p = page(mouse, (c) => {
    const [first] = labels.map((l) => l.clone().project(c));
    mouse.set(first!.x * 0.5 + 0.502, first!.y * 0.5 + 0.5); // beside a label, but not on it
    wave.set(first!.x * 0.5 + 0.5, 0.25); // in one number only
    p.numbers.given(other);
  });
  for (let k = 0; k < 300; k++) p.frame(k / 40, () => {});
  const spots = (p.numbers as unknown as { spots: { places(): Iterable<unknown> } }).spots;
  expect([...spots.places()]).toEqual([]);
});
