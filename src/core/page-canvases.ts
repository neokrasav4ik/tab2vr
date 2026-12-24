// Pages without a profile: many draw their HUD (map, speed, ammunition) on a 2D canvas of their own. The headset shows only the picture of
// three.js, so these go to the screen in VR together with the texts. Which ones is seen from what is on them.
import { alphaOf, shownOf } from './page-ui';
import { forget, isKept, keep, type CanvasReader } from './small-copy';

/** 2D canvases that the page has asked for since it began. To ask a canvas itself would give it a context that the page may not want. */
const flat = new WeakSet<HTMLCanvasElement>();
/** Those with WebGL: the page may draw on them without three.js, such as the pictures of a story before the game. */
const bare3d = new WeakMap<HTMLCanvasElement, Drawing>();
export function noteCanvas(canvas: HTMLCanvasElement, type: string, context: unknown): void {
  if (!context) return;
  if (type === '2d') flat.add(canvas);
  else if (type === 'webgl' || type === 'webgl2') bare3d.set(canvas, context as Drawing);
}

const DRAWS = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const;
type Drawing = Partial<Record<(typeof DRAWS)[number], (...args: unknown[]) => void>>;

/** `drawn` is called with each draw on this context. Returns how to stop. */
export function watchDraws(gl: Drawing, drawn: () => void): () => void {
  const undo = DRAWS.map((name) => {
    const before = gl[name], own = Object.hasOwn(gl, name);
    if (!before) return () => {};
    const mine = gl[name] = function (this: unknown, ...args) { before.apply(this, args); drawn(); };
    return () => {
      if (gl[name] !== mine) return; // somebody has put another one over it
      if (own) gl[name] = before; else delete gl[name];
    };
  });
  return () => { for (const u of undo) u(); };
}

const W = 160, H = 90; // pixels to look at
const AGAIN = 3000; // ms until one that had nothing to show is looked at again
const SMALL = 24; // px
const FAINT = 0.1; // film grain and the like: in VR it would only veil the menu

export type Look = 'hud' | 'empty' | 'picture';

/** RGBA bytes. `large`: it lies over most of the window. Where that is solid, it is a picture of its own and no HUD: a page's background, a film, the game itself. */
export function lookOf(pixels: ArrayLike<number>, large: boolean): Look {
  let some = 0, solid = 0;
  for (let i = 3; i < pixels.length; i += 4) { if (pixels[i]! > 40) some++; if (pixels[i]! > 200) solid++; }
  return !some ? 'empty' : large && solid > pixels.length / 8 ? 'picture' : 'hud';
}

export class PageCanvases {
  /** A map or a menu that the page has laid over its game: a canvas of its own that takes the mouse, and hides what is under it. */
  sheet: HTMLCanvasElement | null = null;
  /** The game has been seen without anything on it, and these were there at that time: a HUD, a background. */
  private bare = false;
  private beside = new WeakSet<HTMLCanvasElement>();
  private readonly seen = new WeakMap<HTMLCanvasElement, { look: Look; until: number }>();

  /** Drawn by another renderer of the page than the game's (cards of a menu, a map, a car to choose): those that are wanted, and those that have something new. */
  private readonly wanted = new Set<HTMLCanvasElement>();
  private readonly fresh = new Set<HTMLCanvasElement>();
  private readonly copied = new Set<HTMLCanvasElement>();
  private readonly watched = new Map<HTMLCanvasElement, () => void>();

  constructor(private readonly win: Window & typeof globalThis, private readonly reader: CanvasReader, private readonly other: (c: HTMLCanvasElement) => boolean = () => false) {}

  /** Another renderer of the page has drawn on its canvas. */
  drew(c: HTMLCanvasElement): void { if (this.wanted.has(c)) this.fresh.add(c); }

  /** The page's frame is over, and what it has drawn is still there. */
  frameEnds(): void {
    for (const c of this.fresh) { keep(c); this.copied.add(c); this.wanted.delete(c); }
    this.fresh.clear();
  }

