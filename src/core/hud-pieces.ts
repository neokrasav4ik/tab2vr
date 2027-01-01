// A HUD that the page draws on one canvas over its whole window: a map in one corner, the speed in another, and nothing in between.
// In VR the page lays it out for the shape of an eye, thousands of pixels high, and on our screen its letters would be too small to
// read. So what is on it is found, and each piece is shown larger, at the same edge or corner of the screen.
import type { Rect } from './page-ui';
import { noteUsed, usedOf } from './hud-extent';
import { pictureOf, type CanvasReader } from './small-copy';
import type { Marks } from './far-glass';
import { TiedCanvases, type Through } from './tied-canvas';

const GRID = 96; // cells in a row, and as many rows: where there is something
const GAP = 3; // cells: what is closer than this belongs together
const EDGE = 0.2; // of the canvas: a piece that begins closer to an edge hangs on it
const READABLE = 14; // px: how large letters have to be, in a window of the usual width
const USUAL = 1280;
const BLIND = 2; // times larger at most, when it is not known how large the letters are
const LARGEST = { w: 0.36, h: 0.5, across: 0.92 }; // parts of the screen: a piece at one side, or one in the middle of an edge
const WORTH = 1.1; // times: less is no difference
const STEPS = 12;
const MOST_MARKS = 12;
const MOSTLY = 0.8;
const GROWN = 0.3;
const TRIALS = 4; // in a reading
const TRIAL_MS = 400; // the page may have stopped
const SMALL = 64; // cells: a mark, and not a larger panel
const AIM = 6; // cells from the middle
const MANY = 24; // pieces: it is something else than a HUD, or all of it is full
const ON_CARD = { w: 512, h: 256 }; // pixels: browsers keep smaller canvases off the graphics card, and to draw on them they would wait for it
const AT_A_TIME = 1 << 18; // pixels: a menu has two million, and all of them at once take a fifth of a frame
const SMALLER_AFTER = 600, LARGER_AFTER = 3000, LETTERS_FOR = 5000; // ms

interface Size { w: number; h: number }
/** `from`: pixels of the canvas; `to`: px of the page. */
export interface Placed { from: Rect; to: Rect; /** pixels of the canvas */ glows?: readonly Glow[] }
export type Piece = Required<Placed>;

/** A light that shines in over an edge of the canvas, such as the red of a wound: `at` to `end` is where along that edge. */
export interface Glow { side: 'left' | 'right' | 'top' | 'bottom'; at: number; end: number }

const REACH = 16; // cells: by then it has lost half of its strength
const LONG = 5; // cells along the edge
const FADE = 0.035; // of the canvas: no more, or the light loses its strength
const BESIDE = 0.08; // of the canvas: there it is too weak to be found, and the soft end goes over into the usual one

/**
 * On a screen the edge of the canvas is where the player's view ends. In the headset it is in the middle of it, and such a light would end
 * there in a straight line. A plate or a letter ends all at once, a light little by little. `alpha`: of size x size cells; `w`, `h`: those in use.
 */
export function glowsOf(alpha: (x: number, y: number) => number, w: number, h: number): Glow[] {
  const found: Glow[] = [];
  for (const side of ['left', 'right', 'top', 'bottom'] as const) {
    const flat = side === 'left' || side === 'right', long = flat ? h : w, deep = flat ? w : h, first = side === 'left' || side === 'top';
    const shines = (i: number): boolean => {
      const cell = (d: number): number => { const at = first ? d : deep - 1 - d; return flat ? alpha(at, i) : alpha(i, at); }, edge = cell(0);
      if (edge <= 20) return false;
      for (let d = 1, last = edge; d < Math.min(REACH, deep); d++) {
        const a = cell(d);
        if (last - a > edge * 0.45) return false;
        if (a <= edge / 2) return true;
        last = a;
      }
      return false;
    };
    for (let i = 0, at = -1, end = -1; i <= long; i++) {
      if (i < long && shines(i)) { if (at < 0) at = i; end = i + 1; }
      else if (at >= 0 && (i === long || i - end >= 2)) { if (end - at >= LONG) found.push({ side, at, end }); at = -1; }
    }
  }
  return found;
}

