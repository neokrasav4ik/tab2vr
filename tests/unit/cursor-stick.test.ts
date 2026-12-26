import { describe, expect, it } from 'vitest';
import { CursorHand, CursorRay, CursorStick, type Point } from '../../src/core/cursor-stick';
import { ControlChoice, layoutOf } from '../../src/core/controls';

const AREA = { x: 0, y: 0, w: 1280, h: 720 }, MIDDLE = { x: 640, y: 360 };
/** A page that turns its view by what `rate` makes of the cursor, radians a second, and looks where `place` says. */
function page(rate: (at: Point) => number, place: (at: Point) => number = () => 0, reads = true) {
  const c = new CursorStick();
  let now = 0, turned = 0, at: Point | null = null, moves = 0;
  const run = (ms: number, x: number, y = 0, alone = true) => {
    for (const end = now + ms; now < end;) {
      now += 1000 / 72;
      const to = c.poll({ x, y }, AREA, { yaw: turned + (at ? place(at) : 0), pitch: 0 }, alone, now);
      if (to) { at = to; moves++; if (reads) c.read(); }
      if (at) turned += rate(at) / 72;
    }
  };
  return { c, run, at: () => at!, moves: () => moves };
}
const rudder = (at: Point) => -(at.x - 640) / 640;

describe('the right stick as the cursor', () => {
  it('knows after one push of the stick that nobody listens, and not of a page that is steered', () => {
    const p = page(() => 0, () => 0, false), bird = page(rudder);
    for (const { run } of [p, bird]) { run(100, 0); run(1000, 1); }
    expect([p.c.still, bird.c.still]).toEqual([true, false]);
  });
  it('goes to the middle when the game begins, out with the stick, and back', () => {
    const p = page(rudder);
    p.run(100, 0);
    expect([p.at(), p.moves()]).toEqual([MIDDLE, 1]);
    p.run(300, 1);
    expect(p.at().x).toBeGreaterThan(1200);
    expect(p.at().x).toBeLessThan(1280);
    p.run(100, 0);
    expect(p.at()).toEqual(MIDDLE);
  });
  it('a view that goes on turning is steered, and the cursor belongs to the middle', () => {
    const p = page(rudder);
    p.run(1000, 1);
    p.run(200, 0);
    p.run(1000, -1);
    expect(p.c.steers).toBe(true);
    p.run(100, 0);
    expect(p.at()).toEqual(MIDDLE);
  });
  it('where nothing goes on turning the cursor is a place and stays there', () => {
    for (const lean of [() => 0, (at: Point) => -(at.x - 640) / 6400]) {
      const p = page(() => 0, lean);
      for (let i = 0; i < 3; i++) { p.run(1000, 1); p.run(200, 0); }
      expect(p.c.steers).toBe(false);
      p.run(1000, 0.8);
      const { x } = p.at();
      for (const v of [0.6, 0.3, 0]) p.run(14, v);
      p.run(300, 0);
      expect(p.at().x).toBe(x);
    }
  });
  it('a view that turns on its own says nothing: a road bends to one side, whatever the cursor does', () => {
    const p = page(() => 0.3);
    for (let i = 0; i < 4; i++) { p.run(1000, 1); p.run(200, 0); p.run(1000, -1); p.run(200, 0); }
    expect(p.c.steers).toBe(false);
  });
  it('… nor does one that the player turns with something else', () => {
    const p = page(rudder);
    for (let i = 0; i < 4; i++) { p.run(1000, 1, 0, false); p.run(200, 0); }
    expect(p.c.steers).toBe(false);
  });
  it('a page that never asks where the cursor is is left alone, until it shows something else', () => {
    const p = page(() => 0, () => 0, false);
    for (let i = 0; i < 200; i++) p.run(14, i % 2 ? 1 : -1);
    expect(p.moves()).toBeLessThan(50);
    expect(p.c.point).toBe(null);
    p.c.begin();
    p.run(100, 1);
    expect(p.c.deaf).toBe(false);
  });
});

