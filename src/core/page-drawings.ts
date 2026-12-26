// Pages without a profile: what their HUD draws with SVG: a ring to aim with, a gauge, a face, the damage of a car. As vectors, not as pictures:
// the shapes are compared from update to update like the texts, nothing has to be loaded, and they are sharp at any size.
import { flat, isOverWorld, movedLabel, over, piecesOf, undo, type FarMark, type FarText, type Flat, type Shadow } from './far-marks';
import type { PageArt } from './page-art';
import { alphaOf, hungOn, isHidden, PANEL_TAG, type Panels, type Picture, type Rect } from './page-ui';

const SHAPES = 'path,circle,ellipse,rect,line,polyline,polygon';
/** What isn't there itself, only what it is used for. */
const UNSEEN = 'defs,clipPath,mask,symbol,marker,pattern';
/** What vectors can't do here: the whole drawing goes as a picture then. */
const COMPLEX = 'image,foreignObject,[clip-path],[mask]';
/** A shape that stands elsewhere and is drawn here: digits that a game draws itself are made of these, one over the other. */
const USED = 'use';
const DRAWN = `${SHAPES},${USED}`;
/** What a used shape takes from where it is used, if it says nothing about it itself. */
const HANDED = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin'];
const STEP = 12; // shapes at a time
const MOST = 600; // shapes: a map of a city is no gauge
const SMALL = 6; // px
const FAINT = 0.1;
const SHADE = 0.35; // of the window: a colour over more than that would only darken the game
const PIECES = 40;
const PARTS = 60; // of one name

/** One shape: `d` in its own units, `m` to px of the page. */
export interface Shape { d: string; m: number[]; fill?: string; rule?: CanvasFillRule; line?: string; w?: number; dash?: number[]; shift?: number; cap?: CanvasLineCap; join?: CanvasLineJoin; a?: number }
/** `solid`: parts of it that texts can be read on; `open`: how far it goes, over its edges or not. */
export interface Drawing extends Rect { shapes: Shape[]; solid?: Rect[]; open?: Rect }

/** From where to where a container shows what is in it, px down the window. */
type Cut = readonly [number, number] | null;

const round = (n: number, to = 100): number => Math.round(n * to) / to;

