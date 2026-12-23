// Pages that draw their HUD on a canvas draw a key as a small box with its name inside, often letter by letter.
// While in VR the name of the controller's button goes there instead.
import { isLikelyKey, type Hints } from './hints';

type Ctx = CanvasRenderingContext2D;
interface Box { l: number; t: number; r: number; b: number; /** a plain rectangle, no rounded corners */ sharp?: boolean }
interface Letter { fill: boolean; text: string; x: number; y: number; style: Partial<Ctx> }
/** What stands in the way of a wider box moves to the right, as far as the row goes. */
interface Shift extends Box { by: number }

const STYLE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'shadowColor', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY', 'textAlign', 'textBaseline'] as const;
const METHODS = ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'roundRect', 'fillText', 'strokeText', 'clearRect', 'fillRect', 'strokeRect'] as const;
const GAP = /(\s{3,})/;

/** Returns what undoes it. */
export function renameKeyCaps(canvas: HTMLCanvasElement, hints: Pick<Hints, 'cap'>, later: (f: () => void) => void = queueMicrotask): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const page = Object.fromEntries(METHODS.map((m) => [m, ctx[m]])) as unknown as Pick<Ctx, (typeof METHODS)[number]>;
  let path: Box | null = null; // the rounded corners of the current path, or the last plain box
  let letters: Letter[] = [];
  let shifts: Shift[] = [];
  // What stands where: in this picture so far, and in the one before it.
  let now: Box[] = [], before: Box[] = [];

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
  /** The same for a box: only one as low as the row, not a background. */
  const movedBox = (x: number, y: number, w: number, h: number): number =>
    shifts.some((s) => Math.abs(h) < (s.b - s.t) * 1.5) ? moved(x + w / 2, y + h / 2) - w / 2 : x;
  const sizeNow = (): number => parseFloat(/([\d.]+)px/.exec(ctx.font)?.[1] ?? '0');
  const note = (s: string, x: number, y: number) => {
    if (now.length > 300) return;
    const size = sizeNow(), w = s.length * size * 0.6, l = x - (ctx.textAlign === 'center' ? w / 2 : ctx.textAlign === 'right' || ctx.textAlign === 'end' ? w : 0);
    now.push({ l, r: l + w, t: y - size / 2, b: y + size / 2 });
  };
  /** A key at the left end of what stands in the right half of the picture: there is room on its left, and none on its right. */
  const growsLeft = (box: Box, by: number): boolean => {
    const { a, e } = ctx.getTransform(), mid = (box.t + box.b) / 2;
    if (((box.l + box.r) / 2) * a + e < canvas.width / 2 || (box.l - by) * a + e < 0) return false;
    const near = (i: Box) => i.t < mid && i.b > mid;
    return ![...now, ...before].some((i) => near(i) && i.r > box.l - by && i.l < box.l - 1);
  };
  /** "TAB   MAP     SHIFT   RUN": keys and what they do, in columns. */
  const listed = (s: string): string => {
    if (!s.includes('   ')) return s;
    const parts = s.trim().split(GAP), names = parts.map((p, i) => (i % 2 ? null : hints.cap(p))); // at the odd places: the gaps
    if (parts.length < 7 || parts.length % 4 !== 3 || names.some((n, i) => n && i % 4 === 2)) return s;
    return names.filter(Boolean).length < 2 ? s : parts.map((p, i) => names[i]?.toUpperCase() ?? p).join('');
  };
  const isCap = (x: number, y: number): boolean => {
    const size = sizeNow(), p = path;
    return !!p && x >= p.l && x <= p.r && y >= p.t && y <= p.b && p.b - p.t < size * 3;
  };

  const flush = () => {
    if (!letters.length || !path) return;
    const list = letters, box = path, off = moved(box.l, (box.t + box.b) / 2) - box.l;
    letters = [];
    const fills = list.filter((i) => i.fill), last = fills.at(-1);
    const name = fills.map((i) => i.text).join('');
    const label = last && hints.cap(name);
    ctx.save();
    if (!label) {
      for (const i of list) { Object.assign(ctx, i.style); (i.fill ? page.fillText : page.strokeText).call(ctx, i.text, i.x + off, i.y); }
      ctx.restore();
      return;
    }
    const text = label.toUpperCase();
    Object.assign(ctx, last.style, { textAlign: 'center' });
    const h = box.b - box.t, w = box.r - box.l, wide = Math.max(w, ctx.measureText(text).width + h * 0.6), by = wide - w;
    const left = by > 0 && !!box.sharp && growsLeft(box, by) ? by : 0;
    if (by > 0) {
      // Drawn anew, as wide as the name needs.
      page.clearRect.call(ctx, box.l + off - 2, box.t - 2, w + 4, h + 4);
      page.beginPath.call(ctx);
      page.roundRect.call(ctx, box.l + off - left, box.t, wide, h, h * 0.12);
      ctx.fillStyle = 'rgba(10,10,10,0.5)';
      ctx.fill();
      Object.assign(ctx, { strokeStyle: last.style.fillStyle, lineWidth: Math.max(1, h * 0.05) });
      ctx.stroke();
      ctx.fillStyle = last.style.fillStyle!;
      // Another row may be close: only what is at the height of the box.
      if (!left) shifts.push({ l: box.r, t: box.t - h * 0.05, r: box.r + h * 2.5, b: box.b + h * 0.05, by });
    }
    page.fillText.call(ctx, text, box.l + off - left + wide / 2, last.y);
    ctx.restore();
  };

  const text = (fill: boolean) => function (this: Ctx, s: string, x: number, y: number, max?: number) {
    if (path?.sharp) { // its name comes in one piece, and nothing else is held back: many things stand in plain boxes
      const box = path;
      if (fill && isCap(x, y) && isLikelyKey(s, 'maybe') && hints.cap(s)) {
        letters = [{ fill, text: s, x, y, style: Object.fromEntries(STYLE.map((k) => [k, ctx[k]])) }];
        flush();
        now.push(box);
        path = null;
        return;
      }
    } else if (isCap(x, y)) {
      if (!letters.length) later(flush);
      letters.push({ fill, text: s, x, y, style: Object.fromEntries(STYLE.map((k) => [k, ctx[k]])) });
      return;
    }
    flush();
    // What was held back may have moved this one, too.
    const args = [listed(s), moved(x, y), y] as const;
    if (fill) note(s, x, y);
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
    clearRect(x: number, y: number, w: number, h: number) {
      flush();
      shifts = [];
      if (now.length) { before = now; now = []; }
      page.clearRect.call(ctx, x, y, w, h);
    },
    fillRect(x: number, y: number, w: number, h: number) { flush(); page.fillRect.call(ctx, movedBox(x, y, w, h), y, w, h); },
    strokeRect(x: number, y: number, w: number, h: number) {
      flush();
      path = { l: Math.min(x, x + w), t: Math.min(y, y + h), r: Math.max(x, x + w), b: Math.max(y, y + h), sharp: true };
      page.strokeRect.call(ctx, movedBox(x, y, w, h), y, w, h);
    },
    fillText: text(true),
    strokeText: text(false),
  });
  return () => { flush(); for (const m of METHODS) delete (ctx as Partial<Ctx>)[m]; };
}
