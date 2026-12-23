// What a page's menus look like besides their texts: icons, pictures in the background of elements, the plates under them.
import type { Rect } from './page-ui';

const KEPT = 300; // pictures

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

/** `src`: it looks the same until that changes. `from`: the part of it that shows. `ink`: the text colour, if it is drawn in that. */
export interface Art { canvas: HTMLImageElement; src: string; from?: Rect; ink?: string; /** a colour over it */ shade?: string }

/** Pictures made of what can't be drawn on a canvas as it is. They take a moment to load, and are there in one of the next updates. */
export class PageArt {
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly drawings = new WeakMap<Element, { look: string; src: string; ink?: string }>();

  constructor(private readonly win: Window & typeof globalThis) {}

  of(el: Element): Art | null {
    const cs = this.win.getComputedStyle(el);
    if (el.localName === 'svg') return this.drawing(el as SVGSVGElement, cs);
    // Often there is a gradient over it, to make the texts stand out.
    const images = cs.backgroundImage === 'none' ? [] : layersOf(cs.backgroundImage), layer = images.findIndex((i) => i.startsWith('url('));
    const url = /^url\("([^"]+)"\)/.exec(images[layer] ?? '')?.[1];
    if (!url || (!url.startsWith('data:') && new URL(url, el.baseURI).origin !== this.win.location.origin)) return null; // another site's would spoil our canvas
    const canvas = this.load(url);
    if (!canvas) return null;
    const { offsetWidth: w, offsetHeight: h } = el as HTMLElement;
    const of = (list: string) => { const all = list.split(','); return all[layer % all.length]!.trim(); };
    const from = shownPart({ w, h }, { w: canvas.naturalWidth, h: canvas.naturalHeight }, of(cs.backgroundSize), of(cs.backgroundPosition));
    const shade = layer > 0 ? gradientColor(images.slice(0, layer).join()) : null;
    return { canvas, src: url, from, ...(shade && { shade }) };
  }

  /** On its own, an icon knows nothing of the page's styles: it takes its colours along. */
  private drawing(svg: SVGSVGElement, cs: CSSStyleDeclaration): Art | null {
    const { width, height } = svg.getBoundingClientRect();
    if (!width || !height) return null;
    const style = `color:${cs.color};fill:${cs.fill};stroke:${cs.stroke};stroke-width:${cs.strokeWidth}`, look = [width, height, style, svg.innerHTML].join();
    let known = this.drawings.get(svg);
    if (known?.look !== look) this.drawings.set(svg, (known = { look, src: this.sourceOf(svg, width, height, style), ...(/currentcolor/i.test(svg.outerHTML) && { ink: cs.color }) }));
    const canvas = this.load(known.src);
    return canvas && { canvas, src: known.src, ...(known.ink && { ink: known.ink }) };
  }

  private sourceOf(svg: SVGSVGElement, width: number, height: number, style: string): string {
    const copy = svg.cloneNode(true) as SVGSVGElement;
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    copy.setAttribute('width', String(Math.ceil(width * 2)));
    copy.setAttribute('height', String(Math.ceil(height * 2)));
    copy.setAttribute('style', style);
    return 'data:image/svg+xml,' + encodeURIComponent(new this.win.XMLSerializer().serializeToString(copy));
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