/** The outline of a basic shape as a path. `n`: its attributes in px; `points`: of a polygon. */
export function outline(kind: string, n: (name: string) => number, points = ''): string {
  if (kind === 'circle' || kind === 'ellipse') {
    const [x, y] = [n('cx'), n('cy')], rx = n(kind === 'circle' ? 'r' : 'rx'), ry = kind === 'circle' ? rx : n('ry');
    return rx > 0 && ry > 0 ? `M${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}Z` : ''; // it begins on the right and goes round as SVG says: dashes count from there
  }
  if (kind === 'line') return `M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`;
  if (kind === 'rect') {
    const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')], r = Math.min(n('rx') || n('ry'), w / 2, h / 2);
    if (!(w > 0 && h > 0)) return '';
    return r > 0 ? `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
  }
  const p = points.trim();
  return p ? `M${p}${kind === 'polygon' ? 'Z' : ''}` : '';
}

/** `value` of stroke-dasharray, in units of the shape. `k`: how long one of the page's own units of length is, see `pathLength`. */
export function dashes(value: string, k = 1): number[] | undefined {
  if (!value || value === 'none') return undefined;
  const list = value.split(/[\s,]+/).map((v) => round(parseFloat(v) * k));
  return list.some((v) => v > 0) && list.every((v) => v >= 0) ? list : undefined;
}

export class PageDrawings {
  /** `words`: how the texts of the page are to be read in VR. */
  constructor(private readonly win: Window & typeof globalThis, private readonly art: PageArt, private readonly words = (text: string) => text) {}

  private *visible(): Generator<[SVGSVGElement, DOMRect]> {
    const { win } = this;
    for (const svg of [...win.document.getElementsByTagName('svg')]) {
      if (svg.parentElement?.closest('svg') || svg.closest(PANEL_TAG) || !svg.checkVisibility({ visibilityProperty: false, opacityProperty: true })) continue;
      const box = svg.getBoundingClientRect();
      if (box.width < SMALL || box.height < SMALL || box.right <= 0 || box.bottom <= 0 || box.left >= win.innerWidth || box.top >= win.innerHeight) continue;
      yield [svg, box];
    }
  }

  /** Those whose places are in the world, not on the screen. */
  overWorld(): SVGSVGElement[] { return [...this.visible()].filter(([svg, box]) => !this.isComplex(svg) && isOverWorld(svg, box, this.win)).map(([svg]) => svg); }

  *marks(of: readonly SVGSVGElement[]): Generator<void, FarMark[]> {
    const out: FarMark[] = [], opacities = new Map<Element, number>();
    for (const svg of of) for (const el of piecesOf(svg)) {
      if (el.closest(UNSEEN) || this.opacityOf(el, opacities) < FAINT) continue;
      yield;
      const stands = (el.parentNode as SVGGraphicsElement).getScreenCTM?.(), m = el.getScreenCTM();
      if (!stands || !m || !(Math.abs(m.a * m.d - m.b * m.c) > 1e-9)) continue;
      const own = undo(flat(m)), shapes: Shape[] = [], texts: FarText[] = [];
      const within = (d: DOMMatrix): number[] => over(own, flat(d)).map((v) => round(v, 1000));
      let line = 0;
      for (const s of el.matches(DRAWN) ? [el as SVGGraphicsElement] : el.querySelectorAll<SVGGraphicsElement>(DRAWN)) {
        const shape = this.shape(s, opacities);
        if (!shape) continue;
        shapes.push({ ...shape, m: within(this.standsAt(s)!) });
        line = Math.max(line, (shape.w ?? 0) * Math.hypot(shape.m[0]!, shape.m[1]!) / Math.hypot(m.a, m.b));
      }
      for (const t of el.localName === 'text' ? [el as unknown as SVGTextElement] : el.querySelectorAll('text')) texts.push(...this.texts(t, within, opacities));
      if (!shapes.length && !texts.length) continue;
      const b = el.getBBox(), pad = line * 1.5 + 2;
      const box = { x: Math.floor(b.x - pad), y: Math.floor(b.y - pad), w: Math.ceil(b.width + 2 * pad), h: Math.ceil(b.height + 2 * pad) };
      out.push({ el, root: flat(stands), box, shapes, texts, key: JSON.stringify([box, shapes, texts]) });
      if (out.length >= PIECES) return out;
    }
    return out;
  }

  /** The same of HTML: its words, what is behind them, and the icons between them. */
  *labels(of: readonly HTMLElement[]): Generator<void, FarMark[]> {
    const out: FarMark[] = [], opacities = new Map<Element, number>(), { win } = this, range = win.document.createRange();
    for (const el of of) {
      const by = movedLabel(el, win);
      if (!by || !el.isConnected || this.opacityOf(el, opacities) < FAINT) continue;
      yield;
      const own = new win.DOMMatrixReadOnly(win.getComputedStyle(el).transform), r = el.getBoundingClientRect(), { left, top, transform } = el.style, { marginLeft, marginTop } = win.getComputedStyle(el), [ox, oy] = win.getComputedStyle(el).transformOrigin.split(' ').map(parseFloat);
      const px = (v: string) => (v.endsWith('px') ? parseFloat(v) : 0);
      // Where it would be if the page had not moved it, and not shifted it by a margin either: that only puts its middle on the place.
      const root: Flat = [1, 0, 0, 1, round(r.left - px(left) - own.e - ox! * (1 - own.a) - px(marginLeft), 10), round(r.top - px(top) - own.f - oy! * (1 - own.d) - px(marginTop), 10)];
      const at = over(root, by), inv = undo(at), [kx, ky] = [1 / at[0], 1 / at[3]], shapes: Shape[] = [], texts: FarText[] = [];
      if (transform && !(own.a > 0 && own.d > 0)) continue;
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      const local = (b: { left: number; top: number; width: number; height: number }, pad = 0) => {
        const l = { x: (b.left - at[4]) * kx, y: (b.top - at[5]) * ky, w: b.width * kx, h: b.height * ky };
        [x0, y0, x1, y1] = [Math.min(x0, l.x - pad), Math.min(y0, l.y - pad), Math.max(x1, l.x + l.w + pad), Math.max(y1, l.y + l.h + pad)];
        return l;
      };
      const walker = win.document.createTreeWalker(el, win.NodeFilter.SHOW_ELEMENT | win.NodeFilter.SHOW_TEXT);
      for (let n: Node | null = el, i = 0; n && i < PARTS; n = walker.nextNode(), i++) {
        if (n.nodeType === 1) {
          const e = n as Element, a = this.opacityOf(e, opacities);
          if (a < FAINT || !e.checkVisibility({ visibilityProperty: true })) continue;
          if (e instanceof win.SVGGeometryElement) {
            const shape = this.shape(e, opacities);
            if (shape) { local(e.getBoundingClientRect(), (shape.w ?? 0) + 1); shapes.push({ ...shape, m: over(inv, shape.m as unknown as Flat).map((v) => round(v, 1000)) }); }
          }
          if (!(e instanceof win.HTMLElement) && e.localName !== 'svg') continue;
          const cs = win.getComputedStyle(e), fill = alphaOf(cs.backgroundColor) >= FAINT ? cs.backgroundColor : null, line = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && alphaOf(cs.borderTopColor) >= FAINT ? cs.borderTopColor : null;
          const b = e.getBoundingClientRect();
          if (!e.firstChild) for (const p of hungOn(e, win)) { // a crosshair is often nothing else
            const [sx, sy] = [b.width / (e as HTMLElement).offsetWidth || at[0], b.height / (e as HTMLElement).offsetHeight || at[3]], away = Math.hypot(p.w, p.h) / 2, mid = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
            const [ta, tb, tc, td, te, tf] = p.turn as [number, number, number, number, number, number], c = { x: ta * mid.x + tc * mid.y + te, y: tb * mid.x + td * mid.y + tf };
            local({ left: b.left + (c.x - away) * sx, top: b.top + (c.y - away) * sy, width: 2 * away * sx, height: 2 * away * sy }, p.wide);
            const inside = p.line ? p.wide / 2 : 0, size: Record<string, number> = { x: p.x + inside, y: p.y + inside, width: p.w - 2 * inside, height: p.h - 2 * inside, rx: Math.max(0, p.round - inside), ry: Math.max(0, p.round - inside) }, o = a * p.a;
            shapes.push({ d: outline('rect', (k) => size[k]!), m: over([sx * kx, 0, 0, sy * ky, (b.left - at[4]) * kx, (b.top - at[5]) * ky], p.turn as unknown as Flat).map((v) => round(v, 1000)), ...(p.fill && { fill: p.fill }), ...(p.line && { line: p.line, w: p.wide }), ...(o < 1 && { a: round(o, 20) }) });
          }
          if ((!fill && !line) || b.width < 1 || b.height < 1) continue;
          const l = local(b, 1), corner = cs.borderTopLeftRadius, radius = corner.endsWith('%') ? (parseFloat(corner) / 100) * Math.min(l.w, l.h) : parseFloat(corner) || 0, size: Record<string, number> = { x: round(l.x), y: round(l.y), width: round(l.w), height: round(l.h), rx: radius, ry: radius };
          shapes.push({ d: outline('rect', (k) => size[k]!), m: [1, 0, 0, 1, 0, 0], ...(fill && { fill }), ...(line && { line, w: parseFloat(cs.borderTopWidth) }), ...(a < 1 && { a: round(a, 20) }) });
          continue;
        }
        const parent = n.parentElement!, raw = n.textContent ?? '';
        if (!raw.trim() || parent.closest('svg,style,script') || !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        const cs = win.getComputedStyle(parent), a = this.opacityOf(parent, opacities), shadow = shadowOf(cs.textShadow), size = parseFloat(cs.fontSize);
        if (a < FAINT || alphaOf(cs.color) < FAINT) continue;
        for (const { text, box: b } of linesOf(n as Text, range)) {
          const l = local(b, 2 + (shadow ? shadow.blur + Math.max(Math.abs(shadow.x), Math.abs(shadow.y)) : 0));
          texts.push({
            text: this.words(cs.textTransform === 'uppercase' ? text.toUpperCase() : text), x: round(l.x), y: round(l.y + l.h / 2 + size * 0.35), m: [1, 0, 0, 1, 0, 0], a: round(a, 20), spacing: cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing,
            font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, fill: cs.color, ...(shadow && { shadow }),
          });
        }
      }
      if (!shapes.length && !texts.length) continue;
      const box = { x: Math.floor(x0), y: Math.floor(y0), w: Math.ceil(x1) - Math.floor(x0), h: Math.ceil(y1) - Math.floor(y0) };
      out.push({ el, root, box, shapes, texts, key: JSON.stringify([box, shapes, texts]) });
    }
    return out;
  }

  private *texts(el: SVGTextElement, within: (m: DOMMatrix) => number[], opacities: Map<Element, number>): Generator<FarText> {
    let n = 0;
    for (const node of el.childNodes) {
      const raw = node.textContent ?? '', from = n, of = node.nodeType === 3 ? el : (node as Element);
      n += [...raw].length;
      if (!raw.trim() || !of.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) || from >= el.getNumberOfChars()) continue;
      const cs = this.win.getComputedStyle(of), a = this.opacityOf(of, opacities), fill = this.paint(cs.fill, +cs.fillOpacity), w = parseFloat(cs.strokeWidth), line = w > 0 ? this.paint(cs.stroke, +cs.strokeOpacity) : null;
      if (a < FAINT || (!fill && !line)) continue;
      const text = this.words(cs.textTransform === 'uppercase' ? raw.toUpperCase() : raw).trim(), { x, y } = el.getStartPositionOfChar(from);
      yield {
        text, x: round(x), y: round(y), m: within(el.getScreenCTM()!), a: round(a, 20), spacing: cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing,
        font: `${cs.fontStyle} ${cs.fontVariantCaps === 'small-caps' || cs.fontVariantCaps === 'all-small-caps' ? 'small-caps ' : ''}${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
        ...(fill && { fill }), ...(line && { line, w: round(w) }),
      };
    }
  }

  /** Those that can be seen now. `pictures`: what is too much for vectors. */
  *reading(without: readonly Element[] = [], panels?: Panels): Generator<void, { drawings: Drawing[]; pictures: Picture[] }> {
    const { win } = this, drawings: Drawing[] = [], pictures: Picture[] = [], opacities = new Map<Element, number>();
    let n = 0;
    const cuts = new Map<Element, Cut>();
    for (const [svg, box] of this.visible()) {
      if (without.includes(svg) || this.isCut(svg, box, cuts)) continue;
      yield;
      const place = { x: Math.round(box.left), y: Math.round(box.top), w: Math.round(box.width), h: Math.round(box.height) };
      if (this.isComplex(svg)) {
        const found = this.opacityOf(svg, opacities) > 0.5 ? this.art.of(svg) : null;
        if (found) pictures.push({ ...found, ...place });
        continue;
      }
      const shapes: Shape[] = [], solid: Rect[] = [], texts = !!svg.querySelector('text'), open = win.getComputedStyle(svg).overflowX === 'visible';
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const el of svg.querySelectorAll<SVGGraphicsElement>(DRAWN)) {
        if (++n > MOST) break;
        if (n % STEP === 0) yield;
        const shape = this.shape(el, opacities);
        if (!shape) continue;
        if (panels) { const r = el.getBoundingClientRect(); if (isHidden(win, panels, svg, { x: r.left, y: r.top, w: r.width, h: r.height })) continue; }
        shapes.push(shape);
        const backs = texts && shape.fill && alphaOf(shape.fill) * (shape.a ?? 1) > 0.4;
        if (!backs && !open) continue;
        const r = el.getBoundingClientRect(), line = (shape.w ?? 0) * Math.hypot(shape.m[0]!, shape.m[1]!) + 1;
        if (backs) solid.push({ x: r.left, y: r.top, w: r.width, h: r.height });
        [left, top, right, bottom] = [Math.min(left, r.left - line), Math.min(top, r.top - line), Math.max(right, r.right + line), Math.max(bottom, r.bottom + line)];
      }
      if (shapes.length) drawings.push({ ...place, shapes, ...(solid.length && { solid }), ...(open && { open: { x: Math.floor(left), y: Math.floor(top), w: Math.ceil(right) - Math.floor(left), h: Math.ceil(bottom) - Math.floor(top) } }) });
    }
    return { drawings, pictures };
  }

  /** In a list that scrolls, and scrolled out of it. */
  private isCut(svg: Element, box: DOMRect, cuts: Map<Element, Cut>): boolean {
    const { win } = this;
    const cutOf = (el: Element | null): Cut => {
      if (!el || el === win.document.body || el === win.document.documentElement) return null;
      let cut = cuts.get(el);
      if (cut === undefined) {
        const { overflowY, position } = win.getComputedStyle(el), r = overflowY === 'visible' ? null : el.getBoundingClientRect(), outer = position === 'fixed' ? null : cutOf(el.parentElement);
        cuts.set(el, (cut = r ? [Math.max(r.top, outer?.[0] ?? -Infinity), Math.min(r.bottom, outer?.[1] ?? Infinity)] : outer));
      }
      return cut;
    };
    const cut = /^(?:absolute|fixed)$/.test(win.getComputedStyle(svg).position) ? null : cutOf(svg.parentElement), y = box.top + box.height / 2;
    return !!cut && (y < cut[0] || y > cut[1]);
  }

  /** What vectors can't do here. A shape that is used from elsewhere on the page they can, a symbol or another file they can't. */
  private isComplex(svg: Element): boolean {
    return !!svg.querySelector(COMPLEX) || [...svg.querySelectorAll<SVGUseElement>(USED)].some((el) => !this.usedBy(el));
  }

  private usedBy(el: SVGUseElement): SVGGeometryElement | null {
    const id = /^#(.+)$/.exec(el.href.baseVal)?.[1], of = id ? this.win.document.getElementById(id) : null;
    return of?.matches(SHAPES) ? (of as unknown as SVGGeometryElement) : null;
  }

  /** From its own units to px of the page. */
  private standsAt(el: SVGGraphicsElement): DOMMatrix | null {
    const m = el.getScreenCTM();
    if (!m || el.localName !== USED) return m;
    const cs = this.win.getComputedStyle(el), own = this.usedBy(el as SVGUseElement)?.transform.baseVal.consolidate()?.matrix;
    const at = m.translate(this.length(el, cs, 'x'), this.length(el, cs, 'y'));
    return own ? at.multiply(own) : at;
  }

  /** How it is painted. A used shape hands on what the place says where it is used, except for what it says itself. */
  private styleOf(el: SVGGraphicsElement, of: SVGGeometryElement): (name: string) => string {
    const cs = this.win.getComputedStyle(of);
    if (el === of) return (name) => cs.getPropertyValue(name);
    const here = this.win.getComputedStyle(el), around = of.parentElement && this.win.getComputedStyle(of.parentElement);
    return (name) => {
      const own = cs.getPropertyValue(name), said = of.style.getPropertyValue(name) || of.getAttribute(name);
      if (!HANDED.includes(name)) return own;
      if (said && /^currentcolor$/i.test(said)) return here.color;
      return (said && said !== 'inherit') || own !== around?.getPropertyValue(name) ? own : here.getPropertyValue(name);
    };
  }

  private shape(el: SVGGraphicsElement, opacities: Map<Element, number>): Shape | null {
    if (el.closest(UNSEEN) || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return null;
    const of = el.localName === USED ? this.usedBy(el as SVGUseElement) : (el as SVGGeometryElement);
    if (!of) return null;
    const css = this.styleOf(el, of), a = this.opacityOf(el, opacities) * (of === el ? 1 : +css('opacity'));
    if (a < FAINT) return null;
    const fill = of.localName === 'line' || this.shades(el) ? null : this.paint(css('fill'), +css('fill-opacity')), w = parseFloat(css('stroke-width')), line = w > 0 ? this.paint(css('stroke'), +css('stroke-opacity')) : null;
    if (!fill && !line) return null;
    const m = this.standsAt(el);
    if (!m || !(Math.abs(m.a * m.d - m.b * m.c) > 1e-9)) return null;
    const cs = this.win.getComputedStyle(of), d = of.localName === 'path' ? of.getAttribute('d') ?? '' : outline(of.localName, (name) => this.length(of, cs, name), of.getAttribute('points') ?? '');
    if (!d) return null;
    const own = of.pathLength?.baseVal, dash = line ? dashes(css('stroke-dasharray'), own ? of.getTotalLength() / own : 1) : undefined, scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)), [cap, join] = [css('stroke-linecap'), css('stroke-linejoin')];
    return {
      d, m: [round(m.a, 1000), round(m.b, 1000), round(m.c, 1000), round(m.d, 1000), round(m.e, 10), round(m.f, 10)],
      ...(fill && { fill }), ...(css('fill-rule') === 'evenodd' && { rule: 'evenodd' as const }), ...(a < 1 && { a: round(a, 20) }),
      ...(line && {
        line, w: round(css('vector-effect') === 'non-scaling-stroke' ? w / scale : w), ...(dash && { dash, shift: round(parseFloat(css('stroke-dashoffset')) * (own ? of.getTotalLength() / own : 1)) }),
        ...(cap !== 'butt' && { cap: cap as CanvasLineCap }), ...(join !== 'miter' && { join: join as CanvasLineJoin }),
      }),
    };
  }

  private shades(el: Element): boolean {
    const { width, height } = el.getBoundingClientRect();
    return width * height > this.win.innerWidth * this.win.innerHeight * SHADE;
  }

  /** A gradient is shown as the colour that it has in the middle of its list. */
  private paint(value: string, opacity: number): string | null {
    if (!value || value === 'none') return null;
    const id = /^url\("?#([^")]+)"?\)/.exec(value)?.[1];
    if (id) {
      const stops = this.win.document.getElementById(id)?.querySelectorAll('stop'), stop = stops?.[stops.length >> 1];
      if (!stop) return null;
      const cs = this.win.getComputedStyle(stop);
      return withAlpha(cs.stopColor, +cs.stopOpacity * opacity);
    }
    return alphaOf(value) * opacity < FAINT ? null : withAlpha(value, opacity);
  }

  /** CSS may have changed it, and it may be in %. */
  private length(el: SVGGraphicsElement, cs: CSSStyleDeclaration, name: string): number {
    const own = (el as unknown as Record<string, SVGAnimatedLength | undefined>)[name]?.baseVal.value ?? 0;
    const css = cs.getPropertyValue(name);
    return round(css.endsWith('px') ? parseFloat(css) : own, 1000);
  }

  private opacityOf(el: Element | null, memo: Map<Element, number>): number {
    if (!el || el === this.win.document.body) return 1;
    let v = memo.get(el);
    if (v === undefined) {
      const { display, opacity } = this.win.getComputedStyle(el);
      memo.set(el, (v = display === 'none' ? 0 : this.opacityOf(el.parentElement, memo) * +opacity)); // checkVisibility() calls a group of SVG visible whatever its display is
    }
    return v;
  }
}

