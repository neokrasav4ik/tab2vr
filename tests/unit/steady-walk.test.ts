import { describe, expect, it } from 'vitest';
import { SteadyWalk } from '../../src/core/steady-walk';

const HZ = 72;
/** Walks for `seconds`; gives the page's height and ours. */
function walk(height: (t: number) => number, seconds = 8, speed = 4, seen = HZ) {
  const w = new SteadyWalk(), out: Array<{ t: number; page: number; ours: number }> = [];
  for (let i = 0; i < seconds * seen; i++) { const t = i / seen, page = height(t); out.push({ t, page, ours: page - w.poll(t * speed, page, 0, 1000 + t * 1000) }); }
  return out;
}
const swing = (a: number[]) => Math.max(...a) - Math.min(...a);
const after = (r: ReturnType<typeof walk>, from: number, to = Infinity) => r.filter((s) => s.t >= from && s.t < to);
const bob = (t: number, hz = 2, size = 0.05) => size * Math.sin(t * hz * 2 * Math.PI);

describe('the step of a walk', () => {
  it.each([1.2, 1.8, 2.7, 4])('goes: %s a second', (hz) => {
    const r = after(walk((t) => 1.7 + bob(t, hz)), 4);
    expect(swing(r.map((s) => s.ours))).toBeLessThan(0.1 * swing(r.map((s) => s.page)));
    expect(r.at(-1)!.ours).toBeCloseTo(1.7, 1);
  });
  it('goes when it bounces off the ground, too', () => {
    const r = after(walk((t) => 1.7 + 0.08 * Math.abs(Math.sin(t * 2 * Math.PI))), 4);
    expect(swing(r.map((s) => s.ours))).toBeLessThan(0.25 * swing(r.map((s) => s.page)));
  });
  it('goes at 30 pictures a second and from one speed to another', () => {
    const r = after(walk((t) => 1.7 + (t < 5 ? bob(t, 1.8) : bob(t - 5, 2.6, 0.08)), 12, 4, 30), 9);
    expect(swing(r.map((s) => s.ours))).toBeLessThan(0.2 * swing(r.map((s) => s.page)));
  });
});

it('the step of a game that counts the way, not the time: slower in a turn, faster on the straight', () => {
  const w = new SteadyWalk(), out: Array<{ t: number; page: number; ours: number }> = [];
  for (let i = 0, way = 0; i < 12 * HZ; i++) {
    const t = i / HZ;
    way += (5 + 3 * Math.sin(t * 1.9)) / HZ;
    const page = 1.7 + 0.04 * Math.sin(way * 0.35 * 2 * Math.PI);
    out.push({ t, page, ours: page - w.poll(way, page, 0, 1000 + t * 1000) });
  }
  const r = after(out, 6);
  expect(swing(r.map((s) => s.ours))).toBeLessThan(0.3 * swing(r.map((s) => s.page)));
});

describe('what is no step stays', () => {
  const same = (r: ReturnType<typeof walk>, by: number) => { for (const s of r) expect(Math.abs(s.ours - s.page), `at ${s.t}`).toBeLessThan(by); };
  const jump = (t: number, at: number) => { const u = t - at; return u > 0 && u < 0.8 ? 5 * u * (0.8 - u) : 0; };
  it('one jump', () => same(walk((t) => 1.7 + jump(t, 4)), 0.02));
  it('jump after jump', () => same(walk((t) => 1.7 + jump(t % 0.9, 0)), 0.02));
  it('a jump in the middle of the walk keeps its height', () => {
    const r = walk((t) => 1.7 + (t < 5 || t > 5.8 ? bob(t) : 0) + jump(t, 5));
    expect(Math.max(...after(r, 5, 6).map((s) => s.ours))).toBeGreaterThan(1.7 + 0.7);
  });
  it('a climb: every meter of the stairs is there, with the step and without', () => {
    for (const k of [0, 1]) { const r = walk((t) => 1.7 + 0.18 * Math.floor(t * 3.3) + k * bob(t)); expect(Math.abs(r.at(-1)!.ours - r.at(-1)!.page)).toBeLessThan(0.2); }
  });
  it('a road that is not even', () => same(walk((t) => 1.7 + 0.1 * Math.sin(t * 2.1) + 0.06 * Math.sin(t * 4.7 + 1) + 0.05 * Math.sin(t * 7.9 + 2)), 0.05));
  it('the same wave when driving or standing', () => { same(walk((t) => 1.7 + bob(t), 6, 25), 1e-9); same(walk((t) => 1.7 + bob(t), 6, 0), 1e-9); });
});

it('knows the step again after a stop, and a stop is no jolt', () => {
  const w = new SteadyWalk(), ours: number[] = [];
  let x = 0, phase = 0;
  for (let i = 0; i < 12 * HZ; i++) {
    const t = i / HZ, goes = t < 5.1 || t > 7;
    if (goes) { x += 4 / HZ; phase += 1 / HZ; } // the page leaves its camera where the step was
    const y = 1.7 + bob(phase);
    ours.push(y - w.poll(x, y, 0, 1000 + t * 1000));
  }
  for (let i = 3 * HZ; i < ours.length; i++) expect(Math.abs(ours[i]! - ours[i - 1]!), `at ${i / HZ}`).toBeLessThan(0.012);
  expect(swing(ours.slice(9 * HZ))).toBeLessThan(0.02);
});

it('answers the same for the second eye, and lets go after a cut', () => {
  const w = new SteadyWalk();
  let y = 0, t = 0;
  for (let i = 0; i < 400; i++) { t = 1000 + i * 14; y = 1.7 + bob(i * 0.014); const a = w.poll(i * 0.05, y, 0, t); expect(w.poll(i * 0.05, y, 0, t)).toBe(a); expect(w.poll(i * 0.05, y, 0, t + 5)).toBe(a); }
  expect(w.poll(500, y, 0, t + 14)).toBe(0);
});
