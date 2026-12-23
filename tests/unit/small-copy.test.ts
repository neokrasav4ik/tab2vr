import { expect, it } from 'vitest';
import { CanvasReader } from '../../src/core/small-copy';

const run = (g: Generator<true, unknown>) => { let waits = 0; for (let s = g.next(); ; s = g.next()) { if (s.done) return { value: s.value, waits }; if (++waits > 5000) throw new Error('waits for ever'); } };

/** A window whose graphics context is ready after `after` looks. */
function windowWith({ after = 3, fails = null as Error | null, context = true }) {
  let looks = 0, at = 0, asked2d = 0;
  const gl = new Proxy({}, { get: (_, k) => {
    if (k === 'getSyncParameter') return () => (++looks > after ? 'SIGNALED' : 'no');
    if (k === 'isContextLost') return () => false;
    if (k === 'texImage2D') return () => { if (fails) throw fails; };
    if (k === 'getBufferSubData') return (_t: unknown, _o: unknown, out: Uint8ClampedArray) => out.fill(7);
    if (typeof k === 'string' && k === k.toUpperCase()) return k;
    return () => ({});
  } });
  const flat = { canvas: { width: 0, height: 0 }, clearRect() {}, drawImage() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(9) }) };
  const win = { performance: { now: () => (at += 1) }, OffscreenCanvas: class { getContext() { return context ? gl : null; } }, document: { createElement: () => ({ getContext: () => { asked2d++; return flat; } }) } };
  return { win: win as unknown as Window & typeof globalThis, get asked2d() { return asked2d; } };
}
const canvas = { width: 200, height: 100 } as HTMLCanvasElement;

it('the pixels are fetched once the graphics card has them, the game goes on meanwhile', () => {
  const w = windowWith({}), { value, waits } = run(new CanvasReader(w.win).part(canvas, 10, 5));
  expect(value).toEqual(new Uint8ClampedArray(200).fill(7));
  expect(waits).toBe(3);
  expect(w.asked2d).toBe(0);
});
it('a card that never answers does not stop it for ever', () => {
  expect(run(new CanvasReader(windowWith({ after: Infinity }).win).small(canvas, 10, 5)).value).toEqual(new Uint8ClampedArray(200).fill(7));
});
it('without a graphics context of our own it is read as usual', () => {
  expect(run(new CanvasReader(windowWith({ context: false }).win).small(canvas, 10, 5))).toEqual({ value: new Uint8ClampedArray(200).fill(9), waits: 0 });
});
it('a canvas with pictures of another site can not be read, others still can', () => {
  const fails = Object.assign(new Error('tainted'), { name: 'SecurityError' }), w = windowWith({ fails });
  expect(run(new CanvasReader(w.win).small(canvas, 10, 5)).value).toBeNull();
  expect(w.asked2d).toBe(0);
});
