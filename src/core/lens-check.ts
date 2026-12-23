// Some games bend their finished picture like the lens of a camera does: straight lines near its edges become curved. That is done
// around the middle of the picture. On a screen that is where the player looks; in a headset the lenses look outwards, the middle is another
// direction for each eye, and the same thing ends up in two places. So spots are sent through the steps of the page instead of its world,
// and where they come out tells whether it does that. If so, the page gets even lenses (see `roundEye`).
import type { LastPicture } from './last-picture';
import type { WebGLRenderer, WebGLRenderTarget } from './three';

/** Of the way from the middle to the edge; whole pixels of the small picture. */
const NEAR = 24 / 128, FAR = 72 / 128;
export const SPOTS = [[NEAR, 0], [-NEAR, 0], [0, NEAR], [0, -NEAR], [FAR, 0], [-FAR, 0], [0, FAR], [0, -FAR]] as const;
const SIDE = 256; // pixels
const SPOT = 4 / 128; // half of its size
const BENT = 0.012; // less than this can't be told from the pixels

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
export function strengthOf(lit: ArrayLike<number>, dark: ArrayLike<number>, side = SIDE): number | null {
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
  return Math.max(Math.abs(near - 1) / 3, Math.abs(far - 1), Math.abs(near - far) / 2) > BENT ? 1 / (near - ((far - near) * NEAR ** 2) / (FAR ** 2 - NEAR ** 2)) : 0;
}

/**
 * three.js makes other shaders for the screen of the headset than for a buffer. The page's last step has those for the screen already, and
 * a check that is drawn with others would have to wait for the driver to make them: up to a sixth of a second in the middle of a menu.
 */
export function asScreen(to: WebGLRenderTarget, screen: WebGLRenderTarget): void {
  (to as { isXRRenderTarget?: boolean }).isXRRenderTarget = (screen as { isXRRenderTarget?: boolean }).isXRRenderTarget === true;
  for (const key of ['colorSpace', 'encoding'] as const) { // the second one before r152
    const from = screen.texture as unknown as Record<string, unknown>;
    if (key in from) (to.texture as unknown as Record<string, unknown>)[key] = from[key];
  }
}

export class LensCheck {
  /** 0: the page leaves its picture as it is. */
  strength = 0;
  private target: WebGLRenderTarget | null = null;
  private waits = 20; // frames
  private tries = 3;
  private sent: { sync: WebGLSync; buffers: WebGLBuffer[] } | null = null;

  constructor(private readonly renderer: WebGLRenderer, private readonly found: (strength: number) => void) {}

  /** The page may have been set otherwise in its menu. */
  again(): void { if (!this.sent) { this.waits = 20; this.tries = 3; } }

  /** After the picture of a frame. `into`: what the page draws to the screen meanwhile goes to that target. */
  poll(last: LastPicture, into: (target: WebGLRenderTarget, draw: () => void) => void): void {
    if (this.sent) return this.read();
    if (!this.tries || --this.waits > 0) return;
    this.tries--;
    this.waits = 60;
    const r = this.renderer, gl = r.getContext() as WebGL2RenderingContext, before = r.getRenderTarget() as WebGLRenderTarget | null;
    if (!gl.fenceSync || !before && !last.ready) return;
    const buffers: WebGLBuffer[] = [];
    for (const spots of [true, false]) {
      const to = this.target ??= this.make(last);
      if (!to) return;
      into(to, () => last.through((world) => this.paint(world && spots, world)));
      r.setRenderTarget(to);
      const buffer = gl.createBuffer()!, bound = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, SIDE * SIDE * 4, gl.STREAM_READ);
      gl.readPixels(0, 0, SIDE, SIDE, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, bound);
      buffers.push(buffer);
    }
    r.setRenderTarget(before);
    this.sent = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!, buffers };
  }

  dispose(): void {
    if (this.sent) this.drop();
    this.target?.dispose();
    this.target = null;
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
    const gl = this.renderer.getContext() as WebGL2RenderingContext, { sync, buffers } = this.sent!;
    if (gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED) return;
    const bound = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
    const [lit, dark] = buffers.map((b) => { const px = new Uint8Array(SIDE * SIDE * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, b); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); return px; });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, bound);
    this.drop();
    const strength = strengthOf(lit!, dark!);
    if (strength === null) return; // nothing to be seen: another try
    this.tries = 0;
    if (Math.abs(strength - this.strength) < 0.01) return;
    this.strength = strength;
    this.found(strength);
  }

  private drop(): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    gl.deleteSync(this.sent!.sync);
    for (const b of this.sent!.buffers) gl.deleteBuffer(b);
    this.sent = null;
  }
}