/** Lets it end softly at that edge. What is solid there, a letter in front of it, stays as it is. `box`: where the piece `from` is in these pixels; `used`: the size of the canvas. */
export function soften(pixels: Uint8ClampedArray, width: number, box: Rect, from: Rect, used: Size, glows: readonly Glow[]): void {
  const [kx, ky] = [box.w / from.w, box.h / from.h];
  for (const { side, at, end } of glows) {
    const flat = side === 'left' || side === 'right', k = flat ? kx : ky, along = flat ? ky : kx, deep = (flat ? used.w : used.h) * FADE * k;
    // from this edge of the canvas to the first pixel of the piece: nearly nothing, or the piece is not at this edge
    const off = (side === 'left' ? from.x : side === 'top' ? from.y : side === 'right' ? used.w - from.x - from.w : used.h - from.y - from.h) * k;
    const [size, length] = flat ? [box.w, box.h] : [box.h, box.w], start = flat ? from.y : from.x, beside = (flat ? used.h : used.w) * BESIDE * along;
    const [p, q] = [(at - start) * along, (end - start) * along], [a, b] = [Math.max(0, Math.floor(p - beside)), Math.min(length, Math.ceil(q + beside))];
    for (let d = 0; d < size && d + off < deep; d++) {
      const t = (d + off) / deep, hard = 1 - t * t * (3 - 2 * t), into = side === 'left' || side === 'top' ? d : size - 1 - d;
      for (let i = a; i < b; i++) {
        const o = ((box.y + (flat ? i : into)) * width + box.x + (flat ? into : i)) * 4 + 3, was = pixels[o]!, solid = Math.min(1, Math.max(0, (was - 190) / 50));
        if (was) pixels[o] = was * (1 - hard * (1 - solid) * Math.max(0, 1 - Math.max(p - i, i - q, 0) / beside));
      }
    }
  }
}

/** What is there, in cells: `filled` has GRID x GRID of them. */
export function piecesOf(filled: ArrayLike<unknown>, size = GRID): Rect[] {
  const seen = new Uint8Array(size * size), found: Rect[] = [];
  for (let i = 0; i < size * size; i++) {
    if (!filled[i] || seen[i]) continue;
    let [l, t, r, b] = [size, size, 0, 0];
    const next = [i];
    seen[i] = 1;
    for (let at = next.pop(); at !== undefined; at = next.pop()) {
      const x = at % size, y = (at - x) / size;
      l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1);
      for (let v = Math.max(0, y - GAP); v <= Math.min(size - 1, y + GAP); v++) for (let u = Math.max(0, x - GAP); u <= Math.min(size - 1, x + GAP); u++) {
        const n = v * size + u;
        if (filled[n] && !seen[n]) { seen[n] = 1; next.push(n); }
      }
    }
    found.push({ x: l, y: t, w: r - l, h: b - t });
  }
  return joined(found);
}

export const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** One inside the bend of another one is a part of it: they are cut out as rectangles. */
function joined(list: Rect[]): Rect[] {
  const out: Rect[] = [];
  for (let r of list) {
    for (let i = out.findIndex((o) => overlap(o, r)); i >= 0; i = out.findIndex((o) => overlap(o, r))) {
      const [o] = out.splice(i, 1) as [Rect], x = Math.min(o.x, r.x), y = Math.min(o.y, r.y);
      r = { x, y, w: Math.max(o.x + o.w, r.x + r.w) - x, h: Math.max(o.y + o.h, r.y + r.h) - y };
    }
    out.push(r);
  }
  return out;
}