/** The first one that computed style names: `rgba(0, 0, 0, 0.6) 0px 1px 3px, …`. */
export function shadowOf(value: string): Shadow | null {
  const m = /^((?:rgba?|color|oklch|oklab|lab|lch|hsla?)\([^)]*\)|#\w+)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/.exec(value);
  return m && alphaOf(m[1]!) >= FAINT ? { color: m[1]!, x: +m[2]!, y: +m[3]!, blur: +m[4]! } : null;
}

/** The lines that a text takes on the page. */
function linesOf(node: Text, range: Range): Array<{ text: string; box: { left: number; top: number; width: number; height: number } }> {
  const out: Array<{ text: string; box: { left: number; top: number; width: number; height: number } }> = [];
  for (const m of (node.textContent ?? '').matchAll(/\S+/g)) {
    range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
    const r = range.getBoundingClientRect(), last = out.at(-1);
    if (r.width <= 0) continue;
    if (last && Math.abs(last.box.top - r.top) < r.height / 2) { last.text += ' ' + m[0]; last.box.width = r.right - last.box.left; }
    else out.push({ text: m[0], box: { left: r.left, top: r.top, width: r.width, height: r.height } });
  }
  return out;
}

export function withAlpha(color: string, k: number): string {
  return k >= 0.995 ? color : `color-mix(in srgb, ${color} ${Math.round(k * 100)}%, transparent)`;
}

