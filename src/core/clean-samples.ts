// Points that are no numbers, in a picture with several samples per pixel. three.js makes the finished picture of the samples with a copy at the
// end of each draw, and one such sample is enough to spoil the pixel. Right before that copy black is drawn over all samples, and the larger
// of the two values stays: that is the picture itself, and black where there is no number. The other samples of the pixel are not touched.
import type { WebGLRenderer, WebGLRenderTarget } from './three';

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision mediump float;
out vec4 color;
void main() { color = vec4(0.0); }`;

type Blit = WebGL2RenderingContext['blitFramebuffer'];
/** What three.js remembers of the card's settings. All that is set through it needs no putting back. */
interface State {
  setBlending(kind: number): void;
  disable(what: number): void;
  useProgram(program: WebGLProgram | null): unknown;
  buffers: Record<'color' | 'depth', { setMask(on: boolean): void }>;
}

export class CleanSamples {
  /** `wanted`: the samples of this buffer are ours to clean. Null: it does not work with this page. */
  static watch(renderer: WebGLRenderer, wanted: (target: WebGLRenderTarget) => boolean): CleanSamples | null {
    const gl = renderer.getContext?.() as Partial<WebGL2RenderingContext> | undefined, { state } = renderer as unknown as { state?: Partial<State> };
    if (!gl?.blitFramebuffer || !gl.createVertexArray || !state?.setBlending || !state.useProgram || !state.buffers) return null;
    return new CleanSamples(renderer, gl as WebGL2RenderingContext, state as State, wanted);
  }

  private readonly smooth = new WeakMap<WebGLFramebuffer, boolean>();
  private readonly restore: () => void;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  failed = false;
  /** The draw that runs is a full-screen step: it has no edges to break, and some pages keep colours below zero in it, which black would wipe out. */
  whole = false;

  private constructor(private readonly renderer: WebGLRenderer, private readonly gl: WebGL2RenderingContext, private readonly state: State, wanted: (target: WebGLRenderTarget) => boolean) {
    const own = Object.getOwnPropertyDescriptor(gl, 'blitFramebuffer'), blit = gl.blitFramebuffer, self = this;
    const mine: Blit = gl.blitFramebuffer = function (this: WebGL2RenderingContext, ...args) {
      const target = self.failed || self.whole ? null : renderer.getRenderTarget() as WebGLRenderTarget | null;
      if (target && args[8] & gl.COLOR_BUFFER_BIT && args[2] === target.width && args[3] === target.height && wanted(target)) self.run(target);
      blit.apply(this, args);
    };
    this.restore = () => {
      if (gl.blitFramebuffer !== mine) return;
      if (own) Object.defineProperty(gl, 'blitFramebuffer', own); else delete (gl as Partial<WebGL2RenderingContext>).blitFramebuffer;
    };
  }

  /** What is bound for reading gets cleaned, if it has samples. */
  private run(target: WebGLRenderTarget): void {
    const { gl, renderer: r } = this;
    const from = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, to = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    if (!from) return;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, from);
    // Ask once: the script would stand still until the card's process has caught up with it.
    let smooth = this.smooth.get(from);
    if (smooth === undefined) this.smooth.set(from, smooth = (gl.getParameter(gl.SAMPLES) as number) > 0);
    try { if (smooth) this.draw(target); } catch { this.failed = true; } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    }
  }

  private draw(target: WebGLRenderTarget): void {
    const { gl, state, renderer: r } = this, { x, y, z, w } = r.getCurrentViewport(target.viewport.clone()), cut = gl.isEnabled(gl.SCISSOR_TEST);
    this.program ?? this.prepare();
    const vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null; // the browser knows that without asking the card
    for (const what of [gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE]) state.disable(what);
    if (cut) gl.disable(gl.SCISSOR_TEST);
    state.buffers.color.setMask(true);
    state.buffers.depth.setMask(false);
    state.useProgram(this.program);
    state.setBlending(1); // NormalBlending: from here on three.js believes that colours are added
    gl.blendEquation(gl.MAX);
    gl.viewport(0, 0, target.width, target.height);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(vao);
    gl.viewport(x, y, z, w);
    gl.blendEquation(gl.FUNC_ADD);
    state.buffers.depth.setMask(true); // or the page could not clear its depth
    if (cut) gl.enable(gl.SCISSOR_TEST);
  }

  private prepare(): void {
    const { gl } = this, program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('clean samples: ' + gl.getProgramInfoLog(program));
    this.program = program;
    this.vao = gl.createVertexArray();
  }

  dispose(): void {
    this.restore();
    this.gl.deleteProgram(this.program);
    this.gl.deleteVertexArray(this.vao);
    this.program = this.vao = null;
  }
}