const aims = (p: Rect): boolean => Math.abs(p.x + p.w / 2 - GRID / 2) <= AIM && Math.abs(p.y + p.h / 2 - GRID / 2) <= AIM && p.w <= AIM * 2 && p.h <= AIM * 2;
const inside = (x: number, y: number, r: Rect): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

const cellsIn = (p: Rect, of: ArrayLike<number>): number => { let n = 0; for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) n += +!!of[y * GRID + x]; return n; };
export interface Trials { ask(on: boolean): void; judge(moved: boolean | null): void }
export type Stood = Rect & { cells: number };

/**
 * Makes one thing of what is one: `steady` has the cells of `filled` that stay in their place, `found` the pieces of that. The view may have turned by less than a name
 * is wide: some of it seems to stay, and it is a mark all the same. What hangs on an edge and has become larger is still one thing. And what has stood by itself before
 * (`stood`) stays when a mark comes so near that they are one piece. Gives those that stand now.
 */
export function keepWhole(steady: Uint8Array, filled: ArrayLike<number>, found: readonly Rect[], stood: readonly Stood[]): Stood[] {
  const stand: Stood[] = [];
  for (const p of found) {
    const all = cellsIn(p, filled), share = cellsIn(p, steady) / Math.max(1, all), known = stood.filter((s) => overlap(s, p));
    if (share >= MOSTLY) { stand.push({ ...p, cells: all }); continue; }
    if (hangs(p, { w: GRID, h: GRID }) && share >= GROWN && !(known.length && all - known.reduce((n, k) => n + k.cells, 0) <= SMALL)) { for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) steady[y * GRID + x] = +!!filled[y * GRID + x]; continue; }
    stand.push(...known);
    for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) if (!known.some((s) => inside(x, y, s))) steady[y * GRID + x] = 0;
  }
  return stand;
}

/** Which edge it hangs on: -1 the first one, 1 the other one, 0 none, or both. */
function side(at: number, long: number, whole: number): number {
  const first = at < whole * EDGE, other = at + long > whole * (1 - EDGE);
  return first === other ? 0 : first ? -1 : 1;
}
export const hangs = (p: Rect, canvas: Size): boolean => side(p.x, p.w, canvas.w) !== 0 || side(p.y, p.h, canvas.h) !== 0;

/** Where a pixel of the canvas gets to, with `s` px of the page for each: edges stay edges, and the middle stays the middle. */
const along = (at: number, edge: number, whole: number, page: number, s: number): number => (edge < 0 ? at * s : edge > 0 ? page - (whole - at) * s : page / 2 + (at - whole / 2) * s);

export function place(p: Rect, canvas: Size, page: Size, s: number): Rect {
  return { x: along(p.x, side(p.x, p.w, canvas.w), canvas.w, page.w, s), y: along(p.y, side(p.y, p.h, canvas.h), canvas.h, page.h, s), w: p.w * s, h: p.h * s };
}

/** With the canvas `s` px of the page for each of its pixels: do they all have room? `others`: what else is on the screen. */
function fits(pieces: readonly Rect[], canvas: Size, page: Size, s: number, others: readonly Rect[]): boolean {
  const placed = pieces.map((p) => place(p, canvas, page, s));
  return placed.every((r, i) => {
    const across = !side(pieces[i]!.x, pieces[i]!.w, canvas.w);
    return r.w <= page.w * (across ? LARGEST.across : LARGEST.w) && r.h <= page.h * LARGEST.h && r.x >= -1 && r.y >= -1 && r.x + r.w <= page.w + 1 && r.y + r.h <= page.h + 1 &&
      !others.some((o) => overlap(o, r)) && !placed.some((o, k) => k > i && overlap(o, r));
  });
}

