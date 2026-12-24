// Pages without a profile: the pictures of a menu. A page often covers its game with one of its own, and in VR there was only black
// behind the texts, or the game that the page had hidden.
import type { Drawing } from './page-drawings';
import { alphaOf, isAbove, isHidden, PANEL_TAG, type Panels, type Rect } from './page-ui';

const AGAIN = 2000; // ms until the page is searched once more
const STEP = 40; // elements at a time
const SMALL = 24; // px
const MOST = 40; // pictures
const SOLID = 0.6;
const HANDS = 12; // elements next to a picture
const POINTS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const;

/**
 * Is something of it to be seen? `stack`: what lies at a point of it, the uppermost first; `covers`: nothing can be seen through that;
 * `solid`: a canvas that hides also the background of what it is in.
 */
export function isSeen<E extends Node>(el: E, stack: readonly E[], covers: (e: E) => boolean, solid: (e: E) => boolean = () => false): boolean {
  for (const e of stack) {
    if (e === el || el.contains(e)) { if (e === el) return true; if (solid(e)) return false; continue; } // what is inside of it lies on it
    if (e.contains(el)) return true; // the mouse goes through the picture to what holds it
    if (covers(e)) return false;
  }
  return false;
}

type Turn = [number, number, number, number];
/** How it is turned and made larger, with all that it is in. */
function turnOf(win: Window, el: Element): Turn {
  let [a, b, c, d]: Turn = [1, 0, 0, 1];
  for (let e: Element | null = el; e; e = e.parentElement) {
    const m = /^matrix\(([^)]+)\)/.exec(win.getComputedStyle(e).transform)?.[1]?.split(',').map(Number);
    if (m) [a, b, c, d] = [m[0]! * a + m[2]! * b, m[1]! * a + m[3]! * b, m[0]! * c + m[2]! * d, m[1]! * c + m[3]! * d];
  }
  return [a, b, c, d];
}

export class MenuPictures {
  private found: HTMLElement[] = [];
  private until = -Infinity;

  /** `solid`: the canvas of the game, if nothing of the page shows through it. */
  constructor(private readonly win: Window & typeof globalThis, private readonly solid: (c: HTMLCanvasElement) => boolean = () => false) {}

  private *all(): Generator<void, HTMLElement[]> {
    const { win } = this, { document: doc } = win;
    if (win.performance.now() > this.until) {
      this.until = win.performance.now() + AGAIN;
      const found: HTMLElement[] = [];
      let n = 0;
      for (const el of doc.body.querySelectorAll<HTMLElement>('*')) {
        if (++n % STEP === 0) yield;
        if (el.localName === PANEL_TAG || el instanceof win.SVGElement || el.localName === 'canvas') continue;
        if (el.localName === 'img' || win.getComputedStyle(el).backgroundImage.includes('url(')) found.push(el);
      }
      if (win.getComputedStyle(doc.body).backgroundImage.includes('url(')) found.push(doc.body);
      this.found = found;
    }
    return this.found;
  }

  /**
   * Those of a HUD, over the game's canvas: a dashboard, a weapon, a heart. The mouse goes through most of them, so the page cannot be asked what
   * is on top. One over most of the window is there to darken its edges, and one that is turned round would be shown as it is without that.
   */
  *overGame(game: Element, panels: Panels): Generator<void, HTMLElement[]> {
    const { win } = this, seen: Array<{ el: HTMLElement; size: number }> = [];
    for (const el of yield* this.all()) {
      yield;
      if (el === win.document.body || !el.isConnected || el.contains(game) || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const { left: x, top: y, width: w, height: h } = el.getBoundingClientRect();
      if (w < SMALL || h < SMALL || x + w <= 0 || y + h <= 0 || x >= win.innerWidth || y >= win.innerHeight || this.isBackground({ x, y, w, h })) continue;
      if (!isAbove(win, el, game) || isHidden(win, panels, el, { x, y, w, h }) || this.isTurned(turnOf(win, el))) continue;
      seen.push({ el, size: w * h });
    }
    return seen.sort((a, b) => b.size - a.size).slice(0, MOST).map(({ el }) => el);
  }

  /** The hands of the dials on them: bars of one colour, turned round. */
  *hands(pictures: readonly HTMLElement[]): Generator<void, Drawing[]> {
    const { win } = this, out: Drawing[] = [];
    for (const el of new Set(pictures.flatMap((p) => [...(p.parentElement?.children ?? []), ...p.children].slice(0, HANDS)))) {
      if (!(el instanceof win.HTMLElement) || el.childElementCount || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const fill = win.getComputedStyle(el).backgroundColor, { offsetWidth: w, offsetHeight: h } = el;
      if (alphaOf(fill) < SOLID || !w || !h) continue;
      const m = turnOf(win, el);
      if (!this.isTurned(m)) continue; // it is on the screen as it is
      yield;
      const b = el.getBoundingClientRect(), r1 = (v: number) => Math.round(v * 10) / 10; // it turns around some point, but the middle of it is the middle of the space it takes
      out.push({ x: Math.floor(b.left), y: Math.floor(b.top), w: Math.ceil(b.width) + 1, h: Math.ceil(b.height) + 1, shapes: [{ d: `M${-w / 2} ${-h / 2}h${w}v${h}h${-w}z`, fill, m: [...m.map((v) => Math.round(v * 100) / 100), r1(b.left + b.width / 2), r1(b.top + b.height / 2)] }] });
    }
    return out;
  }

  private isTurned([, b, c]: Turn): boolean { return Math.abs(b) > 0.02 || Math.abs(c) > 0.02; }

  /** Those of a menu that can be seen now, the largest first: smaller ones lie on them. */
  *finding(): Generator<void, HTMLElement[]> {
    const { win } = this, { document: doc } = win;
    yield* this.all();
    const seen: Array<{ el: HTMLElement; size: number }> = [];
    for (const el of this.found) {
      yield;
      if (!el.isConnected || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const { left, top, right, bottom } = el.getBoundingClientRect();
      const [l, t, r, b] = [Math.max(0, left), Math.max(0, top), Math.min(win.innerWidth, right), Math.min(win.innerHeight, bottom)];
      if (r - l < SMALL || b - t < SMALL) continue;
      if (POINTS.some(([x, y]) => isSeen<Element>(el, doc.elementsFromPoint(l + (r - l) * x, t + (b - t) * y), (e) => this.covers(e), (e) => e.localName === 'canvas' && this.covers(e) && this.solid(e as HTMLCanvasElement)))) seen.push({ el, size: (r - l) * (b - t) });
    }
    return seen.sort((a, b) => b.size - a.size).slice(0, MOST).map(({ el }) => el);
  }

  /** So large that it is what the menu lies on. */
  isBackground({ w, h }: Rect): boolean { return w * h > this.win.innerWidth * this.win.innerHeight * 0.4; }

  private covers(e: Element): boolean {
    if (e.localName === PANEL_TAG) return false;
    if (e.localName === 'canvas') return this.win.getComputedStyle(e).opacity !== '0';
    return alphaOf(this.win.getComputedStyle(e).backgroundColor) > SOLID;
  }
}