describe('a press where the cursor is', () => {
  const begin = () => { const c = new CursorStick(); let now = 0; const step = (x: number, held: boolean, yaw = 0) => c.poll({ x, y: 0 }, AREA, { yaw, pitch: 0 }, true, now += 14, held); step(0, false); c.read(); step(0.5, false); return { c, step }; };
  it('a hand that shakes as it pulls the trigger clicks: the cursor stays until the button is up', () => {
    const { c, step } = begin(), at = c.point;
    for (let i = 0; i < 40; i++) expect(step(0.5 + (i % 2 ? 0.02 : -0.02), true)).toBe(null);
    expect(c.point).toEqual(at);
    expect(step(0.53, false)).not.toBe(null);
  });
  it('a hand that goes on is a drag', () => {
    const { step } = begin();
    let moved = 0;
    for (let i = 0; i < 60; i++) if (step(0.5 + i * 0.005, true)) moved++;
    expect(moved).toBeGreaterThan(10);
  });
  it('a drag that turns the camera is stopped, and there is no other one', () => {
    const { c, step } = begin();
    let yaw = 0;
    const drag = () => { let moved = 0; for (let i = 0; i < 80; i++) { if (step(0.4 + i * 0.006, true, yaw)) { yaw += 0.005; moved++; } } step(0.4, false, yaw); return moved; };
    drag();
    expect(c.swings).toBe(true);
    expect(Math.abs(yaw)).toBeLessThan(0.05);
    expect(drag()).toBe(0);
  });
  it('… and the camera is put back where the drag took it from', () => {
    const { c, step } = begin(), at = c.point!;
    let low = 0;
    for (let i = 0; i < 120; i++) { const to = c.poll({ x: 0.5, y: Math.min(0.8, i * 0.01) }, AREA, { yaw: 0, pitch: low * 0.002 }, true, 1000 + i * 14, true); if (to) low = to.y - at.y; }
    expect(c.swings).toBe(true);
    expect(low).toBe(0);
    expect(step(0.5, true)).toBe(null);
  });
  it('a rudder is still led while the trigger is held', () => {
    const p = page(rudder);
    p.run(1000, 1); p.run(200, 0); p.run(1000, -1);
    expect(p.c.steers).toBe(true);
    expect(p.c.poll({ x: 0.9, y: 0 }, AREA, { yaw: 0, pitch: 0 }, true, 1e5, true)).not.toBe(null);
  });
});

describe('the right controller as the cursor', () => {
  /** `shake`: radians, as a hand held out in the air. */
  const held = (shake = 0) => {
    const h = new CursorHand();
    let now = 0, out: Point = { x: 0, y: 0 }, most = 0;
    const run = (ms: number, yaw: number, pitch: number) => {
      most = 0;
      for (const end = now + ms; now < end;) { now += 1000 / 72; out = h.poll({ yaw: yaw + shake * Math.sin(now / 17), pitch: pitch + shake * Math.cos(now / 23) }, 1, now); most = Math.max(most, Math.hypot(out.x, out.y)); }
      return out;
    };
    return { h, run, most: () => most };
  };
  it('a hand that is lowered after the menu has its middle there, and turns from there', () => {
    const { run } = held();
    run(100, 0.3, 0.1);
    for (let i = 0; i < 20; i++) expect(run(20, 0.3 - i * 0.015, 0.1 - i * 0.04)).toEqual({ x: 0, y: 0 });
    run(800, 0, -0.7);
    expect(Math.hypot(run(14, 0, -0.7).x, run(14, 0, -0.7).y)).toBeLessThan(0.01);
    expect(run(600, -0.6, -0.7).x).toBeCloseTo(1, 1);
    expect(Math.abs(run(600, 0, -0.7).x)).toBeLessThan(0.05);
    expect(run(600, 0, -0.5).y, 'up is up').toBeLessThan(-0.4);
  });
  it('a hand that points at the menu until the game has begun, and is lowered then, flies straight on from there', () => {
    const { run } = held(0.004);
    run(1000, 0.1, 0);
    run(900, 0, -0.3);
    expect(Math.hypot(run(300, 0, -0.3).x, run(300, 0, -0.3).y)).toBeLessThan(0.12);
    run(3000, 0, -0.3);
    expect(run(1500, 0, -0.55).y, 'later that is the way down').toBeGreaterThan(0.5);
  });
  it('a hand that is low from the start and turns down at once keeps its middle', () => {
    const { run } = held(0.004);
    run(1500, -0.1, -0.24);
    expect(run(1200, 0.35, -0.55).x, 'to the left').toBeLessThan(-0.7);
    expect(Math.hypot(run(700, -0.1, -0.24).x, run(100, -0.1, -0.24).y)).toBeLessThan(0.1);
  });
  it('a hand that has pointed at the menu and turns more than it sinks does not rest there', () => {
    const { run } = held(0.004);
    run(1000, 0, 0);
    expect(run(1200, -0.4, -0.25).x, 'to the right').toBeGreaterThan(0.7);
  });
  it('a hand that comes back from a button at the side flies straight on, also after a while', () => {
    for (const [side, wait] of [[0.35, 1000], [-0.4, 1000], [0.35, 9000]] as const) {
      const { run } = held(0.004);
      run(wait, side, -0.1);
      run(1200, -0.1, -0.24);
      expect(Math.hypot(run(300, -0.1, -0.24).x, run(100, -0.1, -0.24).y), `${side} ${wait}`).toBeLessThan(0.1);
      expect(run(1500, -0.45, -0.24).x, 'from there it turns, and goes on turning').toBeGreaterThan(0.6);
      expect(run(3000, -0.45, -0.24).x).toBeGreaterThan(0.6);
    }
  });
  it('a button at the side, and the hand goes further to that side: a turn', () => {
    const { run } = held(0.004);
    run(1000, 0.3, -0.1);
    expect(run(2000, 0.7, -0.1).x).toBeLessThan(-0.6);
  });
  it('a player who sits turned to the side has his rest there', () => {
    const h = new CursorHand();
    let now = 0, out: Point = { x: 0, y: 0 };
    for (const [yaw, ms] of [[1.9, 1000], [1.5, 1500]] as const) for (const end = now + ms; now < end;) out = h.poll({ yaw, pitch: -0.2 }, 1, now += 14, 1.55);
    expect(Math.abs(out.x)).toBeLessThan(0.05);
  });
  it('trembling and sinking slowly it still flies straight on', () => {
    const { run, most } = held(0.006);
    run(1000, 0, -0.6);
    let far = 0;
    for (let i = 0; i < 100; i++) { run(200, 0, -0.6 - i * 0.002); far = Math.max(far, most()); }
    expect(far).toBeLessThan(0.12);
  });
  it('a view that only leans after the cursor is not rocked by the hand', () => {
    const p = page(() => 0, (at) => -(at.x - 640) / 6400);
    for (let i = 0; i < 3; i++) { p.run(1000, 1); p.run(200, 0); }
    expect(p.c.leans).toBe(true);
    p.c.begin();
    expect(p.c.leans, 'after a pause it is found out anew').toBe(false);
    const still = page(() => 0);
    for (let i = 0; i < 3; i++) { still.run(1000, 1); still.run(200, 0); }
    expect(still.c.leans).toBe(false);
  });
});

