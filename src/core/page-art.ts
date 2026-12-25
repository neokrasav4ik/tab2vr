// What a page's menus look like besides their texts: icons, pictures in the background of elements, the plates under them.
import type { Rect } from './page-ui';

const KEPT = 300; // pictures
/** What the page's styles can say about a part of a drawing. The first ones go on to what is inside of it. */
const HANDED = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-dasharray', 'stroke-dashoffset', 'stroke-linecap', 'stroke-linejoin', 'visibility', 'font-family', 'font-size', 'font-style', 'font-weight', 'letter-spacing', 'text-anchor', 'paint-order'];
const OWN: Record<string, string> = { opacity: '1', display: 'inline', transform: 'none', 'stop-color': 'rgb(0, 0, 0)', 'stop-opacity': '1', 'mix-blend-mode': 'normal', filter: 'none' };
const STYLED = 1500; // parts
const PARTS = 40; // that one drawing takes from elsewhere on the page

/** Average colour of a CSS gradient, or null if this isn't one. */
export function gradientColor(image: string): string | null {
  if (!/gradient\(/.test(image)) return null;
  const sum = [0, 0, 0, 0], colors = [...image.matchAll(/rgba?\(([^)]+)\)/g)].map((m) => m[1]!.split(/[\s,/]+/).filter(Boolean).map(Number));
  if (!colors.length) return null;
  for (const [r = 0, g = 0, b = 0, a = 1] of colors) [r * a, g * a, b * a, a].forEach((n, i) => { sum[i]! += n; });
  const alpha = sum[3]!;
  if (!alpha) return null;
  return `rgba(${sum.slice(0, 3).map((n) => Math.round(n / alpha)).join(', ')}, ${Math.round((alpha / colors.length) * 100) / 100})`;
}

const DENSE = 0.6, THIN = 0.4, SIDE = [0.04, 0.6] as const; // opacity; share of the box

/** A gradient from one side of its box that is dense there and fades towards the other: the dense part, and its colour. Null: nothing like that. */
export function denseSide(image: string, w: number, h: number): { x: number; y: number; w: number; h: number; color: string } | null {
  for (const layer of layersOf(image)) {
    const m = /^linear-gradient\(\s*(?:(-?[\d.]+)deg\s*,|to (left|right|top|bottom)\s*,)?(.*)\)$/.exec(layer.trim());
    const turn = !m ? null : m[2] ? { top: 0, right: 90, bottom: 180, left: 270 }[m[2]]! : (((m[1] === undefined ? 180 : +m[1]) % 360) + 360) % 360;
    if (turn === null || turn % 90) continue;
    const flat = turn % 180 === 90, long = flat ? w : h;
    const stops = [...m![3]!.matchAll(/rgba?\(([^)]+)\)(?:\s+(-?[\d.]+)(px|%))?/g)].map(([, c, at, unit]) => {
      const [r = 0, g = 0, b = 0, a = 1] = c!.split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r, g, b, a, at: at === undefined ? NaN : unit === '%' ? +at / 100 : +at / long };
    });
    if (stops.length < 2) continue;
    if (Number.isNaN(stops[0]!.at)) stops[0]!.at = 0;
    if (Number.isNaN(stops.at(-1)!.at)) stops.at(-1)!.at = 1;
    stops.forEach((s, i) => { if (Number.isNaN(s.at)) { const n = stops.findIndex((o, k) => k > i && !Number.isNaN(o.at)), from = stops[i - 1]!.at; s.at = from + (stops[n]!.at - from) / (n - i + 1); } });
    const ends = stops[0]!.a < stops.at(-1)!.a, line = ends ? [...stops].reverse().map((s) => ({ ...s, at: 1 - s.at })) : stops;
    const end = line.findIndex((s) => s.a < DENSE);
    if (end < 1 || line.at(-1)!.a >= THIN || line.slice(end).some((s) => s.a >= DENSE)) continue;
    const last = line[end - 1]!, next = line[end]!, far = Math.min(1, last.at + ((last.a - DENSE) / (last.a - next.a)) * (next.at - last.at));
    if (far < SIDE[0] || far > SIDE[1]) continue;
    const dark = line.slice(0, end), mean = (k: 'r' | 'g' | 'b' | 'a') => dark.reduce((n, s) => n + s[k], 0) / dark.length;
    const size = far * long, after = (turn === 90 || turn === 180) === ends; // it lies at the right or at the bottom
    return { x: flat && after ? w - size : 0, y: !flat && after ? h - size : 0, w: flat ? size : w, h: flat ? h : size,
      color: `rgba(${[mean('r'), mean('g'), mean('b')].map(Math.round).join(', ')}, ${Math.round(mean('a') * 100) / 100})` };
  }
  return null;
}

