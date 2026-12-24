import { expect, it } from 'vitest';
import { withMouse } from '../../src/core/touch-screen';

it('a question about fingers is answered as on a computer with a mouse', () => {
  const yes = '(min-width: 0px)', no = '(max-width: 0px)';
  expect(withMouse('(pointer: coarse)')).toBe(no);
  expect(withMouse('(any-pointer:coarse) and (max-width: 768px)')).toBe(`${no} and (max-width: 768px)`);
  expect(withMouse('(hover: hover) and (pointer: fine)')).toBe(`${yes} and ${yes}`);
  expect(withMouse('(hover: none)')).toBe(no);
  expect(withMouse('(any-hover)')).toBe(yes);
  expect(withMouse('(max-width: 768px)')).toBeNull();
});
