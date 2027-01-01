// A canvas of the page with marks on things of its world: in VR it is a pane of glass far out in the page's own line of sight, as large as all that
// the page's picture shows. So each mark is before its thing for both eyes, wherever the player stands and looks.
// While the page's camera looks wherever the headset can, its lens is much wider than on a monitor, and letters on such a pane would be huge. Then each
// mark has a pane of its own: its middle is where it belongs in the world, and it is as large as on a monitor.
import type { Mesh, Texture } from 'three';
import { placeFar } from './far-marks';
import type { Rect } from './page-ui';
import { isKept, pictureOf, timesKept } from './small-copy';
import { wentTo, type Through } from './tied-canvas';

/** Where marks have been found, pixels of the canvas, and through what the page looked then. */
export interface Marks { at: readonly Rect[]; through: Through }
/** `without`: pixels of it that are shown elsewhere. */
export interface GlassCanvas { canvas: HTMLCanvasElement; without: readonly Rect[]; marks: Marks | null; opacity: number }
/** `through`: what the page looked through when it drew it. */
export interface Glass extends GlassCanvas { through: Through }
export interface Pane { mesh: Mesh; texture: Texture; ctx: CanvasRenderingContext2D }

const WHOLE = { x: 0, y: 0, w: 1, h: 1 };
const WIDER = 0.9; // of the page's own lens: from there on letters would be too large
const ON_CARD = { w: 512, h: 256 }; // pixels: browsers keep smaller canvases off the graphics card, and to draw on them they would wait for it
const MOVED = 0.01; // of the canvas: a thing may have gone so far on its own since it was found

/** Where a mark that was found at `r` is in the picture of now. Null: behind the player. */
export function markNow(r: Rect, then: Through, now: Through, w: number, h: number): Rect | null {
  const mid = [(r.x + r.w / 2) / w, (r.y + r.h / 2) / h] as const, to = then.world.every((v, i) => v === now.world[i]) && then.lens[0] === now.lens[0] ? mid : wentTo(mid, then, now);
  if (!to) return null;
  const more = MOVED * w, [x, y] = [Math.round(to[0] * w - r.w / 2 - more), Math.round(to[1] * h - r.h / 2 - more)];
  return { x, y, w: Math.round(r.w + more * 2), h: Math.round(r.h + more * 2) };
}

export class FarGlass {
  private shown = '';
  private drew = false;
  private whole: Pane | null = null;
  private readonly each: Pane[] = [];

  constructor(private readonly make: () => Pane) {}

  /** `far`: units of the page. */
  draw(glass: Glass | null, far: number, put: (mesh: Mesh, to: number[]) => void): void {
    if (glass?.through.trial && this.drew) return; // its marks are elsewhere for this frame: what was there stays
    for (const p of [this.whole, ...this.each]) if (p) p.mesh.visible = false;
    this.drew = !!glass;
    if (!glass) return;
    const { canvas, without, marks, opacity, through } = glass, { world, lens, own } = through;
    if (own && marks && lens[5]! < own * WIDER) { this.drawEach(glass, marks, own, far, put); return; }
    const { mesh, texture, ctx } = (this.whole ??= this.make());
    mesh.visible = true;
    put(mesh, placeFar([1, 0, 0, 1, 0, 0], WHOLE, WHOLE, { world, lens, own: lens }, far));
    const from = pictureOf(canvas), now = isKept(canvas) ? [timesKept(canvas), opacity, ...without.flatMap((r) => [r.x, r.y, r.w, r.h])].join() : '';
    if (now && now === this.shown) return;
    this.shown = now;
    const { canvas: mine } = ctx, { width, height } = from;
    if (mine.width !== width || mine.height !== height) { mine.width = width; mine.height = height; texture.dispose(); } else ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = opacity;
    ctx.drawImage(from, 0, 0);
    const [kx, ky] = [width / canvas.width, height / canvas.height]; // the page may have changed its size since
    for (const r of without) ctx.clearRect(r.x * kx, r.y * ky, r.w * kx, r.h * ky);
    texture.needsUpdate = true;
  }

  private drawEach({ canvas, without, opacity, through }: Glass, { at, through: then }: Marks, own: number, far: number, put: (mesh: Mesh, to: number[]) => void): void {
    const from = pictureOf(canvas), { width: w, height: h } = canvas, [kx, ky] = [from.width / w, from.height / h];
    at.forEach((found, i) => {
      const r = markNow(found, then, through, w, h);
      if (!r || r.x >= w || r.y >= h || r.x + r.w <= 0 || r.y + r.h <= 0) return;
      const { mesh, texture, ctx } = (this.each[i] ??= this.make()), { canvas: mine } = ctx;
      const [mw, mh] = [Math.max(ON_CARD.w, mine.width, Math.ceil(r.w / 64) * 64), Math.max(ON_CARD.h, mine.height, Math.ceil(r.h / 64) * 64)]; // only ever larger
      if (mine.width !== mw || mine.height !== mh) { mine.width = mw; mine.height = mh; texture.dispose(); } else ctx.clearRect(0, 0, mw, mh);
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.beginPath();
      ctx.rect(0, 0, r.w, r.h);
      ctx.clip();
      ctx.drawImage(from, -r.x, -r.y, from.width / kx, from.height / ky);
      for (const o of without) ctx.clearRect(o.x - r.x, o.y - r.y, o.w, o.h);
      ctx.restore();
      texture.needsUpdate = true;
      mesh.visible = true;
      const { world, lens } = through, size = { w, h };
      put(mesh, placeFar([1, 0, 0, 1, r.x + r.w / 2, r.y + r.h / 2], { x: -r.w / 2, y: -r.h / 2, w: mw, h: mh }, size, { world, lens, own: [0, 0, 0, 0, 0, own] }, far));
    });
  }
}