const SLIVER = 10; // %
const LINE = 6; // px: thinner than that, a gradient is a line under the words or at the side of them

/** The pictures of a background without those that are only a line, or not there until the mouse comes: they are not what the words stand on. */
export function fillsOf({ backgroundImage, backgroundSize, backgroundRepeat }: Pick<CSSStyleDeclaration, 'backgroundImage' | 'backgroundSize' | 'backgroundRepeat'>): string {
  if (!backgroundImage.includes('gradient(')) return backgroundImage;
  const sizes = (backgroundSize || 'auto').split(','), repeats = (backgroundRepeat || 'repeat').split(',');
  return layersOf(backgroundImage).filter((_, i) => {
    const repeat = repeats[i % repeats.length]!.trim().replace('repeat-x', 'repeat no-repeat').replace('repeat-y', 'no-repeat repeat').split(' '), size = sizes[i % sizes.length]!.trim().split(' ');
    return ![0, 1].some((way) => {
      const m = /^([\d.]+)(px|%)$/.exec(size[way] ?? '');
      return !!m && (repeat[way] ?? repeat[0]) === 'no-repeat' && +m[1]! <= (m[2] === '%' ? SLIVER : LINE);
    });
  }).join() || 'none';
}

/** `value` of a CSS length or percentage; `whole`: what 100 % are. Null: neither of them. */
const lengthOf = (value: string | undefined, whole: number): number | null => {
  const m = /^(-?[\d.]+)(px|%)$/.exec(value ?? '');
  return m ? (m[2] === '%' ? (+m[1]! / 100) * whole : +m[1]!) : null;
};

/** The part of a picture that shows in a box of this size, pixels of the picture. `size`, `position`: as computed for a CSS background. */
export function shownPart(box: { w: number; h: number }, image: { w: number; h: number }, size: string, position: string): Rect {
  let w = image.w, h = image.h;
  if (size === 'cover' || size === 'contain') {
    const k = Math[size === 'cover' ? 'max' : 'min'](box.w / image.w, box.h / image.h);
    w *= k; h *= k;
  } else {
    const [a, b] = size.split(' '), sw = lengthOf(a, box.w), sh = lengthOf(b, box.h);
    [w, h] = [sw ?? (sh === null ? w : (sh * w) / h), sh ?? (sw === null ? h : (sw * h) / w)];
  }
  const [px, py] = position.split(' ');
  const x = lengthOf(px, box.w - w) ?? 0, y = lengthOf(py, box.h - h) ?? 0;
  const [kx, ky] = [image.w / (w || 1), image.h / (h || 1)];
  return { x: -x * kx, y: -y * ky, w: box.w * kx, h: box.h * ky };
}

/** The layers of a CSS list, commas inside of brackets are not between them. */
export function layersOf(list: string): string[] {
  const out: string[] = [];
  let from = 0, deep = 0, quoted = false;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c === '"' && list[i - 1] !== '\\') quoted = !quoted;
    else if (quoted) continue;
    else if (c === '(') deep++;
    else if (c === ')') deep--;
    else if (c === ',' && !deep) { out.push(list.slice(from, i).trim()); from = i + 1; }
  }
  return [...out, list.slice(from).trim()];
}

