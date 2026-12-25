// The page's last step puts its finished picture on the canvas, pixel by pixel: it reads the colours and the depth beside a place, and they are the
// next pixels of the canvas. In the headset the picture may be smaller or larger than the eye, and a step drawn at the size of the eye then meets the
// same pixel twice, or misses one: dark lines all over the picture. So that step gets a canvas as large as the page believes it to be.
import { asScreen } from './lens-check';
import { forgetState } from './three';
import type { Material, Mesh, Object3D, WebGLRenderer, WebGLRenderTarget } from './three';
import type { Texture } from 'three';

interface Place { x: number; y: number; z: number; w: number }

const VERTEX = `#version 300 es
out vec2 at;
void main() { at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision highp float;
uniform highp sampler2D picture;
in vec2 at;
out vec4 color;
void main() { color = texture(picture, at); }`;

/** Nothing of what was there before shows through. */
export function isSolid(object: Object3D): boolean {
  let solid = true;
  object.traverseVisible((o) => {
    for (const m of [(o as Mesh).material ?? []].flat() as Material[]) if (m.transparent && m.blending !== 0) solid = false; // 0: NoBlending
  });
  return solid;
}

/** Pictures that a full-screen step reads. */
function *read(object: Object3D): Iterable<{ width: number; height: number }> {
  const meshes: Mesh[] = [];
  object.traverseVisible((o) => { if ((o as Mesh).material) meshes.push(o as Mesh); });
  for (const { material } of meshes) for (const m of [material].flat() as Array<Material & { uniforms?: Record<string, { value: unknown }>; map?: unknown }>) {
    for (const value of [m.map, ...Object.values(m.uniforms ?? {}).map((u) => u?.value)]) {
      const image = (value as Texture | null | undefined)?.isTexture && (value as Texture).image as { width?: number; height?: number } | undefined;
      if (image && image.width && image.height) yield image as { width: number; height: number };
    }
  }
}

/** Its shaders ask where on the canvas a pixel is. */
function asksPlace(object: Object3D): boolean {
  let asks = false;
  object.traverseVisible((o) => { for (const m of [(o as Mesh).material ?? []].flat()) asks ||= /gl_FragCoord/.test((m as { fragmentShader?: string }).fragmentShader ?? ''); });
  return asks;
}

/**
 * During a session three.js leaves its canvas alone, and tells the page nothing of that. What the page has asked for is noted here: with a limit of
 * its own that is less than it has been told.
 */
export class AskedSize {
  private size: readonly [number, number] | null = null;
  private ratio = 1;
  private depth = 0;
  private readonly restore: Array<() => void> = [];

  /** `before`: who has watched this renderer until now. The page need not ask again for a size that it has already. */
  constructor(private readonly renderer: WebGLRenderer, before?: AskedSize) {
    if (before?.renderer === renderer) { this.size = before.size; this.ratio = before.ratio; }
    const r = renderer as unknown as Record<string, unknown>;
    const watch = (name: string, note: (...args: number[]) => void) => {
      const own = Object.getOwnPropertyDescriptor(r, name), run = r[name] as ((...args: unknown[]) => unknown) | undefined;
      if (!run) return;
      const self = this, mine = r[name] = function (this: unknown, ...args: unknown[]) {
        if (!self.depth) note(...(args as number[]));
        self.depth++; // it calls the others itself
        try { return run.apply(this, args); } finally { self.depth--; }
      };
      this.restore.push(() => { if (r[name] !== mine) return; if (own) Object.defineProperty(r, name, own); else delete r[name]; });
    };
    watch('setSize', (w, h) => { this.size = [w!, h!]; });
    watch('setPixelRatio', (n) => { if (n) this.ratio = n; });
    watch('setDrawingBufferSize', (w, h, n) => { this.size = [w!, h!]; if (n) this.ratio = n; });
    this.answer(renderer.getContext());
  }

  /** What the page has asked for, in pixels. */
  private get asked(): readonly [number, number] | null {
    const size = this.size?.map((n) => Math.floor(n * this.ratio)) as [number, number] | undefined;
    return size && size[0] > 1 && size[1] > 1 ? size : null;
  }

