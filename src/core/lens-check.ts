// Some games bend their finished picture like the lens of a camera does: straight lines near its edges become curved. That is done
// around the middle of the picture. On a screen that is where the player looks; in a headset the lenses look outwards, the middle is another
// direction for each eye, and the same thing ends up in two places. So spots are sent through the steps of the page instead of its world,
// and where they come out tells whether it does that. If so, the page gets even lenses (see `roundEye`).
import type { LastPicture } from './last-picture';
import { type Bend, LensGrid, stepOf } from './lens-grid';
import type { FlatCamera } from './overlays';
import type { Material, Object3D, WebGLRenderer, WebGLRenderTarget } from './three';

/** Of the way from the middle to the edge; whole pixels of the small picture. */
const NEAR = 24 / 128, FAR = 72 / 128;
export const SPOTS = [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR], [FAR, 0], [-FAR, 0], [0, FAR], [0, -FAR]] as const;
const SIDE = 256; // pixels
const SPOT = 4 / 128; // half of its size
const SOON = 3, LATER = 12, AGAIN = 60, LONG = 1500; // frames
const STEADY = 90; // frames: what changes more often is the time, or the speed of a car
const USELESS = 3; // looks at the lens
const CERTAIN = 0.03; // rain on a windscreen bends the picture too: the same lens comes out this much stronger or weaker
const ENOUGH = 5; // looks for a smaller difference than that: the one in the middle counts
const TRIES = 5; // to see spots in a picture that is made straight
const BENT = 0.012; // less than this can't be told from the pixels

interface Lens { strength: number; bend: Bend }

/** Where the light has come to, -1..1 from the middle, near `x`, `y`. `lit` and `dark`: RGBA with and without the spots. */
export function comesTo(lit: ArrayLike<number>, dark: ArrayLike<number>, side: number, x: number, y: number, reach: number): { x: number; y: number } | null {
  const px = (n: number) => ((n + 1) / 2) * side, [cx, cy, r] = [px(x), px(y), (reach * side) / 2];
  let sum = 0, sx = 0, sy = 0, most = 0;
  const at = (i: number) => Math.max(0, lit[i]! + lit[i + 1]! + lit[i + 2]! - dark[i]! - dark[i + 1]! - dark[i + 2]!);
  const each = (f: (v: number, i: number, j: number) => void) => {
    for (let j = Math.max(0, Math.floor(cy - r)); j < Math.min(side, cy + r); j++) for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(side, cx + r); i++) f(at((j * side + i) * 4), i, j);
  };
  each((v) => { most = Math.max(most, v); });
  if (most < 60) return null;
  each((v, i, j) => { if (v > most / 3) { sum += v; sx += v * (i + 0.5); sy += v * (j + 0.5); } });
  return { x: ((sx / sum) / side) * 2 - 1, y: ((sy / sum) / side) * 2 - 1 };
}

/** How strong the page's lens has to be for the middle to come out as large as it is, if the page bends its picture. 0: it doesn't. */
export const strengthOf = (lit: ArrayLike<number>, dark: ArrayLike<number>, side = SIDE): number | null => lensIn(lit, dark, side)?.strength ?? null;

/** The same, and how the picture is bent away from its middle. */
export function lensIn(lit: ArrayLike<number>, dark: ArrayLike<number>, side = SIDE): Lens | null {
  const scale: number[] = [];
  for (const [x, y] of SPOTS) {
    const far = Math.max(Math.abs(x), Math.abs(y)), p = comesTo(lit, dark, side, x, y, far > 0.3 ? 0.24 : 0.09);
    if (!p) return null;
    const out = x ? p.x / x : p.y / y;
    if (Math.abs(x ? p.y : p.x) > 0.05 || out < 0.5 || out > 2) return null; // it shakes, or this is something else
    scale.push(out);
  }
  const mean = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length, near = mean(scale.slice(0, 4)), far = mean(scale.slice(4));
  // Both spots of a pair move by the same if the page only shifts its picture: the mean of them does not.
  const bent = Math.max(Math.abs(near - 1) / 3, Math.abs(far - 1), Math.abs(near - far) / 2) > BENT;
  const [x, y] = [0, 2].map((i) => {
    const [n, f] = [mean(scale.slice(i, i + 2)), mean(scale.slice(i + 4, i + 6))], [pn, pf] = [(n * NEAR) ** 2, (f * FAR) ** 2], by = (1 / f - 1 / n) / (pf - pn);
    return { by, a: 1 / n - by * pn };
  }) as [{ by: number; a: number }, { by: number; a: number }];
  return { strength: bent ? 1 / (near - ((far - near) * NEAR ** 2) / (FAR ** 2 - NEAR ** 2)) : 0, bend: { a: (x.a + y.a) / 2, x: x.by, y: y.by } };
}