/** How many times larger they can be. `now`: px of the page for a pixel of the canvas; `letters`: the smallest ones, pixels of the canvas; 0: not known. */
export function enlarge(pieces: readonly Rect[], canvas: Size, page: Size, now: number, letters: number, others: readonly Rect[] = []): number {
  const wanted = letters ? (READABLE * Math.max(1, page.w / USUAL)) / (letters * now) : BLIND;
  if (!pieces.length || wanted < WORTH) return 1;
  for (let i = 0; i < STEPS; i++) {
    const k = wanted ** (1 - i / STEPS);
    if (k < WORTH) break;
    if (fits(pieces, canvas, page, now * k, others)) return k;
  }
  return 1;
}

/** Notes how large the page's letters are on a canvas. */
export class Letters {
  private readonly sizes = new Map<number, { words: boolean; at: number }>();
  private readonly fonts = new Map<string, number>();
  private readonly undo: () => void;

  constructor(canvas: HTMLCanvasElement, private readonly now: () => number) {
    const ctx = canvas.getContext('2d'), self = this;
    if (!ctx) { this.undo = () => {}; return; }
    const { fillText } = ctx, own = Object.hasOwn(ctx, 'fillText');
    const noting: typeof fillText = function (this: CanvasRenderingContext2D, text, ...rest) {
      self.note(this, String(text));
      fillText.call(this, text, ...(rest as [number, number]));
    };
    ctx.fillText = noting;
    this.undo = () => { if (ctx.fillText !== noting) return; if (own) ctx.fillText = fillText; else delete (ctx as Partial<CanvasRenderingContext2D>).fillText; };
  }

  /** The smallest that are there now, pixels; 0: none. A single letter may be a mark on a dial. */
  get smallest(): number {
    const now = this.now(), all = [...this.sizes].filter(([, s]) => now - s.at < LETTERS_FOR), words = all.filter(([, s]) => s.words);
    return (words.length ? words : all).reduce((least, [size]) => Math.min(least || size, size), 0);
  }

  dispose(): void { this.undo(); }

  private note(ctx: CanvasRenderingContext2D, text: string): void {
    const long = text.trim().length;
    if (!long || ctx.globalAlpha < 0.3) return;
    const { font } = ctx, { c, d } = ctx.getTransform();
    let px = this.fonts.get(font);
    if (px === undefined) this.fonts.set(font, (px = parseFloat(/([\d.]+)px/.exec(font)?.[1] ?? '0')));
    const size = Math.round(px * Math.hypot(c, d) * 2) / 2;
    if (!size) return;
    const known = this.sizes.get(size);
    if (known) { known.at = this.now(); known.words ||= long > 1; } else this.sizes.set(size, { words: long > 1, at: this.now() });
  }
}

/** Where pictures of these sizes go on one sheet, in rows, the tall ones first. */
export function onSheet(sizes: readonly Size[]): { at: Array<{ x: number; y: number }>; sheet: Size } {
  const wide = Math.max(1, ...sizes.map((s) => s.w), Math.sqrt(sizes.reduce((sum, s) => sum + s.w * s.h, 0))), at: Array<{ x: number; y: number }> = [];
  let x = 0, y = 0, row = 0, w = 1;
  for (const i of sizes.map((_, k) => k).sort((a, b) => sizes[b]!.h - sizes[a]!.h)) {
    const s = sizes[i]!;
    if (x && x + s.w > wide) { x = 0; y += row; row = 0; }
    at[i] = { x, y };
    x += s.w;
    row = Math.max(row, s.h);
    w = Math.max(w, x);
  }
  return { at, sheet: { w, h: Math.max(1, y + row) } };
}

/** One number for all the pixels of a part. `sum`: of the rows above, when it is done in steps. */
export function sumOf(pixels: Uint32Array, width: number, r: Rect, sum = 7): number {
  for (let y = r.y; y < r.y + r.h; y++) for (let i = y * width + r.x, end = i + r.w; i < end; i++) sum = Math.imul(sum ^ pixels[i]!, 16777619);
  return sum;
}

