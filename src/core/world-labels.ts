// Pages without a profile: names over people, peaks and shops are usually HTML. The page asks three.js where a thing is on the screen
// (`Vector3.project`) and moves an element there. On a screen near the player such names would be beside their things, and a dozen of them would
// look like a menu. What shows them is not their look, but that they stand exactly where the page has just calculated.
import { movedLabel, type Size } from './far-marks';
import { PANEL_TAG } from './page-ui';

const NEAR = 1.5; // px: pages round
const SURE = 4; // times that something in a container stood at a calculated place
const MOST = 40;
const LARGE = 0.35; // of the window
const SIGHT = 0.12; // of its height
/** What can be pressed has to stay within reach of the laser, and pictures are not drawn out there. */
const NOT_THERE = 'button,a[href],input,select,textarea,[role="button"],[onclick],img,canvas,video,picture,iframe';

export class WorldLabels {
  private readonly votes = new WeakMap<Element, number>();
  private readonly known = new WeakSet<Element>();

  /** `points`: what the page has turned into px in its last frame, `eye`: the size of the picture it draws in VR. */
  constructor(private readonly win: Window & typeof globalThis, private readonly points: () => ReadonlyArray<readonly [number, number, number]>, private readonly eye: () => Size | null) {}

  /** Words and colours. What has a picture behind it, or nothing to show, is left to those who can. */
  private isPlain(el: HTMLElement): boolean {
    return !!(el.textContent ?? '').trim() && [el, ...el.querySelectorAll('*')].slice(0, 20).every((e) => this.win.getComputedStyle(e).backgroundImage === 'none');
  }

  /**
   * The page's own sight, which it moves over its picture to where the next shot goes: with a stick or the mouse, while the view stays. It belongs on
   * the page's line of fire, or it would be beside what is aimed at. Nothing but a small mark, alone in a layer as large as the window.
   */
  private isSight(el: HTMLElement): boolean {
    const { win } = this, { innerWidth: w, innerHeight: h } = win, by = movedLabel(el, win), box = el.parentElement!;
    if (!by || !el.style.transform || by[4] < 0 || by[5] < 0 || by[4] > w || by[5] > h || (el.textContent ?? '').trim() || el.childElementCount > 6 || el.matches(NOT_THERE) || el.querySelector(NOT_THERE)) return false;
    const r = el.getBoundingClientRect(), over = box.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.width > h * SIGHT || r.height > h * SIGHT || Math.abs(r.width - r.height) > 2 || over.width < w * 0.9 || over.height < h * 0.9) return false;
    // It is moved to the place it points at, and stands around that.
    if (Math.abs(r.x + r.width / 2 - over.x - by[4]) > 2 || Math.abs(r.y + r.height / 2 - over.y - by[5]) > 2) return false;
    return win.getComputedStyle(el).pointerEvents === 'none' && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  }

  /** Those that stand for things in the world. `sights`: the page's own sight as well, where there is none of ours. */
  *finding(sights = false): Generator<void, HTMLElement[]> {
    const { win } = this, { innerWidth: w, innerHeight: h, document: doc } = win, points = this.points();
    const sizes = [{ w, h }, this.eye()].filter((s): s is Size => !!s), places = sizes.flatMap((s) => points.map(([x, y]) => [((x + 1) / 2) * s.w, ((1 - y) / 2) * s.h] as const));
    const found: HTMLElement[] = [], aims: HTMLElement[] = [];
    let n = 0;
    for (const el of doc.querySelectorAll<HTMLElement>('[style*="translate"],[style*="left:"]')) {
      if (++n % 20 === 0) yield;
      if (!(el instanceof win.HTMLElement) || el.localName === PANEL_TAG || !el.parentElement) continue;
      if (sights && aims.length < 2 && this.isSight(el)) { aims.push(el); continue; } // of several, none: sparks, snow
      const box = el.parentElement, sure = (this.votes.get(box) ?? 0) >= SURE;
      if (!this.known.has(el) || !sure) {
        const at = places.length ? movedLabel(el, win) : null;
        if (!at || !places.some(([x, y]) => Math.abs(x - at[4]) < NEAR && Math.abs(y - at[5]) < NEAR)) continue;
        if (Math.abs(at[4] - w / 2) < 3 && Math.abs(at[5] - h / 2) < 3) continue; // a crosshair stands there too
        if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        const r = el.getBoundingClientRect();
        if (r.width > w * LARGE || r.height > h * LARGE || el.matches(NOT_THERE) || el.closest('button,a[href]') || el.querySelector(NOT_THERE) || win.getComputedStyle(el).cursor === 'pointer' || !this.isPlain(el)) continue;
        this.votes.set(box, (this.votes.get(box) ?? 0) + 1);
        this.known.add(el);
      }
      if (found.length < MOST) found.push(el);
    }
    return [...(aims.length === 1 ? aims : []), ...found.filter((el) => (this.votes.get(el.parentElement!) ?? 0) >= SURE && !found.some((o) => o !== el && o.contains(el)))];
  }
}
