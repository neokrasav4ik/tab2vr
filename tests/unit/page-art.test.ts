import { expect, it } from 'vitest';
import { gradientColor, shownPart } from '../../src/core/page-art';

it('a gradient becomes a plate of its average colour', () => {
  expect(gradientColor('linear-gradient(160deg, rgb(40, 40, 100), rgb(20, 20, 40))')).toBe('rgba(30, 30, 70, 1)');
  expect(gradientColor('linear-gradient(90deg, rgba(200, 0, 0, 0.5), rgba(0, 0, 0, 0))')).toBe('rgba(200, 0, 0, 0.25)');
  expect(gradientColor('none')).toBeNull();
  expect(gradientColor('url("a.webp")')).toBeNull();
});

it('one picture out of a sheet of many', () => { // six in a row, three rows
  const at = (position: string) => shownPart({ w: 50, h: 50 }, { w: 1200, h: 600 }, '600% 300%', position);
  expect(at('0% 0%')).toMatchObject({ w: 200, h: 200 });
  const last = at('100% 50%');
  expect([last.x, last.y, last.w, last.h].map(Math.round)).toEqual([1000, 200, 200, 200]);
});

it('a picture that covers its box is cut, not stretched', () => {
  const p = shownPart({ w: 200, h: 100 }, { w: 400, h: 400 }, 'cover', '50% 50%');
  expect(p).toMatchObject({ y: 100, w: 400, h: 200 });
  expect(shownPart({ w: 100, h: 100 }, { w: 50, h: 20 }, 'auto', '10px 0px')).toMatchObject({ x: -10, w: 100, h: 100 });
});