/** Its rows in parts that don't hold up the page. */
export function bands({ w, h }: Size): Array<{ y: number; h: number }> {
  const rows = Math.max(1, Math.floor(AT_A_TIME / w));
  return Array.from({ length: Math.ceil(h / rows) }, (_, i) => ({ y: i * rows, h: Math.min(rows, h - i * rows) }));
}

interface Known { w: number; h: number; k: number; other: number; since: number }

/** The pieces of the page's canvases, as they are shown. */
export class HudPieces {
  private readonly known = new WeakMap<HTMLCanvasElement, Known>();
  private letters = new Map<HTMLCanvasElement, Letters>();
  private readonly noted = new Map<HTMLCanvasElement, () => void>();
  /** on the graphics card, and what has been brought over from there */
  private sheets: [CanvasRenderingContext2D, CanvasRenderingContext2D] | null = null;

  /** Canvases with marks on things of the world: only what stays in its place is for our screen. */
  readonly tied: TiedCanvases;

  /** `through`: what the page looked through when it drew what can be read of a canvas now. */
  constructor(private readonly win: Window & typeof globalThis, private readonly reader: CanvasReader, private readonly through: (c: HTMLCanvasElement) => Through | null = () => null, found: () => void = () => {}) { this.tied = new TiedCanvases(GRID, found); }

  private readonly hanging = new WeakMap<HTMLCanvasElement, readonly Rect[]>();
  /** Who of the page places the marks: gives what finds that out, as long as nobody knows. */
  trials: (() => Trials | null) | null = null;
  private readonly stood = new WeakMap<HTMLCanvasElement, readonly Stood[]>();
  private readonly marked = new WeakMap<HTMLCanvasElement, Marks>();
  /** Where its marks on things of the world are. */
  marksOn(canvas: HTMLCanvasElement): Marks | null { return this.marked.get(canvas) ?? null; }

  /** What is on our screen of a canvas with marks, pixels of it. */
  hung(canvas: HTMLCanvasElement): readonly Rect[] { return this.hanging.get(canvas) ?? []; }

  /** Call before anything else changes how the page draws on it. */
  watch(canvas: HTMLCanvasElement): void {
    if (this.letters.has(canvas)) return;
    this.noted.set(canvas, noteUsed(canvas, this.win));
    this.letters.set(canvas, new Letters(canvas, () => this.win.performance.now()));
  }

  /** `shown`: where all of it would be on the page. Only what is there: the rest of it would be drawn and handed over for nothing. Null: that can't be told. */
  *of(canvas: HTMLCanvasElement, shown: Rect, page: Size, others: readonly Rect[]): Generator<true, Piece[] | null> {
    const used = usedOf(canvas), whole = { w: used.width, h: used.height }, now = shown.w / whole.w;
    const seen = yield* this.read(canvas, whole), all = seen?.pieces, tied = this.tied.is(canvas);
    if (!all || all.length > MANY) return null;
    const { glows } = seen!;
    const pieces = all.filter((p) => hangs(p, whole)), middle = all.filter((p) => !pieces.includes(p)).map((from) => ({ from, glows, to: { x: shown.x + from.x * now, y: shown.y + from.y * now, w: from.w * now, h: from.h * now } }));
    const k = this.steady(canvas, whole, enlarge(pieces, whole, page, now, this.letters.get(canvas)?.smallest ?? 0, [...middle.map((m) => m.to), ...others]));
    if (tied) this.hanging.set(canvas, all);
    return [...middle, ...pieces.map((from) => ({ from, glows, to: k === 1 ? { x: shown.x + from.x * now, y: shown.y + from.y * now, w: from.w * now, h: from.h * now } : place(from, whole, page, now * k) }))];
  }

