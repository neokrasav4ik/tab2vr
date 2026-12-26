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

test('a page that would stand still gets another go for a while, and a new one once it has been fine', () => {
  const errors = new FrameErrors();
  expect([errors.again(5), errors.again(5), errors.again(6)]).toEqual(['first', 'more', 'more']);
  for (let n = 7; n < 65; n++) errors.again(n);
  expect(errors.again(65)).toBeNull();
  expect(errors.again(90)).toBe('first');
  expect(errors.again(1), 'the next session').toBe('first');
});