const KEPT = 500;
const paths = new Map<string, Path2D>();
function pathOf(d: string): Path2D {
  let p = paths.get(d);
  if (!p) { paths.set(d, (p = new Path2D(d))); if (paths.size > KEPT) paths.delete(paths.keys().next().value!); }
  return p;
}

/** One piece of it, `s` pixels for one of its own units; the context is set so that (0, 0) is the corner of its box. */
export function paintMark(ctx: CanvasRenderingContext2D, { box, shapes, texts }: FarMark, s: number): void {
  ctx.save();
  ctx.setTransform(s, 0, 0, s, -box.x * s, -box.y * s);
  const base = ctx.getTransform();
  for (const shape of shapes) paintShape(ctx, base, shape);
  ctx.setLineDash([]);
  for (const { text, x, y, m, font, spacing, fill, line, w = 1, a, shadow } of texts) {
    ctx.setTransform(base);
    ctx.transform(...(m as unknown as Flat));
    Object.assign(ctx, { globalAlpha: a, font, letterSpacing: spacing, textAlign: 'left', textBaseline: 'alphabetic', lineJoin: 'round' });
    Object.assign(ctx, { shadowColor: shadow?.color ?? 'transparent', shadowBlur: (shadow?.blur ?? 0) * s, shadowOffsetX: (shadow?.x ?? 0) * s, shadowOffsetY: (shadow?.y ?? 0) * s }); // no transform of the canvas counts for these
    if (line) { ctx.strokeStyle = line; ctx.lineWidth = w; ctx.strokeText(text, x, y); }
    if (fill) { ctx.fillStyle = fill; ctx.fillText(text, x, y); }
  }
  ctx.restore();
}

