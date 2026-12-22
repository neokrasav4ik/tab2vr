import { expect, it } from 'vitest';
import { PictureGate } from '../../src/core/picture-gate';

it('PictureGate: the page draws its HUD only for the frames that are shown', () => {
  const drawn: string[] = [], later: (() => void)[] = [];
  class Context { fillRect(what: string) { drawn.push(what); } }
  const ctx = new Context() as unknown as Record<string, (what: string) => void>;
  const canvas = { getContext: () => ctx } as unknown as HTMLCanvasElement;
  const gate = new PictureGate();
  expect(gate.ready, 'nothing to wait for').toBe(true);
  const frame = (name: string) => { gate.begin(); ctx.fillRect!(name); gate.end((f) => later.push(f)); };
  gate.hold(canvas);
  frame('a');
  expect(drawn).toEqual([]);
  gate.ask();
  expect(gate.ready).toBe(false);
  frame('b');
  ctx.fillRect!('put off');
  expect(gate.ready).toBe(false);
  later.forEach((f) => f());
  expect(gate.ready).toBe(true);
  frame('c');
  expect(drawn).toEqual(['b', 'put off']);
  gate.release();
  ctx.fillRect!('d');
  expect(drawn.at(-1)).toBe('d');
  expect(Object.hasOwn(ctx, 'fillRect')).toBe(false);
});
