// WebGPU pages that bend their finished picture like the lens of a camera (see lens-check.ts, which does this for WebGL): the page bends it around
// the middle of the picture, and for the uneven lenses of a headset that is another direction for each eye. Everything, near or far, is
// seen double then. So white spots go through the page's pipeline in the place of its world, and where they come out tells how it bends them.
// If it does, the page gets lenses that look straight ahead, and its picture is made straight again on its way into the eye.
// The same goes for a page that darkens one side of its picture, as behind a list of results: what is at the edge of that would be dark for one eye and bright for the other.
import { evenLens } from './eye-frames';
import type { Backend } from './gpu-canvas';
import { type Lens, lensIn, SPOTS, SPOT } from './lens-check';
import type { Bend } from './lens-grid';
import type { Eye } from './eye-pipeline';
import type { WebGLRenderTarget } from './three';

const SIDE = 256; // pixels of the small picture that is looked at
const ROW = SIDE * 4; // bytes: as many as WebGPU wants a row to be a multiple of
const SOON = 3, LATER = 12, LONG = 1500; // frames
const ALIKE = 0.03; // two looks one after another that differ less show the same lens: a blow that shakes the picture is gone in the next
const LEAST = 0.01; // a smaller change is no reason to make all pictures anew
const WIDEST = 0.4; // of the page's lens
const SHADED = 0.6; // as bright as this or less on one side, next to the other
const SHADE_AGAIN = 360; // frames until a shade is looked at again
const FADES = 72; // and after a menu has come, whose shade may come slowly
const WHITE = 700, BLACK = 200; // of 765: brighter or darker spots don't tell how much of them a shade takes
const DIMMER = 4; // times, until they do
const DIM_TRIES = 6, DIM_LEAST = 1 / 4096;
const EVEN: Bend = { a: 1, x: 0, y: 0 };
const LARGEST = 8192; // pixels: any card can have such a picture

const CODE = `
@group(0) @binding(0) var<uniform> spots: array<vec4f, ${SPOTS.length + 1}>;
@vertex fn whole(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn dots(@builtin(position) at: vec4f) -> @location(0) vec4f {
  for (var i = 0u; i < ${SPOTS.length}u; i++) { let s = spots[i]; if (all(at.xy >= s.xy) && all(at.xy < s.zw)) { return vec4f(spots[${SPOTS.length}].xxx, 1.0); } }
  return vec4f(0.0, 0.0, 0.0, 1.0);
}
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var soft: sampler;
@fragment fn small(@builtin(position) at: vec4f) -> @location(0) vec4f { return textureSampleLevel(picture, soft, at.xy / ${SIDE}.0, 0.0); }`;

/** How much wider the page has to look for its bent picture to hold all that the eye shows: its edges come from further in. */
export function reachOf({ a, x, y }: Bend): number {
  return Math.min(1, Math.max(WIDEST, Math.min(a + x, a + y, a + x + y)));
}

/** The same eye with a lens that looks straight ahead, `k` times as strong. */
export function straightAhead(eye: Eye, k: number): Eye {
  const projectionMatrix = evenLens(eye.projectionMatrix.clone(), eye.projectionMatrix);
  projectionMatrix.elements[0]! *= k;
  projectionMatrix.elements[5]! *= k;
  return { matrixWorld: eye.matrixWorld, projectionMatrix };
}

/** How many times as wide and high the page's picture is, for the eye's part of it to be as sharp as it was. */
export function growOf(eyes: readonly Eye[], k: number, width: number, height: number): [number, number] {
  const most = (i: 8 | 9, size: number) => Math.max(1, Math.min(LARGEST / size, (1 + Math.max(...eyes.map((e) => Math.abs(e.projectionMatrix.elements[i]!)))) / k));
  return [most(8, width), most(9, height)];
}

/**
 * Is one side of the picture darker than the other, steadily from edge to edge? `lit` and `dark`: RGBA with and without the spots. Something in front of a spot, like a
 * hand, takes away only that one; dark corners are the same on both sides. Spots that are white even in the shade show nothing: a number, how many times as bright they have to be.
 */
