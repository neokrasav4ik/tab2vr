// Pages without a profile: the pictures of a menu. A page often covers its game with one of its own, and in VR there was only black
// behind the texts, or the game that the page had hidden.
import { alphaOf, PANEL_TAG, type Rect } from './page-ui';

const AGAIN = 2000; // ms until the page is searched once more
const STEP = 40; // elements at a time
const SMALL = 24; // px
const MOST = 40; // pictures
const SOLID = 0.6;
const POINTS = [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]] as const;

/** Is something of it to be seen? `stack`: what lies at a point of it, the uppermost first; `covers`: nothing can be seen through that. */
export function isSeen<E extends Node>(el: E, stack: readonly E[], covers: (e: E) => boolean): boolean {
  for (const e of stack) {
    if (e === el || el.contains(e)) { if (e === el) return true; continue; } // what is inside of it lies on it
    if (e.contains(el)) return true; // the mouse goes through the picture to what holds it
    if (covers(e)) return false;
  }
  return false;
}

export class MenuPictures {
  private found: HTMLElement[] = [];
  private until = -Infinity;

  constructor(private readonly win: Window & typeof globalThis) {}

  /** Those that can be seen now, the largest first: smaller ones lie on them. */
  *finding(): Generator<void, HTMLElement[]> {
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
    const seen: Array<{ el: HTMLElement; size: number }> = [];
    for (const el of this.found) {
      yield;
      if (!el.isConnected || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const { left, top, right, bottom } = el.getBoundingClientRect();
      const [l, t, r, b] = [Math.max(0, left), Math.max(0, top), Math.min(win.innerWidth, right), Math.min(win.innerHeight, bottom)];
      if (r - l < SMALL || b - t < SMALL) continue;
      if (POINTS.some(([x, y]) => isSeen<Element>(el, doc.elementsFromPoint(l + (r - l) * x, t + (b - t) * y), (e) => this.covers(e)))) seen.push({ el, size: (r - l) * (b - t) });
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
