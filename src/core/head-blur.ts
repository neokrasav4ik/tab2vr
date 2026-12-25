// Pages that write down for each pixel how far it has moved on the screen, and then blur along that. On a flat screen that is the way of the
// player's look, but a head turns all the time while the eyes stay on what they look at: a blur along with the head smears just that. Other
// steps need the whole way, to find the point in the last picture. So only the steps that blur get another picture, without the head's part.
// How the page counts such a way (which numbers, how large, which way up) is found by looking: the turn of the head is known, and so is what it
// moves the picture by.
import type { Texture } from 'three';
import type { WebGLRenderer, WebGLRenderTarget } from './three';

/** From where a point is on the screen (-1 to 1) to where it was, if it is far away. By rows. */
export type Way = readonly number[];
/** `seen`: with the head as it was. `body`: as if only the body had moved. */
export interface Ways { seen: Way; body: Way }
/** In the first two numbers of a pixel, or in the last two: this much for the whole width and height from the middle. */
export interface Scale { at: 0 | 2; x: number; y: number }

const FLOAT = 1015, HALF = 1016; // three.js: what a texture is made of
const W = 24, H = 16; // points that are looked at
const TURNED = 0.012; // of the half width: less tells nothing
const TRIES = 40; // that many looks at one picture that show no way
const LONG = 200; // frames without a picture: the page has thrown it away
const LOOKS = 12; // that many at what a step has made, without a hint of a way: it is a picture
const RED = 1028, RED_INT = 1029;
const AGREE = 0.3; // so many of the points have to move with the world: the others are the game's people, or hands
const FEW = 24; // points, less are chance: a helmet may leave only a slit to see through
const NEAR = 1.15; // numbers that are the same but for how they were rounded
const CLOSE = 0.12;

export const wayAt = (m: Way, x: number, y: number): [number, number] => {
  const w = m[6]! * x + m[7]! * y + m[8]!;
  return [(m[0]! * x + m[1]! * y + m[2]!) / w - x, (m[3]! * x + m[4]! * y + m[5]!) / w - y];
};

/** Where most of the numbers are close together: what moves on its own gives any others. */
function common(v: number[]): number {
  let from = 0, most = 0, best = 0;
  for (const sign of [1, -1]) {
    const all = v.filter((n) => n * sign > 0).map(Math.abs).sort((a, b) => a - b);
    from = 0;
    all.forEach((n, i) => { while (n > all[from]! * NEAR) from++; if (i - from + 1 > most) { most = i - from + 1; best = all[(from + i) >> 1]! * sign; } });
  }
  return best;
}

/** Is it another turn of the head? */
export function another(a: Way, b: Way): boolean {
  const [x, y] = wayAt(a, 0, 0), [u, v] = wayAt(b, 0, 0);
  return Math.hypot(x - u, y - v) > 0.2 * Math.hypot(x, y);
}

/** What the page's numbers mean, if they are the way of the points on the screen. `pixels`: `w` times `h` of them, four numbers each. */
export function scaleOf(pixels: ArrayLike<number>, w: number, h: number, seen: Way): Scale | null {
  const ways = Array.from({ length: w * h }, (_, i) => wayAt(seen, ((i % w) + 0.5) / w * 2 - 1, (Math.floor(i / w) + 0.5) / h * 2 - 1));
  for (const at of [0, 2] as const) {
    const drawn = (i: number): boolean => !!pixels[i * 4 + at] || !!pixels[i * 4 + at + 1];
    const most = [0, 1].map((k) => Math.max(0, ...ways.filter((_, i) => drawn(i)).map((v) => Math.abs(v[k]!)))) as [number, number];
    if (!(Math.max(...most) > TURNED)) continue;
    const of = (k: 0 | 1): number | null => {
      const from = ways.flatMap((v, i) => { const p = pixels[i * 4 + at + k]!; return Math.abs(v[k]!) > most[k] / 3 && p ? [p / v[k]!] : []; });
      return from.length >= FEW && most[k] > TURNED / 6 ? common(from) : null;
    };
    const x = of(0), y = of(1);
    if (!x || !y || !isFinite(x) || !isFinite(y)) continue;
    let good = 0, there = 0;
    ways.forEach((v, i) => {
      const a = pixels[i * 4 + at]!, b = pixels[i * 4 + at + 1]!;
      if (!drawn(i)) return;
      there++;
      if (Math.hypot(a / x - v[0], b / y - v[1]) < CLOSE * Math.hypot(...v) + 0.0005) good++;
    });
    if (good >= FEW && good > there * AGREE) return { at, x, y };
  }
  return null;
}

