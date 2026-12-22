import { expect, it } from 'vitest';
import { withClock } from '../../src/core/loop';

it('a clock that runs faster while the page runs, and is itself again afterwards', () => {
  let t = 100;
  const performance = { now: () => t }, win = { performance } as unknown as Window;
  const seen: number[] = [];
  withClock(win, (now) => 90 + (now - 100) * 2, () => { seen.push(performance.now()); t += 5; seen.push(performance.now()); return 1; });
  expect([...seen, performance.now()]).toEqual([90, 100, 105]);
});
