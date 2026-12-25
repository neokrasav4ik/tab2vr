// Reads the page's HTML interface (menus, HUD) as a list of texts and boxes, and draws it on a canvas.
// Browsers can't render HTML into a texture, so this is a simplified copy: text, buttons, form controls, selection.

import type { Sight } from './freed-mouse';
import { asksName } from './name-field';
import { PageWalk } from './page-walk';
import { denseSide, fillsOf, gradientColor, hasCut, inLetters, shownPart, type Art, type Cut, type PageArt } from './page-art';
import { paintDrawings, withAlpha, type Drawing } from './page-drawings';
import { usedOf } from './hud-extent';
import { overlap } from './hud-pieces';
import { hasNumber, liveNumber, tidy, type LiveNumber } from './live-numbers';
import { isLikelyKey, keyCapOf, makeRoom, type Edit, type Hints } from './hints';

export const PANEL_TAG = 'tab2vr-panel';
/** The attribute of what is under the mouse or the ray on our panel. */
export const LIT = 'data-lit';

export interface Rect { x: number; y: number; w: number; h: number }
export interface TextItem extends Rect {
  text: string;
  color: string;
  style: string; weight: string; size: number; family: string; spacing: number;
  opacity: number;
  /** belongs to the tab2vr panel, not to the page */
  own: boolean;
  /** how much wider than on the page: a longer name of a button */
  grown?: number;
  /** a key in a list of controls: it grows to the left, away from what it does */
  listed?: boolean;
  /** the letter of the keyboard that stood there */
  key?: string;
  /** part of a paragraph: how far to the right that goes */
  edge?: number;
  /** one backing for all of its paragraph: a box of the kind `text` */
  backed?: boolean;
}
export interface Box extends Rect {
  /** text: the backing of a paragraph */
  kind: 'text' | 'plate' | 'button' | 'selected' | 'check' | 'range' | 'bar';
  own: boolean;
  color?: string;
  /** plate, button: how round its corners are, px, and the colour of its edge */
  round?: number;
  edge?: string;
  /** plate: the shape its colour is cut into, its middle counted from the corner of the box */
  cut?: Cut;
  /** what lies over a part of it and lets nothing through */
  without?: Rect[];
  /** checkbox: 0 / 1; slider and bar: 0…1 */
  value?: number;
}
/** `thick`: how much of what is behind it it takes, 0–1. */
export interface Wide extends Box { thick: number }
export interface Layout { width: number; height: number; items: TextItem[]; boxes: Box[]; dialog: boolean; panels?: Panels;
  /** panels over a large part of the window: a menu needs them, a HUD would only darken the game */
  wide?: Wide[];
  /** whose the texts are */
  from?: ReadonlyMap<TextItem | Box, Element>;
  /** texts with a number in them */
  numbers?: LiveNumber[] }

/** Elements that are fading in or out are left out: they flickered. */
const MIN_OPACITY = 0.5;
const SELECTED = '.selected,[aria-selected="true"],[aria-current]:not([aria-current="false"])';
const SKIP = new Set(['script', 'style', 'noscript', 'template', 'option', 'iframe', 'canvas', 'video']);

interface Clip { left: number; top: number; right: number; bottom: number }
/** What an element gets from its ancestors. `absClip` is for its absolutely positioned descendants. */
interface Inherited { opacity: number; clip: Clip | null; absClip: Clip | null }

/** `cover`: CSS selector of what hides everything else on the page while it is there. `hints`: names the buttons of the controllers where the page names keys. */
export function readPageUi(win: Window & typeof globalThis, cover?: string, hints?: Hints): Layout {
  const reading = readingPageUi(win, cover, hints);
  for (;;) { const step = reading.next(); if (step.done) return step.value; }
}

