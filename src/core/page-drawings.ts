// Pages without a profile: what their HUD draws with SVG: a ring to aim with, a gauge, a face, the damage of a car. As vectors, not as pictures:
// the shapes are compared from update to update like the texts, nothing has to be loaded, and they are sharp at any size.
import type { PageArt } from './page-art';
import { alphaOf, PANEL_TAG, type Picture, type Rect } from './page-ui';

const SHAPES = 'path,circle,ellipse,rect,line,polyline,polygon';
/** What isn't there itself, only what it is used for. */
const UNSEEN = 'defs,clipPath,mask,symbol,marker,pattern';
/** What vectors can't do here: the whole drawing goes as a picture then. */
const COMPLEX = 'use,image,foreignObject,[clip-path],[mask]';
const STEP = 12; // shapes at a time
const MOST = 600; // shapes: a map of a city is no gauge
const SMALL = 6; // px
const FAINT = 0.1;
const SHADE = 0.35; // of the window: a colour over more than that would only darken the game

/** One shape: `d` in its own units, `m` to px of the page. */
export interface Shape { d: string; m: number[]; fill?: string; rule?: CanvasFillRule; line?: string; w?: number; dash?: number[]; shift?: number; cap?: CanvasLineCap; join?: CanvasLineJoin; a?: number }
/** `solid`: parts of it that texts can be read on; `open`: how far it goes, over its edges or not. */
export interface Drawing extends Rect { shapes: Shape[]; solid?: Rect[]; open?: Rect }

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
  constructor(private readonly win: Window & typeof globalThis, private readonly art: PageArt) {}

  /** Those that can be seen now. `pictures`: what is too much for vectors. */
  *reading(): Generator<void, { drawings: Drawing[]; pictures: Picture[] }> {
    const { win } = this, drawings: Drawing[] = [], pictures: Picture[] = [], opacities = new Map<Element, number>();
    let n = 0;
    for (const svg of [...win.document.getElementsByTagName('svg')]) {
      if (svg.parentElement?.closest('svg') || svg.closest(PANEL_TAG) || !svg.checkVisibility({ visibilityProperty: false, opacityProperty: true })) continue;
      const box = svg.getBoundingClientRect();
      if (box.width < SMALL || box.height < SMALL || box.right <= 0 || box.bottom <= 0 || box.left >= win.innerWidth || box.top >= win.innerHeight) continue;
      yield;
      const place = { x: Math.round(box.left), y: Math.round(box.top), w: Math.round(box.width), h: Math.round(box.height) };
      if (svg.querySelector(COMPLEX)) {
        const found = this.opacityOf(svg, opacities) > 0.5 ? this.art.of(svg) : null;
        if (found) pictures.push({ ...found, ...place });
        continue;
      }
      const shapes: Shape[] = [], solid: Rect[] = [], texts = !!svg.querySelector('text'), open = win.getComputedStyle(svg).overflowX === 'visible';
      let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const el of svg.querySelectorAll<SVGGeometryElement>(SHAPES)) {
        if (++n > MOST) break;
        if (n % STEP === 0) yield;
        const shape = this.shape(el, opacities);
        if (!shape) continue;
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

  private shape(el: SVGGeometryElement, opacities: Map<Element, number>): Shape | null {
    if (el.closest(UNSEEN) || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return null;
    const a = this.opacityOf(el, opacities);
    if (a < FAINT) return null;
    const cs = this.win.getComputedStyle(el), fill = el.localName === 'line' || this.shades(el) ? null : this.paint(el, cs.fill, +cs.fillOpacity), w = parseFloat(cs.strokeWidth), line = w > 0 ? this.paint(el, cs.stroke, +cs.strokeOpacity) : null;
    if (!fill && !line) return null;
    const m = el.getScreenCTM();
    if (!m || !(Math.abs(m.a * m.d - m.b * m.c) > 1e-9)) return null;
    const d = el.localName === 'path' ? el.getAttribute('d') ?? '' : outline(el.localName, (name) => this.length(el, cs, name), el.getAttribute('points') ?? '');
    if (!d) return null;
    const own = el.pathLength?.baseVal, dash = line ? dashes(cs.strokeDasharray, own ? el.getTotalLength() / own : 1) : undefined, scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
    return {
      d, m: [round(m.a, 1000), round(m.b, 1000), round(m.c, 1000), round(m.d, 1000), round(m.e, 10), round(m.f, 10)],
      ...(fill && { fill }), ...(cs.fillRule === 'evenodd' && { rule: 'evenodd' as const }), ...(a < 1 && { a: round(a, 20) }),
      ...(line && {
        line, w: round(cs.vectorEffect === 'non-scaling-stroke' ? w / scale : w), ...(dash && { dash, shift: round(parseFloat(cs.strokeDashoffset) * (own ? el.getTotalLength() / own : 1)) }),
        ...(cs.strokeLinecap !== 'butt' && { cap: cs.strokeLinecap as CanvasLineCap }), ...(cs.strokeLinejoin !== 'miter' && { join: cs.strokeLinejoin as CanvasLineJoin }),
      }),
    };
  }

  private shades(el: Element): boolean {
    const { width, height } = el.getBoundingClientRect();
    return width * height > this.win.innerWidth * this.win.innerHeight * SHADE;
  }

  /** A gradient is shown as the colour that it has in the middle of its list. */
  private paint(el: Element, value: string, opacity: number): string | null {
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
  private length(el: SVGGeometryElement, cs: CSSStyleDeclaration, name: string): number {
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

/** `s`: pixels for a px of the page; the context is set so that (0, 0) is the page's corner. */
export function paintDrawings(ctx: CanvasRenderingContext2D, drawings: readonly Drawing[], s: number): void {
  for (const { shapes, open, ...r } of drawings) {
    ctx.save();
    if (!open) { ctx.beginPath(); ctx.rect(r.x * s, r.y * s, r.w * s, r.h * s); ctx.clip(); }
    ctx.scale(s, s);
    const base = ctx.getTransform();
    for (const { d, m, fill, rule, line, w = 1, dash, shift = 0, cap = 'butt', join = 'miter', a = 1 } of shapes) {
      ctx.setTransform(base);
      ctx.transform(...(m as [number, number, number, number, number, number]));
      ctx.globalAlpha = a;
      const path = pathOf(d);
      if (fill) { ctx.fillStyle = fill; ctx.fill(path, rule ?? 'nonzero'); }
      if (!line) continue;
      Object.assign(ctx, { strokeStyle: line, lineWidth: w, lineCap: cap, lineJoin: join, lineDashOffset: shift });
      ctx.setLineDash(dash ?? []);
      ctx.stroke(path);
    }
    ctx.restore();
  }
}
