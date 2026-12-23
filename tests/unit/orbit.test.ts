import { describe, expect, it } from 'vitest';
import { axesOf, Orbit, type V3 } from '../../src/core/orbit';
import type { Angles } from '../../src/core/mouse-look';

const FRAME = 1000 / 72, HAND: V3 = [0.53, 0, 1.64];
const camera = (hero: V3, view: Angles, arm: V3 = HAND): V3 => { const a = axesOf(view); return [0, 1, 2].map((i) => hero[i]! + a[0][i]! * arm[0] + a[1][i]! * arm[1] + a[2][i]! * arm[2]) as V3; };
const apart = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** The hand looks around for `seconds`; the hero goes at `pace`. Returns the farthest the player got from where a still camera would be, in the last half. */
function play(o: Orbit, seconds: number, pace: V3 = [0, 0, 0], arm = HAND, from = 0, still = true): number {
  let worst = 0;
  for (let i = 0; i < seconds * 72; i++) {
    const t = from + (i * FRAME) / 1000, hero: V3 = [pace[0] * (i / 72), 1.6, pace[2] * (i / 72)], view = { yaw: 0.5 * Math.sin(t * 2), pitch: 0.3 * Math.sin(t * 3.1) };
    const at = o.place(camera(hero, view, arm), view, 0, 0, still, 1000 + t * 1000);
    if (i > seconds * 36) worst = Math.max(worst, apart(at, camera(hero, { yaw: 0, pitch: 0 }, arm)));
  }
  return worst;
}

describe('Orbit', () => {
  it('the player stays behind the hero while the hand turns the camera around him', () => {
    const o = new Orbit();
    expect(play(o, 4)).toBeLessThan(0.02);
    expect(o.radius).toBeCloseTo(Math.hypot(...HAND), 1);
  });
  it('goes along with a hero who walks, and learns nothing wrong from that', () => {
    const o = new Orbit();
    play(o, 4);
    expect(play(o, 3, [0, 0, -4], HAND, 5, false)).toBeLessThan(0.1);
  });
  it('is nothing in the first person', () => {
    const o = new Orbit();
    expect(play(o, 3, [0, 0, 0], [0, 0.05, 0.1])).toBeLessThan(0.15);
    expect(o.radius).toBe(0);
    expect(o.through({ yaw: 0.3, pitch: 0.1 }, 0, 0, 10)).toEqual({ yaw: 0.3, pitch: 0.1 });
  });
  it('the middle of the page is where the hand points', () => {
    const o = new Orbit();
    play(o, 4);
    const hand = { yaw: 0.4, pitch: -0.1 }, to = o.through(hand, 0, 0, 8), stand = camera([0, 0, 0], { yaw: 0, pitch: 0 }), from = camera([0, 0, 0], to);
    const [a, b] = [axesOf(hand)[2], axesOf(to)[2]], goal = [0, 1, 2].map((i) => stand[i]! - a[i]! * 8 - from[i]!), long = Math.hypot(...goal);
    expect(Math.acos(-(goal[0]! * b[0] + goal[1]! * b[1] + goal[2]! * b[2]) / long)).toBeLessThan(0.01);
  });
});
