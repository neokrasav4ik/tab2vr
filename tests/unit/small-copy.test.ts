import { expect, it } from 'vitest';
import { CanvasReader } from '../../src/core/small-copy';

const run = (g: Generator<true, unknown>) => { let waits = 0; for (let s = g.next(); ; s = g.next()) { if (s.done) return { value: s.value, waits }; if (++waits > 20000) throw new Error('waits for ever'); } };

/** A window whose graphics context is ready after `after` looks. */
function windowWith({ after = 3, fails = null as Error | null, context = true }) {
  let looks = 0, at = 0, asked2d = 0;
  const parts: number[][] = [], fetched: unknown[] = [], asked: number[][] = [];
  let bound: unknown;
  const gl = new Proxy({}, { get: (_, k) => {
    if (k === 'getSyncParameter') return () => (++looks > after ? 'SIGNALED' : 'no');
    if (k === 'isContextLost') return () => false;
    if (k === 'getExtension') return () => ({ loseContext() {} });
    if (k === 'texImage2D') return () => { if (fails) throw fails; };
    if (k === 'bindBuffer') return (_t: unknown, b: unknown) => { bound = b; };
    if (k === 'readPixels') return (_x: number, y: number, _w: number, h: number) => { asked.push([y, h]); };
    if (k === 'getBufferSubData') return (_t: unknown, from: number, out: Uint8ClampedArray, at = 0, n = out.length) => { parts.push([from, at, n]); fetched.push(bound); out.fill(7, at, at + n); };
    if (typeof k === 'string' && k === k.toUpperCase()) return k;
    return () => ({});
  } });
  const flat = { canvas: { width: 0, height: 0 }, clearRect() {}, drawImage() {}, getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(9) }) };
  const win = { performance: { now: () => (at += 1) }, OffscreenCanvas: class { getContext() { return context ? gl : null; } }, document: { createElement: () => ({ getContext: () => { asked2d++; return flat; } }) } };
  return { win: win as unknown as Window & typeof globalThis, parts, fetched, asked, get asked2d() { return asked2d; } };
}
const canvas = { width: 200, height: 100 } as HTMLCanvasElement;

it('the pixels are fetched once the graphics card has them, the game goes on meanwhile', () => {
  const w = windowWith({}), { value, waits } = run(new CanvasReader(w.win).part(canvas, 10, 5));
  expect(value).toEqual(new Uint8ClampedArray(200).fill(7));
  expect(waits).toBe(3);
  expect(w.asked2d).toBe(0);
});
it('a card that is busy for seconds does not stop the game', () => {
  const { value, waits } = run(new CanvasReader(windowWith({ after: 4000 }).win).part(canvas, 10, 5));
  expect(value).toEqual(new Uint8ClampedArray(200).fill(7));
  expect(waits).toBe(4000);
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
it('a large one is fetched part by part, with the game in between', () => {
  const w = windowWith({ after: 0 }), { value, waits } = run(new CanvasReader(w.win).part(canvas, 1000, 300)), whole = 1000 * 300 * 4;
  expect((value as Uint8ClampedArray).every((n) => n === 7)).toBe(true);
  expect((value as Uint8ClampedArray).length).toBe(whole);
  expect(waits).toBe(w.parts.length - 1);
  expect(w.parts.length).toBeGreaterThan(2);
  expect(w.parts.reduce((n, [from, at, size]) => { expect([from, at]).toEqual([0, n]); return n + size!; }, 0)).toBe(whole);
  // fetched a second time from the same one the browser asks the card again, and the page stops until it is done with the game's frame
  expect(new Set(w.fetched).size).toBe(w.parts.length);
  expect(w.asked.reduce((y, [from, rows]) => { expect(from).toBe(y); return y + rows!; }, 0)).toBe(300);
  expect(w.parts.map(([, , size]) => size)).toEqual(w.asked.map(([, rows]) => rows! * 1000 * 4));
});

/** The same with threads: `answers` is what one does with a picture. */
function withThread(o: Parameters<typeof windowWith>[0], answers: (w: { onmessage?: (e: unknown) => void; onerror?: (e: unknown) => void }, id: number, size: number) => void) {
  const w = windowWith(o), texts: string[] = [], ended: unknown[] = [];
  const Canvas = (w.win as unknown as { OffscreenCanvas: new () => { getContext(): unknown } }).OffscreenCanvas;
  Object.assign(w.win, {
    URL: { createObjectURL: () => 'blob:1', revokeObjectURL() {} },
    Blob: class { constructor(t: string[]) { texts.push(...t); } },
    OffscreenCanvas: class extends Canvas { width = 1; height = 1; transferToImageBitmap() { return { width: this.width, height: this.height }; } },
    Worker: class { postMessage({ id, picture }: { id: number; picture: { width: number; height: number } }) { answers(this as never, id, picture.width * picture.height * 4); } terminate() { ended.push(this); } },
  });
  return Object.assign(w, { texts, ended });
}
it('a thread of our own fetches the pixels: asked for here, the browser waits for the graphics card', () => {
  let answer = () => {};
  const w = withThread({}, (t, id, size) => { answer = () => t.onmessage!({ data: { id, pixels: new Uint8ClampedArray(size).fill(5) } }); });
  const g = new CanvasReader(w.win).part(canvas, 1000, 300);
  for (let i = 0; i < 20; i++) expect(g.next()).toEqual({ done: false, value: true });
  answer();
  expect(g.next()).toEqual({ done: true, value: new Uint8ClampedArray(1000 * 300 * 4).fill(5) });
  expect(w.parts).toEqual([]);
});
it('a page that forbids threads: the pixels are fetched here, and no thread is tried again', () => {
  let tried = 0;
  const w = withThread({}, (t) => { tried++; t.onerror!({ preventDefault() {} }); }), reader = new CanvasReader(w.win);
  for (let i = 0; i < 2; i++) expect(run(reader.part(canvas, 10, 5)).value).toEqual(new Uint8ClampedArray(200).fill(7));
  expect([tried, w.ended.length]).toEqual([1, 1]);
});
it('a canvas with pictures of another site: the thread goes on for the others', () => {
  const w = withThread({ fails: Object.assign(new Error('tainted'), { name: 'SecurityError' }) }, () => {}), reader = new CanvasReader(w.win);
  expect(run(reader.small(canvas, 10, 5)).value).toBeNull();
  expect(w.ended).toEqual([]);
});
it('the text of the thread needs nothing from outside of it, and it fetches only what the graphics card has ready', async () => {
  const w = withThread({}, () => {});
  new CanvasReader(w.win).part(canvas, 10, 5).next();
  const inside = windowWith({ after: 3 }), sent: Array<{ id: number; pixels: Uint8ClampedArray }> = [];
  const scope = { onmessage: null as ((e: unknown) => void) | null, postMessage: (m: { id: number; pixels: Uint8ClampedArray }) => { sent.push(m); } };
  const G = new Proxy(inside.win.OffscreenCanvas, {});
  new Function('globalThis', 'OffscreenCanvas', w.texts[0]!)(scope, G);
  for (const id of [1, 2]) scope.onmessage!({ data: { id, w: 10, h: 5, picture: { width: 20, height: 9, close() {} } } });
  await expect.poll(() => sent.map((m) => m.id)).toEqual([1, 2]);
  expect(sent[0]!.pixels.length).toBe(200);
  expect(inside.parts.length).toBe(2);
});
