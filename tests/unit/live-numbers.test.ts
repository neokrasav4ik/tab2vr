import { describe, expect, it } from 'vitest';
import { liveNumber, refresh } from '../../src/core/live-numbers';
import type { TextItem } from '../../src/core/page-ui';

/** An element with texts in it, each as wide as it has letters. */
function element(...texts: string[]) {
  let measured = 0;
  const el = { isConnected: true, childNodes: [] as unknown[], ownerDocument: { createRange: () => {
    let on = { data: '' };
    return { selectNodeContents: (n: { data: string }) => { on = n; }, getClientRects: () => { measured++; return el.lines === 0 ? [] : Array(el.lines).fill({ left: 100, top: 50, width: on.data.length * 10, height: 20 }); } };
  } }, lines: 1, put(i: number, data: string) { el.childNodes[i] = { nodeType: 3, data, parentElement: el, previousSibling: el.childNodes[i - 1] ?? null }; }, get measured() { return measured; } };
  texts.forEach((t, i) => el.put(i, t));
  return el;
}
const known = (el: ReturnType<typeof element>, i = 0, upper = false, more: Partial<TextItem> = {}) => {
  const node = el.childNodes[i] as Text, item = { text: node.data, x: 100, y: 50, w: node.data.length * 10, h: 20 } as TextItem, live = liveNumber(node, item, node.data, upper)!;
  return { item: Object.assign(item, more), live: [live] };
};

describe('numbers of an instrument', () => {
  it('a new number is there at once, also when the page puts a new text into its element', () => {
    const el = element('speed ', '9 km/h'), { item, live } = known(el, 1, true);
    el.put(1, '95 km/h');
    expect(refresh(live)).toEqual([{ x: 100, y: 50, w: 60, h: 20 }, { x: 100, y: 50, w: 70, h: 20 }]);
    expect(item).toMatchObject({ text: '95 KM/H', w: 70 });
    expect(refresh(live), 'and only once').toEqual([]);
  });

  it('nothing is measured while nothing changes', () => {
    const el = element('81'), { live } = known(el);
    refresh(live); refresh(live);
    expect(el.measured).toBe(0);
  });

  it('what has been moved after the reading stays moved', () => {
    const el = element('81'), { item, live } = known(el, 0, false, { x: 130 });
    el.put(0, '120');
    refresh(live);
    expect(item).toMatchObject({ x: 130, w: 30 });
  });

  it.each([['other words, they may name a key', 'Press 2'], ['no number any more', 'km/h'], ['nothing', '']])('waits for the whole page: %s', (_, after) => {
    const el = element('81 km/h'), { item, live } = known(el);
    el.put(0, after);
    expect(refresh(live)).toEqual([]);
    expect(item.text).toBe('81 km/h');
  });

  it('waits for the whole page when the text is gone, hidden or wrapped', () => {
    for (const change of [(e: ReturnType<typeof element>) => { e.isConnected = false; }, (e: ReturnType<typeof element>) => { e.lines = 0; }, (e: ReturnType<typeof element>) => { e.lines = 2; }, (e: ReturnType<typeof element>) => { e.childNodes.length = 0; }]) {
      const el = element('81'), { item, live } = known(el);
      el.put(0, '82'); change(el);
      expect(refresh(live)).toEqual([]);
      expect(item.text).toBe('81');
    }
  });
});
