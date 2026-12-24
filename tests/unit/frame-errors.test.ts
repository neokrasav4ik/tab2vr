import { expect, test } from 'vitest';
import { FrameErrors } from '../../src/core/frame-errors';

test('an error that comes again at the old size was not the fault of the new one', () => {
  const errors = new FrameErrors();
  errors.blame(new Error('arc: the radius (-0.31) is negative'));
  expect(errors.usual(new Error('something else'))).toBe(false);
  expect(errors.usual(new Error('arc: the radius (-0.7) is negative'))).toBe(true);
  expect(errors.knows(new Error('arc: the radius (-12.5) is negative'))).toBe(true);
});

test('a size that is blamed for a usual error, because every frame fails, stays blamed', () => {
  const errors = new FrameErrors();
  expect(errors.usual('no copy')).toBe(false);
  errors.blame('no copy');
  expect(errors.usual('no copy')).toBe(false);
});
