// Some WebGL pages hide the canvas of three.js and show another one: they copy each picture there and finish it, mostly with WebGPU
// (colours, brightness, glow). three.js knows nothing about that, and the headset would get the raw picture, often a dark one.
// So while the page is still on the monitor, both canvases are compared, and in VR each eye's picture gets the same change of colours.
import { forgetState } from './three';
import type { WebGLRenderer, WebGLRenderTarget } from './three';

/** One colour of the raw picture, what it has become on the page (both 0..1, as on the screen), and how much of the picture it takes. */
export interface Swatch { raw: readonly number[]; seen: readonly number[]; count: number }
export interface Finish {
  /** for r, g and b: what comes out at each of `KNOTS` */
  curves: number[][];
  /** then: out[j] = Σ in[i] · mix[i][j] */
  mix: number[][];
  /**
   * What this misses, for each colour apart: a page may turn bright colours another way than the dark ones that fill its picture.
   * r, g, b to add, for `SIDE`³ raw colours, r first; the square roots of the raw ones are at even distances.
   */
  rest?: Float32Array;
}

const STEPS = 16;
/** Closer to each other where it is dark: there a small difference is easy to see. */
export const KNOTS = Array.from({ length: STEPS + 1 }, (_, i) => (i / STEPS) ** 2);
const RGB = [0, 1, 2] as const;
export const SIDE = 9;

const W = 480, H = 270; // pixels to compare, by threes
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

/** The eight colours of `rest` around a raw one: where they are, and how much each counts. */
function corners(raw: readonly number[]): [number, number][] {
  let list: [number, number][] = [[0, 1]];
  RGB.forEach((c) => {
    const at = Math.sqrt(Math.min(1, Math.max(0, raw[c]!))) * (SIDE - 1), i = Math.min(SIDE - 2, Math.floor(at)), t = at - i, step = SIDE ** c;
    list = list.flatMap(([n, a]) => [[n + i * step, a * (1 - t)], [n + (i + 1) * step, a * t]] as [number, number][]);
  });
  return list;
}

/**
 * What `finish` misses, spread over the colours in between: near the colours that were seen it is theirs, far from all of them it fades away.
 * Least squares, solved step by step (conjugate gradients), all three channels at once.
 */
function findRest(list: readonly Swatch[], finish: Finish): Float32Array {
  const size = SIDE ** 3, mean = list.reduce((s, { count }) => s + count, 0) / list.length, even = 0.01 * mean, none = 0.0005 * mean;
  const spots = list.map(({ raw }) => corners(raw)), where = Int32Array.from(spots.flat(), ([n]) => n * 3), share = Float32Array.from(spots.flat(), ([, a]) => a);
  const times = (x: Float32Array, y: Float32Array): void => {
    for (let i = 0; i < x.length; i++) y[i] = x[i]! * none;
    for (let c = 0, step = 1; c < 3; c++, step *= SIDE) for (let n = 0; n < size; n++) {
      if (Math.floor(n / step) % SIDE === SIDE - 1) continue;
      for (let i = n * 3; i < n * 3 + 3; i++) { const d = (x[i + step * 3]! - x[i]!) * even; y[i]! -= d; y[i + step * 3]! += d; }
    }
    for (let k = 0; k < list.length; k++) for (let i = 0; i < 3; i++) {
      let v = 0;
      for (let q = k * 8; q < k * 8 + 8; q++) v += share[q]! * x[where[q]! + i]!;
      v *= list[k]!.count;
      for (let q = k * 8; q < k * 8 + 8; q++) y[where[q]! + i]! += share[q]! * v;
    }
  };
  const dot = (a: Float32Array, b: Float32Array): number => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!; return s; };
  const x = new Float32Array(size * 3), left = new Float32Array(size * 3), y = new Float32Array(size * 3);
  list.forEach(({ raw, seen, count }, k) => {
    const c = applyFinish(finish, raw);
    for (const [n, a] of spots[k]!) for (const i of RGB) left[n * 3 + i]! += count * a * (seen[i]! - c[i]!);
  });
  const way = left.slice();
  let much = dot(left, left);
  const enough = much * 1e-5;
  for (let k = 0; k < 60 && much > enough; k++) {
    times(way, y);
    const far = much / dot(way, y);
    for (let i = 0; i < x.length; i++) { x[i]! += far * way[i]!; left[i]! -= far * y[i]!; }
    const now = dot(left, left), keep = now / much;
    for (let i = 0; i < x.length; i++) way[i] = left[i]! + keep * way[i]!;
    much = now;
  }
  return x;
}

