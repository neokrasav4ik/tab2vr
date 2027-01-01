import { Euler, Matrix4, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cutsAway, eyeApart, sightAt, smaller, standsWith } from '../../src/core/eye-frames';
import { aimPoint } from '../../src/core/marks';
import { withLateClock } from '../../src/core/loop';
import { ControlChoice, type Vec } from '../../src/core/controls';
import { anglesOf, anglesOfRay, Led, MouseAim, Probe, SteadyHand, StickLook, wrap } from '../../src/core/mouse-look';

/** A game that turns its view by the mouse, a little late. `gain`: how far its real sensitivity is from the profile's. */
function game(yaw = 0, gain = 1, sight = false) {
  let now = 1000;
  const view = { yaw, pitch: 0 }, late = { x: 0, y: 0 };
  const sent: number[] = [];
  const aim = new MouseAim({ turn: 0.002 }, (x, y) => { late.x += x; late.y += y; sent.push(x, y); });
  const run = (frames: number, ray: { yaw: number; pitch: number } | null, locked = true, stick = { x: 0, y: 0 }) => {
    for (let i = 0; i < frames; i++) {
      aim.poll({ ...view }, ray, stick, locked, now += 1000 / 72, 1, sight);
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
  it('settles exactly where the hand points, not a whole pixel beside it, and is silent then', () => {
    for (const sight of [false, true]) {
      const g = game(0, 0.6, sight);
      g.run(10, { yaw: 0, pitch: 0 });
      g.run(200, { yaw: 0.1234, pitch: 0.0507 });
      expect(Math.abs(g.view.yaw - 0.1234)).toBeLessThan(0.0002);
      expect(Math.abs(g.view.pitch - 0.0507)).toBeLessThan(0.0002);
      g.sent.length = 0;
      g.run(100, { yaw: 0.1234, pitch: 0.0507 });
      expect(g.sent.length).toBeLessThan(20);
    }
  });
  it('does not go past the hand: when it stops, the page is there at once', () => {
    let now = 1000;
    const view = { yaw: 0, pitch: 0 }, aim = new MouseAim({ turn: 0.002 }, (x, y) => { view.yaw -= x * 0.002; view.pitch -= y * 0.002; });
    const at = (yaw: number) => aim.poll({ ...view }, { yaw, pitch: -yaw / 2 }, { x: 0, y: 0 }, true, now += 1000 / 72, 0);
    for (let i = 0; i < 10; i++) at(0);
    for (let i = 1; i <= 20; i++) {
      at(i * 0.02); // 80 degrees a second
      expect(Math.abs(view.yaw - i * 0.02)).toBeLessThan(0.0002);
      expect(Math.abs(view.pitch + i * 0.01)).toBeLessThan(0.0002);
    }
  });
  it('while the mouse is in use for something else nothing is sent, and the hand has its way right after it', () => {
    const g = game();
    g.run(30, { yaw: 0, pitch: 0 });
    g.sent.length = 0;
    g.aim.waits = true;
    for (let i = 0; i < 60; i++) { g.run(1, { yaw: i * 0.01, pitch: 0 }); g.view.yaw += 0.03 * Math.cos(i / 5); }
    expect(g.sent).toEqual([]);
    g.aim.waits = false;
    g.run(60, { yaw: 0.6, pitch: 0 });
    expect(g.view.yaw).toBeCloseTo(0.6, 2);
  });
  it('a page that has just shown it follows the mouse again is brought to the hand at once, however far that is', () => {
    let now = 0, deaf = false;
    const view = { yaw: 0, pitch: 0 };
    const aim = new MouseAim({ turn: 0.002 }, (x, y) => { if (!deaf) { view.yaw -= x * 0.003; view.pitch -= y * 0.003; } }); // it turns more than is known
    const run = (frames: number, yaw: number) => { for (let i = 0; i < frames; i++) aim.poll({ ...view }, { yaw, pitch: 0 }, { x: 0, y: 0 }, true, now += 1000 / 72, 0); };
    run(60, 0);
    deaf = true;
    run(120, 1.7); // in a scene the hand goes its way alone
    aim.waits = true; deaf = false;
    run(30, 1.7);
    aim.waits = false;
    run(12, 1.7);
    expect(Math.abs(view.yaw - 1.7)).toBeLessThan(0.1);
    run(100, 1.7);
    expect(view.yaw).toBeCloseTo(1.7, 2);
  });
  it('the stick turns the body once for each push', () => {
    const g = game();
    const ray = { yaw: 0, pitch: 0 };
    g.run(10, ray);
    g.run(20, ray, true, { x: 1, y: 0 });
    expect(g.aim.heading).toBeCloseTo(-Math.PI / 6);
    expect(g.view.yaw).toBeCloseTo(-Math.PI / 6, 1);
    g.run(2, ray);
    g.run(30, ray, true, { x: 0.65, y: -0.9 });
    expect(g.aim.heading, 'up is not a turn').toBeCloseTo(-Math.PI / 6);
  });
  it('held, the stick goes on turning; pulled back, it turns the body about, once', () => {
    const g = game(), ray = { yaw: 0, pitch: 0 };
    g.run(10, ray);
    g.run(72, ray, true, { x: 1, y: 0 });
    expect(Math.abs(g.aim.heading!)).toBeGreaterThan(Math.PI / 2 - 0.01);
    const from = g.aim.heading!;
    g.run(2, ray);
    g.run(40, ray, true, { x: 0, y: 1 });
    expect(Math.abs(wrap(g.aim.heading! - from))).toBeCloseTo(Math.PI);
  });
  it('does not turn about where the page has something else on that way of the stick', () => {
    const g = game(), ray = { yaw: 0, pitch: 0 };
    g.aim.options.keepsBack = true;
    g.run(10, ray);
    g.run(40, ray, true, { x: 0, y: 1 });
    expect(g.aim.heading).toBe(0);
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
    expect(g.aim.heading).toBeCloseTo(2, 3);
  });
  it('does nothing without a hand', () => {
    const g = game();
    g.run(30, null);
    expect(g.sent).toEqual([]);
  });
});

describe('a camera behind a hero that turns by itself', () => {
  /** `own`: where the page turns its view to, whatever the mouse does; null: the mouse turns it, up to `most`. */
  function behind(own: ((t: number) => number) | null, follows: boolean, most = Infinity, gain = 1) {
    const view = { yaw: 0, pitch: 0 }, aim = new MouseAim({ turn: 0.002 }, (x) => { if (!own) view.yaw = Math.max(-most, Math.min(most, view.yaw - x * 0.002 * gain)); });
    aim.follows = follows;
    let now = 1000;
    return { view, aim, run: (frames: number, yaw: number | ((i: number) => number)) => { for (let i = 0; i < frames; i++) { now += 1000 / 72; if (own) view.yaw += wrap(own(now - 1000) - view.yaw) * 0.08; aim.poll({ ...view }, { yaw: typeof yaw === 'number' ? yaw : yaw(i), pitch: 0 }, { x: 0, y: 0 }, true, now); } } };
  }
  it('takes the body with it, all the way and all round', () => {
    const g = behind((t) => (t < 1000 ? 0 : wrap((t - 1000) / 1500)), true);
    g.run(60, 0);
    expect(g.aim.heading).toBe(0);
    for (let k = 0; k < 20; k++) { g.run(72, 0.1); if (k > 1) expect(Math.abs(wrap(g.aim.heading! - g.view.yaw)), `after ${k} s`).toBeLessThan(0.6); }
  });
  it('and where it stops, the hand points at what it looks at', () => {
    const g = behind((t) => (t < 1000 ? 0 : 2.5), true);
    g.run(60, 0); g.run(300, 0.2);
    expect(Math.abs(wrap(g.aim.heading! + 0.2 - g.view.yaw))).toBeLessThan(0.06);
  });
  it('a camera that the mouse turns leaves the body alone: also a slow one, one with an end to its way, and the first person', () => {
    const swings = (i: number) => 1.2 * Math.sin(i / 25);
    for (const g of [behind(null, true), behind(null, true, Infinity, 0.4), behind(null, true, 0.5)]) { g.run(400, swings); g.run(100, 1.2); g.run(200, -1.2); expect(g.aim.heading).toBe(0); }
    const first = behind((t) => (t < 1000 ? 0 : 2), false);
    first.run(300, 0);
    expect(first.aim.heading).toBe(0);
  });
});

describe('Led', () => {
  /** How much of the time the hand is said to turn the view, which comes after it with `late` seconds and turns by `own` itself. */
  const share = (hand: (t: number) => number, late: number, own: (t: number) => number = () => 0) => {
    const led = new Led();
    let view = 0, mouse = 0, n = 0;
    for (let i = 1; i < 720; i++) {
      const t = i / 72, sent = hand(t) - hand(t - 1 / 72);
      mouse += sent;
      view += (mouse - view) * (late ? 1 - Math.exp(-1 / 72 / late) : 1);
      if (led.poll({ yaw: view + own(t), pitch: 0 }, { yaw: sent, pitch: 0 }, 1 / 72)) n++;
    }
    return n / 720;
  };
  it('knows a hand that looks around, also where the camera comes late', () => {
    for (const late of [0, 0.05, 0.15]) expect(share((t) => 0.5 * Math.sin(t * 2), late), `${late} s`).toBeGreaterThan(0.5);
  });
  it('and a camera that goes its own way, with the hand at rest, trembling or against it', () => {
    for (const hand of [() => 0, (t: number) => 0.002 * Math.sin(t * 50), (t: number) => -0.1 * t]) expect(share(hand, 0, (t) => 0.4 * t)).toBe(0);
  });
});

describe('SteadyHand', () => {
  const HZ = 72;
  const play = (path: (t: number) => number, amount: number, sight = false, seconds = 3) => {
    const hand = new SteadyHand(), out: number[] = [];
    for (let i = 0; i < seconds * HZ; i++) out.push(hand.poll({ yaw: wrap(path(i / HZ)), pitch: 0 }, 1 / HZ, amount, sight).yaw);
    return out;
  };
  /** How far it moves from one frame to the next, on average, once it has settled. */
  const shake = (a: number[]) => a.slice(HZ).reduce((s, v, i) => s + Math.abs(v - a[HZ + i - 1]!), 0) / (a.length - HZ);
  const tremble = (t: number) => 0.002 * Math.sin(2 * Math.PI * 9 * t);

  it('leaves out the trembling, more of it while taking aim, all or nothing as the player likes', () => {
    const bare = shake(play(tremble, 0)), usual = shake(play(tremble, 1)), sight = shake(play(tremble, 1, true)), most = shake(play(tremble, 3, true));
    expect(usual).toBeLessThan(bare / 4);
    expect(sight).toBeLessThan(usual);
    expect(most).toBeLessThan(sight);
    expect(bare).toBeGreaterThan(0.0005);
  });
  it('goes along with a real move', () => {
    for (const speed of [0.2, 1, 4]) {
      const behind = speed * (3 - 1 / HZ) - play((t) => speed * t, 1, true).at(-1)!;
      expect(Math.abs(wrap(behind)), `${speed} rad/s`).toBeLessThan(0.02);
    }
  });
  it('turns the short way round, and starts anew when the hand was away', () => {
    const hand = new SteadyHand();
    hand.poll({ yaw: 3.1, pitch: 0 }, 0.01, 1);
    expect(Math.abs(hand.poll({ yaw: -3.1, pitch: 0 }, 0.01, 1).yaw)).toBeGreaterThan(3.09);
    hand.reset();
    expect(hand.poll({ yaw: 1, pitch: 0.5 }, 0.01, 1)).toEqual({ yaw: 1, pitch: 0.5 });
    expect(hand.poll({ yaw: 2, pitch: 0 }, 1, 1), 'after a hitch').toEqual({ yaw: 2, pitch: 0 });
  });
});

it('sightAt: each eye sees the sight of the weapon on the point where shots go', () => {
  const page = new Object3D(), v = new Vector3(), q = new Quaternion();
  page.position.set(1, 2, 3); page.rotation.set(0.3, 2, 0, 'YXZ');
  page.updateMatrixWorld();
  const far = new Vector3(0, 0, -12).applyMatrix4(page.matrixWorld);
  for (const x of [-0.05, 0.1]) {
    const eye = new Object3D();
    eye.position.set(x, 0.03, 0.02); eye.rotation.y = 0.4; // the head looks elsewhere
    page.add(eye);
    page.updateMatrixWorld(true);
    const weapon = (k: number) => sightAt(new Matrix4(), page.matrixWorld, eye.matrixWorld, v, q, k, 12);
    const at = new Vector3().setFromMatrixPosition(eye.matrixWorld), dot = new Vector3(0, 0, -0.3).applyMatrix4(weapon(1));
    expect(dot.sub(at).angleTo(far.clone().sub(at))).toBeLessThan(1e-6);
    weapon(0).elements.forEach((n, i) => expect(n, 'not raised: as the page holds it').toBeCloseTo(page.matrixWorld.elements[i]!));
  }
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

it('cutsAway: a camera for what the water shows, but not the uneven lens of an eye', () => {
  const plain = new PerspectiveCamera(60, 1.5), eye = new PerspectiveCamera(), part = new PerspectiveCamera(60, 1.5), water = new PerspectiveCamera(60, 1.5);
  eye.projectionMatrix.makePerspective(-0.1, 0.14, 0.12, -0.13, 0.1, 100);
  part.setViewOffset(300, 200, 40, 10, 200, 150);
  Object.assign(water.projectionMatrix.elements, { 2: 0.1, 6: 0.8 });
  expect([plain, eye, part, water].map(cutsAway)).toEqual([false, false, false, true]);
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

it('eyeApart: a quarter of the parallax shows the same as what is held four times further away and four times larger', () => {
  const still = new Object3D(), page = new Object3D(), eye = new Object3D(), held = new Object3D();
  still.position.set(5, 0, 0); still.rotation.y = 1;
  page.position.set(1, 2, 3); page.rotation.y = Math.PI / 2;
  eye.position.set(0.05, 0.02, -0.1); eye.rotation.set(0.1, 0.2, 0);
  held.position.set(0.1, -0.1, -0.3);
  page.add(eye);
  still.add(held);
  for (const o of [still, page]) o.updateMatrixWorld(true);
  const seen = (parallax: number, point: Vector3) => {
    const v = point.clone().applyMatrix4(eyeApart(new Matrix4(), still.matrixWorld, page.matrixWorld, eye.matrixWorld, parallax).invert());
    return [v.x / v.z, v.y / v.z];
  };
  const near = new Vector3().setFromMatrixPosition(held.matrixWorld);
  const away = held.position.clone().multiplyScalar(4).applyMatrix4(still.matrixWorld);
  const [a, b] = [seen(0.25, near), seen(1, away)];
  a.forEach((n, i) => expect(n).toBeCloseTo(b[i]!));
  expect(Math.abs(seen(1, near)[0]! - b[0]!)).toBeGreaterThan(0.01);
});

describe('smaller', () => {
  const page = new Object3D(), eyes = [-0.03, 0.03].map((x) => { const o = new Object3D(); o.position.set(x, 0.01, 0); page.add(o); return o; });
  page.position.set(1, 2, 3); page.rotation.set(0.2, 1, 0, 'YXZ');
  page.updateMatrixWorld(true);
  /** Where each eye sees a point that the page's camera sees at `p`. */
  const seen = (p: [number, number, number], at: [number, number, number], size: number) => eyes.map((o) => {
    const v = new Vector3(...p).applyMatrix4(page.matrixWorld).applyMatrix4(smaller(o.matrixWorld.clone(), page.matrixWorld, at, size).invert());
    return [v.x / -v.z, v.y / -v.z] as const;
  });
  it('the hands keep their place and their distance for both eyes, what is around them comes closer to them', () => {
    const at: [number, number, number] = [0.1, -0.1, -0.5], side: [number, number, number] = [0.2, -0.1, -0.5];
    const [before, after] = [seen(at, at, 1), seen(at, at, 0.8)];
    before.forEach((b, i) => b.forEach((n, k) => expect(after[i]![k]).toBeCloseTo(n)));
    const wide = (size: number) => seen(side, at, size)[0]![0] - seen(at, at, size)[0]![0];
    expect(wide(0.8) / wide(1)).toBeCloseTo(0.8);
  });
});

describe('Probe', () => {
  it('looks to both sides at the height of the page until it is known who is seen, and not for long', () => {
    const p = new Probe(), poll = (sure: boolean, now: number) => p.poll(sure, -0.1, now, 0, [0, 0, 0]);
    const seen = Array.from({ length: 60 }, (_, i) => poll(false, 1000 + i * 14));
    expect(new Set(seen.map((a) => a!.yaw))).toEqual(new Set([0.15, -0.15]));
    expect(seen.every((a) => a!.pitch === -0.1)).toBe(true);
    expect(poll(true, 1900)).toBeNull();
    expect(poll(false, 1910), 'once').toBeNull();
    const slow = new Probe();
    for (let t = 0; t < 3900; t += 50) expect(slow.poll(false, 0, t, 0, [0, 0, 0])).not.toBeNull();
    for (let t = 3900; t < 4100; t += 50) slow.poll(false, 0, t, 0, [0, 0, 0]);
    expect(slow.poll(false, 0, 4100, 0, [0, 0, 0])).toBeNull();
  });
  it('gives a page whose camera turns more time than one that does not answer the mouse', () => {
    const p = new Probe();
    const at = (t: number) => p.poll(false, 0, t, Math.max(0, 1.4 - t / 2000), [0, 0, 0]);
    for (let t = 0; t < 5900; t += 50) expect(at(t), `${t} ms`).not.toBeNull();
    for (let t = 5900; t < 6100; t += 50) at(t);
    expect(at(6100), 'but not for ever').toBeNull();
  });

  /** A page that reads a gamepad and has caught the mouse; its camera hangs `radius` behind what it goes round, and may come after late. */
  const played = ({ fps = 72, radius = 4, halt = 0, late = 0, slow = 0 }) => {
    const c = new ControlChoice(), p = new Probe(), aim = new MouseAim({ turn: 0.0022 }, (x) => { mouse -= x * 0.0022; c.sent(x); });
    const behind = (y: number): Vec => [Math.sin(y) * radius, 1.6, Math.cos(y) * radius], share = (dt: number, lag: number) => (lag ? 1 - Math.exp(-dt / lag) : 1);
    let mouse = 0, yaw = 0, now = 5000, pos = behind(0);
    for (let i = 0; i < fps * 8; i++) {
      const dt = i === 6 && halt ? halt : 1 / fps;
      now += dt * 1000;
      c.poll({ now, locked: true, wanted: true, cares: true, padReads: 1, padSticks: false, menu: false, pos, dir: [-Math.sin(yaw), 0, -Math.cos(yaw)], yaw, walks: false, forward: false, side: 0, drives: false, fires: false, ahead: 0, roll: 0 });
      const probe = c.channel === 'mouse' ? p.poll(c.knowsPerson, 0, now, yaw, pos) : null;
      c.swings = !!probe && !p.rests;
      if (c.channel === 'mouse') aim.poll({ yaw, pitch: 0 }, probe ?? { yaw: 0, pitch: 0 }, { x: 0, y: 0 }, true, now);
      yaw += (mouse - yaw) * share(dt, slow);
      const to = behind(yaw), k = share(dt, late), was = pos;
      pos = [was[0] + (to[0] - was[0]) * k, 1.6, was[2] + (to[2] - was[2]) * k];
    }
    return [c.channel, c.person, c.knowsPerson];
  };
  for (const [what, page] of Object.entries({ 'at once': {}, 'late to come after': { late: 0.1 }, 'very late': { late: 0.3 }, 'late to turn': { slow: 0.25 } })) {
    it(`a page behind its hero always gets the gamepad, one that shows his own eyes the mouse, however slowly it draws: ${what}`, () => {
      for (const fps of [72, 36, 20, 10]) for (const halt of [0, 1, 1.8]) {
        expect(played({ ...page, fps, halt }), `hero, ${fps} fps, stops for ${halt} s`).toEqual(['gamepad', 'third', true]);
        expect(played({ ...page, fps, halt, radius: 0 }), `eyes, ${fps} fps, stops for ${halt} s`).toEqual(['mouse', 'first', true]);
      }
    });
  }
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
  it('with a crosshair up looks up', () => {
    const at = (aims: boolean) => { let sum = 0; const look = new StickLook({ turn: 0.002, look: 2, aims }, (_, y) => { sum += y; }); look.poll({ x: 0, y: -1 }, 0); look.poll({ x: 0, y: -1 }, 40); return sum; };
    expect(at(true)).toBeLessThan(-10); // the mouse goes up
    expect(at(false)).toBeGreaterThan(10);
  });
  it('gives back a view that a hand has turned, also to a page whose camera follows late, and lets the stick take over', () => {
    for (const lag of [1, 0.15]) {
      const mouse = { yaw: 0.2, pitch: -0.8 }, view = { ...mouse };
      const look = new StickLook({ turn: 0.002, look: 2, aims: true }, (x, y) => { mouse.yaw -= x * 0.002; mouse.pitch -= y * 0.002; });
      look.back({ yaw: 0, pitch: -0.1 }, 0);
      for (let t = 0; look.goesBack; t += 14) {
        look.poll({ x: 0, y: 0 }, t, { ...view });
        view.yaw += (mouse.yaw - view.yaw) * lag; view.pitch += (mouse.pitch - view.pitch) * lag;
      }
      expect(Math.abs(view.yaw), `lag ${lag}`).toBeLessThan(0.02);
      expect(Math.abs(view.pitch + 0.1), `lag ${lag}`).toBeLessThan(0.02);
      look.back({ yaw: 1, pitch: 0 }, 5000);
      look.poll({ x: 1, y: 0 }, 5014, view);
      expect(look.goesBack).toBe(false);
    }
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