// `coloured`: every element with a colour behind it is shown with that: a bar, the panel under a number.
/** The same in small steps: big pages take longer than there is between two frames of the headset. */
export function* readingPageUi(win: Window & typeof globalThis, cover?: string, hints?: Hints, pinned?: string, bars?: string, plates?: string, coloured = false, without: readonly Element[] = [], art?: PageArt, game?: Element | null): Generator<void, Layout> {
  const doc = win.document;
  const width = win.innerWidth, height = win.innerHeight;
  const out: Layout = { width, height, items: [], boxes: [], dialog: false };
  const range = doc.createRange();
  const memo = new Map<Element, Inherited>();
  const root: Inherited = { opacity: 1, clip: null, absClip: null };

  const inherited = (el: Element | null): Inherited => {
    if (!el || el === doc.body || el === doc.documentElement) return root;
    let v = memo.get(el);
    if (v) return v;
    const node = el.getRootNode();
    const p = inherited(el.parentElement ?? (node instanceof win.ShadowRoot ? node.host : null));
    const cs = win.getComputedStyle(el);
    let clip = cs.position === 'fixed' ? null : cs.position === 'absolute' ? p.absClip : p.clip;
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const r = el.getBoundingClientRect();
      clip = {
        left: Math.max(r.left, clip?.left ?? -Infinity), top: Math.max(r.top, clip?.top ?? -Infinity),
        right: Math.min(r.right, clip?.right ?? Infinity), bottom: Math.min(r.bottom, clip?.bottom ?? Infinity),
      };
    }
    const container = cs.position !== 'static' || cs.transform !== 'none';
    v = { opacity: pinned && el.matches(pinned) ? 0 : p.opacity * (parseFloat(cs.opacity) || 0), clip, absClip: container ? clip : p.absClip };
    memo.set(el, v);
    return v;
  };
  const shown = (r: DOMRect, clip: Clip | null): boolean => {
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < width && r.top < height &&
      (!clip || (x >= clip.left && x <= clip.right && y >= clip.top && y <= clip.bottom));
  };
  const rect = (r: DOMRect): Rect => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });

  /** Texts of the same paragraph, and whether it takes more than one line. */
  const paragraphs = new Map<Element, { items: TextItem[]; wrapped: boolean }>();
  const paragraphOf = (el: Element): { items: TextItem[]; wrapped: boolean } => {
    let block = el;
    while (block.parentElement && block !== doc.body && win.getComputedStyle(block).display === 'inline') block = block.parentElement;
    let p = paragraphs.get(block);
    if (!p) paragraphs.set(block, (p = { items: [], wrapped: false }));
    return p;
  };

  const from = new Map<TextItem | Box, Element>(), panels: Panels = [], wide: Array<[Element, Wide, Box]> = [];
  out.from = from;
  const numbers: LiveNumber[] = out.numbers = [];
  const isUnder = (it: TextItem): boolean => { const el = from.get(it); return !!el && isHidden(win, panels, el, it); };

  const addText = (r: DOMRect, text: string, cs: CSSStyleDeclaration, opacity: number, own: boolean, zoom: number) => {
    // Gradient text is transparent text that shows its background: it gets the colour of that.
    const fill = cs.getPropertyValue('-webkit-text-fill-color') || cs.color;
    out.items.push({
      ...rect(r), text: cs.textTransform === 'uppercase' ? text.toUpperCase() : text,
      color: alphaOf(fill) < 0.1 ? (inLetters(cs) && fillOf(cs)) || '#fff' : fill,
      style: cs.fontStyle, weight: cs.fontWeight, size: Math.min(parseFloat(cs.fontSize) * zoom, r.height), family: cs.fontFamily,
      spacing: (parseFloat(cs.letterSpacing) || 0) * zoom, opacity: Math.round(opacity * 10) / 10, own,
    });
  };

  const editsOf = (raw: string, el: Element): Edit[] => {
    const caught = !!doc.pointerLockElement, listed = hints!.lists(el), cap = listed ? 'yes' : keyCapOf(el, caught);
    const name = cap !== 'no' && (el.localName === 'kbd' || listed || isLikelyKey(raw, cap)) ? hints!.cap(raw, listed || caught) : null;
    if (name) return [{ start: raw.search(/\S/), end: raw.trimEnd().length, text: name }];
    return !caught && el.closest('button,a,[role="button"]') ? [] : hints!.edits(raw);
  };
  /** The last text gets another wording: how much wider is it now? */
  const reword = (before: string, after: string, cs: CSSStyleDeclaration, listed = false) => {
    const item = out.items.at(-1)!;
    item.text = cs.textTransform === 'uppercase' ? after.toUpperCase() : after;
    const k = widthOf(doc, item.text, cs) / (widthOf(doc, cs.textTransform === 'uppercase' ? before.toUpperCase() : before, cs) || 1);
    const w = Math.round(item.w * k);
    if (w !== item.w) item.grown = w - item.w;
    item.w = w;
    if (before.length === 1) item.key = before;
    if (listed) item.listed = true;
  };

  const readText = (node: Text, own: boolean) => {
    const start = out.items.length;
    readWords(node, own);
    if (!own && node.parentElement) for (const item of out.items.slice(start)) from.set(item, node.parentElement);
  };
  const readWords = (node: Text, own: boolean) => {
    const raw = node.data;
    const el = node.parentElement ?? ((node.getRootNode() as ShadowRoot).host as Element | undefined);
    if (!raw.trim() || !el) return;
    range.selectNodeContents(node);
    const rects = range.getClientRects();
    if (!rects.length) return;
    const cs = win.getComputedStyle(el);
    const { opacity, clip } = inherited(el);
    if (cs.visibility !== 'visible' || opacity < MIN_OPACITY) return;
    const edits = own || !hints ? [] : editsOf(raw, el), paragraph = paragraphOf(el), before = out.items.length;
    const together = () => { paragraph.items.push(...out.items.slice(before)); };
    if (rects.length === 1) {
      if (!shown(rects[0]!, clip)) return;
      const text = tidy(raw);
      addText(rects[0]!, text, cs, opacity, own, zoomOf(el));
      if (edits.length) reword(text, tidy(applyEdits(raw, edits)), cs, hints!.lists(el));
      else if (!own && hasNumber(raw)) { const n = liveNumber(node, out.items.at(-1)!, raw, cs.textTransform === 'uppercase'); if (n) numbers.push(n); }
      together();
      return;
    }
    // Wrapped text: word by word.
    paragraph.wrapped = true;
    const edge = Math.max(...[...rects].map((r) => r.right));
    for (const m of raw.matchAll(/\S+/g)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const r = range.getBoundingClientRect();
      if (!shown(r, clip)) continue;
      const end = m.index + m[0].length, inside = edits.filter((e) => e.start < end && e.end > m.index);
      // A name of several words is drawn in the place of the first one.
      if (inside.length && inside.every((e) => e.start < m.index)) {
        if (inside[0]!.end >= end) continue;
        addText(r, m[0].slice(inside[0]!.end - m.index), cs, opacity, own, zoomOf(el));
        continue;
      }
      addText(r, m[0], cs, opacity, own, zoomOf(el));
      if (!inside.length) continue;
      reword(m[0], applyEdits(m[0], inside.map((e) => ({ ...e, start: e.start - m.index, end: Math.min(e.end, end) - m.index }))), cs);
      const item = out.items.at(-1)!;
      range.setStart(node, m.index);
      range.setEnd(node, Math.max(end, inside.at(-1)!.end));
      item.grown = item.w - Math.round(range.getClientRects()[0]?.width ?? r.width); // the words it replaces on this line
      item.edge = edge;
    }
    together();
  };

  /** Words that the page hangs on an element with `::before` and `::after`, on the line of its text: often the key that does what the text says. */
  const readTold = (el: HTMLElement) => {
    if (el.firstChild && el.firstChild.nodeType !== 3 && el.lastChild!.nodeType !== 3) return;
    for (const which of ['::before', '::after'] as const) {
      const cs = win.getComputedStyle(el, which), text = toldBy(cs, el);
      if (!text) continue;
      const first = which === '::before', beside = first ? el.firstChild : el.lastChild;
      if (beside && (beside.nodeType !== 3 || !(beside as Text).data.trim())) continue;
      const of = win.getComputedStyle(el), { opacity, clip } = inherited(el), seen = opacity * +cs.opacity;
      if (/flex|grid/.test(of.display) && /column/.test(of.flexDirection)) continue;
      const zoom = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : zoomOf(el), px = (v: string) => (parseFloat(v) || 0) * zoom;
      const edge = [px(cs.paddingLeft) + px(cs.borderLeftWidth), px(cs.paddingRight) + px(cs.borderRightWidth)] as const, tall = px(cs.paddingTop) + px(cs.paddingBottom) + px(cs.borderTopWidth) + px(cs.borderBottomWidth);
      const own = cs.boxSizing === 'border-box' ? edge[0] + edge[1] : 0, wide = cs.width === 'auto' ? widthOf(doc, text, cs) * zoom : px(cs.width) - own, high = (cs.height === 'auto' ? px(cs.lineHeight) || px(cs.fontSize) * 1.2 : px(cs.height) - (own && tall));
      let at: DOMRect | undefined = el.getBoundingClientRect(), x = at.left + px(of.borderLeftWidth) + px(of.paddingLeft) + px(cs.marginLeft);
      if (beside) {
        range.selectNodeContents(beside);
        const lines = range.getClientRects(), gap = /flex|grid/.test(of.display) ? px(of.columnGap) : 0;
        at = first ? lines[0] : lines[lines.length - 1];
        if (!at) continue;
        x = first ? at.left - gap - px(cs.marginRight) - edge[0] - edge[1] - wide : at.right + gap + px(cs.marginLeft);
      }
      const y = at.top + at.height / 2 - (high + tall) / 2, box = new win.DOMRect(x, y, edge[0] + wide + edge[1], high + tall);
      if (cs.visibility !== 'visible' || seen < MIN_OPACITY || !shown(box, clip)) continue;
      const fill = colorOf(cs) ?? undefined, line = edge[0] && px(cs.borderTopWidth) && cs.borderTopStyle !== 'none' && alphaOf(cs.borderTopColor) > 0.1 ? cs.borderTopColor : undefined;
      const caught = !!doc.pointerLockElement, name = hints && isLikelyKey(text, 'yes') && (caught || !el.closest('button,a,[role="button"]')) ? hints.cap(text, caught) : null;
      if (fill || line) out.boxes.push({ ...rect(box), kind: 'plate', own: false, round: Math.round(Math.min(box.height / 2, px(cs.borderTopLeftRadius))), ...(fill && { color: fill }), ...(line && { edge: line }) });
      addText(new win.DOMRect(x + edge[0], y + tall / 2, wide, high), text, cs, seen, false, zoom);
      if (name) reword(text, name, cs);
    }
  };

  /** An empty element with `::before` and `::after`: a crosshair, the knob of a switch. */
  const readHung = (el: HTMLElement) => {
    const r = el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    if (r.width * r.height > width * height * 0.35) return;
    const hung = hungOn(el, win);
    if (!hung.length) return;
    const { opacity, clip } = inherited(el), [kx, ky] = [w ? r.width / w : 1, h ? r.height / h : 1];
    if (win.getComputedStyle(el).visibility !== 'visible') return;
    for (const { x, y, w: bw, h: bh, fill, line, round, a, turn: [ta, tb, tc, td, te, tf] } of hung) {
      const seen = opacity * a, at = { x: r.x + (ta! * x + te!) * kx, y: r.y + (td! * y + tf!) * ky, width: bw * ta! * kx, height: bh * td! * ky };
      if (Math.abs(tb!) > 0.01 || Math.abs(tc!) > 0.01 || at.width <= 0 || at.height <= 0 || at.width * at.height > width * height * 0.35 || seen < MIN_OPACITY || !shown(new win.DOMRect(at.x, at.y, at.width, at.height), clip)) continue;
      const thin = (c: string) => (seen < 0.95 ? withAlpha(c, Math.round(seen * 10) / 10) : c);
      out.boxes.push({ x: Math.round(at.x), y: Math.round(at.y), w: Math.max(1, Math.round(at.width)), h: Math.max(1, Math.round(at.height)), kind: 'plate', own: false, round: Math.round(round * kx), ...(fill && { color: thin(fill) }), ...(line && { edge: thin(line) }) });
    }
  };

  /** A page may lay a gradient over the whole window, dense at the side where its menu stands. That side is the pane the menu is read on; the rest is only a shadow. */
  const underMenu = (el: HTMLElement, cs: CSSStyleDeclaration): boolean => {
    if (!cs.backgroundImage.includes('linear-gradient(') || cs.visibility !== 'visible' || el.offsetWidth * el.offsetHeight <= width * height * 0.35 || alphaOf(cs.backgroundColor) > 0.1) return false;
    const b = el.getBoundingClientRect(), side = denseSide(cs.backgroundImage, b.width, b.height), { opacity } = inherited(el);
    if (!side || opacity < MIN_OPACITY) return false;
    const x = Math.max(0, b.left + side.x), y = Math.max(0, b.top + side.y), r = Math.min(width, b.left + side.x + side.w), d = Math.min(height, b.top + side.y + side.h);
    let on = 0;
    for (const e of doc.querySelectorAll('button,a[href],[role=button],input,select')) {
      const q = e.getBoundingClientRect(), cx = q.x + q.width / 2, cy = q.y + q.height / 2;
      if (q.width && cx > x && cx < r && cy > y && cy < d && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && ++on >= CHOICES) break;
    }
    if (on < CHOICES) return false;
    const box: Box = { x: Math.round(x), y: Math.round(y), w: Math.round(r - x), h: Math.round(d - y), kind: 'plate', own: false, color: opacity < 0.95 ? withAlpha(side.color, Math.round(opacity * 10) / 10) : side.color };
    out.boxes.push(box);
    if (alphaOf(side.color) * opacity >= FAINT) panels.push({ el, box, dark: alphaOf(side.color) * opacity });
    return true;
  };

  /** What it has of its own: a colour, an edge. Over most of the window it would only darken the game, but it hides what is under it all the same, and a menu is read on it. */
  const readPlate = (el: HTMLElement) => {
    const cs = win.getComputedStyle(el), filling = fillingOf(el, cs, win), color = filling ?? colorOf(cs) ?? (cs.position !== 'static' && el.firstChild && el.offsetWidth * el.offsetHeight <= width * height * 0.35 ? backOf(el, win) : null);
    const edge = filling ? colorOf(cs) ?? undefined : parseFloat(cs.borderTopWidth) && parseFloat(cs.borderBottomWidth) && cs.borderTopStyle !== 'none' && alphaOf(cs.borderTopColor) > 0.1 ? cs.borderTopColor : undefined;
    const smears = blurOf(cs) >= UNREADABLE;
    if (!edge && !smears && !filling && underMenu(el, cs)) return;
    if ((!color && !edge && !smears) || cs.visibility !== 'visible' || cs.display === 'contents' || (!edge && !smears && isShade(el, cs))) return;
    const b = el.getBoundingClientRect(), { opacity, clip } = inherited(el);
    if (opacity < MIN_OPACITY || cutOf(cs.clipPath, b.width, b.height) < MOST) return;
    const [l, t, r, d] = [Math.max(b.left, clip?.left ?? 0), Math.max(b.top, clip?.top ?? 0), Math.min(b.right, clip?.right ?? width), Math.min(b.bottom, clip?.bottom ?? height)];
    if (r - l < 1 || d - t < 1) return;
    const cut = art?.cutOf(el, cs);
    if (cut === null) return; // a shape that isn't known yet: the whole box would be a block of colour in front of the game
    if (cut) {
      if (color && b.width * b.height <= width * height * 0.35) out.boxes.push({ x: l, y: t, w: r - l, h: d - t, kind: 'plate', own: false, color: opacity < 0.95 ? withAlpha(color, Math.round(opacity * 10) / 10) : color, cut: { ...cut, x: (b.left + b.right) / 2 - l, y: (b.top + b.bottom) / 2 - t } });
      return;
    }
    const dark = smears && opacity >= 0.95 ? 1 : color ? alphaOf(color) * opacity : 0;
    const hides = dark >= FAINT && (r - l) * (d - t) > width * height * PANEL && (dark >= 0.85 && b.width * b.height <= width * height * 0.35 || isWhole(cs, smears));
    if (b.width * b.height > width * height * 0.35 || (!color && !edge)) {
      const box: Box = { x: Math.round(l), y: Math.round(t), w: Math.round(r - l), h: Math.round(d - t), kind: 'plate', own: false, round: roundOf(cs, el, b) };
      if (hides) panels.push({ el, box, dark });
      // Behind the game's canvas it can only be seen where the game leaves that free.
      if (!game || el.contains(game) || !isWhole(cs, smears) || !isAbove(win, el, game)) return;
      const lay = (more: Partial<Box>, thick: number) => wide.push([el, { ...box, ...more, thick: thick * opacity }, box]);
      if (smears) lay({ color: withAlpha(GLASS, FROST * opacity) }, FROST);
      if (color || edge) lay({ ...(color && { color: withAlpha(color, opacity) }), ...(edge && { edge: withAlpha(edge, opacity) }) }, color ? alphaOf(color) : 0);
      return;
    }
    const seen = (c: string) => (opacity < 0.95 ? withAlpha(c, Math.round(opacity * 10) / 10) : c);
    out.boxes.push({ x: Math.round(l), y: Math.round(t), w: Math.max(1, Math.round(r - l)), h: Math.max(1, Math.round(d - t)), kind: 'plate', own: false, round: roundOf(cs, el, b), ...(color && { color: seen(color) }), ...(edge && { edge: seen(edge) }) });
    if (hides) panels.push({ el, box: out.boxes.at(-1)!, dark });
  };

  const readElement = (el: Element, own: boolean) => {
    const tag = el.localName;
    const input = tag === 'input' ? (el as HTMLInputElement) : null;
    const button = tag === 'button' || el.getAttribute('role') === 'button' || (input && /^(button|submit|reset)$/.test(input.type));
    const full = bars && !own && el.matches(bars) ? el.firstElementChild : null;
    const plate = !!plates && !own && el.matches(plates);
    const selected = own ? el.hasAttribute(LIT) : el.matches(SELECTED) || el === doc.activeElement;
    if (coloured && !own && !button && !selected && !input && el instanceof win.HTMLElement) { readPlate(el); if (!el.firstChild) readHung(el); readTold(el); return; }
    if (!button && !selected && !plate && !full && !input && tag !== 'select' && tag !== 'textarea') return;
    const r = el.getBoundingClientRect();
    const { opacity, clip } = inherited(el);
    const cs = win.getComputedStyle(el);
    if (cs.visibility !== 'visible' || opacity < MIN_OPACITY || !shown(r, clip)) return;
    // The list of our settings is longer than its window: a button at its edge must not be drawn over what is next to it.
    const seen = own && clip && (button || selected) ? new win.DOMRect(r.left, Math.max(r.top, clip.top), r.width, Math.min(r.bottom, clip.bottom) - Math.max(r.top, clip.top)) : r;
    const box = (kind: Box['kind'], more: Partial<Box> = {}) => out.boxes.push({ ...rect(seen), kind, own, ...more });

    if (plate) {
      const color = colorOf(cs), edge = parseFloat(cs.borderTopWidth) && alphaOf(cs.borderTopColor) > 0.1 ? cs.borderTopColor : undefined;
      if (color || edge) box('plate', { round: roundOf(cs, el, r), ...(color && { color }), ...(edge && { edge }) });
    }
    if (full) box('bar', { color: colorOf(win.getComputedStyle(full)) ?? '#fff', value: Math.round((full.getBoundingClientRect().width / r.width) * 100) / 100 });
    // A focused game container is not a selected menu item.
    if (selected && r.width * r.height < width * height * 0.5 && tag !== 'canvas') box('selected');
    if (button && !plate) {
      const color = coloured ? colorOf(cs) ?? backOf(el, win) : cs.backgroundColor; // of a gradient, its average
      if (color && alphaOf(color) > 0.1 && cutOf(cs.clipPath, r.width, r.height) >= MOST && !(art && hasCut(cs))) box('button', { color, round: roundOf(cs, el, r) });
    }
    if (input) {
      if (input.type === 'checkbox' || input.type === 'radio') box('check', { value: +input.checked });
      else if (input.type === 'range') {
        const min = +input.min || 0, max = input.max === '' ? 100 : +input.max;
        box('range', { value: Math.round(((+input.value - min) / (max - min || 1)) * 1000) / 1000 });
      } else if (input.type !== 'hidden') {
        const text = input.type === 'password' ? '•'.repeat(input.value.length) : input.value || input.placeholder;
        if (text) addText(r, text, cs, opacity, own, zoomOf(el));
      }
    } else if (tag === 'select') {
      addText(r, ((el as HTMLSelectElement).selectedOptions[0]?.text ?? '') + ' ▾', cs, opacity, own, zoomOf(el));
    } else if (tag === 'textarea' && (el as HTMLTextAreaElement).value) addText(r, (el as HTMLTextAreaElement).value, cs, opacity, own, zoomOf(el));
    if (coloured && !own && !input && el instanceof win.HTMLElement) readTold(el);
  };

  const { SHOW_ELEMENT, SHOW_TEXT, FILTER_ACCEPT, FILTER_REJECT } = win.NodeFilter;
  function* walk(start: Node, own: boolean): Generator<void, void> {
    const walker = doc.createTreeWalker(start, SHOW_ELEMENT | SHOW_TEXT, (n) => {
      if (n.nodeType !== 1) return FILTER_ACCEPT;
      const el = n as Element;
      if (SKIP.has(el.localName) || without.includes(el)) return FILTER_REJECT;
      // checkVisibility() is also false for display: contents, whose children are visible.
      return el.checkVisibility() || win.getComputedStyle(el).display === 'contents' ? FILTER_ACCEPT : FILTER_REJECT;
    });
    const steps = new PageWalk(start, walker);
    for (let n: Node | null = start.nodeType === 1 ? start : steps.next(); n; n = steps.next()) {
      yield;
      if (!(n = steps.still(n))) return;
      if (n.nodeType === 3) { readText(n as Text, own); continue; }
      const el = n as Element;
      const texts = out.items.length, boxes = out.boxes.length;
      readElement(el, own);
      if (coloured && !own) for (const it of [...out.items.slice(texts), ...out.boxes.slice(boxes)]) from.set(it, el);
      if (el.shadowRoot) yield* walk(el.shadowRoot, own || el.localName === PANEL_TAG);
      if (!(n = steps.still(n))) return;
    }
  }

  // A modal dialog covers the rest of the page (and holds our panel while it is open).
  const dialogs = [...doc.getElementsByTagName('dialog')].filter((d) => d.open);
  out.dialog = dialogs.length > 0;
  const modal = dialogs.filter((d) => d.matches(':modal')).at(-1);
  const covers = modal || !cover ? [] : [...doc.querySelectorAll(cover)].filter((el) => el.checkVisibility());
  yield;
  for (const el of covers.length ? [...covers, ...doc.getElementsByTagName(PANEL_TAG)] : [modal ?? doc.body]) yield* walk(el, false);
  if (panels.length) {
    out.panels = panels;
    yield;
    out.items = out.items.filter((i) => !isUnder(i));
    out.boxes = out.boxes.filter((b) => { const el = from.get(b); return !el || !isGone(win, panels, el, b); });
    for (const b of out.boxes) {
      const el = from.get(b), over = el ? coveredBy(win, panels, el, b) : [];
      if (over.length) b.without = over;
    }
  }
  if (wide.length) out.wide = wide.filter(([el, , at]) => !isGone(win, panels, el, at)).map(([, box]) => box);
  if (hints) out.items = joinSticks(out.items, hints);
  makeRoom(out.items, width);
  for (const { items, wrapped } of paragraphs.values()) if (wrapped) backTogether(items.filter((i) => out.items.includes(i)), out.boxes);
  return out;
}

