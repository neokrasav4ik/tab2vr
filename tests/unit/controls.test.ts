import { describe, expect, it } from 'vitest';
import { ControlChoice, layoutOf, type InputFacts, type Vec } from '../../src/core/controls';

const ahead = (yaw: number): Vec => [-Math.sin(yaw), 0, -Math.cos(yaw)];
function game(saved = {}) {
  const c = new ControlChoice(saved);
  let now = 0;
  const f: InputFacts = { now, locked: false, wanted: false, padReads: 0, menu: false, pos: [0, 1.6, 0], dir: ahead(0), yaw: 0, walks: false, forward: false, side: 0, drives: false };
  const run = (frames: number, more: Partial<InputFacts> = {}, each?: (i: number) => Partial<InputFacts>) => {
    Object.assign(f, more);
    for (let i = 0; i < frames; i++) c.poll(Object.assign(f, { now: (now += 1000 / 72) }, each?.(i)));
  };
  return { c, run };
}

describe('what a page is played with', () => {
  it('waits before it takes the keyboard, and sends nothing until then', () => {
    const { c, run } = game();
    run(30);
    expect([c.channel, c.keys]).toEqual([null, {}]);
    run(60);
    expect(c.channel).toBe('keys');
    expect(c.keys['right-trigger']).toContain('KeyW');
  });
  it('a page that reads a gamepad gets no keys; one that asks now and then does', () => {
    const pad = game(), seldom = game();
    pad.run(120, { padReads: 1 });
    expect([pad.c.channel, pad.c.keys]).toEqual(['gamepad', {}]);
    seldom.run(120, {}, (i) => ({ padReads: i % 30 ? 0 : 1 }));
    expect(seldom.c.channel).toBe('keys');
  });
  it('the mouse is caught: the hand aims, also when the page reads a gamepad, and a pause changes nothing', () => {
    const { c, run } = game();
    run(120, { padReads: 1 });
    run(1, { locked: true });
    expect(c.channel).toBe('mouse');
    expect(c.keys['right-trigger']).toBe('Button0');
    run(200, { locked: false, menu: true });
    expect(c.channel).toBe('mouse');
  });
  it('a gamepad that moves nothing gives way to the keys, one that has moved something stays', () => {
    const deaf = game(), fine = game();
    deaf.run(120, { padReads: 1 });
    deaf.run(500, { drives: true });
    expect(deaf.c.channel).toBe('keys');
    fine.run(120, { padReads: 1 });
    fine.run(60, { drives: true }, (i) => ({ pos: [i * 0.1, 1.6, 0] }));
    fine.run(1000);
    expect(fine.c.channel).toBe('gamepad');
  });
  it('the arrows, if the letters move nothing', () => {
    const { c, run } = game();
    run(100);
    run(120, { walks: true, forward: true });
    expect(c.keys['left-stick-up']).toBe('ArrowUp');
    run(120, {}, (i) => ({ pos: [i * 0.1, 1.6, 0] }));
    run(400);
    expect(c.keys['left-stick-up'], 'later it is only a wall').toBe('ArrowUp');
  });
  it('a car: the stick to the side turns it while it rolls; who walks steps aside', () => {
    const car = game(), feet = game();
    car.run(100);
    car.run(200, { walks: true, side: 1 }, (i) => ({ yaw: -i * 0.01, pos: [i * 0.1, 1.6, 0] }));
    expect(car.c.wheel).toBe(true);
    feet.run(100);
    feet.run(200, { walks: true, side: 1 }, (i) => ({ pos: [i * 0.05, 1.6, 0] }));
    expect(feet.c.wheel).toBe(false);
  });
  it('a click in a menu, the gas in play', () => {
    expect(layoutOf('keys', true, false)['right-trigger']).toBe('Button0');
    expect(layoutOf('keys', false, true)['right-trigger']).toBe('Button0+ArrowUp');
  });
});

describe('the person', () => {
  const turning = (radius: number) => (i: number): Partial<InputFacts> => {
    const yaw = i * 0.02, d = ahead(yaw);
    return { yaw, dir: d, pos: [-d[0] * radius, 1.6, -d[2] * radius] };
  };
  it('a camera that goes around the hero: the stick turns it', () => {
    const { c, run } = game();
    run(120, { locked: true }, turning(5));
    expect(c.mouse?.look).toBeGreaterThan(0);
  });
  it('from behind a hero a gamepad that the page reads is better than the mouse', () => {
    const { c, run } = game();
    run(60, { locked: true, padReads: 1 });
    expect(c.channel).toBe('mouse');
    run(120, {}, turning(5));
    expect(c.channel).toBe('gamepad');
    run(60, { locked: false, menu: true, padReads: 0 });
    expect(c.channel).toBe('gamepad');
  });
  it('one that turns where it stands, also when it was taken for the other before', () => {
    const { c, run } = game({ person: 'third' });
    run(120, { locked: true }, turning(0.1));
    expect(c.person).toBe('first');
  });
  it('walking says nothing about it', () => {
    const { c, run } = game();
    run(200, { locked: true, walks: true }, turning(5));
    expect(c.person).toBe('first');
  });
  it('learns how far the page turns for a pixel', () => {
    const { c, run } = game();
    run(400, { locked: true }, (i) => { c.sent(-4); return { yaw: i * 4 * 0.006 }; });
    expect(c.turn).toBeCloseTo(0.006, 3);
  });
});