  /**
   * Many pages ask WebGL itself how large their canvas has become, make their pictures as large and divide the place of a pixel by it. The canvas
   * has stayed as it was before the session, so each eye would get some other part of the picture: they hear the size that they have asked for.
   */
  private answer(gl: WebGLRenderingContext | WebGL2RenderingContext | null): void {
    if (!gl) return;
    (['drawingBufferWidth', 'drawingBufferHeight'] as const).forEach((name, i) => {
      const own = Object.getOwnPropertyDescriptor(gl, name);
      let from: object | null = gl, real: PropertyDescriptor | undefined;
      while (from && !(real = Object.getOwnPropertyDescriptor(from, name))) from = Object.getPrototypeOf(from) as object | null;
      if (!real || (own && !own.configurable)) return;
      const get = () => this.asked?.[i] ?? (real.get ? real.get.call(gl) as number : real.value as number);
      Object.defineProperty(gl, name, { get, configurable: true });
      this.restore.push(() => {
        if (Object.getOwnPropertyDescriptor(gl, name)?.get !== get) return;
        if (own) Object.defineProperty(gl, name, own); else delete (gl as unknown as Record<string, unknown>)[name];
      });
    });
  }

  /** How large the page believes its canvas to be. `told`: the size of its window. `step`: what it draws there. */
  canvas(told: readonly [number, number], step: Object3D): readonly [number, number] {
    const { asked, ratio } = this;
    if (!asked) return told;
    // A picture of that size: the page counts its pixels by it, whatever its shape. It is stretched to the eye again at the end.
    const made = [...read(step)].some(({ width, height }) => Math.abs(width - asked[0]) < 3 && Math.abs(height - asked[1]) < 3);
    if (!made && Math.abs((asked[0] / asked[1]) * (told[1] / told[0]) - 1) > 0.02) return told; // of before the session
    // Where the page asks how many pixels there are to a px, it is told one. So its canvas may still be as large as its window.
    if (ratio !== 1 && !made) return told;
    return asked;
  }

  dispose(): void { for (const f of this.restore.splice(0)) f(); }
}

export class OwnSize {
  /** The size of the canvas for this step, if it can't be drawn straight at `place`. */
  static needed(step: Object3D, asked: AskedSize, told: readonly [number, number], place: Place): readonly [number, number] | null {
    if (!isSolid(step)) return null;
    const size = asked.canvas(told, step), same = Math.abs(size[0] - place.z) < 2 && Math.abs(size[1] - place.w) < 2;
    return same && !((place.x || place.y) && asksPlace(step)) ? null : size;
  }

  private readonly gl: WebGL2RenderingContext;
  private canvas: WebGLRenderTarget | null = null;
  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  /** Why it does not work here. */
  trouble: string | null = null;

  constructor(private readonly renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    if (!this.gl.createVertexArray || !renderer.resetState) this.trouble = 'WebGL is too old';
  }

  /** `paint` draws the whole picture, `width` x `height`; it is then put at `place` in `screen`, which stays set. */
  draw(screen: WebGLRenderTarget, place: Place, width: number, height: number, paint: () => void): void {
    const { renderer: r, gl } = this, canvas = this.fit(screen, width, height);
    r.setRenderTarget(canvas);
    paint();
    r.setRenderTarget(canvas); // three.js may have turned to another one meanwhile
    const picture = gl.getFramebufferAttachmentParameter(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME) as WebGLTexture;
    r.setRenderTarget(screen);
    try {
      this.program ?? this.prepare();
      const { x, y, z: w, w: h } = place, { x: left, y: low, z: wide, w: high } = screen.scissor; // a rounder lens reaches into the other eye
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(left, low, wide, high);
      if (r.autoClear && r.autoClearDepth) { // the page's step would have done it, for what it draws over its picture
        gl.depthMask(true);
        gl.clear(gl.DEPTH_BUFFER_BIT);
      }
      for (const what of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.RASTERIZER_DISCARD]) gl.disable(what);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      gl.viewport(x, y, w, h);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, picture);
      gl.bindSampler(0, null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } finally {
      forgetState(r);
      r.setRenderTarget(screen);
    }
  }

  dispose(): void {
    this.canvas?.dispose();
    this.gl.deleteProgram(this.program);
    this.gl.deleteVertexArray(this.vao);
    this.canvas = this.program = this.vao = null;
  }

  private fit(screen: WebGLRenderTarget, width: number, height: number): WebGLRenderTarget {
    if (!this.canvas) {
      this.canvas = new (screen.constructor as new (w: number, h: number, o: object) => WebGLRenderTarget)(width, height, { depthBuffer: false, generateMipmaps: false });
      this.canvas.texture.type = 1009; // UnsignedByteType
    }
    this.canvas.setSize(width, height);
    asScreen(this.canvas, screen);
    return this.canvas;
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
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('own size: ' + gl.getProgramInfoLog(program));
    this.program = program; // its picture is number 0 by itself
    this.vao = gl.createVertexArray();
  }
}