/**
 * three.js makes other shaders for the screen of the headset than for a buffer. The page's last step has those for the screen already, and
 * a check that is drawn with others would have to wait for the driver to make them: up to a sixth of a second in the middle of a menu.
 */
export function asScreen(to: WebGLRenderTarget, screen: WebGLRenderTarget): void {
  (to as { isXRRenderTarget?: boolean }).isXRRenderTarget = (screen as { isXRRenderTarget?: boolean }).isXRRenderTarget === true;
  // The second one before r152. Until r162 both are there, and to set it turns a linear color space into none, which no shader can be made for.
  const from = screen.texture as unknown as Record<string, unknown>, key = 'colorSpace' in from ? 'colorSpace' : 'encoding';
  (to.texture as unknown as Record<string, unknown>)[key] = from[key];
}

export class LensCheck {
  /** 0: the page leaves its picture as it is. */
  strength = 0;
  private target: WebGLRenderTarget | null = null;
  private waits = SOON; // frames
  private wanted = true;
  /** Asked for anew since the spots were sent. */
  private anew = false;
  /** Tries that have shown nothing: something of the page may be in the way for a while, or for ever. */
  private vain = 0;
  /** The numbers of the page's steps, and in which frame each of them was seen to change. */
  private readonly numbers = new WeakMap<object, { value: number; at: number; useless: number; lens: boolean; moved: boolean }>();
  /** Those of them that may be about the lens. `lens`: it has been seen to change with this one. */
  private readonly suspects = new Set<{ useless: number; lens: boolean }>();
  private frame = 0;
  /** What the last looks have shown, until there are enough of them to tell a small difference. */
  private readonly close: Lens[] = [];
  private sent: { sync: WebGLSync; buffers: WebGLBuffer[]; tried: Material[] | null } | null = null;
  private bend: Bend | null = null;
  private readonly grid = new LensGrid();
  /** Last steps that have been drawn as a net, and whether the picture was straight then: a shader may take its places from elsewhere. */
  private readonly steps = new WeakMap<Material, { straight: boolean | null; tries: number }>();
  /** One of them has not been tried yet. */
  private untried = false;
  /** While spots are sent. bent: as the page draws, straight: with the net. */
  private looking: 'bent' | 'straight' | null = null;
  private tried: Material[] = [];

  constructor(private readonly renderer: WebGLRenderer, private readonly found: (strength: number) => void) {}

  /** The page may have been set otherwise in its menu. */
  again(waits = LATER): void { this.wanted = this.anew = true; this.waits = waits; this.vain = 0; }

  /** The same page, with another camera. */
  like(other: LensCheck): void { this.strength = other.strength; this.bend = other.bend; this.grid.set(this.bend, this.strength); }

  /** The page draws a step of its picture to the screen. */
  step(object: Object3D, camera: FlatCamera, draw: () => void): void {
    if (!this.strength || !this.grid.wanted || this.looking === 'bent') return draw();
    const mesh = stepOf(object, camera), material = mesh?.material as Material | undefined;
    if (!material) return draw();
    let known = this.steps.get(material);
    if (!known) this.steps.set(material, (known = { straight: null, tries: 0 }));
    if (this.looking) this.tried.push(material);
    else if (known.straight === null && known.tries < TRIES) this.untried = true;
    if (this.looking || known.straight) this.grid.draw(mesh!, draw); else draw();
  }