export function shaded(lit: ArrayLike<number>, dark: ArrayLike<number>, side = SIDE): boolean | number {
  const light = ([x, y]: readonly [number, number]) => {
    const all: number[] = [], [i0, j0] = [Math.round(((x + 1) / 2) * side), Math.round(((y + 1) / 2) * side)], r = Math.round((SPOT * side) / 4);
    for (let j = j0 - r; j < j0 + r; j++) for (let i = i0 - r; i < i0 + r; i++) { const k = (j * side + i) * 4; all.push(lit[k]! + lit[k + 1]! + lit[k + 2]! - dark[k]! - dark[k + 1]! - dark[k + 2]!); }
    return all.sort((p, q) => p - q)[all.length >> 1]!;
  };
  const row = SPOTS.filter(([, y]) => !y).sort(([p], [q]) => p - q).map(light), middle = SPOTS.filter(([x]) => !x).map(light);
  if (row[0]! > row.at(-1)!) row.reverse();
  const most = Math.max(...row), near = most * 0.05;
  if (most > WHITE) return 1 / DIMMER;
  if (most < BLACK) return DIMMER;
  return row[0]! > most * 0.03 && row[0]! < row.at(-1)! * SHADED && row.every((v, i) => !i || v > row[i - 1]! - near) && row[1]! < most * 0.97
    && middle.some((v) => v > row[1]! - near * 2 && v < row[2]! + near * 2);
}

/** What the looks have shown so far. */
export class LensNews {
  /** Null: the page leaves its picture as it is. */
  bend: Bend | null = null;
  private doubt: Lens | null = null;
  private waits = SOON;
  private vain = 0;
  /** The page leaves its picture as it is, or never shows the spots. Every look goes through all its effects, and one that measures how bright the world is sees a dark one: no more of them without a reason. */
  private rests = false;
  private reason = false;

  private dims = 0;

  /** The spots were too bright or too dark to show a shade: they are another time. */
  dimmed(): void { if (this.dims++ < DIM_TRIES) { this.waits = LATER; this.rests = false; } }

  /** Looks that are left after the page's menu has come or gone. */
  private more = 0;

  /** A frame has been drawn. Is it time for a look? */
  due(): boolean { return --this.waits <= 0 && (!this.rests || this.reason); }

  /** The page's last step is another one now. Some change it all the time: no reason to look at once. */
  changed(): void { this.reason = true; }

  /** Something may be different now: the page's menu was open, or its picture has another shape. */
  again(waits = LATER): void { this.waits = Math.min(Math.max(this.waits, 1), waits); this.vain = 0; this.rests = false; this.more = 2; this.dims = 0; }

  /** On its way: no other one until it is here. */
  sent(): void { this.waits = Infinity; this.reason = false; }

  /** Null: no spots to be seen, something was in the way. `shade`: one side is darker. Returns whether another lens is known now. */
  take(lens: Lens | null, shade = false): boolean {
    if (shade) lens = { strength: lens?.strength || 1, bend: lens?.strength ? lens.bend : EVEN };
    if (!lens) { this.waits = Math.min(LONG, LATER * 2 ** ++this.vain); this.rests = this.waits === LONG; return false; }
    this.vain = 0;
    this.rests = false;
    const known = this.doubt;
    this.doubt = lens;
    const now = lens.strength ? lens.bend : null;
    if (!differ(now, this.bend, LEAST)) {
      this.doubt = null;
      this.waits = this.more ? FADES : shade ? SHADE_AGAIN : LONG;
      this.rests = !this.bend && !this.more;
      if (this.more) this.more--;
      return false;
    }
    if (!known || differ(now, known.strength ? known.bend : null, ALIKE)) { this.waits = LATER; return false; }
    this.doubt = null;
    this.bend = now;
    this.waits = LATER; // with the new lenses its picture has another shape, and may be bent a little otherwise
    return true;
  }
}

const differ = (a: Bend | null, b: Bend | null, by: number): boolean => (!a || !b ? a !== b : Math.abs(a.a - b.a) >= by || Math.abs(a.a + a.x - b.a - b.x) >= by * 2 || Math.abs(a.a + a.y - b.a - b.y) >= by * 2);

/** Sends the spots, and reads where they have come to. */
export class GpuLens {
  readonly news = new LensNews();
  /** While the page's pipeline runs for a look. */
  private spots: number | null = null;
  /** How bright those are that look for a shade. */
  private dim = 0.25;
  private painted = false;
  private readonly dots = new Map<GPUTextureFormat, GPURenderPipeline>();
  private shrink: GPURenderPipeline | null = null;
  private sampler: GPUSampler | null = null;
  private readonly mine: Array<{ destroy(): void }> = [];
  private closed = false;

  constructor(private readonly backend: Backend, private readonly found: (bend: Bend | null) => void) {}

  get looking(): boolean { return this.spots !== null; }