const VERTEX = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }';
const LOOK = `#version 300 es
precision highp float; uniform highp sampler2D way; out vec4 color;
void main() { vec2 s = vec2(textureSize(way, 0)); color = texelFetch(way, ivec2(gl_FragCoord.xy / vec2(${W}.0, ${H}.0) * s), 0); }`;
// What keeps its place in the picture (a helmet, hands) or was never drawn (the sky) would only start to move: the shorter way is right.
const CLEAN = `#version 300 es
precision highp float; uniform highp sampler2D way; uniform mat3 seen, body; uniform vec2 scale; uniform bool last; out vec4 color;
vec2 at(mat3 m, vec2 p) { vec3 v = m * vec3(p, 1.0); return v.xy / v.z; }
void main() {
  color = texelFetch(way, ivec2(gl_FragCoord.xy), 0); vec2 p = gl_FragCoord.xy / vec2(textureSize(way, 0)) * 2.0 - 1.0;
  vec2 v = last ? color.zw : color.xy, own = v + (at(body, p) - at(seen, p)) * scale;
  if (dot(own / scale, own / scale) < dot(v / scale, v / scale)) v = own;
  if (last) color.zw = v; else color.xy = v;
}`;

interface Pass { program: WebGLProgram; at: Record<string, WebGLUniformLocation | null> }
interface Kit { look: Pass; clean: Pass; vao: WebGLVertexArrayObject; small: WebGLFramebuffer; pixels: WebGLRenderbuffer; pack: WebGLBuffer }
interface Known { tries: number; guess: Scale | null; seen: Way | null; scale: Scale | null }

export class HeadBlur {
  private readonly gl: WebGL2RenderingContext;
  private kit: Kit | null = null;
  private broken = false;
  private readonly known = new WeakMap<Texture, Known>();
  private readonly made = new Map<Texture, WebGLRenderTarget>();
  private asked: { texture: Texture; seen: Way; sync: WebGLSync } | null = null;

  private next: Texture | null = null;
  /** What steps have asked for since the last choice of `next`: nobody can look at what no step reads. */
  private readonly wanted = new Set<Texture>();
  /** The pictures of this frame, and what each place in a shader has read last. */
  private present = new Set<Texture>();
  private readonly slots = new WeakMap<object, Texture>();
  private readonly gone = new Map<Texture, number>();

  constructor(private readonly renderer: WebGLRenderer, private readonly say: (text: string) => void = () => {}) { this.gl = renderer.getContext() as WebGL2RenderingContext; }

  /** May this be a picture of ways? */
  mayBe(texture: Texture): boolean {
    return !this.broken && (texture.type === FLOAT || texture.type === HALF) && (this.known.get(texture)?.tries ?? 0) < TRIES;
  }

  /** A step has made this out of the ways: may it be ways again? Until it has been looked at, yes. */
  tells(texture: Texture): boolean {
    if (this.broken) return true;
    if (texture.type !== FLOAT && texture.type !== HALF) return false; // too coarse for a place in a picture
    if ((texture.format as number) === RED || (texture.format as number) === RED_INT) return false; // one number is no way
    const { tries = 0, guess, scale } = this.known.get(texture) ?? {};
    return !!scale || tries < (guess ? TRIES : LOOKS);
  }
  /** Looks at such a one, when it is its turn. */
  notice(texture: Texture, ways: Ways | null, now = texture): void {
    if (!ways || this.broken) return;
    try { this.poll(); this.ask(texture, now, ways.seen); } catch { this.broken = true; }
  }
  meetAll(textures: Iterable<Texture>): void {
    this.present = new Set(textures);
    for (const [t, to] of this.made) {
      const n = this.present.has(t) ? 0 : (this.gone.get(t) ?? 0) + 1;
      if (n < LONG) { this.gone.set(t, n); continue; }
      to.dispose();
      this.made.delete(t);
      this.gone.delete(t);
    }
  }
  /** A page that changes the size of its picture makes all of them anew. What a shader now reads in the same place is the same thing. */
  meet(texture: Texture, slot: object): void {
    const last = this.slots.get(slot);
    if (last === texture) return;
    this.slots.set(slot, texture);
    const known = last && !this.present.has(last) && last.type === texture.type && last.format === texture.format && this.known.get(last);
    if (known && !this.known.has(texture)) this.known.set(texture, known);
  }
  /** One is looked at after another. */
  among(textures: Iterable<Texture>): void {
    let least = Infinity;
    this.next = null;
    const wanted = new Set(this.wanted);
    this.wanted.clear();
    for (const t of textures) if (wanted.has(t)) { const { tries = 0, scale } = this.known.get(t) ?? {}; if (!scale && tries < least) { least = tries; this.next = t; } }
  }

