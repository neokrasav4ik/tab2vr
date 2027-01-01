// Pages without a profile: many draw their HUD (map, speed, ammunition) on a 2D canvas of their own. The headset shows only the picture of
// three.js, so these go to the screen in VR together with the texts. Which ones is seen from what is on them.
import { alphaOf, shownOf } from './page-ui';
import type { Through } from './tied-canvas';
import { forget, isKept, keep, type CanvasReader } from './small-copy';

/** 2D canvases that the page has asked for since it began. To ask a canvas itself would give it a context that the page may not want. */
const flat = new WeakSet<HTMLCanvasElement>();
/** Those with WebGL: the page may draw on them without three.js, such as the pictures of a story before the game. */
const bare3d = new WeakMap<HTMLCanvasElement, Drawing>();
/** Those with WebGPU: a page may draw its instruments on one without three.js. */
const onCard = new WeakMap<HTMLCanvasElement, GPUCanvasContext>();
export function noteCanvas(canvas: HTMLCanvasElement, type: string, context: unknown): void {
  if (!context) return;
  if (type === '2d') flat.add(canvas);
  else if (type === 'webgl' || type === 'webgl2') bare3d.set(canvas, context as Drawing);
  else if (type === 'webgpu') onCard.set(canvas, context as GPUCanvasContext);
}

/** The page draws on it with 2D commands. */
export const isFlatCanvas = (c: HTMLCanvasElement): boolean => flat.has(c);

const clean = new WeakMap<Moving, { of: string; is: boolean }>();
/** What moves in a page. */
export type Moving = HTMLCanvasElement | HTMLVideoElement;

/**
 * Its picture can be taken into another one: there is nothing in it from another site. Asked once, and by a frame of a film, which is refused for the
 * same reason: to read a px of it, the page would wait until the graphics card has done all it has to.
 */
export function isReadable(el: Moving, win: Window & typeof globalThis): boolean {
  const film = 'videoWidth' in el, of = film ? el.currentSrc : '';
  if (film ? el.readyState < 2 || !el.videoWidth : !flat.has(el) || !el.width || !el.height) return false;
  let known = clean.get(el);
  if (!known || known.of !== of) {
    let is = true;
    try { new win.VideoFrame(el, { timestamp: 0 }).close(); } catch { is = false; }
    clean.set(el, (known = { of, is }));
  }
  return known.is;
}

interface Still { ctx: CanvasRenderingContext2D; busy: boolean; ready: boolean; refused: boolean }
const stills = new WeakMap<HTMLVideoElement, Still>();

/**
 * The latest picture of a film, and the next one is asked for. To draw the film itself on a canvas of the CPU, the page would wait for the graphics
 * card, 44 ms and more on a slow one: here it goes on meanwhile. Null: none has come yet. The film itself: this browser can't do that.
 */
export function stillOf(film: HTMLVideoElement, win: Window & typeof globalThis): Moving | null {
  let s = stills.get(film);
  if (!s) stills.set(film, (s = { ctx: win.document.createElement('canvas').getContext('2d', { willReadFrequently: true })!, busy: false, ready: false, refused: false }));
  const still = s, { ctx } = still;
  if (!still.busy && !still.refused) {
    still.busy = true;
    void copied(film, win).then((data) => {
      if (ctx.canvas.width !== data.width || ctx.canvas.height !== data.height) Object.assign(ctx.canvas, { width: data.width, height: data.height });
      ctx.putImageData(data, 0, 0);
      still.ready = true;
    }).catch(() => { still.refused = true; }).finally(() => { still.busy = false; });
  }
  return still.refused ? film : still.ready ? ctx.canvas : null;
}

type Answer = [id: number, width?: number, height?: number, data?: Uint8ClampedArray<ArrayBuffer>];
const READER = `onmessage = async ({ data: [id, f] }) => { try { const { width: w, height: h } = f.visibleRect, b = new Uint8ClampedArray(w * h * 4); await f.copyTo(b, { format: 'RGBA', colorSpace: 'srgb' }); postMessage([id, w, h, b], [b.buffer]); } catch { postMessage([id]); } finally { f.close(); } }`;
let reader: { ask: (frame: VideoFrame) => Promise<ImageData | null> } | null | undefined;

/** Reads in a thread of its own: also the call that only asks for a picture holds the page, 7 ms and more beside a busy graphics card. Null: the page allows none. */
function readerOf(win: Window & typeof globalThis): typeof reader {
  if (reader !== undefined) return reader;
  try {
    const url = win.URL.createObjectURL(new win.Blob([READER], { type: 'text/javascript' })), worker = new win.Worker(url), asked = new Map<number, (data: ImageData | null) => void>();
    let n = 0;
    worker.onmessage = ({ data: [id, w, h, data] }: MessageEvent<Answer>) => {
      asked.get(id)?.(data ? new win.ImageData(data, w!, h!) : null);
      asked.delete(id);
    };
    worker.onerror = () => { // the page's rules forbid it: known only now
      reader = null;
      asked.forEach((answer) => answer(null));
      asked.clear();
    };
    reader = { ask: (frame) => new Promise((answer) => { asked.set(++n, answer); worker.postMessage([n, frame], [frame]); }) };
  } catch { reader = null; }
  return reader;
}

