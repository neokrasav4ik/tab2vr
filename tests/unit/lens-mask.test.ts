import { expect, it } from 'vitest';
import { LensMask, seenShare } from '../../src/core/lens-mask';

// 45° to the left, 45° up and down, and further to the right: tan 1.5
const lens = (() => { const m = new Float32Array(16), [l, r, b, t] = [-1, 1.5, -1, 1]; m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[8] = (r + l) / (r - l); m[9] = (t + b) / (t - b); m[11] = -1; return m; })();
const whole = [-1, -1, 1.5, -1, 1.5, 1, -1, 1], square = [0, 1, 2, 0, 2, 3];

it('how much of the picture is seen', () => {
  expect(seenShare([], [], lens)).toBe(1);
  expect(seenShare(whole, square, lens)).toBeCloseTo(1);
  expect(seenShare(whole, [0, 1, 2], lens)).toBeCloseTo(0.5);
  expect(seenShare(whole.map((x) => x * 3), square, lens), 'what is outside does not count').toBeCloseTo(1);
  expect(seenShare([-1, -1, 0.25, -1, 0.25, 1, -1, 1], square, lens), 'the left half').toBeCloseTo(0.5);
});

it('what the headset says is in the report', () => {
  const session = new EventTarget() as unknown as XRSession, tell = (eye: string, vertices: number[], indices: number[]) => { (session as unknown as EventTarget).dispatchEvent(Object.assign(new Event('visibilitymaskchange'), { eye, index: 0, vertices: new Float32Array(vertices), indices: new Uint32Array(indices) })); };
  expect(new LensMask({}).report).toBe('this browser has no such thing');
  const mask = new LensMask({ XRSession: { prototype: { onvisibilitymaskchange: null } } });
  expect(mask.report).toBe(null);
  mask.listen(session);
  expect(mask.report).toBe('the headset has not said anything');
  tell('left', whole, [0, 1, 2]);
  tell('right', [], []);
  expect(mask.report).toMatchObject([{ view: 'left 0', seenPercent: null }, { view: 'right 0', seenPercent: null }]);
  mask.look([{ eye: 'left', projectionMatrix: lens }, { eye: 'right', projectionMatrix: lens }] as unknown as XRView[]);
  expect(mask.report).toEqual([{ view: 'left 0', corners: 4, triangles: 1, seenPercent: 50 }, { view: 'right 0', corners: 0, triangles: 0, seenPercent: 100 }]);
});
