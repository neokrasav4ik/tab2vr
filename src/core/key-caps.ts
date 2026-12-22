// Pages that draw their HUD on a canvas draw a key as a small box with rounded corners and its name inside, often letter by letter.
// While in VR the name of the controller's button goes there instead.
import type { Hints } from './hints';

type Ctx = CanvasRenderingContext2D;
interface Box { l: number; t: number; r: number; b: number }
interface Letter { fill: boolean; text: string; x: number; y: number; style: Partial<Ctx> }
/** What stands in the way of a wider box moves to the right, as far as the row goes. */
interface Shift extends Box { by: number }

const STYLE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'textAlign', 'textBaseline'] as const;
const METHODS = ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'roundRect', 'fillText', 'strokeText', 'clearRect'] as const;

/** Returns what undoes it. */
export function renameKeyCaps(canvas: HTMLCanvasElement, hints: Pick<Hints, 'cap'>, later: (f: () => void) => void = queueMicrotask): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const page = Object.fromEntries(METHODS.map((m) => [m, ctx[m]])) as unknown as Pick<Ctx, (typeof METHODS)[number]>;
  let path: Box | null = null; // the rounded corners of the current path
  let letters: Letter[] = [];
  let shifts: Shift[] = [];

  const add = (x: number, y: number) => {
    path = path ? { l: Math.min(path.l, x), t: Math.min(path.t, y), r: Math.max(path.r, x), b: Math.max(path.b, y) } : { l: x, t: y, r: x, b: y };
  };
  // Everything is compared as the page meant it, before it was moved.
  const moved = (x: number, y: number): number => {
    let by = 0;
    for (const s of shifts) {
      if (y < s.t || y > s.b || x < s.l || x > s.r) continue;
      s.r = Math.max(s.r, x + (s.b - s.t) * 2.5);
      by += s.by;
    }
    return x + by;
  };
  const isCap = (x: number, y: number): boolean => {
    const size = parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? '0'), p = path;
    return !!p && x >= p.l && x <= p.r && y >= p.t && y <= p.b && p.b - p.t < size * 3;
  };

  const flush = () => {
    if (!letters.length || !path) return;
    const list = letters, box = path, off = moved(box.l, (box.t + box.b) / 2) - box.l;
    letters = [];
    const fills = list.filter((i) => i.fill), last = fills.at(-1);
    const label = last && hints.cap(fills.map((i) => i.text).join(''));
    ctx.save();
    if (!label) {
      for (const i of list) { Object.assign(ctx, i.style); (i.fill ? page.fillText : page.strokeText).call(ctx, i.text, i.x + off, i.y); }
      ctx.restore();
      return;
    }
    const text = label.toUpperCase();
    Object.assign(ctx, last.style, { textAlign: 'center' });
    const h = box.b - box.t, w = box.r - box.l, wide = Math.max(w, ctx.measureText(text).width + h * 0.6), by = wide - w;
    if (by > 0) {
      // Drawn anew, as wide as the name needs.
      page.clearRect.call(ctx, box.l + off - 2, box.t - 2, w + 4, h + 4);
      page.beginPath.call(ctx);
      page.roundRect.call(ctx, box.l + off, box.t, wide, h, h * 0.12);
      ctx.fillStyle = 'rgba(10,10,10,0.5)';
      ctx.fill();
      Object.assign(ctx, { strokeStyle: last.style.fillStyle, lineWidth: Math.max(1, h * 0.05) });
      ctx.stroke();
      ctx.fillStyle = last.style.fillStyle!;
      // Another row may be close: only what is at the height of the box.
      shifts.push({ l: box.r, t: box.t - h * 0.05, r: box.r + h * 2.5, b: box.b + h * 0.05, by });
    }
    page.fillText.call(ctx, text, box.l + off + wide / 2, last.y);
    ctx.restore();
  };

  const text = (fill: boolean) => function (this: Ctx, s: string, x: number, y: number, max?: number) {
    if (isCap(x, y)) {
      if (!letters.length) later(flush);
      letters.push({ fill, text: s, x, y, style: Object.fromEntries(STYLE.map((k) => [k, ctx[k]])) });
      return;
    }
    flush();
    // What was held back may have moved this one, too.
    const args = [s, moved(x, y), y] as const;
    (fill ? page.fillText : page.strokeText).apply(ctx, max === undefined ? [...args] : [...args, max]);
  };
  Object.assign(ctx, {
    beginPath() { flush(); path = null; page.beginPath.call(ctx); },
    moveTo(x: number, y: number) { page.moveTo.call(ctx, moved(x, y), y); },
    lineTo(x: number, y: number) { page.lineTo.call(ctx, moved(x, y), y); },
    arcTo(x1: number, y1: number, x2: number, y2: number, r: number) {
      add(x1, y1); add(x2, y2);
      page.arcTo.call(ctx, moved(x1, y1), y1, moved(x2, y2), y2, r);
    },
    roundRect(x: number, y: number, w: number, h: number, r?: number) {
      add(x, y); add(x + w, y + h);
      page.roundRect.call(ctx, moved(x, y), y, w, h, r);
    },
    clearRect(x: number, y: number, w: number, h: number) { flush(); shifts = []; page.clearRect.call(ctx, x, y, w, h); },
    fillText: text(true),
    strokeText: text(false),
  });
  return () => { flush(); for (const m of METHODS) delete (ctx as Partial<Ctx>)[m]; };
}