/** A backing behind each word makes a long text hard to read. */
export function backTogether(items: TextItem[], boxes: Box[]): void {
  const [first] = items;
  if (items.length < 2 || !first) return;
  const x = Math.min(...items.map((i) => i.x)), y = Math.min(...items.map((i) => i.y));
  boxes.push({ kind: 'text', own: first.own, color: first.color, x, y, w: Math.max(...items.map((i) => i.x + i.w)) - x, h: Math.max(...items.map((i) => i.y + i.h)) - y });
  for (const i of items) i.backed = true;
}

/** Four pictures of keys in a row, W A S D, are one stick. */
export function joinSticks(items: TextItem[], hints: Pick<Hints, 'stick'>): TextItem[] {
  const out: TextItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const n = [4, 2].find((k) => i + k <= items.length && items.slice(i, i + k).every((t) => t.key) && hints.stick(items.slice(i, i + k).map((t) => t.key!)));
    if (!n) { out.push(items[i]!); continue; }
    const run = items.slice(i, i + n), first = run[0]!, text = hints.stick(run.map((t) => t.key!))!;
    const left = Math.min(...run.map((t) => t.x)), right = Math.max(...run.map((t) => t.x + t.w - (t.grown ?? 0)));
    const w = Math.round((first.w * text.length) / first.text.length);
    out.push({ ...first, text: first.text === first.text.toUpperCase() ? text.toUpperCase() : text, x: left, w, grown: w - (right - left) });
    i += n - 1;
  }
  return out;
}


export function applyEdits(text: string, edits: Edit[]): string {
  return [...edits].reverse().reduce((s, e) => s.slice(0, e.start) + e.text + s.slice(e.end), text);
}

let ruler: CanvasRenderingContext2D | null = null;
function widthOf(doc: Document, text: string, cs: CSSStyleDeclaration): number {
  ruler ??= doc.createElement('canvas').getContext('2d');
  if (!ruler) return text.length;
  ruler.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  return ruler.measureText(text).width + (parseFloat(cs.letterSpacing) || 0) * text.length;
}

/** CSS zoom: sizes in computed styles don't include it, rectangles do. */
function zoomOf(el: Element): number { return (el as { currentCSSZoom?: number }).currentCSSZoom ?? 1; }

export function alphaOf(color: string): number {
  if (color === 'transparent') return 0;
  const m = /^rgba\(.*,\s*([\d.]+)\)$/.exec(color) ?? /\/\s*([\d.]+)\)$/.exec(color);
  return m ? +m[1]! : 1;
}

/** How much an element blurs what is behind it, px. */
export function blurOf(cs: Pick<CSSStyleDeclaration, 'backdropFilter'>): number { return parseFloat(/blur\(([\d.]+)px\)/.exec(cs.backdropFilter ?? '')?.[1] ?? '0'); }
/** Frosted glass: the game can't be blurred behind it, so this lets little of it through instead. Its own tint comes over it. */
const GLASS = 'rgb(16,19,26)', FROST = 0.85;

/** The same all over: the sight of a rifle, dark around a clear middle, takes the whole window too. */
export function isWhole(cs: Pick<CSSStyleDeclaration, 'backgroundColor' | 'backgroundImage' | 'maskImage'>, smears = false): boolean {
  if (cs.maskImage && cs.maskImage !== 'none') return false;
  if (smears || alphaOf(cs.backgroundColor) >= FAINT) return true;
  const stops = cs.backgroundImage.match(/rgba?\([^)]+\)|transparent/g) ?? [];
  return stops.length > 0 && stops.every((c) => alphaOf(c) >= FAINT);
}
const FAINT = 0.3; // a thinner layer counts for nothing
const LEFT = 0.3; // of the light of what is under several layers: less can hardly be read on a monitor
const UNREADABLE = 4; // px: letters behind it are only a smear

/** The panels of the page that darken what is behind them. `dark`: how much of it they take, 1 for frosted glass. Menus often lay two or three thin ones over each other. */
export type Panels = Array<{ el: Element; box: Rect; dark: number }>;
/** What a filled panel hides from the eyes is not on the screen either. The page may let the mouse through it, so that it cannot be asked what is on top. */
export function isHidden(win: Window, panels: Panels, el: Element, at: Rect): boolean {
  const x = at.x + at.w / 2, y = at.y + at.h / 2;
  const over = panels.filter(({ el: p, box: b }) => b !== at && x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h && !p.contains(el) && !el.contains(p));
  const left = (of: Panels) => of.reduce((n, { dark }) => n * (1 - dark), 1) <= LEFT + 1e-6;
  return left(over) && left(over.filter((p) => isAbove(win, p.el, el))); // asking what is above takes the most time
}
/** The same for a card or a picture: when a window covers its middle, but not all of it, the rest is still to be seen. */
export function isGone(win: Window, panels: Panels, el: Element, at: Rect): boolean {
  return isHidden(win, panels.filter(({ box: b, dark }) => dark < SOLID || !(at.x < b.x - REST || at.y < b.y - REST || at.x + at.w > b.x + b.w + REST || at.y + at.h > b.y + b.h + REST)), el, at);
}
/** The panels that lie over a part of it and let nothing through: a window over the cards of a menu. That part is not on the screen either. */
export function coveredBy(win: Window, panels: Panels, el: Element, at: Rect): Rect[] {
  return panels.filter(({ el: p, box: b, dark }) => dark >= SOLID && b !== at && b.x < at.x + at.w && b.x + b.w > at.x && b.y < at.y + at.h && b.y + b.h > at.y &&
    !p.contains(el) && !el.contains(p) && isAbove(win, p, el)).map(({ box: { x, y, w, h } }) => ({ x, y, w, h }));
}
const SOLID = 0.85; // of what is behind it
const REST = 4; // px: a thinner edge is not worth drawing
const PANEL = 0.04; // of the window: a smaller one is a bar or a button

