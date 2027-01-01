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
  it('the player stands no lower than the page\'s camera has been: under that may be the ground', () => {
    const o = new Orbit(), arm: V3 = [0, 1, 8], look = (i: number) => ({ yaw: 0.5 * Math.sin(i / 36), pitch: -0.15 + 0.05 * Math.sin(i / 23) });
    let low = Infinity, at: V3 = [0, 0, 0];
    for (let i = 0; i < 400; i++) { const view = look(i), pos = camera([0, 1, 0], view, arm); low = Math.min(low, pos[1]); at = o.place(pos, view, 0, 0.09, true, 1000 + i * FRAME); }
    expect(o.radius).toBeGreaterThan(6);
    expect(at[1]).toBeGreaterThan(low - 0.1);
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
  it('the player sees the crosshair where he points, also when he has turned to a wall beside him', () => {
    // A corridor: the page's camera, off to the side and behind the hero, is not as far from the wall as the player's eyes are.
    const o = new Orbit(), hero: V3 = [0, 1.6, 0], deg = Math.PI / 180, eye = camera(hero, { yaw: 0, pitch: 0 });
    play(o, 4);
    const along = (from: V3, view: Angles) => { const b = axesOf(view)[2]; return Math.min(...[[-b[0], from[0], 3.4], [-b[2], from[2], 6]].map(([d, p, half]) => (d! > 0 ? half! - p! : half! + p!) / Math.abs(d!))); };
    for (const turn of [0, 30, -30, 60, -60, 90]) {
      const hand = { yaw: turn * deg, pitch: 0 };
      let view = hand, calm = 10;
      for (let i = 0; i < 300; i++) {
        const pos = camera(hero, view);
        o.place(pos, view, 0, 0, true, 9000 + i * FRAME);
        calm += (along(pos, view) - calm) * 0.03;
        const to = o.through(hand, 0, 0, calm);
        view = { yaw: view.yaw + (to.yaw - view.yaw) * 0.3, pitch: view.pitch + (to.pitch - view.pitch) * 0.3 };
      }
      const from = camera(hero, view), b = axesOf(view)[2], far = along(from, view), seen = [0, 1, 2].map((i) => from[i]! - b[i]! * far - eye[i]!);
      expect(Math.abs(Math.atan2(-seen[0]!, -seen[2]!) / deg - turn), `turned by ${turn}`).toBeLessThan(0.7);
    }
  });
  it('an opening in the wall does not make the crosshair swing: the distance is taken along the hand', () => {
    // To the left a wall 3.4 away that ends where the hand points, and behind its end one 14 away: the page's camera sees now this one, now that one.
    const deg = Math.PI / 180, hero: V3 = [0, 1.6, 0], hand = { yaw: 48 * deg, pitch: 0 }, eye = camera(hero, { yaw: 0, pitch: 0 });
    const along = (from: V3, view: Angles) => { const b = axesOf(view)[2], near = (from[0] + 3.4) / b[0]; return from[2] - b[2] * near > EDGE ? near : (from[0] + 14) / b[0]; };
    const worst = (own: boolean) => {
      const o = new Orbit();
      play(o, 4);
      let view = hand, calm = 10, most = 0;
      for (let i = 0; i < 600; i++) {
        const pos = camera(hero, view);
        o.place(pos, view, 0, 0, true, 9000 + i * FRAME);
        calm += ((own ? along(eye, hand) : along(pos, view)) - calm) * 0.03;
        const to = o.through(hand, 0, 0, calm, own);
        view = { yaw: view.yaw + (to.yaw - view.yaw) * 0.3, pitch: view.pitch + (to.pitch - view.pitch) * 0.3 };
        if (i < 300) continue;
        const from = camera(hero, view), b = axesOf(view)[2], far = along(eye, hand), a = axesOf(hand)[2], goal = [0, 1, 2].map((k) => eye[k]! - a[k]! * far - from[k]!);
        most = Math.max(most, Math.acos(Math.min(1, -(goal[0]! * b[0] + goal[1]! * b[1] + goal[2]! * b[2]) / Math.hypot(...goal))) / deg);
      }
      return most;
    };
    const b = axesOf(hand)[2], EDGE = eye[2] - b[2] * (eye[0] + 3.4) / b[0] - 0.1; // the hand still meets the near wall
    expect(worst(true)).toBeLessThan(0.3);
    expect(worst(false)).toBeGreaterThan(2);
  });
  it('says how far from the page\'s camera the place is that the hand points at', () => {
    const o = new Orbit(), hand = { yaw: 1, pitch: 0 }, eye = camera([0, 0, 0], { yaw: 0, pitch: 0 });
    play(o, 4);
    const to = o.through(hand, 0, 0, 6, true), from = camera([0, 0, 0], to), u = axesOf(hand)[2];
    expect(o.reach).toBeCloseTo(Math.hypot(...[0, 1, 2].map((i) => eye[i]! - u[i]! * 6 - from[i]!)), 1);
    o.through(hand, 0, 0, 6);
    expect(o.reach).toBeNull();
  });
  it('knows where the hero is in the way of the hand', () => {
    const o = new Orbit();
    play(o, 4);
    const past = (yaw: number) => o.past({ yaw, pitch: 0 }, 0, 0);
    expect(past(0)).toBeCloseTo(o.radius + 0.5);
    for (const yaw of [1.2, -1.2, 3]) expect(past(yaw)).toBeLessThan(0.5);
  });
});
