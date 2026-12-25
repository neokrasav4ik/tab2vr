// How far away is what the page aims at? The crosshair has to be there, or each eye sees it over something else. The page has just drawn its
// world for an eye, so the answer is in that picture's depth: a small part of it is copied, and the card walks along the page's line of fire.
import { ownDepth } from './reversed-depth';
import type { PerspectiveCamera, WebGLRenderer, WebGLRenderTarget } from './three';
import type { V3 } from './orbit';

const SIDE = 384; // pixels
const EVERY = 3; // frames
const FAR = 250, LIMIT = 150; // scene units
const QUICK = 0.05, SLOW = 0.5; // seconds
const COMPLETION = 0x91b1; // of KHR_parallel_shader_compile
const SHADER = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D depth; uniform mat4 P; uniform vec3 o, d; uniform vec4 view; uniform vec4 part; uniform vec2 corner, reach; uniform float flipped;
out vec4 color;
// x: how far the ray is behind what is seen there, y: is it in the part that was copied, z: how far away is what is seen
vec3 behind(float t) {
  vec3 p = o + d * t; vec4 c = P * vec4(p, 1.0);
  if (c.w <= 0.0) return vec3(0.0);
  vec2 at = view.xy + (c.xy / c.w * 0.5 + 0.5) * view.zw;
  if (any(lessThan(at, part.xy)) || any(greaterThanEqual(at, part.zw))) return vec3(0.0);
  float z = texelFetch(depth, ivec2(at - corner), 0).r, n = flipped > 0.5 ? z : z * 2.0 - 1.0;
  float seen = -P[3][2] / (n + P[2][2]);
  return vec3(seen - p.z, 1.0, -seen);
}
void main() {
  float hit = 0.0, last = reach.x; bool clear = false, hidden = false;
  for (int i = 0; i < 72; i++) {
    float t = reach.x * pow(reach.y / reach.x, float(i) / 71.0); vec3 b = behind(t);
    if (b.y > 0.5) {
      if (b.x <= 0.0) { clear = true; hidden = false; }
      else if (b.z < reach.x) hidden = true; // the hero stands between this eye and that place: the page's camera looks past him
      else if (hidden) { hit = t; break; } // it was behind him that the ray has met something
      else if (clear && b.x < 0.5 + (t - last) * 1.5) {
        float near = last, far = t;
        for (int k = 0; k < 6; k++) { float m = (near + far) * 0.5; if (behind(m).x > 0.0) far = m; else near = m; }
        hit = far; break;
      }
    }
    last = t;
  }
  float s = hit > 0.0 ? reach.x / hit : 0.0;
  vec3 e = fract(s * 0.999 * vec3(1.0, 255.0, 65025.0)); e -= e.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0);
  color = vec4(e, hidden && hit == 0.0 ? 0.0 : 1.0);
}`;

interface Kit { program: WebGLProgram; vao: WebGLVertexArrayObject; out: WebGLFramebuffer; color: WebGLTexture; pack: WebGLBuffer; at: Record<string, WebGLUniformLocation | null> }
interface Copy { frame: WebGLFramebuffer; texture: WebGLTexture; width: number; height: number }

export class AimDepth {
  /** Scene units along the line of fire. Null: not known yet. */
  distance: number | null = null;
  /** The same, but it takes its time: what is aimed with must not hop. */
  calm: number | null = null;
  private readonly gl: WebGL2RenderingContext;
  private kit: Kit | null = null;
  private readonly copies = new Map<number, Copy | null>();
  private readonly kinds = new WeakMap<WebGLFramebuffer, number>();
  /** Has it several samples to a pixel? */
  private readonly smooth = new WeakMap<WebGLFramebuffer, boolean>();
  private copied: Copy | null = null;
  private corner: [number, number] = [0, 0];
  private shift: [number, number] = [0, 0];
  private waits: { sync: WebGLSync; from: number } | null = null;
  private frame = 0;
  private at = 0;
  private raw: number | null = null;
  private failed = false;

  private readonly program: WebGLProgram | null = null;
  private made = false;

  constructor(private readonly renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    // Long before it is needed: the driver takes its time for a shader, and whoever asks for it at once stands still for so long.
    try { this.program = this.compile(); } catch { this.failed = true; }
  }

  /** Has the driver made the shader? */
  private get ready(): boolean {
    const { gl } = this;
    return this.made ||= !gl.getExtension('KHR_parallel_shader_compile') || !!gl.getProgramParameter(this.program!, COMPLETION);
  }

  /** Once per frame: what the card has found out meanwhile. */
  read(now: number): void {
    const { gl, waits, kit } = this, dt = Math.min(0.1, (now - this.at) / 1000);
    this.at = now;
    if (waits && kit && gl.getSyncParameter(waits.sync, gl.SYNC_STATUS) === gl.SIGNALED) {
      const bytes = new Uint8Array(4), bound = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, kit.pack);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, bound);
      gl.deleteSync(waits.sync);
      this.waits = null;
      const s = (bytes[0]! + bytes[1]! / 255 + bytes[2]! / 65025) / 255 / 0.999;
      if (bytes[3]) this.raw = s > 0.0001 ? Math.min(LIMIT, waits.from / s) : LIMIT;
    }
    if (this.raw === null) return;
    const near = (d: number | null, time: number) => (d === null ? this.raw! : 1 / (1 / d + (1 / this.raw! - 1 / d) * (1 - Math.exp(-dt / time)))); // the eyes turn by 1 / distance
    this.distance = near(this.distance, QUICK);
    this.calm = near(this.calm, SLOW);
  }

  /**
   * `draw` draws the world for an eye with `camera` into `target`. `origin`, `dir`: the page's line of fire in the scene;
   * `from`: what is nearer than that is the hero.
   */
  watch(target: WebGLRenderTarget, camera: PerspectiveCamera, origin: V3, dir: V3, from: number, draw: () => void): void {
    const { gl, renderer: r } = this;
    if (this.failed || this.waits || ++this.frame % EVERY || r.capabilities.logarithmicDepthBuffer || !this.ready) return draw();
    this.copied = null;
    // Smoothed pictures are merged at the end, and their depth is thrown away then: that is the last moment to look at it.
    const own = Object.getOwnPropertyDescriptor(gl, 'invalidateFramebuffer'), native = gl.invalidateFramebuffer;
    const grab = (many: boolean) => { if (!this.copied) this.copy(target, camera, origin, dir, from, many); };
    const many = target.samples > 0 && !target.depthTexture; // else three.js keeps the depth itself
    gl.invalidateFramebuffer = (...args) => { try { if (many && r.getRenderTarget() === target) grab(true); } catch { this.failed = true; } native.apply(gl, args); };
    try { draw(); } finally { if (own) Object.defineProperty(gl, 'invalidateFramebuffer', own); else delete (gl as Partial<WebGL2RenderingContext>).invalidateFramebuffer; }
    try {
      const before = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      const drawn = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
      if (!this.copied && drawn) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, drawn);
        // Ask once: the script would stand still until the card's process has caught up with it.
        let smooth = this.smooth.get(drawn);
        if (smooth === undefined) this.smooth.set(drawn, smooth = (gl.getParameter(gl.SAMPLES) as number) > 0);
        grab(smooth);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, before);
      }
      if (this.copied) this.walk(target, camera, origin, dir, from);
    } catch { this.failed = true; }
  }

  /** From the framebuffer that is bound for reading. */
  private copy(target: WebGLRenderTarget, camera: PerspectiveCamera, origin: V3, dir: V3, from: number, many: boolean): void {
    const { gl } = this, source = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    if (!source) return;
    let kind = this.kinds.get(source);
    if (kind === undefined) this.kinds.set(source, kind = this.kindOf());
    // The far end is what matters: near ones are further off to the side.
    const ends = [FAR, from * 2].map((t) => this.pixel(target, camera, origin, dir, t)), [a, b] = [ends[0], ends[1] ?? ends[0]];
    if (!a || !b) return;
    const { x, y, z, w } = target.viewport, pick = (i: 0 | 1, low: number, size: number) => {
      const half = Math.max(-SIDE / 2 + 16, Math.min(SIDE / 2 - 16, (b[i] - a[i]) / 2));
      return Math.round(Math.max(low, Math.min(low + size - SIDE, a[i] + half - SIDE / 2)));
    };
    if (z < SIDE || w < SIDE) return;
    // A picture with several samples to a pixel can only be copied to the same place.
    const to = kind ? this.copyOf(kind, many ? x + z : SIDE, many ? y + w : SIDE) : null;
    if (!to) return;
    this.corner = [pick(0, x, z), pick(1, y, w)];
    const draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, cut = gl.isEnabled(gl.SCISSOR_TEST), [l, t] = this.corner, [sx, sy] = this.shift = many ? [0, 0] : this.corner;
    if (cut) gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to.frame);
    gl.blitFramebuffer(l, t, l + SIDE, t + SIDE, l - sx, t - sy, l - sx + SIDE, t - sy + SIDE, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
    if (cut) gl.enable(gl.SCISSOR_TEST);
    this.copied = to;
  }

  private pixel({ viewport: v }: WebGLRenderTarget, camera: PerspectiveCamera, o: V3, d: V3, t: number): [number, number] | null {
    const p = camera.position.clone().set(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t).applyMatrix4(camera.matrixWorldInverse);
    if (p.z > -0.01) return null;
    p.applyMatrix4(camera.projectionMatrix);
    return [v.x + (p.x * 0.5 + 0.5) * v.z, v.y + (p.y * 0.5 + 0.5) * v.w];
  }

  /** The internal format of the depth that is bound for reading, or 0. A copy must have the same. */
  private kindOf(): number {
    const { gl } = this, ask = (at: number, what: number) => gl.getFramebufferAttachmentParameter(gl.READ_FRAMEBUFFER, at, what) as number;
    if (!ask(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE)) return 0;
    const bits = ask(gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE), stencil = !!ask(gl.STENCIL_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
    return bits === 16 ? gl.DEPTH_COMPONENT16 : bits === 24 ? (stencil ? gl.DEPTH24_STENCIL8 : gl.DEPTH_COMPONENT24) : bits === 32 ? (stencil ? gl.DEPTH32F_STENCIL8 : gl.DEPTH_COMPONENT32F) : 0;
  }

  private copyOf(kind: number, width: number, height: number): Copy | null {
    const { gl, copies } = this, old = copies.get(kind);
    if (old === null || (old && old.width === width && old.height === height)) return old;
    if (old) { gl.deleteFramebuffer(old.frame); gl.deleteTexture(old.texture); }
    const bound = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture | null, draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const texture = gl.createTexture()!, frame = gl.createFramebuffer()!, stencil = kind === gl.DEPTH24_STENCIL8 || kind === gl.DEPTH32F_STENCIL8;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, kind, width, height);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, stencil ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    const good = gl.checkFramebufferStatus(gl.DRAW_FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
    gl.bindTexture(gl.TEXTURE_2D, bound);
    const copy = good ? { frame, texture, width, height } : null;
    copies.set(kind, copy);
    return copy;
  }

  private walk(target: WebGLRenderTarget, camera: PerspectiveCamera, origin: V3, dir: V3, from: number): void {
    const { gl, renderer: r } = this, back = this.remember(), kit = this.kit ??= this.make(), { at } = kit;
    const inv = camera.matrixWorldInverse, o = camera.position.clone().set(...origin).applyMatrix4(inv), d = camera.position.clone().set(...dir).transformDirection(inv);
    const { x, y, z, w } = target.viewport;
    gl.useProgram(kit.program);
    gl.bindVertexArray(kit.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.copied!.texture);
    gl.bindSampler(0, null);
    gl.uniformMatrix4fv(at.P!, false, camera.projectionMatrix.elements as unknown as Float32Array);
    gl.uniform3f(at.o!, o.x, o.y, o.z);
    gl.uniform3f(at.d!, d.x, d.y, d.z);
    gl.uniform4f(at.view!, x, y, z, w);
    gl.uniform2f(at.corner!, ...this.shift);
    gl.uniform4f(at.part!, this.corner[0], this.corner[1], this.corner[0] + SIDE, this.corner[1] + SIDE);
    gl.uniform2f(at.reach!, from, FAR);
    gl.uniform1f(at.flipped!, (r.capabilities as { reversedDepthBuffer?: boolean; reverseDepthBuffer?: boolean }).reversedDepthBuffer || (r.capabilities as { reverseDepthBuffer?: boolean }).reverseDepthBuffer || ownDepth(r) ? 1 : 0);
    for (const c of [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(c);
    r.state.buffers.color.setMask(true); // three.js sets it for each material; asking what it was would make the script wait for the card
    gl.bindFramebuffer(gl.FRAMEBUFFER, kit.out);
    gl.viewport(0, 0, 1, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, kit.pack);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    this.waits = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, from };
    back();
  }

  /** three.js knows what it has set last and must find it like that. Its own `resetState` also drops the page's clear color. Only what the browser knows without asking the card. */
  private remember(): () => void {
    const { gl } = this, get = <T>(what: number) => gl.getParameter(what) as T;
    const program = get<WebGLProgram | null>(gl.CURRENT_PROGRAM), vao = get<WebGLVertexArrayObject | null>(gl.VERTEX_ARRAY_BINDING), unit = get<number>(gl.ACTIVE_TEXTURE);
    const draw = get<WebGLFramebuffer | null>(gl.DRAW_FRAMEBUFFER_BINDING), read = get<WebGLFramebuffer | null>(gl.READ_FRAMEBUFFER_BINDING);
    const view = get<Int32Array>(gl.VIEWPORT);
    const on = [gl.DEPTH_TEST, gl.BLEND, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST].filter((c) => gl.isEnabled(c));
    gl.activeTexture(gl.TEXTURE0);
    const texture = get<WebGLTexture | null>(gl.TEXTURE_BINDING_2D), sampler = get<WebGLSampler | null>(gl.SAMPLER_BINDING);
    return () => {
      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.bindSampler(0, sampler);
      gl.activeTexture(unit);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
      gl.viewport(view[0]!, view[1]!, view[2]!, view[3]!);
      for (const c of on) gl.enable(c);
    };
  }

  private compile(): WebGLProgram {
    const { gl } = this, program = gl.createProgram()!;
    for (const [kind, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }'], [gl.FRAGMENT_SHADER, SHADER]] as const) {
      const s = gl.createShader(kind)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    gl.linkProgram(program);
    return program;
  }

  private make(): Kit {
    const { gl } = this, program = this.program!;
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('aim depth: ' + gl.getProgramInfoLog(program));
    const color = gl.createTexture()!, out = gl.createFramebuffer()!, pack = gl.createBuffer()!, vao = gl.createVertexArray()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, color);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const at = Object.fromEntries(['depth', 'P', 'o', 'd', 'view', 'part', 'corner', 'reach', 'flipped'].map((n) => [n, gl.getUniformLocation(program, n)]));
    return { program, vao, out, color, pack, at };
  }

  dispose(): void {
    const { gl, kit } = this;
    for (const c of this.copies.values()) if (c) { gl.deleteFramebuffer(c.frame); gl.deleteTexture(c.texture); }
    this.copies.clear();
    if (this.waits) gl.deleteSync(this.waits.sync);
    this.waits = null;
    gl.deleteProgram(this.program);
    if (kit) { gl.deleteFramebuffer(kit.out); gl.deleteTexture(kit.color); gl.deleteBuffer(kit.pack); gl.deleteVertexArray(kit.vao); }
    this.kit = null;
    this.failed = true;
  }
}
