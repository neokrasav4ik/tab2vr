// Some games draw their HUD, and the menu of their pause, with three.js itself: flat pictures over the finished one, places on the screen and no
// depth. In the headset each eye would have them somewhere else, so they are left out of its picture. They get a buffer of their own instead, and
// that hangs in the world where the screen with the page's menus is.
import { asScreen } from './lens-check';
import { lookOf } from './page-canvases';
import type { Matrix4 } from 'three';
import { forgetState } from './three';
import type { WebGLRenderer, WebGLRenderTarget } from './three';

const TALL = 1440; // pixels at most
const W = 48, H = 27; // pixels to look at
const LARGER = 1.3; // than as tall as the screen
const AGAIN = 90; // frames until it is looked at again
const GONE = 10; // frames after the last one that had it

export interface HudEye { viewport?: { x: number; y: number; z: number; w: number }; projectionMatrix: Matrix4; matrixWorldInverse: Matrix4 }

/** The size of the buffer for a page that lays out its picture for `told`. */
export function hudSize(told: { w: number; h: number }): { w: number; h: number } {
  const k = Math.min(1, TALL / told.h);
  return { w: Math.max(1, Math.round(told.w * k)), h: Math.max(1, Math.round(told.h * k)) };
}

/** Its size, where the screen's width and height are 1: in its own shape, and larger than that is, as pages draw the small print of a HUD for a
 * monitor. `screen`: width by height, meters. */
export function hudPlace(shape: number, screen: { width: number; height: number }): { w: number; h: number } {
  const k = screen.width / screen.height / shape; // above 1: narrower than the screen
  return k > 1 ? { w: Math.min(1, LARGER / k), h: Math.min(k, LARGER) } : { w: 1, h: k };
}

const VERTEX = `#version 300 es
uniform mat4 place;
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = place * vec4(at - 0.5, 0.0, 1.0);
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D picture;
in vec2 at;
out vec4 color;
void main() { color = texture(picture, at); }`;

export class DrawnHud {
  private readonly gl: WebGL2RenderingContext;
  private target: WebGLRenderTarget | null = null;
  private program: WebGLProgram | null = null;
  private place: WebGLUniformLocation | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private small: { frame: WebGLFramebuffer; color: WebGLRenderbuffer; pixels: WebGLBuffer } | null = null;
  private sent: WebGLSync | null = null;
  private asked = -Infinity;
  private frame = -Infinity;
  private eye = -1;
  /** It has been seen to be a HUD: what covers everything later on is a menu, and no step of the game's picture. */
  private known = false;
  private seen = false;

  constructor(private readonly renderer: WebGLRenderer) { this.gl = renderer.getContext() as WebGL2RenderingContext; }

  get works(): boolean { return !!this.gl.createVertexArray && !!this.renderer.resetState; }

  /** One draw of the page. `told`: the size that the page believes its picture to have. */
  draw(frame: number, eye: number, told: { w: number; h: number }, screen: WebGLRenderTarget, paint: () => void): void {
    const first = frame !== this.frame;
    if (!first && eye !== this.eye) return; // the same once more, for the other eye
    this.frame = frame;
    this.eye = eye;
    const { renderer: r, gl } = this, { autoClear } = r, { enabled } = r.xr, before = r.getRenderTarget(), { w, h } = hudSize(told);
    this.target ??= new (screen.constructor as new (w: number, h: number, o: object) => WebGLRenderTarget)(w, h, { depthBuffer: true, generateMipmaps: false });
    this.target.texture.type = 1009; // UnsignedByteType
    this.target.setSize(w, h);
    asScreen(this.target, screen);
    r.xr.enabled = false;
    try {
      r.setRenderTarget(this.target);
      if (first) {
        gl.disable(gl.SCISSOR_TEST);
        gl.colorMask(true, true, true, true);
        gl.depthMask(true);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        forgetState(r);
        r.setRenderTarget(this.target);
      }
      r.autoClear = false;
      paint();
    } finally {
      r.autoClear = autoClear;
      r.xr.enabled = enabled;
      r.setRenderTarget(before);
    }
  }

  /** Is there something of the page to show in this frame? */
  has(frame: number): boolean { return !!this.target && this.seen && frame - this.frame < GONE; }

  /** Looks at what is on it now and then, without waiting for the graphics card. */
  look(frame: number): void {
    const { gl, renderer: r, target } = this;
    if (!target || frame - this.frame >= GONE) return;
    if (this.sent) {
      if (gl.clientWaitSync(this.sent, 0, 0) === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(this.sent);
      this.sent = null;
      const data = new Uint8Array(W * H * 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.small!.pixels);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const look = lookOf(data, true);
      if (look === 'hud') this.known = true;
      this.seen = look === 'hud' || (look === 'picture' && this.known);
      return;
    }
    if (frame - this.asked < (this.seen ? AGAIN : AGAIN / 6)) return;
    this.asked = frame;
    const before = r.getRenderTarget();
    r.setRenderTarget(target);
    this.small ??= this.makeSmall();
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.small.frame);
    gl.blitFramebuffer(0, 0, target.width, target.height, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.LINEAR);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.small.frame);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.small.pixels);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.sent = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    forgetState(r);
    r.setRenderTarget(before);
  }

  /** Over the finished picture of each eye. `at`: where the middle of it is in the world, one unit wide and tall. */
  show(screen: WebGLRenderTarget, eyes: readonly HudEye[], at: Matrix4): void {
    const { renderer: r, gl, target } = this;
    if (!target) return;
    const before = r.getRenderTarget(), m = at.clone();
    r.setRenderTarget(target);
    const picture = gl.getFramebufferAttachmentParameter(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME) as WebGLTexture;
    r.setRenderTarget(screen);
    try {
      this.program ?? this.prepare();
      for (const what of [gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST, gl.SCISSOR_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.RASTERIZER_DISCARD]) gl.disable(what);
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // what is drawn over nothing has its alpha in it
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.bindSampler(0, null);
      for (const { viewport: v, projectionMatrix, matrixWorldInverse } of eyes) {
        if (!v) continue;
        gl.viewport(v.x, v.y, v.z, v.w);
        gl.uniformMatrix4fv(this.place, false, m.copy(projectionMatrix).multiply(matrixWorldInverse).multiply(at).elements);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    } finally {
      forgetState(r);
      r.setRenderTarget(before);
    }
  }

  dispose(): void {
    const { gl, small } = this;
    this.target?.dispose();
    gl.deleteProgram(this.program);
    gl.deleteVertexArray(this.vao);
    if (small) { gl.deleteFramebuffer(small.frame); gl.deleteRenderbuffer(small.color); gl.deleteBuffer(small.pixels); }
    if (this.sent) gl.deleteSync(this.sent);
    this.target = this.program = this.vao = this.small = this.sent = null;
  }

  private makeSmall(): NonNullable<DrawnHud['small']> {
    const { gl } = this, color = gl.createRenderbuffer()!, frame = gl.createFramebuffer()!, pixels = gl.createBuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, color);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, color);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pixels);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 4, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    forgetState(this.renderer);
    this.renderer.setRenderTarget(this.target);
    return { frame, color, pixels };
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
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('drawn HUD: ' + gl.getProgramInfoLog(program));
    this.program = program;
    this.place = gl.getUniformLocation(program, 'place');
    this.vao = gl.createVertexArray();
  }
}