  release(): void {
    for (const stop of this.watched.values()) stop();
    this.watched.clear();
    for (const c of this.copied) forget(c);
    for (const all of [this.wanted, this.fresh, this.copied]) all.clear();
  }

  /** Without three.js: nobody tells us when the page draws on it. */
  private isPlain(c: HTMLCanvasElement, game: (c: HTMLCanvasElement) => boolean): boolean { return bare3d.has(c) && !game(c) && !this.other(c); }

  /** False: what is on it can't be read before the page has drawn on it again. */
  private want(c: HTMLCanvasElement): boolean {
    if (!this.watched.has(c)) this.watched.set(c, watchDraws(bare3d.get(c)!, () => this.drew(c)));
    this.wanted.add(c);
    return isKept(c);
  }

  /** Those with a HUD, as the page has them now. `skip`: what the game itself is drawn on. */
  *finding(skip: (c: HTMLCanvasElement) => boolean): Generator<true | void, HTMLCanvasElement[]> {
    const { win } = this, out: HTMLCanvasElement[] = [];
    this.sheet = yield* this.findSheet(skip);
    if (this.sheet) return [this.sheet];
    for (const c of win.document.querySelectorAll('canvas')) {
      const other = this.other(c);
      if (!(flat.has(c) || other) || skip(c) || !c.width || !c.height || !c.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const { width, height } = c.getBoundingClientRect();
      if (width < SMALL || height < SMALL || shownOf(c) < FAINT) continue;
      const known = this.seen.get(c), now = win.performance.now(), told = known && now < known.until;
      if (told && known.look !== 'hud') continue;
      if (other) { this.wanted.add(c); if (!isKept(c)) continue; }
      if (told) { out.push(c); continue; }
      yield;
      const look = yield* this.look(c, this.isLarge(width, height));
      this.seen.set(c, { look, until: look === 'hud' ? Infinity : now + AGAIN });
      if (look === 'hud') out.push(c);
      else if (other) forget(c); // it is looked at again as it is then
    }
    return out;
  }

  private *findSheet(game: (c: HTMLCanvasElement) => boolean): Generator<true | void, HTMLCanvasElement | null> {
    const { win } = this, { document: doc, innerWidth: w, innerHeight: h } = win;
    if (doc.pointerLockElement) return null;
    const there = doc.elementsFromPoint(w / 2, h / 2).filter((e): e is HTMLCanvasElement => e.localName === 'canvas');
    // Some show the finished picture on another canvas, and the one of three.js is hidden meanwhile.
    const known = there.find((c) => flat.has(c) || game(c) || this.isPlain(c, game)), top = known ?? there.find((c) => this.isLarge(c.clientWidth, c.clientHeight));
    if (!top) return null;
    if (top !== known || game(top)) {
      this.bare = true;
      for (const c of doc.querySelectorAll('canvas')) if (c.checkVisibility({ visibilityProperty: true, opacityProperty: true })) this.beside.add(c);
      return null;
    }
    const { width, height } = top.getBoundingClientRect();
    if (!this.bare || this.beside.has(top) || !top.width || !top.height || width < w * 0.8 || height < h * 0.8 || !top.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return null;
    if (this.isPlain(top, game) && !this.want(top)) return null;
    if (top === this.sheet || alphaOf(win.getComputedStyle(top).backgroundColor) > 0.5) return top;
    yield;
    return (yield* this.look(top, true)) === 'picture' ? top : null;
  }

  isLarge(width: number, height: number): boolean { return width * height > (this.win.innerWidth * this.win.innerHeight) / 2; }

  private *look(c: HTMLCanvasElement, large: boolean): Generator<true, Look> {
    const data = yield* this.reader.small(c, W, H);
    return data ? lookOf(data, large) : 'picture';
  }
}