/** Is `a` painted over `b`? Neither holds the other. */
export function isAbove(win: Window, a: Element, b: Element): boolean {
  let top: Element | null = a;
  while (top && !top.contains(b)) top = top.parentElement;
  // Where it stands among all that is in the ancestor of both: the outermost element with a level of its own counts.
  const level = (el: Element): number => {
    let z = -0.5; // in the flow: under everything that has a place of its own
    for (let e: Element | null = el; e && e !== top; e = e.parentElement) {
      const cs = win.getComputedStyle(e), placed = cs.position !== 'static', parent = e.parentElement && win.getComputedStyle(e.parentElement).display;
      if (cs.zIndex !== 'auto' && (placed || /flex|grid/.test(parent ?? ''))) z = +cs.zIndex;
      else if (cs.opacity !== '1' || cs.transform !== 'none' || cs.filter !== 'none' || cs.isolation === 'isolate' || cs.position === 'fixed') z = 0;
      else if (placed && z === -0.5) z = 0;
    }
    return z;
  };
  const [la, lb] = [level(a), level(b)];
  return la !== lb ? la > lb : !!(b.compareDocumentPosition(a) & 4); // DOCUMENT_POSITION_FOLLOWING
}

/** The colour of what is behind the contents of an element. */
function colorOf(cs: CSSStyleDeclaration): string | null { return inLetters(cs) ? null : fillOf(cs); }
function fillOf(cs: CSSStyleDeclaration): string | null {
  return alphaOf(cs.backgroundColor) > 0.1 ? cs.backgroundColor : gradientColor(fillsOf(cs));
}

/** How much of its box a shape that is cut out as a polygon takes, 0–1. A corner of a sheet must not be shown as a whole rectangle. */
export function cutOf(clipPath: string, w: number, h: number): number {
  const inner = /^polygon\((?:(?:nonzero|evenodd)\s*,\s*)?(.*)\)$/.exec(clipPath)?.[1];
  if (!inner || !w || !h) return 1;
  const px = (v: string, whole: number) => [...v.replace(/^calc\(|\)$/g, '').matchAll(/([+-]?)\s*(-?[\d.]+)(px|%)?/g)].reduce((n, [, sign, x, unit]) => n + (sign === '-' ? -1 : 1) * (unit === '%' ? (+x! / 100) * whole : +x!), 0);
  const at = inner.split(/,\s*/).map((p) => p.match(/calc\([^)]*\)|[^\s]+/g) ?? []).map(([x = '0', y = '0']) => [px(x, w), px(y, h)] as const);
  const twice = at.reduce((sum, [x, y], i) => { const [nx, ny] = at[(i + 1) % at.length]!; return sum + x * ny - nx * y; }, 0);
  return Math.min(1, Math.abs(twice) / 2 / (w * h));
}
const MOST = 0.7; // of its box: cut corners and slanted sides are still a button

/** Nothing but a shadow that fades away, in a corner or along an edge: one colour all over would be a pane in front of the game. */
const isShade = (el: Element, cs: CSSStyleDeclaration): boolean => !el.hasChildNodes() && alphaOf(cs.backgroundColor) <= 0.1 && /gradient\(.*rgba\([^)]*, 0\)/.test(cs.backgroundImage);

/** A shape that is cut out can't have a border: pages lay a slightly smaller one of another colour over it, and what is left to see is an edge. */
export function fillingOf(el: Element, cs: CSSStyleDeclaration, win: Pick<Window, 'getComputedStyle'>): string | null {
  if (!cs.clipPath || cs.clipPath === 'none') return null;
  for (const which of ['::before', '::after']) {
    const over = win.getComputedStyle(el, which);
    if (over.content === 'none' || over.position !== 'absolute' || parseFloat(over.opacity) < 0.9) continue;
    if (parseFloat(over.width) < parseFloat(cs.width) * 0.8 || parseFloat(over.height) < parseFloat(cs.height) * 0.8) continue;
    const color = colorOf(over);
    if (color && alphaOf(color) > 0.5) return color;
  }
  return null;
}

/** The words of a `::before` or `::after` that stands in the line. Icons have no letters, and what is placed by itself is an ornament more often than not. */
function toldBy(cs: CSSStyleDeclaration, el: Element): string | null {
  const m = /^"((?:[^"\\]|\\.)*)"$|^attr\(([\w-]+)\)$/.exec(cs.content);
  if (!m || cs.display === 'none' || !/^(?:static|relative)$/.test(cs.position)) return null;
  const text = tidy((m[2] ? el.getAttribute(m[2]) ?? '' : m[1]!).replace(/\\(.)/g, '$1'));
  return /[\p{L}\p{N}]/u.test(text) && !/\p{Co}/u.test(text) ? text : null;
}