  /**
   * The pieces as they are now, each as large as it is shown, on a sheet of our own; `from` is where. Our screen is drawn without the
   * graphics card, and would have to bring all of the page's canvas over for that. `dense`: pixels of our screen for each px of the page.
   * `version`: another number, another picture. Null: they can't be read.
   */
  *sheet(parts: ReadonlyArray<Placed & { canvas: HTMLCanvasElement }>, dense: number): Generator<true, { canvas: HTMLCanvasElement; pieces: Array<Placed & { version: number }> } | null> {
    const boxes = parts.map(({ to }) => { const x = Math.round(to.x * dense), y = Math.round(to.y * dense); return { x, y, w: Math.max(1, Math.round((to.x + to.w) * dense) - x), h: Math.max(1, Math.round((to.y + to.h) * dense) - y) }; });
    const { at, sheet } = onSheet(boxes), context = (willReadFrequently: boolean) => this.win.document.createElement('canvas').getContext('2d', { willReadFrequently })!;
    const [there, here] = (this.sheets ??= [context(false), context(true)]);
    for (const { canvas: c } of [there, here]) if (c.width < Math.max(ON_CARD.w, sheet.w) || c.height < Math.max(ON_CARD.h, sheet.h)) { c.width = Math.max(c.width, ON_CARD.w, sheet.w); c.height = Math.max(c.height, ON_CARD.h, sheet.h); } // only ever larger
    try {
      there.clearRect(0, 0, sheet.w, sheet.h);
      there.imageSmoothingQuality = 'high';
      parts.forEach(({ canvas, from: f }, i) => {
        const c = pictureOf(canvas), [kx, ky] = [c.width / canvas.width, c.height / canvas.height]; // the page may have changed its size since
        there.drawImage(c, f.x * kx, f.y * ky, f.w * kx, f.h * ky, at[i]!.x, at[i]!.y, boxes[i]!.w, boxes[i]!.h);
      });
      const read = yield* this.reader.part(there.canvas, sheet.w, sheet.h);
      if (!read) { this.sheets = null; return null; }
      parts.forEach(({ canvas, from, glows }, i) => { if (glows?.length) { const { width, height } = usedOf(canvas); soften(read, sheet.w, { ...at[i]!, w: boxes[i]!.w, h: boxes[i]!.h }, from, { w: width, h: height }, glows); } });
      const image = new ImageData(read, sheet.w, sheet.h), pixels = new Uint32Array(read.buffer), pieces: Array<Placed & { version: number }> = [];
      for (const { y, h } of bands(sheet)) { here.putImageData(image, 0, 0, 0, y, sheet.w, h); yield true; }
      for (const [i, b] of boxes.entries()) {
        const from = { ...at[i]!, w: b.w, h: b.h };
        let version: number | undefined;
        for (const { y, h } of bands(from)) { version = sumOf(pixels, sheet.w, { ...from, y: from.y + y, h }, version); if (y + h < from.h) yield true; }
        pieces.push({ from, to: { x: b.x / dense, y: b.y / dense, w: b.w / dense, h: b.h / dense }, version: version! });
      }
      return { canvas: here.canvas, pieces };
    } catch { this.sheets = null; return null; }
  }

  release(): void {
    for (const l of this.letters.values()) l.dispose();
    this.letters.clear();
    for (const undo of this.noted.values()) undo();
    this.noted.clear();
  }

  /** A message that comes and goes must not make everything jump. */
  private steady(canvas: HTMLCanvasElement, { w, h }: Size, k: number): number {
    const at = this.win.performance.now(), known = this.known.get(canvas);
    if (!known || known.w !== w || known.h !== h) { this.known.set(canvas, { w, h, k, other: k, since: at }); return k; }
    if (Math.abs(k / known.k - 1) < 0.02) { known.other = known.k; return known.k; }
    if (Math.abs(k / known.other - 1) >= 0.02) { known.other = k; known.since = at; }
    if (at - known.since > (k < known.k ? SMALLER_AFTER : LARGER_AFTER)) known.k = known.other;
    return known.k;
  }

