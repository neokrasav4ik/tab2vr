import { expect, it } from 'vitest';
import { LoopWatch } from '../../src/core/aloft';

/** The camera pitched up by `a` radians, as a plane goes through a loop; `bank`: rolled to the side instead. */
const pitched = (w: LoopWatch, from: number, to: number, step = 0.03) => {
  let seen = 0;
  for (let a = from; Math.sign(to - from) * (to - a) > 0; a += Math.sign(to - from) * step) if (w.poll([0, Math.sin(a), -Math.cos(a)], Math.cos(a) < 0 ? Math.PI : 0)) seen++;
  return seen;
};

it('over the top of a loop, upwards or downwards: said once', () => {
  expect(pitched(new LoopWatch(), 0, 3)).toBe(1);
  expect(pitched(new LoopWatch(), 0, -3)).toBe(1);
});

it('steep, but not over it; a roll to the side; a cut to a view that hangs upside down', () => {
  const steep = new LoopWatch();
  expect(pitched(steep, 0, 1.5) + pitched(steep, 1.5, -1.5)).toBe(0);
  const mouse = new LoopWatch(); // held at the very top, a hair to this side and to that
  let past = pitched(mouse, 0, 1.55);
  for (let i = 0; i < 50; i++) if (mouse.poll([0, 1, 1e-9], i % 2 ? Math.PI : 0)) past++;
  expect(past).toBe(0);
  const rolls = new LoopWatch();
  let seen = 0;
  for (let r = 0; r < 6; r += 0.05) if (rolls.poll([0, 0, -1], Math.atan2(Math.sin(r), Math.cos(r)))) seen++;
  expect(seen).toBe(0);
  const cut = new LoopWatch();
  pitched(cut, 0, 1.4);
  expect(pitched(cut, 2.4, 3)).toBe(0);
});
