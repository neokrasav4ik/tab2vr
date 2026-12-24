// Smooth edges for pages that draw their world into a buffer of their own without them: on a monitor small steps on an edge hardly show, in a
// headset they flicker with every movement of the head. The graphics card then takes several samples on every edge, and three.js makes the
// finished picture of them after each draw. A page may draw into the same buffer several times: on a computer the
// samples stay for the next draw, in the browser of a standalone headset three.js throws them away.
//
// With samples the card also calls the page's shader for pixels whose middle is outside of the triangle, with values that lie outside, too.
// The root of a number a little below zero is no number then, and a glow of the page's own spreads such a point into black rectangles.
// So the samples are cleaned before the finished picture is made of them. Where that does not work, only a world drawn in one go gets samples.
import { CleanSamples } from './clean-samples';
import type { WebGLRenderer, WebGLRenderTarget } from './three';

const SAMPLES = 4;
const SURE = 30; // frames
const DRAWS = 8; // each of them makes the finished picture anew, of all pixels
const HALF = 1016; // HalfFloatType
const KINDS = new Set([1009, HALF]); // 1009: UnsignedByteType. Every card can blend samples of these

export class SmoothEdges {
  private readonly draws = new Map<WebGLRenderTarget, number>();
  private world: WebGLRenderTarget | null = null;
  private candidate: WebGLRenderTarget | null = null;
  private same = 0;
  private readonly changed = new Set<WebGLRenderTarget>();
  private on = false;
  private restore: (() => void) | null = null;
  private clean: CleanSamples | null = null;
  private readonly most: number;

  constructor(userAgent = '') { this.most = /OculusBrowser/.test(userAgent) ? 1 : DRAWS; }

  /**
   * Pages copy what they have drawn so far, for glass and water that the rest is seen through. From samples there is no copying:
   * they get the finished picture.
   */
  watch(renderer: WebGLRenderer): void {
    this.clean = CleanSamples.watch(renderer, (t) => this.changed.has(t) && t.texture.type === HALF); // whole numbers are always numbers
    const r = renderer as unknown as Record<'copyFramebufferToTexture', ((...args: unknown[]) => unknown) | undefined>, { copyFramebufferToTexture: copy } = r, own = Object.getOwnPropertyDescriptor(r, 'copyFramebufferToTexture');
    if (!copy) return;
    const { changed } = this, mine = r.copyFramebufferToTexture = function (this: unknown, ...args: unknown[]) {
      const target = renderer.getRenderTarget() as WebGLRenderTarget | null;
      if (!target || !changed.has(target)) return copy.apply(this, args);
      const { samples } = target, [face, level] = [renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel()];
      target.samples = 0;
      renderer.setRenderTarget(target, face, level);
      try { return copy.apply(this, args); } finally {
        target.samples = samples;
        renderer.setRenderTarget(target, face, level);
      }
    };
    this.restore = () => { if (r.copyFramebufferToTexture !== mine) return; if (own) Object.defineProperty(r, 'copyFramebufferToTexture', own); else delete r.copyFramebufferToTexture; };
  }

  /** The page draws something for the first eye, not from inside of another draw. `world`: what the player sees. */
  note(target: WebGLRenderTarget, world: boolean): void {
    this.draws.set(target, (this.draws.get(target) ?? 0) + 1);
    if (world && (!this.world || target.width > this.world.width)) this.world = target;
  }

  /** Has this buffer got samples from here? */
  has(target: WebGLRenderTarget): boolean { return this.changed.has(target); }

  /** `draw` covers the whole buffer, and draws nothing that has edges. */
  cover(draw: () => void): void {
    const { clean } = this;
    if (!clean || clean.whole) return draw();
    clean.whole = true;
    try { draw(); } finally { clean.whole = false; }
  }

  /** After the picture of the first eye. */
  endEye(): void {
    const { world: t } = this;
    const fits = !!t && this.draws.get(t)! <= (this.clean && !this.clean.failed ? this.most : 1) && (this.changed.has(t) || !t.samples) && KINDS.has(t.texture.type) && ((t as { textures?: unknown[] }).textures?.length ?? 1) === 1;
    if (t) { this.same = fits && t === this.candidate ? this.same + 1 : 0; this.candidate = t; }
    if (t && this.on && !fits && this.changed.has(t)) this.set(t, 0);
    if (t && this.on && this.possible && !this.changed.has(t)) this.set(t, SAMPLES); // the page has made another buffer
    this.world = null;
    this.draws.clear();
  }

  get possible(): boolean { return this.same >= SURE; }

  /** Before a frame. */
  turn(on: boolean): void {
    if (on === this.on || (on && !this.possible)) return;
    this.on = on;
    if (on) this.set(this.candidate!, SAMPLES); else for (const t of this.changed) this.set(t, 0);
  }

  private set(target: WebGLRenderTarget, samples: number): void {
    if (samples) this.changed.add(target); else this.changed.delete(target);
    target.samples = samples;
    target.dispose(); // three.js makes it anew at the next draw
  }

  dispose(): void { this.turn(false); this.clean?.dispose(); this.restore?.(); this.clean = this.restore = null; }
}