describe('buttons of a page that goes where the cursor is', () => {
  it('a flight has the button of the mouse on the trigger, and no gas with it', () => {
    expect(layoutOf('keys', { flies: true, cursor: true })['right-trigger']).toBe('Button0');
    expect(layoutOf('keys', { flies: true, cursor: true })['right-grip']).toBe('Button2');
    expect(layoutOf('keys', { flies: true })['right-trigger']).toBe('Space');
  });
  it('anything else keeps its gas', () => expect(layoutOf('keys', { cursor: true })['right-trigger']).toBe('Button0+KeyW'));
  it('there is no cursor for a page that has caught the mouse', () => {
    const c = new ControlChoice();
    for (let i = 0; i < 200; i++) c.poll({ now: i * 14, locked: true, wanted: true, padReads: 0, padSticks: false, cares: false, fires: false, menu: false, pos: [0, 0, 0], dir: [0, 0, -1], yaw: 0, walks: false, forward: false, side: 0, drives: false, ahead: 0, roll: 0 });
    expect([c.channel, c.hasCursor]).toEqual(['mouse', false]);
  });
});

describe('a page that fires with a key', () => {
  it('can still be dragged with the mouse: by the other trigger', () => {
    const words = { way: null, words: [{ code: 'Space', act: 'fire', told: true }, { code: 'KeyR', act: 'other', told: true }], spareArrows: [], either: {}, codeOf: (a: string) => (a === 'fire' ? 'Space' : undefined), actOf: (c: string) => (c === 'Space' ? 'fire' : c === 'KeyR' ? 'other' : undefined), told: () => true, ofMenu: () => false } as never;
    expect(layoutOf('keys', { words })).toMatchObject({ 'right-trigger': 'Space', 'left-trigger': 'Button0' });
    expect(layoutOf('mouse', { words })['left-trigger'], 'the mouse is caught: it aims by itself').toBe('Button2');
  });
  it('and the drag begins where the hand is', () => {
    const h = new CursorHand();
    let now = 0;
    const at = (yaw: number, ms: number) => { let p = { x: 0, y: 0 }; for (const end = now + ms; now < end;) p = h.poll({ yaw, pitch: -0.5 }, 1, now += 14); return p; };
    at(0, 1000);
    expect(at(-0.3, 600).x).toBeGreaterThan(0.5);
    h.center();
    expect(Math.abs(at(-0.3, 100).x)).toBeLessThan(0.05);
  });
});

describe('the cursor where the hand points', () => {
  const lens = new Array(16).fill(0), id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  lens[0] = 1; lens[5] = 16 / 9; lens[10] = lens[11] = -1; // 90 degrees wide
  const at = (ray: number[], inverse = id) => { const p = new CursorRay().poll(ray, inverse, lens, AREA, 1, 1000); return { x: Math.round(p.x), y: Math.round(p.y) }; };
  it('is on the line of the ray, whichever way the camera looks', () => {
    expect(at([0, 0, -1])).toEqual(MIDDLE);
    expect(at([0.5, 0, -1])).toEqual({ x: 960, y: 360 });
    expect(at([0.5, 0.28125, -1])).toEqual({ x: 960, y: 180 });
    expect(at([1, 0, 0], [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1])).toEqual(MIDDLE);
  });
  it('waits at the edge when the hand points beside the picture or behind the player', () => {
    for (const ray of [[2, 0, -1], [1, 0, 1]]) expect(at(ray)).toEqual({ x: 1248, y: 360 });
  });
});
