import { expect, it } from 'vitest';
import { backTogether, type Box, type TextItem } from '../../src/core/page-ui';

const word = (x: number, y: number, w: number) => ({ text: 'a', x, y, w, h: 10, own: false, color: '#fff' }) as TextItem;

it('the lines of a paragraph have one backing', () => {
  const boxes: Box[] = [], items = [word(10, 0, 50), word(70, 0, 40), word(10, 14, 30)];
  backTogether(items, boxes);
  expect(boxes).toMatchObject([{ kind: 'text', x: 10, y: 0, w: 100, h: 24 }]);
  expect(items.every((i) => i.backed)).toBe(true);
});
it('a single word keeps its own', () => {
  const boxes: Box[] = [], one = word(0, 0, 5);
  backTogether([one], boxes);
  expect([boxes.length, one.backed]).toEqual([0, undefined]);
});