/** What a colour is cut out with: a picture of `w` by `h` px round the middle `x`, `y`, turned by the page as in `turn`. */
export interface Cut { canvas: HTMLImageElement; src: string; from: Rect; w: number; h: number; x: number; y: number; turn: [number, number, number, number] }

/** `src`: it looks the same until that changes. `from`: the part of it that shows. `ink`: the text colour, if it is drawn in that. */
export interface Art { canvas: HTMLImageElement; src: string; from?: Rect; ink?: string; /** a colour over it */ shade?: string; /** the colour under it, and how the two are mixed */ tint?: { color: string; blend: GlobalCompositeOperation } }

/** Only the letters show its background: nothing of it stands behind them. */
export const inLetters = (cs: Pick<CSSStyleDeclaration, 'backgroundClip'>): boolean => !!cs.backgroundClip && cs.backgroundClip.split(',').every((c) => c.trim() === 'text');

/** Is its colour cut out with a picture? A gradient only fades it at an edge. */
export function hasCut(cs: Pick<CSSStyleDeclaration, 'maskImage'>): boolean { return !!cs.maskImage && cs.maskImage.includes('url('); }

/** Pictures made of what can't be drawn on a canvas as it is. They take a moment to load, and are there in one of the next updates. */
export class PageArt {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly drawings = new WeakMap<Element, { look: string; src: string; ink?: string; /** not for long like this */ moves?: boolean; /** the last one that was loaded: it stays until the next one is */ shown?: Art }>();

  constructor(private readonly win: Window & typeof globalThis) {}

  of(el: Element): Art | null {
    const cs = this.win.getComputedStyle(el);
    if (el.localName === 'svg') return this.drawing(el as SVGSVGElement, cs);
    if (inLetters(cs)) return null;
    // Often there is a gradient over it, to make the texts stand out.
    const found = this.layerOf(el as HTMLElement, cs.backgroundImage, cs.backgroundSize, cs.backgroundPosition);
    if (!found) return null;
    const { layer, images, ...picture } = found, shade = layer > 0 ? gradientColor(images.slice(0, layer).join()) : null, blends = (cs.backgroundBlendMode || 'normal').split(','), blend = blends[layer % blends.length]!.trim();
    return { ...picture, ...(shade && { shade }), ...(blend !== 'normal' && { tint: { color: cs.backgroundColor, blend: blend as GlobalCompositeOperation } }) };
  }

  /** The picture that cuts the colour of an element into a shape: an icon, a blot of paint. Undefined: there is none. Null: not here yet, or it can't be drawn. */
  cutOf(el: HTMLElement, cs: CSSStyleDeclaration): Omit<Cut, 'x' | 'y'> | null | undefined {
    if (!hasCut(cs)) return undefined;
    const found = this.layerOf(el, cs.maskImage, cs.maskSize, cs.maskPosition);
    if (!found) return null;
    const { canvas, src, from } = found, m = cs.transform.startsWith('matrix(') ? cs.transform.slice(7, -1).split(',').map(Number) : [];
    return { canvas, src, from, w: el.offsetWidth, h: el.offsetHeight, turn: [m[0] ?? 1, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1] };
  }

