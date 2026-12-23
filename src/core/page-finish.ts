// Some WebGL pages hide the canvas of three.js and show another one: they copy each picture there and finish it, mostly with WebGPU
// (colours, brightness, glow). three.js knows nothing about that, and the headset would get the raw picture, often a dark one.
// So while the page is still on the monitor, both canvases are compared, and in VR each eye's picture gets the same change of colours.
import type { WebGLRenderer, WebGLRenderTarget } from './three';

/** One colour of the raw picture, what it has become on the page (both 0..1, as on the screen), and how much of the picture it takes. */
export interface Swatch { raw: readonly number[]; seen: readonly number[]; count: number }
export interface Finish {
  /** for r, g and b: what comes out at each of `KNOTS` */
  curves: number[][];
  /** then: out[j] = Σ in[i] · mix[i][j] */
  mix: number[][];
}

const STEPS = 16;
/** Closer to each other where it is dark: there a small difference is easy to see. */
export const KNOTS = Array.from({ length: STEPS + 1 }, (_, i) => (i / STEPS) ** 2);
const RGB = [0, 1, 2] as const;

const W = 160, H = 90; // pixels to compare
const EVERY = 1500, AGAIN = 100; // ms
const KEEP = 6; // pictures

/** A straight line between the knots around `x`: which one is the lower, and how far to the next. */
function between(x: number): [number, number] {
  const i = Math.min(STEPS - 1, Math.floor(Math.sqrt(Math.max(0, x)) * STEPS + 1e-9));
  return [i, Math.min(1, (x - KNOTS[i]!) / (KNOTS[i + 1]! - KNOTS[i]!))];
}

/** Solves m · x = y. */
function solve(m: number[][], y: number[]): number[] {
  const n = y.length, a = m.map((row, i) => [...row, y[i]!]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let k = i + 1; k < n; k++) if (Math.abs(a[k]![i]!) > Math.abs(a[p]![i]!)) p = k;
    [a[i], a[p]] = [a[p]!, a[i]!];
    for (let k = 0; k < n; k++) {
      const f = k === i ? 0 : a[k]![i]! / a[i]![i]!;
      if (f) for (let j = i; j <= n; j++) a[k]![j]! -= f * a[i]![j]!;
    }
  }
  return a.map((row, i) => row[n]! / row[i]!);
}

const grid = (n: number) => Array.from({ length: n }, () => new Array<number>(n).fill(0));

export function applyFinish({ curves, mix }: Finish, raw: readonly number[]): number[] {
  const c = RGB.map((i) => { const [k, t] = between(raw[i]!), v = curves[i]!; return v[k]! * (1 - t) + v[k + 1]! * t; });
  return RGB.map((j) => Math.min(1, Math.max(0, RGB.reduce<number>((s, i) => s + c[i]! * mix[i]![j]!, 0))));
}

/** How far the raw colours are from those on the page, on average; with a finish, how far they still are after it. */
export function distance(list: readonly Swatch[], f?: Finish): number {
  let sum = 0, all = 0;
  for (const { raw, seen, count } of list) {
    const c = f ? applyFinish(f, raw) : raw;
    sum += count * RGB.reduce<number>((s, i) => s + Math.abs(c[i]! - seen[i]!), 0) / 3;
    all += count;
  }
  return all ? sum / all : 0;
}

/** The change of colours that turns the raw picture into the page's. Null: there is none to speak of, or it is not only a matter of colours. */
export function findFinish(list: readonly Swatch[]): Finish | null {
  const before = distance(list);
  if (list.length < 8 || before < 0.012) return null;
  // A rare colour counts for less than a common one, but for more than its share: it may be all over the next picture.
  const mean = list.reduce((s, { count }) => s + count, 0) / list.length;
  const curves = RGB.map((c) => {
    const m = grid(STEPS + 1), y = new Array<number>(STEPS + 1).fill(0);
    for (const { raw, seen, count } of list) {
      const [k, t] = between(raw[c]!), at = [[k, 1 - t], [k + 1, t]] as const;
      for (const [i, a] of at) { y[i]! += count * a * seen[c]!; for (const [j, b] of at) m[i]![j]! += count * a * b; }
    }
    // Where the picture has had no such colours, the curve goes on evenly, and white stays white.
    for (let i = 1; i < STEPS; i++) for (const [p, a] of [[i - 1, 1], [i, -2], [i + 1, 1]] as const) for (const [q, b] of [[i - 1, 1], [i, -2], [i + 1, 1]] as const) m[p]![q]! += 2.25 * mean * a * b;
    m[STEPS]![STEPS]! += mean;
    y[STEPS]! += mean;
    let top = 0;
    return solve(m, y).map((v) => (top = Math.max(top, Math.min(1, v))));
  });
  const one = RGB.map((i) => RGB.map((j) => +(i === j))), m = grid(3), y = grid(3), loose = 0.1 * mean;
  for (const { raw, seen, count } of list) {
    const c = applyFinish({ curves, mix: one }, raw);
    for (const i of RGB) for (const j of RGB) { m[i]![j]! += count * c[i]! * c[j]!; y[i]![j]! += count * c[i]! * seen[j]!; }
  }
  for (const i of RGB) { m[i]![i]! += loose; y[i]![i]! += loose; }
  const columns = RGB.map((j) => solve(m, y.map((row) => row[j]!)));
  const finish = { curves, mix: RGB.map((i) => RGB.map((j) => columns[j]![i]!)) };
  const after = distance(list, finish);
  return after < 0.06 && after < before * 0.6 ? finish : null;
}

