import { expect, it } from 'vitest';
import { FirstPose } from '../../src/core/first-pose';

it('FirstPose: waits for a visible page, a real position and frames without a break', () => {
  const sure = { emulatedPosition: false }, guess = { emulatedPosition: true };
  const after = (p: FirstPose, n: number, visibility: string, pose: typeof sure | null, t0: number) => {
    for (let i = 1; i <= n; i++) if (p.step(t0 + i * 14, visibility, pose)) return i;
    return null;
  };
  const p = new FirstPose();
  expect(after(p, 50, 'hidden', sure, 0)).toBe(null);
  expect(after(p, 50, 'visible-blurred', sure, 1000)).toBe(null);
  expect(after(p, 50, 'visible', null, 2000)).toBe(null);
  expect(after(p, 5, 'visible', sure, 3000)).toBe(null);
  expect(after(p, 20, 'visible', sure, 12000), 'after a break of seconds the count starts anew').toBe(9);
  expect(after(new FirstPose(), 500, 'visible', guess, 0), 'some headsets only ever guess').toBe(180);
});
