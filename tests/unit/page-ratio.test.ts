import { expect, test } from 'vitest';
import { PageRatio, unscaled } from '../../src/core/page-ratio';
import { noteCanvas } from '../../src/core/page-canvases';
import { withoutLimits } from '../../src/core/detail';

test('only a scale of the pixels of a px is taken back, with the place that belongs to it', () => {
  expect(unscaled([0.25, 0, 0, 0.25, 10, 5], 0.25)).toEqual([1, 0, 0, 1, 40, 20]);
  expect(unscaled([0, 0.25, -0.25, 0, 0, 0], 0.25)!.slice(0, 4)).toEqual([0, 1, -1, 0]);
  expect(unscaled([1, 0, 0, 1, 0, 0], 0.25)).toBeNull();
  expect(unscaled([0.5, 0, 0, 0.5, 0, 0], 0.25)).toBeNull();
});

/** A page with one canvas of its own. */
function page() {
  class Canvas {
    size = [300, 150]; at: number[] = [];
    get width() { return this.size[0]!; } set width(n: number) { this.size[0] = n; }
    get height() { return this.size[1]!; } set height(n: number) { this.size[1] = n; }
    ctx = Object.assign(Object.create({ setTransform: (...m: number[]) => { this.at = m; }, scale: (...m: number[]) => { this.at = m; } }) as object, {}) as CanvasRenderingContext2D;
    getContext() { return this.ctx; }
  }
  const hud = new Canvas(), win = { innerWidth: 1280, innerHeight: 720, HTMLCanvasElement: Canvas, document: { querySelectorAll: () => [hud] } };
  noteCanvas(hud as never, '2d', hud.ctx);
  return { hud, ratio: new PageRatio(win as never, {} as never) };
}
const TOLD = [180, 180] as const;
const found = (told: readonly [number, number] = TOLD) => {
  const all = page();
  Object.assign(all.hud, { width: told[0], height: told[1] });
  let again = false;
  for (let i = 0; i < 40 && !again; i++) again = all.ratio.see(told, told, i * 14) === 'tell';
  return { ...all, again };
};

test('a page whose canvas follows what it is told gets a window of the usual size', () => {
  const { ratio, again, hud } = found();
  expect(again).toBe(true);
  expect(ratio.of(TOLD)).toBe(0.25);
  expect(ratio.of([2000, 2100])).toBe(1);
  ratio.during(TOLD, 0.25, () => { hud.width = 180; hud.height = 180; });
  expect(hud.size).toEqual([720, 720]);
  hud.ctx.setTransform(0.25, 0, 0, 0.25, 0, 0);
  expect(hud.at).toEqual([1, 0, 0, 1, 0, 0]);
  hud.ctx.scale(0.25, 0.25);
  expect(hud.at).toEqual([1, 1]);
  ratio.during([800, 800], 1, () => { hud.width = 800; hud.height = 800; });
  expect(hud.size).toEqual([800, 800]);
  hud.ctx.setTransform(0.25, 0, 0, 0.25, 0, 0);
  expect(hud.at[0]).toBe(0.25);
});

test('a page without such a canvas is told as before', () => {
  const { ratio } = page();
  for (let i = 0; i < 100; i++) expect(ratio.see(TOLD, TOLD, i * 14)).toBeNull();
  expect(ratio.of(TOLD)).toBe(1);
});

test('given up when the world is as large as the window it is told, but not while it still has the size before', () => {
  const see = (taken: boolean) => {
    const { ratio, hud } = found();
    ratio.during(TOLD, 0.25, () => { if (taken) hud.width = 180; });
    let again = false;
    for (let i = 0; i < 200; i++) again ||= ratio.see([720, 720], TOLD, 1000 + i * 14) === 'tell';
    return [again, ratio.of(TOLD)];
  };
  expect(see(true)).toEqual([true, 1]);
  expect(see(false)).toEqual([false, 0.25]);
});

test('the pixels of a px that the page is told are no limit', () => {
  let n = 0;
  withoutLimits(Math, [1000, 1000], () => { n = Math.min(0.64, 2); }, 1, undefined, undefined, 0.64);
  expect(n).toBe(0.64);
});
