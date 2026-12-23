import { describe, expect, it } from 'vitest';
import { CursorStick, type Point } from '../../src/core/cursor-stick';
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

describe('buttons of a page that goes where the cursor is', () => {
  it('a flight has the button of the mouse on the trigger, and no gas with it', () => {
    expect(layoutOf('keys', { flies: true, cursor: true })['right-trigger']).toBe('Button0');
    expect(layoutOf('keys', { flies: true, cursor: true })['right-grip']).toBe('Button2');
    expect(layoutOf('keys', { flies: true })['right-trigger']).toBe('Space');
  });
  it('anything else keeps its gas', () => expect(layoutOf('keys', { cursor: true })['right-trigger']).toBe('Button0+KeyW'));
  it('there is no cursor for a page that has caught the mouse', () => {
    const c = new ControlChoice();
    for (let i = 0; i < 200; i++) c.poll({ now: i * 14, locked: true, wanted: true, padReads: 0, padSticks: false, menu: false, pos: [0, 0, 0], dir: [0, 0, -1], yaw: 0, walks: false, forward: false, side: 0, drives: false, ahead: 0, roll: 0 });
    expect([c.channel, c.hasCursor]).toEqual(['mouse', false]);
  });
});
