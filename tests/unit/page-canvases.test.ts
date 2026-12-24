import { expect, it } from 'vitest';
import { lookOf, watchDraws } from '../../src/core/page-canvases';
import { shownOf, withoutShades } from '../../src/core/page-ui';

it('a HUD on a canvas is told from an empty one and from a picture of its own', () => {
  const pixels = (part: number) => Array.from({ length: 400 }, (_, i) => (i % 4 === 3 && i / 400 < part ? 255 : 0));
  expect(lookOf(pixels(0), true)).toBe('empty');
  expect(lookOf(pixels(0.1), true)).toBe('hud');
  expect(lookOf(pixels(1), true), 'solid all over the window').toBe('picture');
  expect(lookOf(pixels(1), false), 'a small map').toBe('hud');
});

it('a dark patch that reaches over the edge of a HUD is left out, one inside of it stays', () => {
  const drawn: number[] = [], ctx = {
    fillStyle: { addColorStop() {} } as unknown, at: 0,
    getTransform() { return { a: 30, b: 0, c: 0, d: 30, e: this.at, f: 50 }; },
    fillRect(x: number) { drawn.push(x); },
  };
  const undo = withoutShades({ width: 100, height: 100, getContext: () => ctx } as unknown as HTMLCanvasElement, true);
  ctx.fillRect.call(ctx, ...([-1, -1, 2, 2] as unknown as [number]));
  ctx.at = 50;
  ctx.fillRect.call(ctx, ...([-1, -1, 2, 2] as unknown as [number]));
  expect(drawn).toEqual([-1]);
  undo();
});

it('how much of a canvas shows: what it lies in may be see-through as well', () => {
  const el = (opacity: string, parentElement: unknown = null) => ({ opacity, parentElement, ownerDocument: { defaultView: { getComputedStyle: (e: { opacity: string }) => e } } }) as unknown as Element;
  expect(shownOf(el('1', el('1')))).toBe(1);
  expect(shownOf(el('0.5', el('0.5')))).toBe(0.25);
  expect(shownOf(el('0.035', el('1'))), 'film grain').toBeLessThan(0.1);
});

it('what a page draws without three.js is noticed, and its context is as before afterwards', () => {
  const calls: unknown[] = [], gl = Object.create({ drawArrays(...a: unknown[]) { calls.push(a); } }) as { drawArrays(...a: unknown[]): void };
  let drawn = 0;
  const stop = watchDraws(gl, () => { drawn++; });
  gl.drawArrays(5, 0, 4);
  expect(calls).toEqual([[5, 0, 4]]);
  expect(drawn).toBe(1);
  stop();
  gl.drawArrays(5, 0, 4);
  expect(drawn).toBe(1);
  expect(Object.keys(gl)).toEqual([]);
});
