// A canvas of the page with marks on things of its world: in VR it is a pane of glass far out in the page's own line of sight, as large as all that
// the page's picture shows. So each mark is before its thing for both eyes, wherever the player stands and looks.
import type { Mesh, Texture } from 'three';
import { placeFar } from './far-marks';
import type { Rect } from './page-ui';
import { isKept, pictureOf, timesKept } from './small-copy';
import type { Through } from './tied-canvas';

/** `without`: pixels of it that are shown elsewhere. */
export interface GlassCanvas { canvas: HTMLCanvasElement; without: readonly Rect[]; opacity: number }
/** `through`: what the page looked through when it drew it. */
export interface Glass extends GlassCanvas { through: Through }

const WHOLE = { x: 0, y: 0, w: 1, h: 1 };

export class FarGlass {
  private shown = '';

  constructor(private readonly mesh: Mesh, private readonly texture: Texture, private readonly ctx: CanvasRenderingContext2D) { mesh.visible = false; }

  /** `far`: units of the page. */
  draw(glass: Glass | null, far: number, put: (mesh: Mesh, to: number[]) => void): void {
    this.mesh.visible = !!glass;
    if (!glass) return;
    const { canvas, without, opacity, through: { world, lens } } = glass;
    put(this.mesh, placeFar([1, 0, 0, 1, 0, 0], WHOLE, WHOLE, { world, lens, own: lens }, far));
    const from = pictureOf(canvas), now = isKept(canvas) ? [timesKept(canvas), opacity, ...without.flatMap((r) => [r.x, r.y, r.w, r.h])].join() : '';
    if (now && now === this.shown) return;
    this.shown = now;
    const { ctx } = this, { canvas: own } = ctx, { width, height } = from;
    if (own.width !== width || own.height !== height) { own.width = width; own.height = height; this.texture.dispose(); } else ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = opacity;
    ctx.drawImage(from, 0, 0);
    const [kx, ky] = [width / canvas.width, height / canvas.height]; // the page may have changed its size since
    for (const r of without) ctx.clearRect(r.x * kx, r.y * ky, r.w * kx, r.h * ky);
    this.texture.needsUpdate = true;
  }
}
