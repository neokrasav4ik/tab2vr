import { expect, it } from 'vitest';
import { noteUsed, usedOf } from '../../src/core/hud-extent';

function made(width: number, height: number, scale = 1) {
  const cleared: number[][] = [], win = { innerWidth: 1280, innerHeight: 720 };
  class Context { font = '9px a'; setTransform() { cleared.push([]); } fillText() {} fillRect(..._: number[]) {} getTransform() { return { a: scale, b: 0, c: 0, d: scale, e: 0, f: 0 }; } clearRect(...r: number[]) { cleared.push(r); } }
  const ctx = new Context(), canvas = { width, height, getContext: () => ctx } as unknown as HTMLCanvasElement;
  return { ctx, canvas, win, cleared, undo: noteUsed(canvas, win) };
}

it('a page clears only what it uses of its canvas: that has the shape of the window', () => {
  const { ctx, canvas, cleared, undo } = made(1792, 1920, 1.4);
  expect(usedOf(canvas)).toEqual({ width: 1792, height: 1920 });
  ctx.clearRect(0, 0, 1280, 720);
  expect(usedOf(canvas)).toEqual({ width: 1792, height: 1008 });
  ctx.clearRect(0, 0, 1280, 1920 / 1.4);
  expect(usedOf(canvas), 'all of it again').toEqual({ width: 1792, height: 1920 });
  ctx.clearRect(0, 0, 1280, 720);
  undo();
  expect(usedOf(canvas)).toEqual({ width: 1792, height: 1920 });
  expect(cleared.length).toBe(3);
  expect(Object.hasOwn(ctx, 'clearRect')).toBe(false);
});
it('a part that is only drawn anew says nothing', () => {
  const { ctx, canvas } = made(1280, 1370);
  for (const [w, h] of [[640, 1370], [1280, 600], [200, 112]] as const) ctx.clearRect(0, 0, w, h);
  ctx.clearRect(100, 100, 1280, 720);
  expect(usedOf(canvas)).toEqual({ width: 1280, height: 1370 });
});
it('what a page draws beyond a canvas that is smaller than its window gets room, if it does draw there', () => {
  const { ctx, canvas } = made(1000, 1070);
  const draw = (x: number) => { ctx.clearRect(0, 0, 1280, 720); ctx.fillRect(x, 20, 60, 30); };
  for (let i = 0; i < 3; i++) draw(900);
  expect([canvas.width, canvas.height], 'it goes by the canvas').toEqual([1000, 1070]);
  draw(1200);
  draw(1200);
  expect([canvas.width, canvas.height]).toEqual([1280, 1070]);
  expect(usedOf(canvas)).toEqual({ width: 1280, height: 720 });
});
