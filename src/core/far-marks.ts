// Pages without a profile: SVG over the whole window marks things in the world: a ring around the prey, an arrow over a place to land on.
// On a screen near the player they would be beside those things. Here each stands on the page's own line of sight through its place, far
// away. What it looks like is read now and then, where it is in every frame, and that costs no layout.
import type { Rect } from './page-ui';
import type { Shape } from './page-drawings';

/** a b c d e f, as in CSS and SVG */
export type Flat = readonly [number, number, number, number, number, number];
/** One piece of such a drawing. `box` and all that is drawn are in its own units; `root` takes what it stands in to px of the page. */
export interface FarMark { el: SVGGraphicsElement | HTMLElement; root: Flat; box: Rect; shapes: Shape[]; texts: FarText[]; key: string }
export interface FarText { text: string; x: number; y: number; m: number[]; font: string; spacing: string; fill?: string; line?: string; w?: number; a: number; shadow?: Shadow }
/** Of a text: names over a bright sky can't be read without it. px of the page. */
export interface Shadow { color: string; x: number; y: number; blur: number }
/** Through what the page looked when it chose the places. Matrices of three.js. `own`: the lens it has on a flat screen. */
export interface Sight { world: ArrayLike<number>; lens: ArrayLike<number>; own: ArrayLike<number>; /** px it takes its picture for, if that is not its window */ size?: Size }
export interface Size { w: number; h: number }

export const NONE: Flat = [1, 0, 0, 1, 0, 0];
export const over = (a: Flat, b: Flat): Flat => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
export function undo([a, b, c, d, e, f]: Flat): Flat {
  const k = a * d - b * c;
  return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k];
}
export const flat = ({ a, b, c, d, e, f }: { a: number; b: number; c: number; d: number; e: number; f: number }): Flat => [a, b, c, d, e, f];

/** How the page has moved an element, from its attribute or its style: nothing is laid out for that. */
export function moved(el: SVGGraphicsElement | HTMLElement, win: Window & typeof globalThis): Flat {
  if (!('getScreenCTM' in el)) return movedLabel(el, win) ?? NONE;
  const { transform } = el.style;
  if (transform && transform !== 'none') { try { return flat(new win.DOMMatrixReadOnly(transform)); } catch { return NONE; } }
  const list = el.transform.baseVal;
  let m = NONE;
  for (let i = 0; i < list.numberOfItems; i++) m = over(m, flat(list.getItem(i).matrix));
  return m;
}

const px = (v: string): number => (v.endsWith('px') ? parseFloat(v) : 0);
/**
 * The same for HTML: `translate(-50%, -50%) translate(12px, 34px)`, or left and top. What is in % only shifts it by its own size, and the place is
 * what is in px. Null: the page has not moved it, or not in a way that is known here.
 */
export function movedLabel({ style }: HTMLElement, win: Window & typeof globalThis): Flat | null {
  const { transform } = style, at: Flat = [1, 0, 0, 1, px(style.left), px(style.top)];
  if (!transform || transform === 'none') return at[4] || at[5] ? at : null;
  try {
    const m = flat(new win.DOMMatrixReadOnly(transform.replace(/-?[\d.]+(?:e-?\d+)?%/g, '0px')));
    return m[1] || m[2] || !(m[0] > 0 && m[3] > 0) ? null : over(at, m);
  } catch { return null; }
}

/** Over the whole window, it moves parts of itself and lets clicks through, unlike a menu: those parts are where things of the world are seen. */
export function isOverWorld(svg: SVGElement, { width, height }: { width: number; height: number }, win: Window): boolean {
  return width >= win.innerWidth * 0.9 && height >= win.innerHeight * 0.9 && !!svg.querySelector('g[transform*="translate"],g[style*="translate"]') && win.getComputedStyle(svg).pointerEvents === 'none';
}

/** The pieces that move on their own. */
export function* piecesOf(el: Element): Generator<SVGGraphicsElement> {
  const g = el as SVGGraphicsElement, inside = el.localName === 'g' || el.localName === 'svg';
  if (el.localName !== 'svg' && isMoved(el)) yield g;
  else if (inside && el.querySelector('[transform],[style*="transform"]')) for (const c of el.children) yield* piecesOf(c);
  else if (inside || 'getBBox' in el) yield g;
}
const isMoved = (el: Element): boolean => el.hasAttribute('transform') || !!(el as SVGElement).style?.transform;

/**
 * Where a piece stands in the world: takes its unit square (0..1, down) there, a matrix of three.js. `at`: from its units to px of the page.
 * It is as large as on a flat screen, and grows and shrinks around the point it has been moved to. A px is as wide as it is high, also where the
 * page's lens has taken the shape of an eye meanwhile: only the height of that lens counts.
 */