  /** `run` draws the page's finished picture without its world, and returns it. */
  look(run: () => GPUTexture | null): void {
    const { news, backend: { device } } = this;
    news.sent();
    if (!device) { news.take(null); return; } // it draws with WebGL: not looked at yet
    const small: GPUTexture[] = [];
    this.painted = false;
    try {
      for (const spots of [1, 0, this.dim]) {
        this.spots = spots;
        const picture = run();
        if (!this.painted || !picture) break;
        small.push(this.shrunk(device, picture));
      }
    } finally { this.spots = null; }
    if (small.length < 3) { for (const t of small) t.destroy(); news.take(null); return; }
    const buffer = device.createBuffer({ size: ROW * SIDE * 3, usage: 0x1 | 0x8 }), encoder = device.createCommandEncoder(); // MAP_READ | COPY_DST
    small.forEach((texture, i) => { encoder.copyTextureToBuffer({ texture }, { buffer, offset: i * ROW * SIDE, bytesPerRow: ROW }, [SIDE, SIDE]); });
    device.queue.submit([encoder.finish()]);
    for (const t of small) t.destroy();
    buffer.mapAsync(0x1).then(() => {
      const all = new Uint8Array(buffer.getMappedRange()), [lit, dark, dim] = [0, 1, 2].map((i) => all.subarray(i * ROW * SIDE, (i + 1) * ROW * SIDE)) as [Uint8Array, Uint8Array, Uint8Array];
      const lens = this.closed ? null : lensIn(lit, dark, SIDE), shade = !this.closed && shaded(dim, dark);
      buffer.destroy();
      if (!this.closed && news.take(lens, shade === true)) this.found(news.bend);
      if (typeof shade === 'number' && lens) { const to = Math.min(1, Math.max(DIM_LEAST, this.dim * shade)); if (to !== this.dim) { this.dim = to; news.dimmed(); } }
    }, () => { news.take(null); }); // the card is gone, or the session is over
  }

  /** In the place of the page's world: black, with the spots or without. */
  paint(target: WebGLRenderTarget | null): void {
    const { device } = this.backend, all = target ? (target as unknown as { textures?: object[] }).textures ?? [target.texture] : [];
    const [first, ...others] = all.map((t) => this.backend.get(t).texture);
    if (!first || !target) return;
    const { width, height } = first, encoder = device.createCommandEncoder();
    for (const t of others) if (t) encoder.beginRenderPass({ colorAttachments: [{ view: flat(t), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }).end();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: flat(first), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    if (this.spots) {
      const pipeline = this.dotsFor(device, first.format), at = (n: number, size: number) => Math.round(((n + 1) / 2) * size);
      const buffer = device.createBuffer({ size: (SPOTS.length + 1) * 16, usage: 0x40 | 0x8 }); // UNIFORM | COPY_DST
      device.queue.writeBuffer(buffer, 0, new Float32Array(SPOTS.flatMap(([x, y]) => [at(x - SPOT, width), at(y - SPOT, height), at(x + SPOT, width), at(y + SPOT, height)]).concat(this.spots, 0, 0, 0)));
      this.mine.push(buffer);
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] }));
      pass.draw(3);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
    for (const b of this.mine.splice(0)) b.destroy(); // the card keeps it until it is done
    this.painted = true;
  }

  dispose(): void { this.closed = true; this.dots.clear(); this.shrink = this.sampler = null; }

  private shrunk(device: GPUDevice, picture: GPUTexture): GPUTexture {
    if (!this.shrink) {
      const module = device.createShaderModule({ code: CODE });
      this.shrink = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'whole' }, fragment: { module, entryPoint: 'small', targets: [{ format: 'rgba8unorm' }] } });
      this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    }
    const small = device.createTexture({ size: [SIDE, SIDE], format: 'rgba8unorm', usage: 0x10 | 0x1 }), encoder = device.createCommandEncoder(); // RENDER_ATTACHMENT | COPY_SRC
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: small.createView(), loadOp: 'clear', storeOp: 'store' }] });
    pass.setPipeline(this.shrink);
    pass.setBindGroup(0, device.createBindGroup({ layout: this.shrink.getBindGroupLayout(0), entries: [{ binding: 0, resource: flat(picture) }, { binding: 1, resource: this.sampler! }] }));
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
    return small;
  }

  private dotsFor(device: GPUDevice, format: GPUTextureFormat): GPURenderPipeline {
    let pipeline = this.dots.get(format);
    if (!pipeline) {
      const module = device.createShaderModule({ code: CODE });
      this.dots.set(format, pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'whole' }, fragment: { module, entryPoint: 'dots', targets: [{ format }] } }));
    }
    return pipeline;
  }
}

const flat = (t: GPUTexture): GPUTextureView => t.createView({ dimension: '2d', baseArrayLayer: 0, arrayLayerCount: 1, baseMipLevel: 0, mipLevelCount: 1 });