  /** After the picture of a frame. `into`: what the page draws to the screen meanwhile goes to that target. A world that goes to the screen itself has no lens. */
  poll(last: LastPicture, screen: WebGLRenderTarget, into: (target: WebGLRenderTarget, draw: () => void) => void): void {
    this.frame++;
    this.watch(last.numbers());
    if (this.sent) return this.read();
    if (!last.hasSteps(screen)) return;
    const net = !this.wanted && this.untried;
    if (!net && (!this.wanted || --this.waits > 0)) return;
    if (net) this.untried = false;
    else {
      this.waits = Math.min(LONG, LATER * 2 ** ++this.vain);
      this.anew = false;
    }
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext, before = r.getRenderTarget() as WebGLRenderTarget | null;
    if (!gl.fenceSync || !before && !last.ready) return;
    const buffers: WebGLBuffer[] = [];
    for (const spots of [true, false]) {
      const to = this.target ??= this.make(last);
      if (!to) return;
      this.looking = net ? 'straight' : 'bent';
      this.tried = [];
      try { into(to, () => last.through((world) => this.paint(world && spots, world), screen)); } finally { this.looking = null; }
      r.setRenderTarget(to);
      const buffer = gl.createBuffer()!, bound = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, SIDE * SIDE * 4, gl.STREAM_READ);
      gl.readPixels(0, 0, SIDE, SIDE, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, bound);
      buffers.push(buffer);
    }
    r.setRenderTarget(before);
    this.sent = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, buffers, tried: net ? this.tried : null };
  }

  dispose(): void {
    if (this.sent) this.drop();
    this.target?.dispose();
    this.target = null;
    this.grid.dispose();
  }

  private make(last: LastPicture): WebGLRenderTarget | null {
    const like = last.someTarget();
    if (!like) return null;
    const { UnsignedByteType, RGBAFormat } = { UnsignedByteType: 1009, RGBAFormat: 1023 };
    // WebGLRenderTarget → (RenderTarget →) EventDispatcher: made like one of the page's own
    const target = like.clone() as WebGLRenderTarget & { textures?: unknown[] };
    Object.assign(target, { samples: 0, depthTexture: null, depthBuffer: false, stencilBuffer: false });
    Object.assign(target.texture, { type: UnsignedByteType, format: RGBAFormat, internalFormat: 'RGBA8', colorSpace: '', generateMipmaps: false, minFilter: 1006, magFilter: 1006 });
    target.setSize(SIDE, SIDE);
    target.viewport.set(0, 0, SIDE, SIDE);
    target.scissor.set(0, 0, SIDE, SIDE);
    target.scissorTest = false;
    return target;
  }

  /** Into the page's buffer that is set now: black, and white spots. */
  private paint(spots: boolean, solid: boolean): void {
    const r = this.renderer, { state } = r, gl = r.getContext(), target = r.getRenderTarget() as WebGLRenderTarget;
    state.setScissorTest(false);
    state.buffers.color.setMask(true);
    state.buffers.depth.setMask(true);
    state.buffers.color.setClear(0, 0, 0, solid ? 1 : 0, false);
    gl.clear(gl.COLOR_BUFFER_BIT | (target.depthBuffer ? gl.DEPTH_BUFFER_BIT : 0));
    if (spots) {
      const { x, y, z, w } = target.viewport;
      state.setScissorTest(true);
      state.buffers.color.setClear(1, 1, 1, 1, false);
      for (const [sx, sy] of SPOTS) {
        const a = Math.round(x + ((sx - SPOT + 1) / 2) * z), b = Math.round(x + ((sx + SPOT + 1) / 2) * z), c = Math.round(y + ((sy - SPOT + 1) / 2) * w), d = Math.round(y + ((sy + SPOT + 1) / 2) * w);
        state.scissor({ x: a, y: c, z: b - a, w: d - c } as never);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      state.setScissorTest(false);
    }
    // What comes out of several samples is worked out by three.js only when it draws.
    const { properties } = r as unknown as { properties?: { get(o: object): { __webglFramebuffer?: WebGLFramebuffer; __webglMultisampledFramebuffer?: WebGLFramebuffer } } };
    const own = target.samples > 0 ? properties?.get(target) : null, gl2 = gl as WebGL2RenderingContext;
    if (own?.__webglMultisampledFramebuffer && own.__webglFramebuffer) {
      gl2.bindFramebuffer(gl2.READ_FRAMEBUFFER, own.__webglMultisampledFramebuffer);
      gl2.bindFramebuffer(gl2.DRAW_FRAMEBUFFER, own.__webglFramebuffer);
      gl2.blitFramebuffer(0, 0, target.width, target.height, 0, 0, target.width, target.height, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      state.bindFramebuffer(gl2.READ_FRAMEBUFFER, null);
      gl2.bindFramebuffer(gl2.READ_FRAMEBUFFER, null);
      gl2.bindFramebuffer(gl2.DRAW_FRAMEBUFFER, own.__webglMultisampledFramebuffer);
    }
    r.setClearAlpha(r.getClearAlpha());
    r.setRenderTarget(null);
    r.setRenderTarget(target); // three.js has forgotten nothing: its viewport and scissor are set again
  }

  private read(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, { sync, buffers, tried } = this.sent!;
    if (gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    const bound = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
    const [lit, dark] = buffers.map((b) => { const px = new Uint8Array(SIDE * SIDE * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); return px; });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, bound);
    this.drop();
    const lens = lensIn(lit!, dark!);
    if (tried) return this.judge(tried, lens);
    if (!lens) return; // nothing to be seen: another try
    const { strength } = lens;
    const certain = Math.abs(strength - this.strength) >= CERTAIN, near = !certain && Math.abs(strength - this.strength) >= 0.01;
    if (certain) this.close.length = 0;
    // Later on only the page's own slider is a reason to doubt a small difference: water on the glass comes and goes.
    else if (this.close.length || near && [...this.suspects].some((n) => n.lens)) this.close.push(lens);
    for (const n of this.suspects) {
      n.useless = certain ? 0 : n.useless + 1;
      if (certain) n.lens = true;
    }
    if (!this.anew) { this.wanted = false; this.vain = 0; this.suspects.clear(); }
    if (certain) { this.take(lens); this.close.push(lens); }
    if (this.close.length && this.close.length < ENOUGH) { this.wanted = true; this.waits = LATER; return; }
    const middle = this.close.sort((a, b) => a.strength - b.strength)[ENOUGH >> 1];
    const [a, x, y] = (['a', 'x', 'y'] as const).map((k) => this.close.map(({ bend }) => bend[k]).sort((p, q) => p - q)[ENOUGH >> 1]) as [number, number, number];
    this.close.length = 0;
    if (!middle) return;
    if (Math.abs(middle.strength - this.strength) >= 0.01) this.take({ strength: middle.strength, bend: { a, x, y } });
    else if (this.strength) this.grid.set((this.bend = { a, x, y }), this.strength);
  }

  private take({ strength, bend }: Lens): void {
    this.strength = strength;
    this.grid.set((this.bend = bend), strength);
    this.found(strength);
  }

  /** The picture has been drawn with the net: is it straight now? */
  private judge(steps: readonly Material[], lens: Lens | null): void {
    const { bend, strength } = this, was = bend ? Math.max(bend.x, bend.y) : 0;
    const straight = !!lens && Math.abs(lens.bend.a / strength - 1) < CERTAIN && Math.max(Math.abs(lens.bend.x), Math.abs(lens.bend.y)) < was / 3 + 0.01;
    for (const m of new Set(steps)) {
      const known = this.steps.get(m)!;
      known.tries++;
      if (lens) known.straight = straight; else if (known.tries < TRIES) this.untried = true;
    }
  }

  /** A number that has been the same for a while has another value: the player moves a slider, or the page goes on to something else. */
  private watch(uniforms: Iterable<{ value: unknown }>): void {
    for (const u of uniforms) {
      const { value } = u;
      if (typeof value !== 'number') continue;
      const known = this.numbers.get(u);
      if (!known) { this.numbers.set(u, { value, at: this.frame, useless: 0, lens: false, moved: false }); continue; }
      const steady = this.frame - known.at > STEADY;
      if (known.value === value) {
        // It was moved again too soon to be told from the time: now it stays.
        if (known.moved && steady) { known.moved = false; if (known.useless < USELESS || known.lens) { this.suspects.add(known); this.again(); } }
        continue;
      }
      known.value = value;
      known.at = this.frame;
      known.moved = !steady;
      if (known.useless >= USELESS && !(known.lens && steady)) continue; // it has nothing to do with the lens
      // A slider that is known to be the one of the lens is followed at once, however soon it is moved again.
      if (this.suspects.has(known)) { if (!this.anew) this.again(known.lens ? LATER : AGAIN); } else if (steady || known.lens) { this.suspects.add(known); this.again(known.lens ? 1 : LATER); }
    }
  }

  private drop(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    gl.deleteSync(this.sent!.sync);
    for (const b of this.sent!.buffers) gl.deleteBuffer(b);
    this.sent = null;
  }
}