export function placeFar(at: Flat, box: Rect, window: Size, { world: m, lens: p, own, size = window }: Sight, distance: number): number[] {
  const stands = at[4] || at[5], [kx, ky] = stands ? [(p[0]! * size.w) / own[5]! / window.h, (p[5]! * size.h) / own[5]! / window.h] : [1, 1];
  const x = (px: number) => (((px / size.w) * 2 - 1 + p[8]!) * distance) / p[0]!, y = (py: number) => ((1 - (py / size.h) * 2 + p[9]!) * distance) / p[5]!;
  const point = (u: number, v: number): [number, number] => [x(kx * (at[0] * u + at[2] * v) + at[4]), y(ky * (at[1] * u + at[3] * v) + at[5])];
  const o = point(box.x, box.y), r = point(box.x + box.w, box.y), d = point(box.x, box.y + box.h);
  const turn = (a: number, b: number, c: number) => [0, 1, 2].map((i) => m[i]! * a + m[4 + i]! * b + m[8 + i]! * c);
  const [right, down, from] = [turn(r[0] - o[0], r[1] - o[1], 0), turn(d[0] - o[0], d[1] - o[1], 0), turn(o[0], o[1], -distance)];
  return [...right, 0, ...down, 0, ...turn(0, 0, 1), 0, ...from.map((v, i) => v + m[12 + i]!), 1];
}

interface Point { x: number; y: number; z: number }
const MOST = 200, AGREED = 6, CLOSE = 3, ABOVE = 90; // times; px: at the very place, and a name over somebody's head

/**
 * What the page turns into px while it draws its picture for an eye: how far away each mark's thing is, for a mark that is not as far as that is
 * seen double. And whether it goes by the size of that picture or still by its window's: pages do either.
 */
export class MarkPlaces {
  /** px of the eye's picture, not of the window */
  ofEye = false;
  private votes = 0;
  private seen: Array<[number, number, number]> = [];
  private asked = false;
  /** What it turned into px in its last frame: -1..1, as `Vector3.project` gives it. */
  last: ReadonlyArray<readonly [number, number, number]> = [];
  private stop: (() => void) | null = null;

  /** `vector`: any of the page's. Call after each of its frames. Returns how far they are, 0: nobody knows. */
  poll(places: readonly Flat[], window: Size, eye: Size, lens: ArrayLike<number>, camera: object, vector: object): number[] {
    this.stop ??= this.listen(Object.getPrototypeOf(vector) as { project?: (this: Point, c: object) => Point }, camera);
    const { seen } = this, find = (s: Size, p: Flat, above: number) => seen.find(([x, y]) => {
      const up = ((1 - y) / 2) * s.h - p[5];
      return Math.abs(((x + 1) / 2) * s.w - p[4]) < CLOSE && up > -CLOSE && up < above;
    });
    if (Math.abs(this.votes) < AGREED) this.votes += +places.some((p) => find(eye, p, CLOSE)) - +places.some((p) => find(window, p, CLOSE));
    this.ofEye = this.votes > 0;
    const size = this.ofEye ? eye : window;
    const far = places.map((p) => { const at = find(size, p, CLOSE) ?? find(size, p, ABOVE), d = at ? lens[14]! / (at[2] + lens[10]!) : 0; return d > 0 && Number.isFinite(d) ? d : 0; });
    this.asked = true;
    this.turn();
    return far;
  }

  /** After each frame of a page that has no marks yet: its calculations tell which of its elements are some. */
  listenOn(camera: object, vector: object): void {
    this.stop ??= this.listen(Object.getPrototypeOf(vector) as { project?: (this: Point, c: object) => Point }, camera);
    if (!this.asked) this.turn();
    this.asked = false;
  }

  private turn(): void { this.last = this.seen.splice(0); }

  private listen(proto: { project?: (this: Point, c: object) => Point }, camera: object): () => void {
    const { project } = proto, { seen } = this; // `seen` is emptied, never replaced
    if (!project) return () => {};
    const heard = function (this: Point, c: object): Point {
      const p = project.call(this, c);
      if (c === camera) { seen.push([p.x, p.y, p.z]); if (seen.length > MOST * 2) seen.splice(0, MOST); } // it tries places first, and puts its marks there last
      return p;
    };
    proto.project = heard;
    return () => { if (proto.project === heard) proto.project = project; };
  }

  dispose(): void { this.stop?.(); this.stop = null; }
}