async function copied(film: HTMLVideoElement, win: Window & typeof globalThis): Promise<ImageData> {
  const there = await readerOf(win)?.ask(new win.VideoFrame(film));
  if (there) return there;
  const frame = new win.VideoFrame(film);
  try {
    const { width, height } = frame.visibleRect!, data = new win.ImageData(width, height);
    await frame.copyTo(data.data, { format: 'RGBA', colorSpace: 'srgb' } as VideoFrameCopyToOptions);
    return data;
  } finally { frame.close(); }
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

/** The same for WebGPU: who asks for the canvas's texture draws on it. */
export function watchTextures(context: Pick<GPUCanvasContext, 'getCurrentTexture'>, drawn: () => void): () => void {
  const before = context.getCurrentTexture, own = Object.hasOwn(context, 'getCurrentTexture');
  const mine = context.getCurrentTexture = function () { const texture = before.call(context); drawn(); return texture; };
  return () => {
    if (context.getCurrentTexture !== mine) return;
    if (own) context.getCurrentTexture = before; else delete (context as Partial<GPUCanvasContext>).getCurrentTexture;
  };
}

const W = 160, H = 90; // pixels to look at
const AGAIN = 3000; // ms until one that had nothing to show is looked at again
const SMALL = 24; // px
const ALONE = 100; // ms: a picture that comes later than this after the last one is no part of a film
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
  private readonly drawnAt = new WeakMap<HTMLCanvasElement, number>(); // ms
  /** Through what the page looked when it drew what we have of a canvas, and when it last drew on it. */
  private readonly sights = new WeakMap<HTMLCanvasElement, { kept: Through | null; drawn: Through | null }>();
  /** What the page looks through now. */
  through: (() => Through | null) | null = null;
  /** With marks of the world on it: wanted in every frame. */
  always: ((c: HTMLCanvasElement) => boolean) | null = null;

  constructor(private readonly win: Window & typeof globalThis, private readonly reader: CanvasReader, private readonly other: (c: HTMLCanvasElement) => boolean = () => false) {}

  /**
   * Another renderer of the page has drawn on its canvas. What moves is copied as often as we look, but a weapon in a shop is drawn once and then
   * stands there: its only picture must not be missed. `every`: in a menu, where the page may go from the one to the other at any time.
   */
  drew(c: HTMLCanvasElement, every = false): void {
    const now = this.win.performance.now(), before = this.drawnAt.get(c) ?? -Infinity;
    this.drawnAt.set(c, now);
    if (this.fresh.has(c) || !(this.wanted.has(c) || this.always?.(c) || (c.isConnected && (every || now - before > ALONE)))) return;
    this.fresh.add(c);
    const sight = this.through?.() ?? null, known = this.sights.get(c);
    if (known) known.drawn = sight; else this.sights.set(c, { kept: null, drawn: sight });
    // Drawn when something had been loaded, between two frames: the browser wipes it before the next one.
    if (this.fresh.size === 1) this.win.queueMicrotask(() => { this.frameEnds(); });
  }

  /** The page's frame is over, and what it has drawn is still there. */
  frameEnds(): void {
    const put = (c: HTMLCanvasElement) => { keep(c); this.copied.add(c); const s = this.sights.get(c); if (s) s.kept = s.drawn; };
    const late: HTMLCanvasElement[] = [];
    for (const c of this.fresh) { this.wanted.delete(c); if (onCard.has(c)) late.push(c); else put(c); }
    this.fresh.clear();
    // Some pages collect what they tell the card, and send it all when their script is done: until then there is nothing on the canvas, and after this task nothing any more.
    if (late.length) this.win.queueMicrotask(() => { for (const c of late) put(c); });
  }

  /** Through what the page looked when it drew what can be read of this canvas now. */
  throughOf(c: HTMLCanvasElement): Through | null { return isKept(c) ? this.sights.get(c)?.kept ?? null : this.through?.() ?? null; }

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
      const card = onCard.get(c), other = this.other(c) || !!card;
      if (!(flat.has(c) || other) || skip(c) || !c.width || !c.height || !c.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const { width, height } = c.getBoundingClientRect();
      if (width < SMALL || height < SMALL || shownOf(c) < FAINT) continue;
      const known = this.seen.get(c), now = win.performance.now(), told = known && now < known.until;
      if (told && known.look !== 'hud') continue;
      if (card && !this.watched.has(c)) this.watched.set(c, watchTextures(card, () => this.drew(c)));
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