/** Two pictures of the same size, RGBA bytes. Neighbours are taken together: glow and sharpening change single pixels most. */
export function swatches(raw: ArrayLike<number>, seen: ArrayLike<number>, width: number, height: number): Swatch[] {
  const found = new Map<number, { raw: number[]; seen: number[]; count: number }>();
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const a = [0, 0, 0], b = [0, 0, 0];
    for (let v = y - 1; v <= y + 1; v++) for (let u = x - 1; u <= x + 1; u++) {
      const at = (v * width + u) * 4;
      for (const i of RGB) { a[i]! += raw[at + i]! / 2295; b[i]! += seen[at + i]! / 2295; } // 9 pixels of 255
    }
    const key = a.reduce((k, n) => k * 12 + Math.min(11, Math.floor(Math.sqrt(n) * 12)), 0);
    let s = found.get(key);
    if (!s) found.set(key, s = { raw: [0, 0, 0], seen: [0, 0, 0], count: 0 });
    for (const i of RGB) { s.raw[i]! += a[i]!; s.seen[i]! += b[i]!; }
    s.count++;
  }
  return [...found.values()].map(({ raw: a, seen: b, count }) => ({ raw: a.map((n) => n / count), seen: b.map((n) => n / count), count: Math.sqrt(count) }));
}

type Shown = HTMLElement & { checkVisibility?(o: object): boolean };
const isShown = (el: Shown): boolean => {
  if (!el.isConnected || el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false;
  const { width, height } = el.getBoundingClientRect();
  return width > 0 && height > 0;
};

/** Compares the canvases of a page while it is not in VR. */
export class PageFinish {
  private readonly pictures: Swatch[][] = [];
  private next = 0;
  private waiting = false;
  private contexts: CanvasRenderingContext2D[] | null = null;

  constructor(private readonly win: Window & typeof globalThis, private readonly canvas: HTMLCanvasElement) {}

  /** The page has drawn to its canvas. Whatever it does with that, it does before it returns to the browser. */
  drew(): void {
    const now = this.win.performance.now();
    if (this.waiting || now < this.next) return;
    this.next = now + EVERY;
    const other = this.other();
    if (!other) return;
    this.waiting = true;
    this.win.queueMicrotask(() => {
      this.waiting = false;
      try { if (!this.compare(other)) this.next = now + AGAIN; } catch { this.next = Infinity; } // the browser does not let us read it
    });
  }

  find(): Finish | null { return findFinish(this.pictures.flat()); }

  /** The canvas that the page shows instead of the renderer's. */
  private other(): HTMLCanvasElement | null {
    const { canvas, win } = this;
    if (!canvas.width || !canvas.height || (canvas instanceof win.HTMLElement && isShown(canvas))) return null;
    const ratio = canvas.width / canvas.height;
    for (const c of win.document.querySelectorAll('canvas')) {
      if (c === canvas || !c.height || Math.abs(c.width / c.height / ratio - 1) > 0.03 || !isShown(c)) continue;
      const { width, height } = c.getBoundingClientRect();
      if (width * height > (win.innerWidth * win.innerHeight) / 4 && !this.seeThrough.has(c)) return c;
    }
    return null;
  }

  /** Canvases with places where the page behind them shows: signs and numbers over the picture. */
  private readonly seeThrough = new WeakSet<HTMLCanvasElement>();

  private compare(other: HTMLCanvasElement): boolean {
    this.contexts ??= RGB.slice(0, 2).map(() => {
      const c = this.win.document.createElement('canvas');
      c.width = W;
      c.height = H;
      return c.getContext('2d', { willReadFrequently: true })!;
    });
    const [raw, seen] = [this.canvas, other].map((c, i) => {
      const x = this.contexts![i]!;
      x.clearRect(0, 0, W, H);
      x.drawImage(c, 0, 0, W, H);
      return x.getImageData(0, 0, W, H).data;
    }) as [Uint8ClampedArray, Uint8ClampedArray];
    let light = [0, 0], open = 0;
    for (let i = 0; i < seen.length; i += 4) {
      light = [light[0]! + raw[i]! + raw[i + 1]! + raw[i + 2]!, light[1]! + seen[i]! + seen[i + 1]! + seen[i + 2]!];
      if (seen[i + 3]! < 250) open++;
    }
    if (!light[0] || !light[1]) return false; // one of them is not drawn yet, or is gone already
    if (open) { this.seeThrough.add(other); return false; }
    this.pictures.push(swatches(raw, seen, W, H));
    if (this.pictures.length > KEEP) this.pictures.shift();
    return true;
  }
}

const VERTEX = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0, 0.0, 1.0); }`;
// Dark colours get much brighter, and the steps between them would show: a little noise, less than one step of the raw picture, hides them.
const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D picture;
uniform vec3 curves[${STEPS + 1}];
uniform mat3 mixing;
out vec4 color;
float at(float x, int c) {
  int i = min(${STEPS - 1}, int(sqrt(x) * ${STEPS}.0));
  float a = float(i) / ${STEPS}.0, b = float(i + 1) / ${STEPS}.0;
  return mix(curves[i][c], curves[i + 1][c], clamp((x - a * a) / (b * b - a * a), 0.0, 1.0));
}
void main() {
  vec4 raw = texelFetch(picture, ivec2(gl_FragCoord.xy), 0);
  float noise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 c = clamp(raw.rgb + noise / 255.0 * step(0.5 / 255.0, raw.rgb), 0.0, 1.0);
  color = vec4(clamp(mixing * vec3(at(c.r, 0), at(c.g, 1), at(c.b, 2)), 0.0, 1.0), raw.a);
}`;

