// A page is told how many pixels it is to draw for an eye, one to a px. When the graphics card can't keep up these get fewer, and the page believes that
// its window shrinks. Many lay out a HUD on a 2D canvas of their own for that window: in one of 200 px the words are as large as ever, lie over each
// other and end at the edge. So such a page is told a window of the usual size with fewer pixels to a px, as on a monitor that is zoomed out. Its HUD
// costs next to nothing and is not to get coarse with the world: that canvas keeps one pixel to a px.
import { isFlatCanvas } from './page-canvases';

type Size = readonly [number, number];

const EVERY = 30; // frames from one look at the page's canvases to the next
const TOO_LARGE = 1.2, ALIKE = 0.1, FRAMES = 12, LASTS = 400; // pixels of the world against those told, how near to all of the window; frames and ms in a row
const SAME = 1e-3;

const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1;

/** What the page sets its scale to, for a canvas with `ratio` pixels to a px: this one has one. Null: that is something else. */
export function unscaled(m: readonly number[], ratio: number): number[] | null {
  const [a = 0, b = 0, c = 0, d = 0] = m;
  return Math.abs(Math.hypot(a, b) / ratio - 1) < SAME && Math.abs(Math.hypot(c, d) / ratio - 1) < SAME ? m.map((n) => n / ratio) : null;
}

/** The same one for the whole session. */
export class PageRatio {
  /** The page has a HUD that follows the size it is told. */
  private found = false;
  /** The world doesn't go by the pixels of a px: it would only get larger. */
  private vain = false;
  private looks = 0;
  private frames = 0;
  private since = 0;
  /** Of the last time it was told, and whether a HUD has taken that size. */
  private at = 1;
  private taken = false;
  /** The HUD's canvases, and what the page believes each to have for a px. */
  private readonly huds = new Map<HTMLCanvasElement, { ratio: number; undo: () => void }>();

  constructor(private readonly win: Window & typeof globalThis, private readonly own: HTMLCanvasElement) {}

  /** Pixels to a px, for a page that is to draw so many. */
  of([width, height]: Size): number {
    const { innerWidth, innerHeight } = this.win;
    return this.found && !this.vain ? Math.min(1, Math.max(width / innerWidth, height / innerHeight)) || 1 : 1; // it has room in the real window: words are as large as there
  }

  /** After each frame. `world`: pixels of the world that the page has drawn. 'tell': the page has to be told its size again. 'wait': its answer may be the wrong one, and says nothing yet. */
  see(world: Size, told: Size, now: number): 'tell' | 'wait' | null {
    if (this.vain) return null;
    if (!this.found) {
      if (++this.looks % EVERY) return null;
      this.found = this.canvases().some((c) => near(c.width, told[0]) && near(c.height, told[1]));
      return this.of(told) < 1 ? 'tell' : null;
    }
    // Its HUD has the new size, and its world is as large as the window it is told. Larger than told alone says little: many wait before they take a size.
    const ratio = this.of(told), share = (world[0] * world[1]) / (told[0] * told[1]);
    if (!this.taken || share < TOO_LARGE || Math.abs(share * ratio * ratio - 1) > ALIKE) { this.frames = 0; return null; }
    if (!this.frames++) this.since = now;
    if (this.frames < FRAMES || now - this.since < LASTS) return 'wait';
    this.giveUp();
    return 'tell';
  }

  giveUp(): void { this.vain = true; }

  /** It was no help. */
  get isVain(): boolean { return this.vain; }

  /** `run`: the page takes the size `told`, with so many pixels to a px. */
  during(told: Size, ratio: number, run: () => void): void {
    if (ratio === 1) { this.at = 1; run(); this.forget(); return; }
    if (ratio !== this.at) { this.at = ratio; this.taken = false; }
    const undo = this.canvases().map((c) => this.keepFine(c, told, ratio));
    try { run(); } finally { for (const back of undo) back(); }
  }

  dispose(): void { this.forget(); }

  private forget(): void {
    for (const { undo } of this.huds.values()) undo();
    this.huds.clear();
  }

  private canvases(): HTMLCanvasElement[] { return [...this.win.document.querySelectorAll('canvas')].filter((c) => c !== this.own && isFlatCanvas(c)); }

  /** When the page gives this canvas the size it is told, it gets one pixel to a px instead. */
  private keepFine(canvas: HTMLCanvasElement, told: Size, ratio: number): () => void {
    const undo: Array<() => void> = [];
    (['width', 'height'] as const).forEach((k, i) => {
      const real = Object.getOwnPropertyDescriptor(this.win.HTMLCanvasElement.prototype, k), before = Object.getOwnPropertyDescriptor(canvas, k);
      if (!real?.set || (before && !before.configurable)) return;
      const set = (n: number) => {
        const hud = near(n, told[i]!), px = told[i]! / ratio;
        real.set!.call(canvas, hud ? Math.round(px) : n);
        if (hud || near(n, px)) this.taken = true;
        if (hud) this.scale(canvas, ratio);
      };
      Object.defineProperty(canvas, k, { configurable: true, get: () => real.get!.call(canvas) as number, set });
      undo.push(() => { if (before) Object.defineProperty(canvas, k, before); else delete (canvas as Partial<HTMLCanvasElement>)[k]; });
    });
    return () => { for (const back of undo) back(); };
  }

  /** The page draws on it at `ratio` pixels to a px, by setting its scale to that. */
  private scale(canvas: HTMLCanvasElement, ratio: number): void {
    const known = this.huds.get(canvas), ctx = known ? null : canvas.getContext('2d');
    if (known) { known.ratio = ratio; return; }
    if (!ctx) return;
    const { setTransform, scale } = ctx, own = ['setTransform', 'scale'].filter((k) => Object.hasOwn(ctx, k)), hud = { ratio, undo: () => {} };
    const mine = {
      setTransform(...m: unknown[]) {
        const fine = m.length === 6 ? unscaled(m as number[], hud.ratio) : null;
        (setTransform as (...args: unknown[]) => void).apply(ctx, fine ?? m);
      },
      scale(x: number, y: number) {
        const fine = unscaled([x, 0, 0, y], hud.ratio);
        scale.call(ctx, fine ? fine[0]! : x, fine ? fine[3]! : y);
      },
    };
    Object.assign(ctx, mine);
    hud.undo = () => {
      for (const k of ['setTransform', 'scale'] as const) {
        if (ctx[k] !== mine[k]) continue;
        if (own.includes(k)) Object.assign(ctx, { [k]: k === 'scale' ? scale : setTransform }); else delete (ctx as Partial<CanvasRenderingContext2D>)[k];
      }
    };
    this.huds.set(canvas, hud);
  }
}