/** What a page hangs on an element with `::before` and `::after`: a box of its own, without words. Crosshairs are often nothing else. */
export interface Hung { /** px of the element, from its edge */ x: number; y: number; w: number; h: number; fill?: string; line?: string; /** px, of the line */ wide: number; round: number; /** a b c d e f, around its own point */ turn: number[]; a: number; z: number }
export function hungOn(el: Element, win: Pick<Window, 'getComputedStyle'>): Hung[] {
  const out: Hung[] = [], px = (v: string) => parseFloat(v) || 0;
  for (const which of ['::before', '::after']) {
    const cs = win.getComputedStyle(el, which);
    if (!/^["']["']$/.test(cs.content) || cs.position !== 'absolute' || cs.display === 'none' || cs.visibility !== 'visible' || +cs.opacity < MIN_OPACITY) continue;
    const line = px(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && alphaOf(cs.borderTopColor) > 0.1 ? cs.borderTopColor : undefined, fill = colorOf(cs) ?? undefined;
    const inner = cs.boxSizing === 'border-box', more = (a: string, b: string, c: string, d: string) => (inner ? 0 : px(a) + px(b) + px(c) + px(d));
    const w = px(cs.width) + more(cs.borderLeftWidth, cs.borderRightWidth, cs.paddingLeft, cs.paddingRight), h = px(cs.height) + more(cs.borderTopWidth, cs.borderBottomWidth, cs.paddingTop, cs.paddingBottom);
    if ((!line && !fill) || w < 0.5 || h < 0.5) continue;
    const of = win.getComputedStyle(el), x = px(of.borderLeftWidth) + px(cs.left) + px(cs.marginLeft), y = px(of.borderTopWidth) + px(cs.top) + px(cs.marginTop);
    const corner = cs.borderTopLeftRadius, m = /^matrix\(([^)]*)\)$/.exec(cs.transform)?.[1]!.split(',').map(Number) ?? [1, 0, 0, 1, 0, 0], [ox = w / 2, oy = h / 2] = cs.transformOrigin.split(' ').map(px);
    const [a, b, c, d, e, f] = m as [number, number, number, number, number, number], [cx, cy] = [x + ox, y + oy];
    out.push({ x, y, w, h, ...(fill && { fill }), ...(line && { line }), wide: px(cs.borderTopWidth), round: Math.min(w / 2, h / 2, corner.endsWith('%') ? (px(corner) / 100) * Math.min(w, h) : px(corner)), turn: [a, b, c, d, cx + e - a * cx - c * cy, cy + f - b * cx - d * cy], a: +cs.opacity, z: parseInt(cs.zIndex) || 0 });
  }
  return out;
}

/** The colour that an element without one gets from a `::before` or `::after` laid under its words, all over it: that is how pages make slanted buttons, or two colours that fade into each other. */
export function backOf(el: Element, win: Pick<Window, 'getComputedStyle'>): string | null {
  const w = (el as HTMLElement).offsetWidth, h = (el as HTMLElement).offsetHeight;
  const all = hungOn(el, win).filter(({ fill, a, turn: [kx, b, , ky], ...of }) => fill && alphaOf(fill) * a > 0.5 && Math.abs(b!) < 0.01 && of.w * kx! >= w * 0.8 && of.h * ky! >= h * 0.8);
  const top = all.reduce<Hung | null>((over, one) => (over && over.z > one.z ? over : one), null);
  return top && (top.a < 0.95 ? withAlpha(top.fill!, Math.round(top.a * 10) / 10) : top.fill!);
}

/** Its corners, px of the page: the element may be shown larger or smaller than it is. */
function roundOf(cs: CSSStyleDeclaration, el: Element, r: { width: number; height: number }): number {
  const v = cs.borderTopLeftRadius, n = parseFloat(v) || 0;
  return Math.round(v.includes('%') ? (Math.min(r.width, r.height) * n) / 100 : n * (r.width / ((el as HTMLElement).offsetWidth || r.width)));
}

function lightOf(color: string): number {
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
  return m ? 0.3 * +m[1]! + 0.6 * +m[2]! + 0.1 * +m[3]! : 255;
}
/** A strong red is meant for a dark ground. */
const isDark = (color: string): boolean => lightOf(color) < 90 && !/^rgba?\((?:1[5-9]|2\d)\d,/.test(color);
/** Grey words straight on the game are meant to be hardly noticed. A light strip behind them would be the brightest thing in a night: they get a dark one like the others, and are a bit lighter. */
function quiet(color: string): string | null {
  const light = lightOf(color), [r = 0, g = 0, b = 0] = color.match(/\d+/g)?.map(Number) ?? [];
  if (light < 60 || light >= 90 || Math.max(r, g, b) - Math.min(r, g, b) > 40) return null;
  const k = 135 / light;
  return `rgb(${[r, g, b].map((c) => Math.min(255, Math.round(c * k))).join(',')})`;
}

export type ScreenState = 'menu' | 'hud' | 'empty';
/** `clip`: the part of it that shows, when it doesn't fit its scrolling container. `src`: of an image, which looks the same until that changes.
 * `hole`: a square in the middle of a canvas that is left out, a fraction of its height. */
export interface Picture extends Rect { canvas: HTMLCanvasElement | HTMLImageElement; clip?: Rect; src?: string; hole?: number; /** a canvas that is the face of a button (a map to press, a card with a car): the colour of the button goes behind it */ face?: true; /** parts of the page where it is not shown */ without?: Rect[]; /** the part of the image that shows, its own pixels */ from?: Rect; /** its corners, px */ round?: number; /** a canvas that has been looked at: another number, another picture */ version?: number; /** a colour over it */ shade?: string; /** the colour under it, and how the page mixes the two */ tint?: Art['tint']; /** a background: under everything else */ behind?: boolean; /** the only colour of an icon */ ink?: string; /** the page's colour behind it */ back?: string; /** how much of it the page lets show, if not all */ opacity?: number }
export interface Content { state: ScreenState; items: TextItem[]; boxes: Box[]; pictures?: Picture[]; drawings?: Drawing[]; /** under everything else */ wide?: Wide[] }

const VIEW_PAD = 12;
const BAR_GAP = 8;
/** How far above its place on the page our row of buttons is shown in VR: there it would cover the page's own HUD and menus. */
export function barShiftOf(bar: { bottom: number; height: number } | null): number { return bar?.height ? Math.round(bar.bottom) + BAR_GAP : 0; }
/** The room it takes there. Not the same: inside a dialog of the page the row may lie far from the top. */
export function barRoomOf(bar: { height: number } | null): number { return bar?.height ? Math.round(bar.height) + BAR_GAP * 2 : 0; }

/**
 * Where the cursor of the mouse is shown, px. The mouse can't leave the page, so what is above the page is reached through the place
 * where the row really is, and through everything above that: a mouse pushed up to the edge stays on the row.
 */
export function cursorY(mouse: { x: number; y: number }, bar: { left: number; right: number; top: number; bottom: number } | null, shift: number): number {
  if (!shift || !bar || mouse.x < bar.left || mouse.x > bar.right || mouse.y > bar.bottom) return mouse.y;
  return Math.max(mouse.y, (bar.top + bar.bottom) / 2) - shift;
}

/** Our row of buttons above the page's top edge. */
export function liftOwn(c: Content, shift: number): Content {
  const lift = <T extends Rect & { own: boolean }>(list: T[]) => list.map((i) => (i.own ? { ...i, y: i.y - shift } : i));
  return { ...c, items: lift(c.items), boxes: lift(c.boxes) };
}

/** Our row of buttons in its own place: nothing of the page shows through it. */
export function withoutUnder(c: Content, bar: { left: number; right: number; top: number; bottom: number }): Content {
  const clear = <T extends Rect & { own: boolean }>(list: T[]) => list.filter((i) => i.own || i.x >= bar.right || i.x + i.w <= bar.left || i.y >= bar.bottom || i.y + i.h <= bar.top || i.w > bar.right - bar.left);
  return { ...c, items: clear(c.items), boxes: clear(c.boxes) };
}

const STANDS = 600, AFTER_SHOT = 500; // ms

/**
 * What the page has in its middle to aim with, out of small pieces of the page: ours is in the world, where the hand aims. It is there also
 * when nobody shoots. What comes for a moment after a shot tells of a hit, and stays.
 */
export class OwnAim {
  /** ms: the last time a trigger was pulled. */
  shotAt = -Infinity;
  private since = new Map<string, number>();
  private readonly known = new Set<string>();

  /** `hole`: a square in the middle, a fraction of the height. */
  without(c: Content, page: { width: number; height: number }, hole: number, now: number): Content {
    const a = (page.height * hole) / 2, [x, y] = [page.width / 2, page.height / 2], seen = new Map<string, number>();
    const aims = (r: Rect, kind: string) => {
      if (r.x < x - a || r.x + r.w > x + a || r.y < y - a || r.y + r.h > y + a) return false;
      // A crosshair opens and closes, and changes its colour: its pieces keep their size and their side.
      const dx = r.x + r.w / 2 - x, dy = r.y + r.h / 2 - y, side = Math.hypot(dx, dy) < 2 ? 'middle' : (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8;
      const key = [kind, side, Math.round(r.w / 2), Math.round(r.h / 2)].join();
      const from = Math.max(this.since.get(key) ?? now, this.shotAt + AFTER_SHOT);
      seen.set(key, this.since.get(key) ?? now);
      if (now - from >= STANDS) this.known.add(key);
      return this.known.has(key);
    };
    const without: Content = {
      ...c,
      items: c.items.filter((i) => i.own || !/^[^\p{L}\p{N}]{1,2}$/u.test(i.text) || !aims(i, i.text)),
      boxes: c.boxes.filter((b) => b.own || b.kind !== 'plate' || !aims(b, 'plate')),
      ...(c.pictures && { pictures: c.pictures.filter((p) => !aims(p, 'picture')) }),
      ...(c.drawings && { drawings: c.drawings.filter((d) => !aims(d, 'drawing')) }),
    };
    this.since = seen;
    return without;
  }
}

/** The part of the page to show, px: the settings fill the whole screen, however large the window is. `strip`: room above the page. */
export function viewOf(l: Layout, settings: { left: number; top: number; width: number; height: number } | null, strip = 0): Rect {
  if (!settings?.width || !settings.height) return { x: 0, y: -strip, w: l.width, h: l.height + strip };
  return {
    x: Math.round(settings.left) - VIEW_PAD, y: Math.round(settings.top) - VIEW_PAD,
    w: Math.round(settings.width) + VIEW_PAD * 2, h: Math.round(settings.height) + VIEW_PAD * 2,
  };
}

/** Is any of these elements on the page and visible? */
export function anyVisible(doc: Document, selector: string): boolean {
  return [...doc.querySelectorAll(selector)].some((el) => el.checkVisibility());
}

/** Canvases, images, icons (svg) and elements with a picture behind them that the profile wants to see on the screen. `within`: only those inside elements that match it. Yields after each. */
export function* readingPictures(doc: Document, selector: string | readonly Element[], within?: string, hole?: number, art?: PageArt, panels?: Panels): Generator<void, Picture[]> {
  const out: Picture[] = [], clips: Clips = new Map();
  // A page may keep hundreds of icons in menus that are closed: they are not even looked at.
  const open = within && typeof selector === 'string' ? [...doc.querySelectorAll(within)].filter((el) => el.checkVisibility()) : null;
  const all = open ? new Set(open.flatMap((el) => [...(el.matches(selector as string) ? [el] : []), ...el.querySelectorAll(selector as string)])) : typeof selector === 'string' ? doc.querySelectorAll(selector) : selector;
  yield;
  for (const el of all) {
    const pictures = pictureOf(el as HTMLElement, doc, clips, hole, art);
    // The dark disc under the lines of a map is often a style of the page. Over the whole window it would only shade the world.
    if (typeof selector !== 'string' && !fills(el.getBoundingClientRect(), doc)) {
      const back = colorOf(doc.defaultView!.getComputedStyle(el));
      if (back) for (const p of pictures) p.back = back;
    }
    if (panels?.length) for (const p of pictures) {
      const over = coveredBy(doc.defaultView!, panels, el, p);
      if (over.length) p.without = [...(p.without ?? []), ...over];
    }
    out.push(...pictures);
    yield;
  }
  return out;
}

function pictureOf(el: HTMLElement, doc: Document, clips: Clips, hole?: number, art?: PageArt): Picture[] {
  if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return [];
  const box = el.getBoundingClientRect();
  if (el.localName !== 'canvas') {
    const found = el.localName === 'img' ? imageOf(el as HTMLImageElement, doc) : art?.of(el);
    return found && box.width && box.height ? clipped(el, { ...found, ...placeOf(box), ...rounded(el, box) }, clips) : [];
  }
  const canvas = el as HTMLCanvasElement;
  if (!canvas.width || !canvas.height) return [];
  const used = usedOf(canvas), own = fills(box, doc) ? unstretched(box, used) : null;
  const picture: Picture = { canvas, ...placeOf(own ?? box), ...rounded(el, box) }, opacity = shownOf(el);
  if (used.width < canvas.width || used.height < canvas.height) picture.from = { x: 0, y: 0, w: used.width, h: used.height };
  if (opacity < 1) picture.opacity = opacity;
  if (hole) picture.hole = hole;
  const button = own ? null : el.closest<HTMLElement>('button, [role="button"]');
  if (button) {
    picture.face = true;
    // A round button cuts what is in it.
    const cs = doc.defaultView!.getComputedStyle(button);
    if (!picture.round && cs.overflow !== 'visible') Object.assign(picture, rounded(button, box));
  }
  // Half of an eye may be half a pixel short of the canvas: what the page never wipes there would show as a line along the edge.
  return clipped(el, picture, clips, own ? { x: picture.x + 1, y: picture.y + 1, w: picture.w - 2, h: picture.h - 2 } : undefined);
}

/** How much of an element shows through what it is in: 0 to 1. */
export function shownOf(el: Element): number {
  let all = 1;
  for (let e: Element | null = el; e; e = e.parentElement) all *= +el.ownerDocument.defaultView!.getComputedStyle(e).opacity;
  return Math.round(all * 20) / 20; // one that fades is not drawn anew for every little step
}

const placeOf = (r: { left: number; top: number; width: number; height: number }): Rect => ({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) });

function rounded(el: HTMLElement, box: DOMRect): { round?: number } {
  const round = el.localName === 'svg' ? 0 : roundOf(el.ownerDocument.defaultView!.getComputedStyle(el), el, box);
  return round ? { round } : {};
}

function clipped(el: Element, picture: Picture, clips: Clips, usual?: Rect): Picture[] {
  const clip = clipOf(el, picture, clips) ?? usual;
  if (clip) picture.clip = clip;
  return clip && (clip.w <= 0 || clip.h <= 0) ? [] : [picture];
}

function imageOf(img: HTMLImageElement, doc: Document): Pick<Picture, 'canvas' | 'src' | 'from'> | null {
  if (!img.width || !img.height || !isDrawable(img, doc)) return null;
  const { objectFit, objectPosition } = doc.defaultView!.getComputedStyle(img);
  const from = objectFit === 'cover' ? shownPart({ w: img.width, h: img.height }, { w: img.naturalWidth, h: img.naturalHeight }, 'cover', objectPosition) : undefined;
  return { canvas: img, src: img.currentSrc, ...(from && { from }) };
}

const fills = (r: DOMRect, doc: Document) => r.width >= doc.documentElement.clientWidth - 1 && r.height >= doc.documentElement.clientHeight - 1;

/** In VR the page may lay out its full-window canvas for the shape of an eye, while its place on the page keeps the shape of the window. Null: they have the same shape. */
export function unstretched(box: { left: number; top: number; width: number; height: number }, own: { width: number; height: number }): { left: number; top: number; width: number; height: number } | null {
  if (Math.abs((own.width * box.height) / (own.height * box.width) - 1) < 0.02) return null;
  const k = Math.min(box.width / own.width, box.height / own.height), [width, height] = [own.width * k, own.height * k];
  return { left: box.left + (box.width - width) / 2, top: box.top + (box.height - height) / 2, width, height };
}

const OVER = 2; // pixels
/** Keeps a canvas free of the gradients the page draws across its whole width to darken the edges of the view:
 * on a screen in the air they are dark bars. `over`: also those that reach over an edge of it, for they would end there as if cut off.
 * Returns what undoes it. */
export function withoutShades(canvas: HTMLCanvasElement, over = false): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const fill = ctx.fillRect;
  ctx.fillRect = function (x, y, w, h) {
    if (typeof this.fillStyle === 'object' && 'addColorStop' in this.fillStyle) {
      const { a, b, c, d, e, f } = this.getTransform();
      if (Math.abs(w * a) >= usedOf(canvas).width - 1) return;
      const xs = [x, x + w].map((v) => a * v + e), ys = [y, y + h].map((v) => d * v + f);
      if (over && !b && !c && (Math.min(...xs) < -OVER || Math.min(...ys) < -OVER || Math.max(...xs) > canvas.width + OVER || Math.max(...ys) > canvas.height + OVER)) return;
    }
    fill.call(this, x, y, w, h);
  };
  return () => { delete (ctx as Partial<CanvasRenderingContext2D>).fillRect; };
}

/** An image of another site would make our screen unreadable for WebGL. */
function isDrawable(img: HTMLImageElement, doc: Document): boolean {
  return img.complete && img.naturalWidth > 0 && (img.currentSrc.startsWith('data:') || new URL(img.currentSrc, doc.baseURI).origin === doc.location.origin);
}

/** What each container leaves of its contents, edges: left, top, right, bottom. Null: all of it. */
type Clips = Map<Element, readonly [number, number, number, number] | null>;

function clipsOf(e: Element | null, clips: Clips): readonly [number, number, number, number] | null {
  if (!e || e === e.ownerDocument.body) return null;
  const known = clips.get(e);
  if (known !== undefined) return known;
  let edges = clipsOf(e.parentElement, clips);
  if (e.ownerDocument.defaultView!.getComputedStyle(e).overflow !== 'visible') {
    const b = e.getBoundingClientRect();
    edges = edges ? [Math.max(edges[0], b.left), Math.max(edges[1], b.top), Math.min(edges[2], b.right), Math.min(edges[3], b.bottom)] : [b.left, b.top, b.right, b.bottom];
  }
  clips.set(e, edges);
  return edges;
}

/** What the page's containers leave of it. Undefined: all of it. */
function clipOf(el: Element, r: Rect, clips: Clips): Rect | undefined {
  const edges = clipsOf(el.parentElement, clips);
  if (!edges) return undefined;
  const left = Math.max(r.x, edges[0]), top = Math.max(r.y, edges[1]), right = Math.min(r.x + r.w, edges[2]), bottom = Math.min(r.y + r.h, edges[3]);
  const clip = { x: Math.round(left), y: Math.round(top), w: Math.round(right - left), h: Math.round(bottom - top) };
  return clip.w >= r.w && clip.h >= r.h ? undefined : clip;
}

const POINTS = [[0.5, 0.5], [0.3, 0.3], [0.5, 0.3], [0.7, 0.3], [0.3, 0.5], [0.7, 0.5], [0.3, 0.7], [0.5, 0.7], [0.7, 0.7]] as const;

const SETTING = 'input[type="range"],input[type="checkbox"],input[type="radio"],select';
const BACK = /^\s*(?:[×✕✖⨯]|(?:close|back|done|return|cancel|apply|save|ok|назад|закрыть|готово|отмена|сохранить|вернуться|zurück|schließen|fertig|retour|fermer|volver|cerrar|listo)(?![\p{L}]))/iu;

const GO = /^\s*(?:start|play|resume|continue|new game|begin|enter|deploy|старт|начать|играть|продолжить|новая игра|в игру|spielen|starten|weiter|fortsetzen|jouer|commencer|continuer|reprendre|jugar|empezar|comenzar|continuar|iniciar|jogar)(?![\p{L}])/iu;
const WORD = /\p{L}{2}/u;
/** What a button says, without the key of a pad or a keyboard that the page has drawn in front of it in a piece of its own: "A" and "Start from here". */
function saysOf(b: Element): string {
  const all = b.textContent ?? '';
  let first: Node = b;
  while (first.nodeType === 1) {
    const next = [...first.childNodes].find((n) => (n.nodeType === 1 || n.nodeType === 3) && n.textContent?.trim());
    if (!next) return all;
    first = next;
  }
  const key = first.parentNode === b ? '' : first.textContent!.trim();
  return key && key.length < 3 && WORD.test(all.trim().slice(key.length)) ? all.trim().slice(key.length) : all;
}
const AGAIN = /(?<!\p{L})(?:again|re-?start|retry|rematch|next (?:level|race|round|stage|track|mission|lap)|new (?:game|run|race)|ещ[её] раз|заново|nochmal|rejouer|otra vez|de novo)(?!\p{L})/iu;
/** The result, somewhere at the side: a panel with something to read, and a button to go on with. */
function isResult(win: Window & typeof globalThis, button: Element, width: number, height: number): boolean {
  for (let el = button.parentElement; el && el !== win.document.body; el = el.parentElement) {
    if (alphaOf(win.getComputedStyle(el).backgroundColor) < 0.5) continue;
    const r = el.getBoundingClientRect(), pressed = [...el.querySelectorAll('button,a[href],[role="button"]')].reduce((n, b) => n + (b.textContent ?? '').trim().length, 0);
    return r.width * r.height > width * height * 0.03 && r.height > button.getBoundingClientRect().height * 2.5 && (el.textContent ?? '').trim().length - pressed > 20;
  }
  return false;
}

/** One back, one on, and a button that takes what is shown: the player chooses the car or the hero, who stands in the game's own picture. Nobody does that while playing. */
function picksOne(buttons: Element[], usable: (el: Element) => boolean): boolean {
  const has = (is: RegExp): boolean => buttons.some((b) => (is.test(saysOf(b)) || is.test(b.getAttribute('aria-label') ?? '')) && usable(b));
  return has(NEXT) && has(PREVIOUS) && buttons.some((b) => (GO.test(saysOf(b)) || TAKE.test(saysOf(b))) && usable(b));
}
const NEXT = /^\s*(?:next(?!\p{L})|след|[❯›»▶►→>]\s*$)/iu, PREVIOUS = /^\s*(?:prev|пред|[❮‹«◀◄←<]\s*$)/iu;
const TAKE = /^\s*(?:race|drive|ride|fly|fight|launch|select|choose|confirm|гонка|ехать|выбрать|в бой)(?!\p{L})/iu;

/** A title beside the game's picture: a large part of the window that keeps the mouse from the game, with the button that starts it and another as large, however they stand. */
function isTitle(win: Window & typeof globalThis, start: Element, others: Array<{ b: Element; r: DOMRect }>, width: number, height: number): boolean {
  const tall = (r: DOMRect): boolean => r.height >= height * LIST.tall;
  if (!tall(start.getBoundingClientRect())) return false;
  let card = start.parentElement;
  while (card && !/^(?:fixed|absolute)$/.test(win.getComputedStyle(card).position)) card = card.parentElement;
  if (!card || card === win.document.body || card.querySelector('canvas') || win.getComputedStyle(card).pointerEvents === 'none') return false;
  const { width: w, height: h } = card.getBoundingClientRect();
  return w * h > width * height * TITLE && others.some(({ b, r }) => card.contains(b) && tall(r));
}
const TITLE = 0.15; // of the window

const ROWS = 0.04; // of the window: a row of small buttons at the edge of a game takes less
const BROAD = 0.2; // of the window: two buttons as large as this leave nothing to play with, wherever they stand
/** What lies over all of the game, seen or not, and keeps the mouse from it. */
function sheetOf(win: Window & typeof globalThis, width: number, height: number): Element | null {
  for (const el of win.document.elementsFromPoint(width / 2, height / 2)) {
    if (el.localName === PANEL_TAG) continue;
    const r = el.getBoundingClientRect();
    if (r.width < width * 0.9 || r.height < height * 0.9) continue;
    return el.localName === 'canvas' || el.querySelector('canvas') || el === win.document.body || el === win.document.documentElement ? null : el;
  }
  return null;
}

/**
 * A menu that leaves the middle to the game: it is a list of large things to press, or it has a button that starts or goes on, among others. Or a panel at the side, for the
 * player to see in the game what its settings change. A HUD has nothing to set but the volume, and nothing to close.
 */
function hasPanel(win: Window & typeof globalThis, width: number, height: number): boolean {
  const { document: doc } = win;
  if (doc.pointerLockElement) return false; // the mouse turns the view
  const usable = (el: Element): boolean => {
    const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (r.width < 4 || r.height < 4 || x < 0 || y < 0 || x > width || y > height || el.matches(':disabled')) return false;
    const top = doc.elementsFromPoint(x, y).find((e) => e.localName !== PANEL_TAG);
    return !!top && (el.contains(top) || (el as HTMLInputElement).labels?.[0]?.contains(top) === true) && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  // The game asks who is playing and waits, however small the field is: nobody types a name while playing.
  for (const el of doc.querySelectorAll('input')) if (asksName(el) && usable(el)) return true;
  const buttons = [...doc.querySelectorAll('button,a[href],[role="button"]')], texts = buttons.filter((b) => WORD.test(b.textContent ?? ''));
  if (texts.some((b) => GO.test(saysOf(b)) && usable(b))) {
    let n = 0;
    for (const b of texts) if (usable(b) && ++n > 2) return true;
  }
  if (texts.some((b) => AGAIN.test(saysOf(b)) && usable(b) && isResult(win, b, width, height))) return true;
  // Words right on the game's picture, with no panel behind them: the page has put the keys on "Ride again", beside other words to choose from. A click alone,
  // on "Restart" in a row of tools, leaves no such mark.
  const on = doc.activeElement;
  if (on && texts.includes(on) && AGAIN.test(saysOf(on)) && on.matches(':focus-visible') && usable(on) && texts.filter((b) => b !== on && usable(b)).length > 1) return true;
  if (picksOne(buttons, usable)) return true;
  // What is written on a button may be a picture, or a part of the game's own: then only its label says what it is.
  const named = buttons.filter((b) => WORD.test(b.textContent ?? '') || WORD.test(b.getAttribute('aria-label') ?? ''));
  const sheet = sheetOf(win, width, height), list = named.filter(usable).map((b) => ({ b, r: b.getBoundingClientRect() }));
  if (list.length > 1 && list.reduce((n, { r }) => n + r.width * r.height, 0) > width * height * BROAD) return true;
  // Two are a list if one of them starts the game: "Play", "Watch a demo".
  const large = (some: typeof list) => some.length > (some.some(({ b }) => GO.test(saysOf(b))) ? 1 : 2) && some.reduce((n, { r }) => n + r.width * r.height, 0) > width * height * ROWS;
  // Without a sheet the mouse still reaches the game between them: only what stands one below the other is a list then, and not what a finger plays with.
  if ((sheet && large(list.filter(({ b }) => sheet.contains(b)))) || list.some(({ r: { left } }) => large(list.filter(({ r }) => Math.abs(r.left - left) < 4)))) return true;
  if (list.some(({ b }) => GO.test(saysOf(b)) && isTitle(win, b, list.filter((x) => x.b !== b), width, height))) return true;
  let settings = 0;
  for (const el of doc.querySelectorAll(SETTING)) if (usable(el) && ++settings > 2) return true;
  if (!settings) return false;
  return buttons.some((b) => (BACK.test(saysOf(b)) || BACK.test(b.getAttribute('aria-label') ?? '')) && usable(b));
}

/**
 * Pages without a profile: is this a menu? A menu lies between the player and the game: over the middle of the window there is something
 * to see or to press. A HUD stays at the edges, or lets the mouse through. Undefined: the page has no picture there.
 */
export function guessMenu(win: Window & typeof globalThis, l: Layout): boolean | undefined {
  if (l.dialog) return true;
  const { width, height } = l;
  const middle = (r: Rect) => { const x = r.x + r.w / 2, y = r.y + r.h / 2; return x > width * 0.25 && x < width * 0.75 && y > height * 0.25 && y < height * 0.75; };
  if (l.boxes.some((b) => !b.own && b.kind === 'selected' && middle(b))) return true;
  let games = 0;
  const covered = POINTS.map(([x, y]) => {
    for (const el of win.document.elementsFromPoint(x * width, y * height)) {
      if (el.localName === PANEL_TAG) continue;
      const large = el.localName === 'canvas' && el.clientWidth > width * 0.5 && el.clientHeight > height * 0.5;
      if (large) { games++; return false; }
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const cs = win.getComputedStyle(el);
      if (cs.cursor === 'pointer' || el.matches('button,a[href],input,select,textarea,[role="button"]')) return true;
      if (el !== win.document.body && el !== win.document.documentElement && (alphaOf(cs.backgroundColor) > 0.2 || cs.backgroundImage !== 'none')) return true;
    }
    return false;
  });
  const n = covered.filter(Boolean).length;
  if (covered[0] || n >= 4) return true;
  if (hasPanel(win, width, height)) return true;
  if (hasChoice(win) || hasList(win, width, height)) return true;
  if (SIDES.some(([x, points]) => points.every((i) => covered[i]) && hasRows(win, x * width, height, width))) return true;
  // The mouse may go through the game's picture too: then it is not among what lies under a point.
  if (!games && ![...win.document.querySelectorAll('canvas')].some((c) => c.clientWidth > width * 0.5 && c.clientHeight > height * 0.5 && c.checkVisibility({ opacityProperty: true, visibilityProperty: true }))) return undefined;
  // It lets the mouse through, but nobody could play behind it. A text of several lines comes in words: one shout across the window is no menu.
  const texts = l.items.filter((i) => !i.own && middle(i)), much = (some: TextItem[]) => some.reduce((n, i) => n + (i.backed ? 0.25 : 1), 0) > MANY;
  return much(texts) && much(texts.filter((i) => !isAside(win, l, i)));
}

const SIDES = [[0.3, [1, 4, 6]], [0.7, [3, 5, 8]]] as const; // of POINTS
/**
 * A list of things to press that are no buttons to the browser: rows of words, one below the other, on a panel that covers this side from top to
 * bottom. They must be large: a HUD may have a list of tasks or players there, but it leaves the game most of the window.
 */
function hasRows(win: Window & typeof globalThis, x: number, height: number, width: number): boolean {
  const rows = new Set<Element>();
  for (let y = 0.05; y < 1; y += 0.05) {
    let el = win.document.elementsFromPoint(x, y * height).find((e) => e.localName !== PANEL_TAG) ?? null;
    if (!el || win.getComputedStyle(el).cursor !== 'pointer') continue;
    // What is in a row has the row's cursor.
    while (el.parentElement && win.getComputedStyle(el.parentElement).cursor === 'pointer') el = el.parentElement;
    if (WORD.test(el.textContent ?? '')) rows.add(el);
  }
  const all = [...rows].map((el) => el.getBoundingClientRect());
  return all.some(({ left }) => {
    const list = all.filter((r) => Math.abs(r.left - left) < 4);
    return list.length > 2 && list.reduce((n, r) => n + r.width * r.height, 0) > width * height * BROAD;
  });
}

/** Buttons of which one is always pressed in, with their words: a player chooses the side or the difficulty there. Nobody does that in the middle of the game, wherever they stand. */
function hasChoice(win: Window & typeof globalThis): boolean {
  const groups = new Map<string, number>(), sees = { opacityProperty: true, visibilityProperty: true };
  for (const input of win.document.querySelectorAll<HTMLInputElement>('input[type="radio"]:enabled')) {
    // The round button itself is often hidden, and the words are what one presses.
    const label = input.labels?.[0] ?? input, r = label.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!r.width || !r.height || x < 0 || y < 0 || x > win.innerWidth || y > win.innerHeight || !label.checkVisibility(sees) || label.closest('[inert]')) continue;
    const n = (groups.get(input.name) ?? 0) + 1;
    if (n >= CHOICES) return true;
    groups.set(input.name, n);
  }
  return false;
}

const LIST = { rows: 5, tall: 0.05 }; // of the window's height, from one row to the next: a row of tools is smaller
/**
 * Large buttons with words, one under another, and the page has put the keys' focus on one of them: a list to choose from, wherever it stands.
 * Some start menus are only that, at the side of the game's picture.
 */
function hasList(win: Window & typeof globalThis, width: number, height: number): boolean {
  const ROW = 'button:enabled,a[href],[role="button"],[role="menuitem"]', at = win.document.activeElement;
  if (!at?.matches(ROW)) return false;
  const first = at.getBoundingClientRect(), rows: number[] = [];
  for (const b of win.document.querySelectorAll<HTMLElement>(ROW)) {
    const r = b.getBoundingClientRect(), y = r.y + r.height / 2;
    if (!r.width || Math.abs(r.x - first.x) > width * 0.01 && Math.abs(r.x + r.width / 2 - first.x - first.width / 2) > width * 0.01) continue;
    if (r.height < height * LIST.tall || y < 0 || y > height || !/\p{L}{2}/u.test(b.textContent ?? '') || b.closest('[inert]')) continue;
    if (b.checkVisibility({ opacityProperty: true, visibilityProperty: true })) rows.push(y);
  }
  rows.sort((a, b) => a - b);
  return rows.filter((y, i) => !i || y - rows[i - 1]! >= height * LIST.tall).length >= LIST.rows;
}

const CHOICES = 3; // two are a switch, which may stand in the HUD
const MANY = 5; // texts
const NOTE = 0.1; // of the window: a message is smaller
/** A text that reaches the middle, but does not stand between the player and the game: part of a small message at the side, or the key on a button that says what it does. */
function isAside(win: Window & typeof globalThis, { from, width, height }: Layout, item: TextItem): boolean {
  const el = from?.get(item);
  if (!el) return false;
  if ((item.key ?? item.text).length === 1 && WORD.test(el.closest('button,a[href],[role="button"]')?.textContent ?? '')) return true;
  let card: Element | null = el;
  while (card && !/^(?:fixed|absolute)$/.test(win.getComputedStyle(card).position)) card = card.parentElement;
  if (!card) return false;
  const r = card.getBoundingClientRect(), x = (r.x + r.width / 2) / width;
  return r.width * r.height < width * height * NOTE && (x < 0.25 || x > 0.75);
}

/** What lies over the game where a menu would, and the texts there. What lets the mouse through is seen by its texts only. */
export function sightOf(win: Window & typeof globalThis, l: Layout): Sight {
  const { width, height } = l, over = POINTS.map(([x, y]) => {
    const el = win.document.elementsFromPoint(x * width, y * height).find((e) => e.localName !== PANEL_TAG && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    return el && el.localName !== 'canvas' && el !== win.document.body && el !== win.document.documentElement && !el.querySelector('canvas') ? el : null;
  });
  const texts = l.items.filter((i) => { const x = i.x + i.w / 2, y = i.y + i.h / 2; return !i.own && x > width * 0.25 && x < width * 0.75 && y > height * 0.25 && y < height * 0.75; }).length;
  return { over, texts, button: askingButton(win, width, height) };
}

const ASKS = { wide: 0.08, tall: 0.03, above: 0.25, aside: 0.12 }; // of the window; what is at its edges belongs to the HUD
/** A button of the page with words on it, about the middle from side to side, that a click would reach. */
function askingButton(win: Window & typeof globalThis, width: number, height: number): Element | null {
  for (const b of win.document.querySelectorAll<HTMLElement>('button:enabled,[role="button"]:not([aria-disabled="true"])')) {
    const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (r.width < width * ASKS.wide || r.height < height * ASKS.tall || Math.abs(x / width - 0.5) > ASKS.aside || y < height * ASKS.above || y > height) continue;
    if (!/\p{L}{2}/u.test(b.textContent ?? '') || !b.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    if (b.contains(win.document.elementsFromPoint(x, y).find((e) => e.localName !== PANEL_TAG) ?? null)) return b;
  }
  return null;
}

/** Is the page showing a menu, or is it the HUD during play? `menu`: the site's profile knows, no need to guess. `pictures`: the HUD has some, even if there is no text. */
export function chooseContent(l: Layout, o: { hud: boolean; settingsOpen: boolean; mouseActive: boolean; menu?: boolean; pictures?: boolean }): Content {
  if (o.settingsOpen) return { state: 'menu', items: l.items.filter((i) => i.own), boxes: l.boxes.filter((b) => b.own) };
  const items = l.items.filter((i) => !i.own);
  const menu = o.menu ?? (items.length > 10 || l.boxes.some((b) => b.kind === 'selected'));
  if (o.mouseActive || l.dialog || menu) {
    return { state: 'menu', items: l.items, boxes: l.boxes, ...(l.wide?.length && { wide: l.wide }) };
  }
  if (!o.hud || !(items.length || o.pictures)) return { state: 'empty', items: [], boxes: [] };
  return { state: 'hud', items, boxes: withoutFilmBars(l.boxes.filter((b) => !b.own), items, l) };
}

const BAR = { least: 0.03, most: 0.25 }; // of the window's height

const isBlack = (color: string): boolean => alphaOf(color) >= 0.85 && (color.match(/[\d.]+/g) ?? []).slice(0, 3).every((c) => +c <= 24);

/** The two black bars that make a flat screen look like a film. In front of the world they would be two planks in the air. */
export function withoutFilmBars(boxes: Box[], items: readonly TextItem[], { width, height }: { width: number; height: number }): Box[] {
  const bars = boxes.filter((b) => b.kind === 'plate' && !b.cut && !b.edge && b.color && isBlack(b.color) && b.x <= 1 && b.x + b.w >= width - 1 && b.h >= height * BAR.least && b.h <= height * BAR.most);
  const top = bars.filter((b) => b.y <= 1), bottom = bars.filter((b) => b.y + b.h >= height - 1), [a, z] = [top[0], bottom[0]];
  if (!a || !z || top.length > 1 || bottom.length > 1 || Math.abs(a.h - z.h) > Math.max(2, height * 0.01)) return boxes;
  // Strips that hold something are a part of the HUD; "skip" may stand on one of a film's.
  const empty = (bar: Box) => ![...items, ...boxes.filter((b) => b !== a && b !== z)].some((i) => overlap(i, bar));
  return empty(a) || empty(z) ? boxes.filter((b) => b !== a && b !== z) : boxes;
}

/** What is on a part of the picture, px of the page. Texts and boxes reach a little over their edges. */
export function contentIn(content: Content, part: Rect): Content {
  const near = (r: Rect) => {
    const m = 16 + (r.w + r.h) * 0.1;
    return r.x - m < part.x + part.w && r.x + r.w + m > part.x && r.y - m < part.y + part.h && r.y + r.h + m > part.y;
  };
  const out: Content = { state: content.state, items: content.items.filter(near), boxes: content.boxes.filter(near) };
  const pictures = content.pictures?.filter(near);
  if (pictures?.length) out.pictures = pictures;
  const wide = content.wide?.filter(near);
  if (wide?.length) out.wide = wide;
  const drawings = content.drawings?.filter((d) => near(d.open ?? d));
  if (drawings?.length) out.drawings = drawings;
  return out;
}

/** A colour in the shape of a picture. */
function paintCut(ctx: CanvasRenderingContext2D, box: Rect, cut: Cut, color: string, s: number): void {
  const w = Math.ceil(cut.w * s), h = Math.ceil(cut.h * s), sheet = w > 0 && h > 0 ? new OffscreenCanvas(w, h) : null, c = sheet?.getContext('2d');
  if (!sheet || !c) return;
  c.drawImage(cut.canvas, cut.from.x, cut.from.y, cut.from.w, cut.from.h, 0, 0, w, h);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(box.x * s, box.y * s, box.w * s, box.h * s); ctx.clip();
  ctx.transform(...cut.turn, (box.x + cut.x) * s, (box.y + cut.y) * s);
  ctx.drawImage(sheet, -w / 2, -h / 2);
  ctx.restore();
}

/** The backing of what is dark. */
const LIGHT = 'rgba(255,255,255,0.75)';

/** Where a message is, a fraction of the height of the picture. */
export const MESSAGE_AT = 0.18;

/** `whole`: size of the whole picture, `part`: where the canvas is on it, pixels. */
export function drawPageUi(
  ctx: CanvasRenderingContext2D, view: Rect, content: Content, message: string, backdrop: 'none' | 'frame' | 'solid',
  { width, height }: { width: number; height: number } = ctx.canvas, part: { x: number; y: number } = { x: 0, y: 0 },
): void {
  const s = width / view.w;
  const pad = 10 * s;
  const shape = (x: number, y: number, w: number, h: number, r: number) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const toView = () => ctx.setTransform(1, 0, 0, 1, -view.x * s - part.x, -view.y * s - part.y);
  const toPicture = () => ctx.setTransform(1, 0, 0, 1, -part.x, -part.y);
  const leave = (all: Rect, r: Rect) => { // the part of `all` under `r` stays as it is
    const x = Math.max(all.x, r.x), y = Math.max(all.y, r.y), w = Math.min(all.x + all.w, r.x + r.w) - x, h = Math.min(all.y + all.h, r.y + r.h) - y;
    if (w <= 0 || h <= 0) return;
    ctx.beginPath(); ctx.rect(all.x * s, all.y * s, all.w * s, all.h * s); ctx.rect(x * s, y * s, w * s, h * s); ctx.clip('evenodd');
  };
  const uncovered = (b: Box, draw: () => void) => {
    if (!b.without) return draw();
    ctx.save();
    for (const r of b.without) leave({ x: b.x - 16, y: b.y - 16, w: b.w + 32, h: b.h + 32 }, r); // with its edge
    draw();
    ctx.restore();
  };
  const paint = (pictures: Picture[] = []) => {
    for (const p of pictures) {
      ctx.save();
      if (p.opacity !== undefined) ctx.globalAlpha = p.opacity;
      if (p.round) { shape(p.x * s, p.y * s, p.w * s, p.h * s, p.round * s); ctx.clip(); }
      if (p.clip) { ctx.beginPath(); ctx.rect(p.clip.x * s, p.clip.y * s, p.clip.w * s, p.clip.h * s); ctx.clip(); }
      const a = p.h * (p.hole ?? 0);
      for (const r of [...(a ? [{ x: p.x + (p.w - a) / 2, y: p.y + (p.h - a) / 2, w: a, h: a }] : []), ...(p.without ?? [])]) {
        leave(p, r);
      }
      if (p.back) { ctx.fillStyle = p.back; ctx.fillRect(p.x * s, p.y * s, p.w * s, p.h * s); }
      if (p.tint) { ctx.fillStyle = p.tint.color; ctx.fillRect(p.x * s, p.y * s, p.w * s, p.h * s); ctx.globalCompositeOperation = p.tint.blend; }
      if (p.from) ctx.drawImage(p.canvas, p.from.x, p.from.y, p.from.w, p.from.h, p.x * s, p.y * s, p.w * s, p.h * s);
      else ctx.drawImage(p.canvas, p.x * s, p.y * s, p.w * s, p.h * s);
      if (p.tint) ctx.globalCompositeOperation = 'source-over';
      if (p.shade) { ctx.fillStyle = p.shade; ctx.fillRect(p.x * s, p.y * s, p.w * s, p.h * s); }
      ctx.restore();
    }
  };
  const inside = (i: Rect, b: Rect) => i.x >= b.x - 2 && i.y >= b.y - 2 && i.x + i.w <= b.x + b.w + 2 && i.y + i.h <= b.y + b.h + 2;
  const buttons = content.boxes.filter((b) => b.kind === 'button'), onButton = (d: Rect) => buttons.some((b) => inside(d, b)); // its icon: the colour of the button goes behind it
  const lighter = new Map<Rect, string>();
  const plates = content.boxes.filter((b) => b.kind === 'plate' && !b.cut), front = content.pictures?.filter((p) => !p.behind);
  toPicture();
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, width, height);
  if (backdrop === 'solid') { ctx.fillStyle = 'rgba(10,12,16,0.88)'; shape(0, 0, width, height, 24); ctx.fill(); }
  else {
    if (backdrop === 'frame') { // the edges of the page: there may be nothing else to aim at
      ctx.fillStyle = 'rgba(10,12,16,0.25)'; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3;
      shape(2, 2, width - 4, height - 4, 20); ctx.fill(); ctx.stroke();
    }
    toView();
    const lay = (b: Box) => uncovered(b, () => {
      shape(b.x * s, b.y * s, b.w * s, b.h * s, Math.min(b.round ?? 0, b.h / 2) * s);
      if (b.color) { ctx.fillStyle = b.color; ctx.fill(); }
      if (b.edge) { ctx.strokeStyle = b.edge; ctx.lineWidth = 2 * s; ctx.stroke(); }
    });
    content.wide?.forEach(lay);
    paint(content.pictures?.filter((p) => p.behind));
    plates.forEach(lay);
    for (const b of content.boxes) if (b.cut && b.color) paintCut(ctx, b, b.cut, b.color, s);
    paint(front?.filter((p) => !p.src && !p.face));
    if (content.drawings) paintDrawings(ctx, content.drawings.filter((d) => !onButton(d)), s);
    const onPlate = (i: Rect) => content.drawings?.some((d) => d.solid?.some((b) => inside(i, b))) || plates.some((b) => alphaOf(b.color ?? 'transparent') > 0.6 && inside(i, b)) || content.wide?.some((b) => b.thick > 0.6 && inside(i, b));
    for (const p of content.pictures ?? []) { // a dark icon of a light tab can't be seen against a night
      if (!p.ink || p.clip || !isDark(p.ink) || onPlate(p)) continue;
      ctx.fillStyle = LIGHT;
      shape(p.x * s - pad / 2, p.y * s - pad / 2, p.w * s + pad, p.h * s + pad, 12);
      ctx.fill();
    }
    // A backing behind each text, like subtitles. One big backing would turn a HUD in the corners into a grey window.
    for (const i of [...content.boxes.filter((b) => b.kind === 'text'), ...content.items.filter((t) => !t.backed)]) {
      if (onPlate(i)) continue;
      const grey = quiet(i.color ?? '');
      if (grey) for (const t of 'text' in i ? [i] : content.items) if (t === i || (t.backed && inside(t, i))) lighter.set(t, grey);
      ctx.fillStyle = !grey && isDark(i.color ?? '') ? LIGHT : 'rgba(0,0,0,0.55)';
      shape(i.x * s - pad, i.y * s - pad / 2, i.w * s + pad * 2, i.h * s + pad, 12);
      ctx.fill();
    }
  }
  toView();
  const order: Box['kind'][] = ['button', 'bar', 'range', 'selected', 'check'];
  for (const b of content.boxes.filter((o) => o.kind !== 'plate' && o.kind !== 'text').sort((a, c) => order.indexOf(a.kind) - order.indexOf(c.kind))) uncovered(b, () => {
    const [x, y, w, h] = [b.x * s, b.y * s, b.w * s, b.h * s];
    const value = Math.max(0, Math.min(1, b.value ?? 0));
    if (b.kind === 'button') { ctx.fillStyle = b.color ?? '#444'; shape(x, y, w, h, Math.max(8, Math.min((b.round ?? 0) * s, h / 2))); ctx.fill(); }
    else if (b.kind === 'bar') {
      const t = Math.max(h, 6 * s), top = y + (h - t) / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; shape(x - 2 * s, top - 2 * s, w + 4 * s, t + 4 * s, t / 2); ctx.fill();
      if (value) { ctx.fillStyle = b.color ?? '#fff'; shape(x, top, w * value, t, t / 2); ctx.fill(); }
    } else if (b.kind === 'range') {
      const cy = y + h / 2, t = Math.max(4 * s, h * 0.18);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; shape(x, cy - t / 2, w, t, t / 2); ctx.fill();
      ctx.fillStyle = '#2a6df4'; shape(x, cy - t / 2, w * value, t, t / 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + w * value, cy, Math.max(7 * s, h * 0.32), 0, Math.PI * 2); ctx.fill();
    } else if (b.kind === 'selected') {
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.strokeStyle = 'rgba(255,200,90,0.95)'; ctx.lineWidth = 3 * s;
      shape(x - pad / 2, y - pad / 2, w + pad, h + pad, 14); ctx.fill(); ctx.stroke();
    } else {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * s;
      shape(x, y, w, h, 6); ctx.stroke();
      if (value) { ctx.fillStyle = '#ffc85a'; shape(x + w * 0.2, y + h * 0.2, w * 0.6, h * 0.6, 4); ctx.fill(); }
    }
  });
  if (backdrop !== 'solid' && content.drawings) paintDrawings(ctx, content.drawings.filter(onButton), s);
  paint(front?.filter((p) => p.src || p.face)); // icons are often inside buttons
  ctx.textBaseline = 'middle';
  for (const i of content.items) {
    ctx.globalAlpha = Math.min(1, i.opacity);
    ctx.fillStyle = lighter.get(i) ?? i.color;
    ctx.font = `${i.style} ${i.weight} ${i.size * s}px ${i.family}`;
    ctx.letterSpacing = i.spacing * s + 'px';
    ctx.fillText(i.text, i.x * s, (i.y + i.h / 2) * s, i.w * s * 1.08 + 4);
  }
  if (message) {
    toPicture();
    ctx.globalAlpha = 1;
    ctx.letterSpacing = '0px';
    ctx.font = `600 ${width * 0.018}px system-ui, sans-serif`;
    const w = ctx.measureText(message).width, h = width * 0.036, x = (width - w) / 2, y = height * MESSAGE_AT;
    ctx.fillStyle = 'rgba(20,60,160,0.85)'; shape(x - h / 2, y - h / 2, w + h, h, h / 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(message, x, y);
  }
}