  /** The first picture of a CSS list, if it is loaded. */
  private layerOf(el: HTMLElement, list: string, size: string, position: string): { canvas: HTMLImageElement; src: string; from: Rect; layer: number; images: string[] } | null {
    const images = list === 'none' ? [] : layersOf(list), layer = images.findIndex((i) => i.startsWith('url('));
    const src = /^url\("([^"]+)"\)/.exec(images[layer] ?? '')?.[1];
    if (!src || (!src.startsWith('data:') && new URL(src, el.baseURI).origin !== this.win.location.origin)) return null; // another site's would spoil our canvas
    const canvas = this.load(src);
    if (!canvas) return null;
    const of = (all: string[]) => all[layer % all.length]!.trim();
    const from = shownPart({ w: el.offsetWidth, h: el.offsetHeight }, { w: canvas.naturalWidth, h: canvas.naturalHeight }, of(size.split(',')), of(position.split(',')));
    return { canvas, src, from, layer, images };
  }

  /** On its own, an icon knows nothing of the page's styles: it takes its colours along. */
  private drawing(svg: SVGSVGElement, cs: CSSStyleDeclaration): Art | null {
    const { width, height } = svg.getBoundingClientRect();
    if (!width || !height) return null;
    const style = `color:${cs.color};fill:${cs.fill};stroke:${cs.stroke};stroke-width:${cs.strokeWidth}`, look = [width, height, style, svg.innerHTML].join();
    let known = this.drawings.get(svg);
    // While it fades in or unfolds, it looks different every time without a word in the page.
    const moves = svg.getAnimations({ subtree: true }).some((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity);
    if (known?.look !== look || known.moves) this.drawings.set(svg, (known = { look, moves, shown: known?.shown, src: this.sourceOf(svg, width, height, style), ...(/currentcolor/i.test(svg.outerHTML) && { ink: cs.color }) }));
    const canvas = this.load(known.src);
    if (canvas) known.shown = { canvas, src: known.src, ...(known.ink && { ink: known.ink }) };
    return known.shown ?? null;
  }

  private sourceOf(svg: SVGSVGElement, width: number, height: number, style: string): string {
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', String(Math.ceil(width * 2)));
    copy.setAttribute('height', String(Math.ceil(height * 2)));
    copy.setAttribute('style', style);
    this.dress(svg, copy);
    this.bringParts(svg, copy);
    return 'data:image/svg+xml,' + encodeURIComponent(new this.win.XMLSerializer().serializeToString(copy));
  }

  /** What classes and rules of the page do to the parts goes into the copy. Only what differs from the part around: a colour from outside still gets in. */
  private dress(svg: SVGSVGElement, copy: SVGSVGElement): void {
    const from = svg.querySelectorAll('*'), to = copy.querySelectorAll<SVGElement>('*'), { win } = this;
    if (from.length > STYLED) return;
    const seen = new Map<Element, string[]>(), of = (el: Element) => {
      let v = seen.get(el);
      if (!v) { const cs = win.getComputedStyle(el); seen.set(el, (v = HANDED.map((k) => cs.getPropertyValue(k)))); }
      return v;
    };
    from.forEach((el, i) => {
      const around = el.parentElement, out = to[i]?.style;
      if (!around || !out) return;
      const cs = win.getComputedStyle(el), was = of(around);
      of(el).forEach((v, k) => { if (v !== was[k]) out.setProperty(HANDED[k]!, v); });
      for (const k in OWN) { const v = cs.getPropertyValue(k); if (v && v !== OWN[k]) out.setProperty(k, v); }
      if (out.transform) for (const k of ['transform-origin', 'transform-box']) out.setProperty(k, cs.getPropertyValue(k));
    });
  }

  /** What a drawing only points at (an icon from the page's common set, a gradient) comes along: outside of the page there is nothing to point at. */
  private bringParts(svg: SVGSVGElement, copy: SVGSVGElement): void {
    const has = new Set([...svg.querySelectorAll('[id]')].map((e) => e.id)), found: Element[] = [];
    const follow = (text: string) => {
      for (const [, a, b] of text.matchAll(/href="#([^"]+)"|url\((?:&quot;|["'])?#([^)"'&]+)/g)) {
        const id = (a ?? b)!, part = has.has(id) || found.length >= PARTS ? null : svg.ownerDocument.getElementById(id);
        has.add(id);
        if (!part || !(part instanceof this.win.SVGElement)) continue;
        found.push(part);
        follow(part.outerHTML);
      }
    };
    follow(copy.outerHTML);
    if (!found.length) return;
    const defs = svg.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'defs');
    defs.append(...found.map((e) => e.cloneNode(true)));
    copy.append(defs);
  }

  private load(src: string): HTMLImageElement | null {
    let image = this.images.get(src);
    if (!image) {
      image = new this.win.Image();
      image.src = src;
      this.images.set(src, image);
      if (this.images.size > KEPT) this.images.delete(this.images.keys().next().value!);
    }
    return image.complete && image.naturalWidth ? image : null;
  }
}