  /** The same without the head's part. `now`: where the picture is for this eye. Null: it is not such a picture, or that is not known yet. */
  without(texture: Texture, of: WebGLRenderTarget, ways: Ways | null, now = texture): Texture | null {
    if (!ways || !this.mayBe(texture)) return null;
    try {
      this.poll();
      const { scale } = this.known.get(texture) ?? {};
      if (scale) return this.clean(texture, now, of, ways, scale);
      this.ask(texture, now, ways.seen);
    } catch { this.broken = true; }
    return null;
  }

  private glOf(texture: Texture): WebGLTexture | null {
    const { properties } = this.renderer as unknown as { properties?: { get(o: object): { __webglTexture?: WebGLTexture } } };
    return properties?.get(texture).__webglTexture ?? null;
  }

  private ask(texture: Texture, now: Texture, seen: Way): void {
    this.wanted.add(texture);
    if (!this.asked && texture === this.next && Math.max(...[-0.8, 0, 0.8].map((x) => Math.hypot(...wayAt(seen, x, 0)))) > TURNED) this.look(texture, now, seen);
  }
  private look(texture: Texture, now: Texture, seen: Way): void {
    const { gl } = this, from = this.glOf(now);
    if (!from) return;
    this.draw((kit) => {
      gl.useProgram(kit.look.program);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.bindFramebuffer(gl.FRAMEBUFFER, kit.small);
      gl.viewport(0, 0, W, H);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, kit.pack);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    });
    this.asked = { texture, seen, sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)! };
  }

  private poll(): void {
    const { gl, asked, kit } = this;
    if (!asked || !kit || gl.getSyncParameter(asked.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    gl.deleteSync(asked.sync);
    this.asked = null;
    const pixels = new Float32Array(W * H * 4), pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, kit.pack);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    const known = this.known.get(asked.texture) ?? { tries: 0, guess: null, seen: null, scale: null }, found = scaleOf(pixels, W, H, asked.seen), { guess } = known;
    this.known.set(asked.texture, known);
    known.tries++;
    if (!found) return;
    // Once may be chance, and so may twice in the same turn: a color stays as it is when the head turns faster.
    if (guess && !another(known.seen!, asked.seen)) return;
    if (guess && guess.at === found.at && Math.abs(found.x / guess.x - 1) < CLOSE && Math.abs(found.y / guess.y - 1) < CLOSE) {
      known.scale = found;
      this.say(`picture: the page blurs what moves (x${found.x.toFixed(2)}, ${found.y.toFixed(2)}): not by the turn of the head`);
    }
    known.guess = found;
    known.seen = asked.seen;
  }

  private clean(texture: Texture, now: Texture, of: WebGLRenderTarget, { seen, body }: Ways, { at, x, y }: Scale): Texture | null {
    const { gl, renderer: r } = this, from = this.glOf(now);
    if (!from) return null;
    let to = this.made.get(texture);
    if (!to || to.width !== of.width || to.height !== of.height) {
      to?.dispose();
      const { type, format, minFilter, magFilter, wrapS, wrapT, internalFormat, colorSpace } = texture;
      this.made.set(texture, to = new (of.constructor as new (w: number, h: number, o: object) => WebGLRenderTarget)(of.width, of.height,
        { type, format, minFilter, magFilter, wrapS, wrapT, internalFormat, colorSpace, depthBuffer: false, generateMipmaps: false }));
      const before = r.getRenderTarget(), face = r.getActiveCubeFace(), level = r.getActiveMipmapLevel();
      r.setRenderTarget(to); // three.js makes it
      r.setRenderTarget(before, face, level);
    }
    const { properties } = r as unknown as { properties: { get(o: object): { __webglFramebuffer?: WebGLFramebuffer } } }, frame = properties.get(to).__webglFramebuffer;
    if (!frame) return null;
    this.draw((kit) => {
      const { program, at: u } = kit.clean;
      gl.useProgram(program);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniformMatrix3fv(u.seen!, true, seen);
      gl.uniformMatrix3fv(u.body!, true, body);
      gl.uniform2f(u.scale!, x, y);
      gl.uniform1i(u.last!, at ? 1 : 0);
      gl.viewport(0, 0, of.width, of.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    return [to.texture].flat()[0]!;
  }

  /** three.js knows what it has set last and must find it like that. */
  private draw(f: (kit: Kit) => void): void {
    const { gl, renderer: r } = this, get = <T>(what: number) => gl.getParameter(what) as T;
    const program = get<WebGLProgram | null>(gl.CURRENT_PROGRAM), vao = get<WebGLVertexArrayObject | null>(gl.VERTEX_ARRAY_BINDING), unit = get<number>(gl.ACTIVE_TEXTURE);
    const to = get<WebGLFramebuffer | null>(gl.DRAW_FRAMEBUFFER_BINDING), read = get<WebGLFramebuffer | null>(gl.READ_FRAMEBUFFER_BINDING), view = get<Int32Array>(gl.VIEWPORT);
    const on = [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST].filter((c) => gl.isEnabled(c));
    gl.activeTexture(gl.TEXTURE0);
    const texture = get<WebGLTexture | null>(gl.TEXTURE_BINDING_2D), sampler = get<WebGLSampler | null>(gl.SAMPLER_BINDING);
    try {
      const kit = this.kit ??= this.make();
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
      gl.bindSampler(0, null);
      gl.bindVertexArray(kit.vao);
      for (const c of on) gl.disable(c);
      r.state.buffers.color.setMask(true); // three.js sets it for each material
      f(kit);
    } finally {
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.bindSampler(0, sampler);
      gl.activeTexture(unit);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
      gl.viewport(view[0]!, view[1]!, view[2]!, view[3]!);
      for (const c of on) gl.enable(c);
    }
  }

  private make(): Kit {
    const { gl } = this, pass = (text: string): Pass => {
      const program = gl.createProgram()!;
      for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, text]] as const) {
        const s = gl.createShader(kind)!;
        gl.shaderSource(s, source);
        gl.compileShader(s);
        gl.attachShader(program, s);
        gl.deleteShader(s);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('head blur: ' + gl.getProgramInfoLog(program));
      return { program, at: Object.fromEntries(['seen', 'body', 'scale', 'last'].map((n) => [n, gl.getUniformLocation(program, n)])) };
    };
    const small = gl.createFramebuffer()!, pixels = gl.createRenderbuffer()!, pack = gl.createBuffer()!, bound = gl.getParameter(gl.RENDERBUFFER_BINDING) as WebGLRenderbuffer | null, packed = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
    gl.bindRenderbuffer(gl.RENDERBUFFER, pixels);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA32F, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, small);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, pixels);
    const good = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindRenderbuffer(gl.RENDERBUFFER, bound);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, W * H * 16, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, packed);
    if (!good) throw new Error('head blur: no picture of floats');
    return { look: pass(LOOK), clean: pass(CLEAN), vao: gl.createVertexArray()!, small, pixels, pack };
  }

  dispose(): void {
    const { gl, kit } = this;
    for (const t of this.made.values()) t.dispose();
    this.made.clear();
    if (this.asked) gl.deleteSync(this.asked.sync);
    this.asked = null;
    if (kit) { for (const { program } of [kit.look, kit.clean]) gl.deleteProgram(program); gl.deleteFramebuffer(kit.small); gl.deleteRenderbuffer(kit.pixels); gl.deleteBuffer(kit.pack); gl.deleteVertexArray(kit.vao); }
    this.kit = null;
    this.broken = true;
  }
}
