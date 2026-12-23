import { expect, it } from 'vitest';
import { AimTrace, type AimFacts } from '../../src/core/aim-trace';

const down: AimFacts = {
  hand: { origin: [0.2, 1.1, -0.3], dir: [0, -Math.SQRT1_2, -Math.SQRT1_2] }, ahead: 0, head: { y: 1.6, dir: [0, 0, -1] },
  view: [0, 0, -1], body: 0, sight: 'page',
};

it('keeps the pose of the hand and the aim at each shot, and some in between', () => {
  const trace = new AimTrace();
  expect(trace.report).toBeNull();
  for (let t = 0; t < 200_000; t += 100) if (trace.due(t % 1000 < 300, t)) trace.add(down, t);
  const r = trace.report as { shots: number; last: string[]; every5s: string[] };
  expect(r.shots).toBe(200);
  expect(r.last).toHaveLength(16);
  expect(r.every5s).toHaveLength(16);
  expect(r.last.at(-1)).toBe('199.0s hand 0/-45 -50cm, head 0/0, aim 0/0, sight page');
});
