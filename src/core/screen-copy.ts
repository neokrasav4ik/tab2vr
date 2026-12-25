// A page may copy the screen in the middle of drawing its world there: a wet road, glass and water show what is behind them or above them.
// On a monitor the screen begins at 0, 0. In the headset's picture each eye has a part of its own, and three.js would copy the corner of the
// whole for both of them: the first eye's picture, a little beside its place. So the copy is taken from where the eye is.
import type { WebGLRenderer, WebGLRenderTarget } from './three';

interface Place { x: number; y: number }
type Copy = (...args: unknown[]) => unknown;

/** The arguments of three's `copyFramebufferToTexture`, moved by `by`. Before r165 the place came first, then the texture. */
export function movedCopy(args: readonly unknown[], by: Place): unknown[] {
  const first = !(args[0] as { isTexture?: boolean } | null)?.isTexture, from = (first ? args[0] : args[1]) as Place | null | undefined;
  const at = { x: (from?.x ?? 0) + by.x, y: (from?.y ?? 0) + by.y };
  return first ? [at, ...args.slice(1)] : [args[0], at, ...args.slice(2)];
}

/** Is the copy as large as the screen, not only a few points of it? */
export function takesScreen(args: readonly unknown[], width: number): boolean {
  const into = args.find((a) => (a as { isTexture?: boolean } | null)?.isTexture) as { image?: { width?: number } } | undefined;
  return (into?.image?.width ?? 0) * 2 > width;
}

/** Is the screen copied time after time? One copy, for the change from a menu to the next, is no part of the world. */
export class CopyHabit {
  private count = 0;
  private since = -Infinity;

  /** One more copy, at `at` ms. */
  seen(at: number): boolean {
    if (at - this.since > 2000) { this.since = at; this.count = 0; }
    return ++this.count > 3;
  }
}

export class ScreenCopy {
  private made: { gl: WebGL2RenderingContext; frame: WebGLFramebuffer; pixels: WebGLRenderbuffer; w: number; h: number } | null = null;

  private readonly samples = new WeakMap<WebGLFramebuffer, boolean>();

  /** `target`: the headset's picture; its viewport is the part of the eye that is drawn now. */
  run(renderer: WebGLRenderer, target: WebGLRenderTarget, copy: Copy, args: readonly unknown[]): unknown {
    const moved = movedCopy(args, target.viewport), gl = renderer.getContext() as WebGL2RenderingContext;
    // The headset's buffer may have several samples for each pixel, and there is no copying from those: first one pixel is made of them.
    const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    if (bound && !this.samples.has(bound)) this.samples.set(bound, !!gl.blitFramebuffer && gl.getParameter(gl.SAMPLES) > 0); // asked once: the page's thread waits for the answer
    if (!bound || !this.samples.get(bound)) return copy.apply(renderer, moved);
    const { width: w, height: h } = target;
    if (this.made?.gl !== gl || this.made.w !== w || this.made.h !== h) this.make(gl, w, h);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.made!.frame);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); // the scissor of the eye holds
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.made!.frame);
    try { return copy.apply(renderer, moved); } finally { gl.bindFramebuffer(gl.FRAMEBUFFER, bound); }
  }

  private make(gl: WebGL2RenderingContext, w: number, h: number): void {
    this.dispose();
    const old = [gl.getParameter(gl.FRAMEBUFFER_BINDING), gl.getParameter(gl.RENDERBUFFER_BINDING)] as const;
    const frame = gl.createFramebuffer()!, pixels = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, pixels);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, old[0] as WebGLFramebuffer | null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, old[1] as WebGLRenderbuffer | null);
    this.made = { gl, frame, pixels, w, h };
  }

  dispose(): void {
    if (!this.made) return;
    const { gl, frame, pixels } = this.made;
    gl.deleteFramebuffer(frame);
    gl.deleteRenderbuffer(pixels);
    this.made = null;
  }
}
