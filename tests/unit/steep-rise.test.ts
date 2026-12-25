import { expect, it } from 'vitest';
import { SteepRise } from '../../src/core/aloft';

type V = [number, number, number];
/** Seconds until it tells, or null. `look`, `go`: degrees above the horizon. */
const rises = (look: number, go: number, { seconds = 3, speed = 100, every = 1 } = {}): number | null => {
  const w = new SteepRise(), at = (deg: number): V => [0, Math.sin((deg * Math.PI) / 180), -Math.cos((deg * Math.PI) / 180)], d = at(look), g = at(go);
  let pos: V = [0, 0, 0];
  for (let i = 1; i <= seconds * 72; i++) {
    if (i % every === 0) pos = pos.map((v, k) => v + (g[k]! * speed * every) / 72) as V;
    if (w.poll(pos, d, (i * 1000) / 72)) return i / 72;
  }
  return null;
};

it('a plane that climbs steeply for a second takes the horizon along', () => {
  expect(rises(60, 60)).toBeCloseTo(1, 1);
  expect(rises(45, 50)).toBeCloseTo(1, 1);
});
it('also where the page draws half as often as the headset', () => expect(rises(60, 60, { every: 2 })).not.toBeNull());
it('not for a gentle climb, a short one, a dive or a fall', () => {
  expect(rises(25, 25)).toBeNull();
  expect(rises(60, 60, { seconds: 0.8 })).toBeNull();
  expect(rises(-60, -60)).toBeNull();
});
it('not for who looks up while he walks or stands', () => {
  expect(rises(60, 0)).toBeNull();
  expect(rises(60, 60, { speed: 0 })).toBeNull();
});