  /** For a frame some of the page get another lens: do the marks move? `ours`: what stays in its place. */
  private *tryOut(canvas: HTMLCanvasElement, before: { through: Through; pieces: readonly Rect[] }, ours: readonly Rect[], used: Size): Generator<true, void> {
    const { performance } = this.win;
    for (let i = 0; i < TRIALS; i++) {
      const trials = this.trials?.(), from = performance.now();
      if (!trials) return;
      let through: Through | null = null;
      trials.ask(true);
      try { while (!(through = this.through(canvas))?.trial) { if (performance.now() - from > TRIAL_MS) return; yield true; } } finally { trials.ask(false); }
      const data = yield* this.reader.small(canvas, GRID, GRID);
      if (!data) return;
      const filled = this.filled(canvas, data, used), loose = filled.map((f, k) => +(!!f && !ours.some((p) => inside(k % GRID, Math.floor(k / GRID), p))));
      trials.judge(this.tied.moved(before, through, piecesOf(loose).filter((p) => p.w * p.h > 1)));
    }
  }

  private filled(canvas: HTMLCanvasElement, data: ArrayLike<number>, used: Size): Uint8Array<ArrayBuffer> {
    const [kx, ky] = [canvas.width / GRID, canvas.height / GRID];
    return Uint8Array.from({ length: GRID * GRID }, (_, i) => +(data[i * 4 + 3]! > 20 && ((i % GRID) + 1) * kx <= used.w + 1 && (Math.floor(i / GRID) + 1) * ky <= used.h + 1));
  }

  /** `used`: beyond that is only what the page has left there. */
  private *read(canvas: HTMLCanvasElement, used: Size): Generator<true, { pieces: Rect[]; glows: Glow[] } | null> {
    const through = this.through(canvas), data = yield* this.reader.small(canvas, GRID, GRID);
    if (!data) return null;
    const filled = this.filled(canvas, data, used), [kx, ky] = [canvas.width / GRID, canvas.height / GRID];
    const [w, h] = [Math.min(GRID, Math.floor((used.w + 1) / kx)), Math.min(GRID, Math.floor((used.h + 1) / ky))];
    const glows = glowsOf((x, y) => data[(y * GRID + x) * 4 + 3]!, w, h).map(({ side, at, end }) => { const k = side === 'left' || side === 'right' ? ky : kx; return { side, at: (at - 1) * k, end: (end + 1) * k }; });
    // One cell more on each side: what fills less than a part of it is not seen.
    const found = piecesOf(filled);
    if (through && !through.trial) this.tied.note(canvas, filled, found, through, this.win.performance.now());
    const inPixels = (p: Rect): Rect => {
      const [l, t] = [Math.max(1, Math.floor((p.x - 1) * kx)), Math.max(1, Math.floor((p.y - 1) * ky))];
      return { x: l, y: t, w: Math.min(used.w - 1, Math.ceil((p.x + p.w + 1) * kx)) - l, h: Math.min(used.h - 1, Math.ceil((p.y + p.h + 1) * ky)) - t };
    };
    if (!through || !this.tied.is(canvas)) return { pieces: joined(found.map(inPixels)), glows };
    // What stays in the very middle is what the player aims with: it belongs out there, too.
    const steady = this.tied.steady(canvas, filled);
    const stood = (this.stood.get(canvas) ?? []).filter((p) => cellsIn(p, steady) * 2 > p.cells);
    this.stood.set(canvas, keepWhole(steady, filled, found, stood));
    const ours = piecesOf(steady).filter((p) => !aims(p)), loose = filled.map((f, i) => +(!!f && !ours.some((p) => inside(i % GRID, Math.floor(i / GRID), p))));
    const marks = piecesOf(loose).filter((p) => p.w * p.h > 1);
    if (!through.trial) this.marked.set(canvas, { at: marks.slice(0, MOST_MARKS).map(inPixels), through });
    if (marks.length && !through.trial) yield* this.tryOut(canvas, { through, pieces: marks }, ours, used);
    return { pieces: joined(ours.map(inPixels)), glows };
  }
}