function paintShape(ctx: CanvasRenderingContext2D, base: DOMMatrix, { d, m, fill, rule, line, w = 1, dash, shift = 0, cap = 'butt', join = 'miter', a = 1 }: Shape): void {
  ctx.setTransform(base);
  ctx.transform(...(m as unknown as Flat));
  ctx.globalAlpha = a;
  const path = pathOf(d);
  if (fill) { ctx.fillStyle = fill; ctx.fill(path, rule ?? 'nonzero'); }
  if (!line) return;
  Object.assign(ctx, { strokeStyle: line, lineWidth: w, lineCap: cap, lineJoin: join, lineDashOffset: shift });
  ctx.setLineDash(dash ?? []);
  ctx.stroke(path);
}

/** `s`: pixels for a px of the page; the context is set so that (0, 0) is the page's corner. */
export function paintDrawings(ctx: CanvasRenderingContext2D, drawings: readonly Drawing[], s: number): void {
  for (const { shapes, open, ...r } of drawings) {
    ctx.save();
    if (!open) { ctx.beginPath(); ctx.rect(r.x * s, r.y * s, r.w * s, r.h * s); ctx.clip(); }
    ctx.scale(s, s);
    const base = ctx.getTransform();
    for (const shape of shapes) paintShape(ctx, base, shape);
    ctx.restore();
  }
}
