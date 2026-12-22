// The screen with the page's menus on pages without three.js: one picture and three small ones, drawn with WebGPU.
import { CURSOR, DOT, DOWN, drawArrow, drawDot, drawRay, FlatScreen, rayStrip, tileCanvas, TILES, type Tile } from './flat-screen';
import type { Laser } from './laser';

/** Column-major a * b. */
export function multiply(a: ArrayLike<number>, b: ArrayLike<number>): number[] {
  return Array.from({ length: 16 }, (_, i) => {
    const c = i & ~3, r = i & 3;
    return a[r]! * b[c]! + a[4 + r]! * b[c + 1]! + a[8 + r]! * b[c + 2]! + a[12 + r]! * b[c + 3]!;
  });
}

function same(a: Uint32Array, b: Uint32Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/** Colors as the card blends them. */
export function premultiply(data: Uint8ClampedArray): void {
  for (let i = 3; i < data.length; i += 4) {
    const a = data[i]!;
    if (a === 255) continue;
    for (let c = i - 3; c < i; c++) data[c] = (data[c]! * a) / 255;
  }
}

/** A square of 1 x 1 → w x h at this place. */
const box = (x: number, y: number, z: number, w: number, h: number): number[] => [w, 0, 0, 0, 0, h, 0, 0, 0, 0, 1, 0, x, y, z, 1];

const PARTS = 4; // screen, mouse cursor, ray, dot
const BYTES = PARTS * 64;

export class GpuScreen extends FlatScreen {
  protected readonly pos = { x: 0, y: 0, z: 0 };
  private readonly textures: Array<GPUTexture | null> = [null];
  private readonly groups: Array<GPUBindGroup | null> = [null, null, null, null];
  /** What each part looks like on the card. */
  private shown = new WeakMap<Tile, Uint32Array>();
  private pipeline: GPURenderPipeline | null = null;
  /** Where each part is in the headset's space, in the order it is drawn. */
  private readonly places: Array<number[] | null> = [null, null, null, null];
  private readonly eyes = new Map<string, { buffer: GPUBuffer; group: GPUBindGroup }>();

  constructor(doc: Document, private readonly device: GPUDevice) {
    super();
    for (let i = 0; i < TILES * TILES; i++) this.tiles.push({ ctx: tileCanvas(doc), part: { x: 0, y: 0, w: 1, h: 1 }, key: null, waiting: false });
    for (const draw of [drawArrow, drawRay, drawDot]) {
      const image = draw(doc.createElement('canvas')), texture = this.texture(image.width, image.height);
      this.upload(image, 0, texture, 0, 0, image.width, image.height);
      this.textures.push(texture);
    }
  }

  private texture(width: number, height: number): GPUTexture {
    return this.device.createTexture({ size: [width, height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
  }

  private upload(source: HTMLCanvasElement, from: number, texture: GPUTexture, x: number, y: number, w: number, h: number): void {
    this.device.queue.copyExternalImageToTexture({ source, origin: [from, from] }, { texture, origin: [x, y], premultipliedAlpha: true }, [w, h]);
  }

  /** The pixels are written, not copied from the canvas: that would wait until the card is done with the frame. */
  private handOver(t: Tile, texture: GPUTexture): void {
    const [x, y, w, h] = [t.part.x + 1, t.part.y + 1, t.part.w - 2, t.part.h - 2]; // one texture: it needs no pixels around
    const { data } = t.ctx.getImageData(1, 1, w, h), all = new Uint32Array(data.buffer), before = this.shown.get(t);
    if (before && same(all, before)) return; // the page's canvases are drawn again even if nothing has changed there
    this.shown.set(t, all.slice());
    premultiply(data);
    this.device.queue.writeTexture({ texture, origin: [x, y] }, data, { bytesPerRow: w * 4, rowsPerImage: h }, [w, h]);
  }

  protected resized(): void {
    this.shown = new WeakMap();
    this.textures[0]?.destroy();
    this.textures[0] = this.texture(this.pixels.width, this.pixels.height); // empty
    this.groups[0] = null;
  }

  protected clear(t: (typeof this.tiles)[number]): void {
    t.ctx.reset(); // whoever drew here last may have left it moved or turned
    t.waiting = true;
  }

  /** Once a frame. `head`: in the headset's space. */
  place(head: XRRigidTransform, cursor: { x: number; y: number } | null, laser: Laser | null): void {
    const { shape, pos } = this, { distance } = shape, [picture] = this.textures;
    if (picture) for (const t of this.next()) this.handOver(t, picture);
    const { position: p, orientation: q } = head;
    const heading = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.x * q.x + q.y * q.y));
    const k = this.snap ? 1 : 0.2;
    if (this.snap) { this.follower.snap(heading); this.snap = false; }
    pos.x += (p.x - pos.x) * k; pos.y += (p.y - pos.y) * k; pos.z += (p.z - pos.z) * k;
    const yaw = this.follow(heading), c = Math.cos(yaw), s = Math.sin(yaw);
    const group = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, pos.x, pos.y, pos.z, 1];
    const size = CURSOR * distance, dot = DOT * distance * (laser?.pressed ? 0.65 : 1);
    const at = cursor && this.point(cursor.x, cursor.y);
    const parts = [
      picture ? box(0, -DOWN * distance, -distance, shape.width, shape.height) : null,
      at && box(at[0] + size / 2, at[1] - size / 2, at[2], size, size),
      laser && rayStrip(laser.hit),
      laser?.hit.inside ? box(...laser.hit.to, dot, dot) : null,
    ];
    parts.forEach((m, i) => { this.places[i] = m && multiply(group, m); });
  }

  /** What was made for the pipeline of the last session. */
  private forget(): void {
    for (const { buffer } of this.eyes.values()) buffer.destroy();
    this.eyes.clear();
    this.groups.fill(null);
  }

  draw(pass: GPURenderPassEncoder, pipeline: GPURenderPipeline, sampler: GPUSampler, view: XRView): void {
    const { device } = this;
    if (this.pipeline !== pipeline) { this.forget(); this.pipeline = pipeline; }
    let eye = this.eyes.get(view.eye);
    if (!eye) {
      const buffer = device.createBuffer({ size: BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      eye = { buffer, group: device.createBindGroup({ layout: pipeline.getBindGroupLayout(1), entries: [{ binding: 0, resource: { buffer } }] }) };
      this.eyes.set(view.eye, eye);
    }
    const toEye = multiply(view.projectionMatrix, view.transform.inverse.matrix);
    const data = new Float32Array(BYTES / 4);
    this.places.forEach((m, i) => { if (m) data.set(multiply(toEye, m), i * 16); });
    device.queue.writeBuffer(eye.buffer, 0, data);
    pass.setBindGroup(1, eye.group);
    this.places.forEach((m, i) => {
      const texture = this.textures[i];
      if (!m || !texture) return;
      this.groups[i] ??= device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }, { binding: 1, resource: sampler }] });
      pass.setBindGroup(0, this.groups[i]!);
      pass.draw(4, 1, 0, i);
    });
  }
}
