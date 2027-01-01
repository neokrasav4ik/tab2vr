import { describe, expect, it } from 'vitest';
import { PersonWatch } from '../../src/core/controls';
import type { Vec } from '../../src/core/flat-screen';

/** `radius`: of the camera's way round its hero; `yaw`: of the view at a time, s; `drag`: how far the player has been dragged by then. */
function watch(radius: number, yaw: (t: number) => number, drag: (t: number) => [number, number], lag = 0, asks = (t: number, dt: number) => yaw(t) - yaw(t - dt), seconds = 6, hz = 72) {
  const w = new PersonWatch(), said = new Set<string>();
  let late = yaw(0), first = Infinity;
  for (let i = 0; i < seconds * hz; i++) {
    const t = i / hz, y = yaw(t), [x, z] = drag(t);
    late += (y - late) * (lag ? Math.min(1, 1 / hz / lag) : 1);
    const dir: Vec = [-Math.sin(y), 0, -Math.cos(y)], pos: Vec = [x + Math.sin(late) * radius, 1.6, z + Math.cos(late) * radius];
    w.ask(asks(t, 1 / hz));
    const s = w.poll(pos, dir, true, t * 1000);
    if (s) { said.add(s); first = Math.min(first, t); }
  }
  return { said: [...said], first };
}
/** left and right, as the view goes at first; a stick held to one side */
const ways: Record<string, (t: number) => number> = { 'left and right': (t) => 0.3 * Math.sin(t * 6), 'round and round': (t) => t * 1.8 };

describe.each(Object.entries(ways))('which person it is: %s', (_, yaw) => {
  it('first, wherever the player is dragged to meanwhile', () => {
    for (let a = 0; a < 24; a++) {
      for (const speed of [0, 0.3, 0.6, 1]) {
        const [vx, vz] = [Math.cos(a / 24 * 2 * Math.PI) * speed, Math.sin(a / 24 * 2 * Math.PI) * speed];
        // Pulled and let go again, not evenly.
        const far = (t: number) => t + 0.12 * Math.sin(t * 5 + a);
        expect(watch(0, yaw, (t) => [vx * far(t), vz * far(t)]).said, `${a} ${speed}`).not.toContain('third');
      }
      expect(watch(0, yaw, () => [0, 0]).said).toEqual(['first']);
    }
  });
  it('third, also when the camera comes after late, and when its hero is dragged', () => {
    for (const radius of [1.5, 3, 8]) for (const lag of [0, 0.05]) for (const speed of [0, 0.5]) {
      const { said, first } = watch(radius, yaw, (t) => [t * speed, 0], lag);
      expect(said, `${radius} ${lag} ${speed}`).toEqual(['third']);
      expect(first).toBeLessThan(1.5);
    }
  });
});

it('a camera that the game itself flies round the player is not the third person, whatever the hand does meanwhile', () => {
  const round = (t: number) => t * 0.6, still = () => 0, away = (_: number, dt: number) => -0.5 * dt, far = (_: number, dt: number) => 6 * dt;
  for (const asks of [still, away, far]) expect(watch(6, round, () => [0, 0], 0, asks, 10).said).toEqual([]);
});
it('a push between two looks around says nothing about who looks', () => {
  const w = new PersonWatch(), said: Array<string | null> = [];
  let yaw = 0, x = 0;
  // A third of a second for a frame. The view turns at once, and the player is pushed the other way while it rests.
  for (let i = 0; i < 60; i++) {
    if (i % 12 === 6) yaw = yaw ? 0 : 0.4;
    if (i % 12 === 1) x += yaw ? 0.4 : -0.4;
    said.push(w.poll([x, 1.6, 0], [-Math.sin(yaw), 0, -Math.cos(yaw)], true, i * 333));
  }
  expect(said).toContain('first');
  expect(said).not.toContain('third');
});
it('a view that hops the other way than the hand, where it stands, is not the first person', () => {
  const w = new PersonWatch(), said: Array<string | null> = [];
  for (let i = 0; i < 40; i++) { const yaw = i % 2 ? 0.208 : 0; w.ask(i % 2 ? -0.3 : 0.3); said.push(w.poll([0, 1.6, 0], [-Math.sin(yaw), 0, -Math.cos(yaw)], true, i * 150)); }
  expect(said.filter(Boolean)).toEqual([]);
});