/** Changes the colours of a finished picture in its place. */
export class FinishPass {
  private readonly gl: WebGL2RenderingContext;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private frame: WebGLFramebuffer | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private size = '';
  /** Why it does not work here. */
  trouble: string | null = null;

  constructor(private readonly renderer: WebGLRenderer, private readonly finish: Finish) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    if (!this.gl.blitFramebuffer || !renderer.resetState) this.trouble = 'WebGL is too old';
  }

  draw(target: WebGLRenderTarget, { x, y, z: w, w: h }: { x: number; y: number; z: number; w: number }): void {
    if (this.trouble) return;
    const { gl, renderer: r } = this, before = r.getRenderTarget();
    r.setRenderTarget(target);
    const to = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    try {
      const first = !this.program;
      if (first) { while (gl.getError()); this.prepare(); }
      gl.disable(gl.SCISSOR_TEST);
      this.fit(target.width, target.height);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, to);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.frame);
      gl.blitFramebuffer(x, y, x + w, y + h, x, y, x + w, y + h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      const error = first ? gl.getError() : 0;
      if (error) { this.trouble = 'GL error ' + error; return; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, to);
      for (const what of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.STENCIL_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.RASTERIZER_DISCARD]) gl.disable(what);
      gl.colorMask(true, true, true, true);
      gl.depthMask(false);
      gl.viewport(x, y, w, h);
      gl.useProgram(this.program);
      gl.bindVertexArray(this.vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.bindSampler(0, null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } finally {
      r.resetState(); // three.js has to forget what it believed to be set
      r.setRenderTarget(before);
    }
  }

  dispose(): void {
    const { gl } = this;
    gl.deleteProgram(this.program);
    gl.deleteTexture(this.texture);
    gl.deleteFramebuffer(this.frame);
    gl.deleteVertexArray(this.vao);
    this.program = this.texture = this.frame = this.vao = null;
    this.size = '';
  }

  private prepare(): void {
    const { gl, finish: { curves, mix } } = this, program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('page finish: ' + gl.getProgramInfoLog(program));
    this.program = program;
    this.vao = gl.createVertexArray();
    gl.useProgram(program);
    gl.uniform1i(gl.getUniformLocation(program, 'picture'), 0);
    gl.uniform3fv(gl.getUniformLocation(program, 'curves'), KNOTS.flatMap((_, k) => curves.map((c) => c[k]!)));
    gl.uniformMatrix3fv(gl.getUniformLocation(program, 'mixing'), false, mix.flat());
  }

  /** As large as the whole picture of the headset: a smoothed one can only be copied to the same place. */
  private fit(width: number, height: number): void {
    const { gl } = this, size = width + 'x' + height;
    if (this.size === size) return;
    const solid = !gl.getParameter(gl.ALPHA_BITS); // an old three.js asks for a picture without alpha, and a smoothed one is only copied to its own kind
    this.size = size;
    gl.deleteTexture(this.texture);
    gl.deleteFramebuffer(this.frame);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture = gl.createTexture());
    gl.texStorage2D(gl.TEXTURE_2D, 1, solid ? gl.RGB8 : gl.RGBA8, width, height);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame = gl.createFramebuffer());
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
  }
}
