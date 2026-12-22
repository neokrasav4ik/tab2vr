import { Euler, Matrix4, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { eyeApart, standsWith } from '../../src/core/eye-frames';
import { aimPoint } from '../../src/core/marks';
import { withClock, withLateClock } from '../../src/core/loop';
import { anglesOf, anglesOfRay, MouseAim, StickLook, wrap } from '../../src/core/mouse-look';

/** A game that turns its view by the mouse, a little late. `gain`: how far its real sensitivity is from the profile's. */
function game(yaw = 0, gain = 1) {
  const view = { yaw, pitch: 0 }, late = { x: 0, y: 0 };
  const sent: number[] = [];
  const aim = new MouseAim({ turn: 0.002 }, (x, y) => { late.x += x; late.y += y; sent.push(x, y); });
  const run = (frames: number, ray: { yaw: number; pitch: number } | null, locked = true, stick = { x: 0, y: 0 }) => {
    for (let i = 0; i < frames; i++) {
      aim.poll({ ...view }, ray, stick, locked);
      view.yaw -= late.x * 0.43 * 0.002 * gain; view.pitch -= late.y * 0.43 * 0.002 * gain;
      late.x *= 0.57; late.y *= 0.57;
    }
  };
  return { view, aim, run, sent };
}

describe('MouseAim', () => {
  it('turns the view of the page to where the hand points, and the body stays', () => {
    for (const gain of [0.4, 1, 3]) {
      const g = game(1, gain);
      g.run(10, { yaw: 0, pitch: 0 });
      g.run(60, { yaw: 0.5, pitch: -0.3 });
      expect(g.view.yaw, `gain ${gain}`).toBeCloseTo(1.5, 1);
      expect(g.view.pitch).toBeCloseTo(-0.3, 1);
      expect(g.aim.heading).toBe(1);
    }
  });
  it('sends whole pixels only', () => {
    const g = game();
    g.run(40, { yaw: 0.1234, pitch: 0.05 });
    expect(g.sent.length).toBeGreaterThan(0);
    expect(g.sent.every(Number.isInteger)).toBe(true);
  });
  it('the stick turns the body once for each push', () => {
    const g = game();
    const ray = { yaw: 0, pitch: 0 };
    g.run(10, ray);
    g.run(30, ray, true, { x: 1, y: 0 });
    expect(g.aim.heading).toBeCloseTo(-Math.PI / 6);
    expect(g.view.yaw).toBeCloseTo(-Math.PI / 6, 1);
    g.run(2, ray);
    g.run(30, ray, true, { x: 0.65, y: -0.9 });
    expect(g.aim.heading, 'up is not a turn').toBeCloseTo(-Math.PI / 6);
  });
  it('a pause does not turn the world, a new game does', () => {
    const g = game();
    g.run(60, { yaw: 0.6, pitch: 0 });
    g.run(10, null, false);
    expect(g.aim.heading, 'paused').toBe(0);
    g.run(30, { yaw: 0.6, pitch: 0 });
    expect(g.aim.heading, 'resumed').toBe(0);
    g.view.yaw = 2;
    g.run(1, null, false);
    expect(g.aim.heading, 'a menu with its own view').toBeNull();
    g.run(10, { yaw: 0, pitch: 0 });
    expect(g.aim.heading).toBe(2);
  });
  it('does nothing without a hand', () => {
    const g = game();
    g.run(30, null);
    expect(g.sent).toEqual([]);
  });
});

it('angles of a view and of a ray', () => {
  const a = anglesOf(new Quaternion().setFromEuler(new Euler(0.4, 2, 0, 'YXZ')));
  expect(a.yaw).toBeCloseTo(2);
  expect(a.pitch).toBeCloseTo(0.4);
  expect(anglesOfRay([0, 0, -1]).yaw).toBeCloseTo(0);
  expect(anglesOfRay([-1, 0, 0]).yaw).toBeCloseTo(Math.PI / 2);
  expect(wrap(3.5 * Math.PI)).toBeCloseTo(-0.5 * Math.PI);
});

it('aimPoint: the middle of a symmetric eye, nothing behind it', () => {
  const { projectionMatrix } = new PerspectiveCamera(90, 1);
  const p = aimPoint({ x: 0, y: 0, z: -5 }, projectionMatrix, 200, 100)!;
  expect([p.x, p.y]).toEqual([100, 50]);
  expect(aimPoint({ x: 5, y: 5, z: -5 }, projectionMatrix, 200, 100)!.y).toBeCloseTo(0);
  expect(aimPoint({ x: 0, y: 0, z: 1 }, projectionMatrix, 200, 100)).toBeNull();
});

it('standsWith: another camera in the same place', () => {
  const main = new PerspectiveCamera(), hand = new PerspectiveCamera(50), other = new PerspectiveCamera();
  main.position.set(1, 2, 3); hand.position.set(1, 2, 3); other.position.set(1, -2, 3);
  for (const c of [main, hand, other]) c.updateMatrixWorld();
  expect([main, hand, other].map((c) => standsWith(c, main))).toEqual([false, true, false]);
});

it('eyeApart: the eye is around the still camera as it is around the page\'s camera', () => {
  const still = new Object3D(), page = new Object3D(), eye = new Object3D();
  still.position.set(5, 0, 0);
  page.position.set(1, 2, 3); page.rotation.y = Math.PI / 2;
  eye.position.set(0, 0, -0.1); // ahead of the page's camera
  page.add(eye);
  for (const o of [still, page]) o.updateMatrixWorld(true);
  const place = new Vector3().setFromMatrixPosition(eyeApart(new Matrix4(), still.matrixWorld, page.matrixWorld, eye.matrixWorld));
  [5, 0, -0.1].forEach((n, i) => expect(place.getComponent(i)).toBeCloseTo(n));
});

describe('StickLook', () => {
  /** What the page gets from one second of the stick, at so many frames a second. */
  const push = (stick: { x: number; y: number }, hz: number) => {
    const sum = { x: 0, y: 0 };
    const look = new StickLook({ turn: 0.002, look: 2 }, (x, y) => { sum.x += x; sum.y += y; });
    for (let i = 0; i <= hz; i++) look.poll(stick, 5000 + (i * 1000) / hz);
    return sum;
  };
  it('turns the camera as fast at any frame rate', () => {
    for (const hz of [45, 72, 144]) expect(Math.abs(push({ x: 1, y: 0 }, hz).x - 1000), `${hz} Hz`).toBeLessThan(3);
  });
  it('rests in the middle, is slow near it, and rises slower than it turns', () => {
    expect(push({ x: 0.1, y: -0.1 }, 90)).toEqual({ x: 0, y: 0 });
    const half = push({ x: -0.5, y: 0 }, 90).x;
    expect(half).toBeLessThan(-100);
    expect(half).toBeGreaterThan(-300);
    expect(Math.abs(push({ x: 0, y: -1 }, 90).y - 500)).toBeLessThan(3);
  });
  it('does not leap after a hitch', () => {
    let sum = 0;
    const look = new StickLook({ turn: 0.002, look: 2 }, (x) => { sum += x; });
    look.poll({ x: 1, y: 0 }, 0);
    look.poll({ x: 1, y: 0 }, 3000);
    expect(sum).toBe(50);
  });
});

it('a late clock goes on behind the real one, and only during the run', () => {
  let t = 100;
  class Clock { now() { return t; } }
  const performance = new Clock();
  const win = { performance } as unknown as Window;
  const seen: number[] = [];
  expect(withLateClock(win, 30, () => { seen.push(performance.now()); t += 5; seen.push(performance.now()); return 7; })).toBe(7);
  expect(seen).toEqual([70, 75]);
  expect(performance.now()).toBe(105);
  expect(() => withLateClock(win, 30, () => { throw new Error('page'); })).toThrow('page');
  expect(performance.now()).toBe(105);
  expect(Object.keys(performance)).toEqual([]);
});

it('a clock that runs faster while the page runs, and is itself again afterwards', () => {
  let t = 100;
  const performance = { now: () => t }, win = { performance } as unknown as Window;
  const seen: number[] = [];
  withClock(win, (now) => 90 + (now - 100) * 2, () => { seen.push(performance.now()); t += 5; seen.push(performance.now()); return 1; });
  expect([...seen, performance.now()]).toEqual([90, 100, 105]);
});