export function applyFinish({ curves, mix, rest }: Finish, raw: readonly number[]): number[] {
  const c = RGB.map((i) => { const [k, t] = between(raw[i]!), v = curves[i]!; return v[k]! * (1 - t) + v[k + 1]! * t; });
  const near = rest && corners(raw);
  return RGB.map((j) => {
    const out = RGB.reduce<number>((s, i) => s + c[i]! * mix[i]![j]!, 0);
    return Math.min(1, Math.max(0, near ? near.reduce((s, [n, a]) => s + a * rest[n * 3 + j]!, Math.min(1, Math.max(0, out))) : out));
  });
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
  return after < 0.06 && after < before * 0.6 ? { ...finish, rest: findRest(list, finish) } : null;
}

/**
 * Two pictures of the same size, RGBA bytes, in squares of 3 × 3 pixels: glow and sharpening change single ones most.
 * A square with an edge in it says little: a small lamp together with the dark around it is neither, and nobody would know what the page does with bright colours.
 */
export function swatches(raw: ArrayLike<number>, seen: ArrayLike<number>, width: number, height: number): Swatch[] {
  const found = new Map<number, number[]>(), sum = [0, 0, 0, 0, 0, 0], low = [0, 0, 0], high = [0, 0, 0];
  for (let y = 0; y + 3 <= height; y += 3) for (let x = 0; x + 3 <= width; x += 3) {
    sum.fill(0); low.fill(255); high.fill(0);
    for (let v = y; v < y + 3; v++) for (let u = x; u < x + 3; u++) for (let i = 0, at = (v * width + u) * 4; i < 3; i++, at++) {
      const n = raw[at]!;
      sum[i]! += n;
      sum[i + 3]! += seen[at]!;
      if (n < low[i]!) low[i] = n;
      if (n > high[i]!) high[i] = n;
    }
    let key = 0;
    for (const i of RGB) key = key * 12 + Math.min(11, Math.floor(Math.sqrt(sum[i]! / 2295) * 12)); // 9 pixels of 255
    const edge = Math.max(high[0]! - low[0]!, high[1]! - low[1]!, high[2]! - low[2]!), much = 1 / (1 + (edge / 24) ** 2);
    let s = found.get(key);
    if (!s) found.set(key, s = [0, 0, 0, 0, 0, 0, 0]);
    for (let i = 0; i < 6; i++) s[i]! += much * sum[i]!;
    s[6]! += much;
  }
  return [...found.values()].map((s) => {
    const mean = s.map((n) => n / 2295 / s[6]!);
    return { raw: mean.slice(0, 3), seen: mean.slice(3, 6), count: Math.sqrt(s[6]!) };
  });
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
      x.imageSmoothingEnabled = false; // single pixels of both, from the same places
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
precision highp sampler3D;
uniform sampler2D picture;
uniform vec3 curves[${STEPS + 1}];
uniform mat3 mixing;
uniform sampler3D rest;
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
  vec3 more = texture(rest, (sqrt(c) * ${SIDE - 1}.0 + 0.5) / ${SIDE}.0).rgb;
  color = vec4(clamp(clamp(mixing * vec3(at(c.r, 0), at(c.g, 1), at(c.b, 2)), 0.0, 1.0) + more, 0.0, 1.0), raw.a);
}`;

/** Changes the colours of a finished picture in its place. */
export class FinishPass {
  private readonly gl: WebGL2RenderingContext;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;
  private rest: WebGLTexture | null = null;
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
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_3D, this.rest);
      gl.bindSampler(1, null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_3D, null);
    } finally {
      forgetState(r);
      r.setRenderTarget(before);
    }
  }

  dispose(): void {
    const { gl } = this;
    gl.deleteProgram(this.program);
    gl.deleteTexture(this.texture);
    gl.deleteTexture(this.rest);
    gl.deleteFramebuffer(this.frame);
    gl.deleteVertexArray(this.vao);
    this.program = this.texture = this.rest = this.frame = this.vao = null;
    this.size = '';
  }

  private prepare(): void {
    const { gl, finish: { curves, mix, rest } } = this, program = gl.createProgram()!;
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
    gl.uniform1i(gl.getUniformLocation(program, 'rest'), 1);
    // The page's own ways to read pixels must not reach this picture, and are left as they were.
    const own = [gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES]
      .map((what) => [what, gl.getParameter(what) as number | boolean] as const);
    const buffer = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING) as WebGLBuffer | null, colours = new Float32Array(SIDE ** 3 * 4);
    if (rest) for (let i = 0; i < rest.length; i++) colours[Math.floor(i / 3) * 4 + i % 3] = rest[i]!;
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    for (const [what] of own) gl.pixelStorei(what, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.rest = gl.createTexture());
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, SIDE, SIDE, SIDE);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, SIDE, SIDE, SIDE, gl.RGBA, gl.FLOAT, colours);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, f, gl.CLAMP_TO_EDGE);
    for (const [what, value] of own) gl.pixelStorei(what, value);
    gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buffer);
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
