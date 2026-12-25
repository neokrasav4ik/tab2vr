// WebGPU pages whose last step takes the pixels one by one (it sharpens, or adds grain) believe that the canvas is as large as their picture.
// In the headset the picture may be smaller or larger than the eye: such a step would then fill a corner of the eye, or show a part of the picture.
// It gets a canvas of the size the page has been told, and that is put into the eye as a whole. The same for WebGL: own-size.ts.
import type { GpuRenderer } from './webgpu';
import type { Material, Mesh, Object3D, WebGLRenderer, WebGLRenderTarget } from './three';
import { baseCtor } from './three';

interface Drawn { object?: Object3D; getNodeBuilderState?(): { fragmentShader?: string | null } }
interface Backend { device: GPUDevice; get(of: object): { texture?: GPUTexture }; draw(object: Drawn, ...rest: unknown[]): void }

const CODE = `
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var soft: sampler;
struct Point { @builtin(position) at: vec4f, @location(0) uv: vec2f }
@vertex fn whole(@builtin(vertex_index) i: u32) -> Point {
  let p = vec2f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0);
  return Point(vec4f(p, 0.0, 1.0), vec2f(p.x + 1.0, 1.0 - p.y) / 2.0);
}
@group(0) @binding(2) var<uniform> part: vec4f;
@fragment fn show(p: Point) -> @location(0) vec4f { return textureSampleLevel(picture, soft, part.xy + p.uv * part.zw, 0.0); }`;

/** Left, top, width and height of the part of a picture that is shown, each from 0 to 1. */
export type Part = readonly [number, number, number, number];
const WHOLE: Part = [0, 0, 1, 1];

/** Which part of the picture of `evenLens` the uneven lens `eye` shows. */
export function partOf(eye: { elements: ArrayLike<number> }): Part {
  const x = eye.elements[8]!, y = eye.elements[9]!, w = 1 / (1 + Math.abs(x)), h = 1 / (1 + Math.abs(y));
  return [(1 + (x - 1) * w) / 2, (1 - (y + 1) * h) / 2, w, h];
}

/** Does this shader read pixels by their number, at the place it draws? */
export const readsPixels = (wgsl: string): boolean => /@builtin\(\s*position\s*\)/.test(wgsl) && /\btextureLoad\s*\(/.test(wgsl);

export class GpuCanvas {
  private readonly backend: Backend;
  private readonly known = new WeakMap<object, { version: number; reads: boolean }>();
  private canvas: WebGLRenderTarget | null = null;
  private pipeline: { format: GPUTextureFormat; show: GPURenderPipeline } | null = null;
  private sampler: GPUSampler | null = null;
  private source: { texture: GPUTexture; groups: Map<string, GPUBindGroup> } | null = null;
  private readonly parts = new Map<string, GPUBuffer>();

  constructor(private readonly renderer: WebGLRenderer, gpu: GpuRenderer) { this.backend = gpu.backend as unknown as Backend; }

  /** As long as its shader has not been seen: yes. What has none of its own, a scene, draws no picture pixel by pixel. */
  wanted(quad: Object3D): boolean {
    const m = (quad as Mesh).material as Material | undefined;
    if (!m) return false;
    const seen = this.known.get(m);
    return seen?.version === m.version ? seen.reads : true;
  }

  /** `paint` draws the quad. What its shader does is looked at once. */
  watch(quad: Object3D, paint: () => void): void {
    const m = (quad as Mesh).material as Material | undefined, { backend, known } = this;
    if (!m || known.get(m)?.version === m.version) return paint();
    const own = Object.getOwnPropertyDescriptor(backend, 'draw'), { draw } = backend;
    backend.draw = function (this: Backend, object, ...rest) {
      if (object.object === quad) {
        const wgsl = object.getNodeBuilderState?.().fragmentShader;
        if (wgsl) known.set(m, { version: m.version, reads: readsPixels(wgsl) });
      }
      draw.call(this, object, ...rest);
    };
    try { paint(); } finally { if (own) Object.defineProperty(backend, 'draw', own); else delete (backend as Partial<Backend>).draw; }
  }

  /** `paint` draws the whole picture, `width` x `height`; it, or a part of it, then fills layer `i` of `screen`. */
  draw(screen: WebGLRenderTarget, i: number, width: number, height: number, paint: () => void, part: Part = WHOLE): void {
    const { renderer: r, backend } = this, canvas = this.fit(screen, width, height);
    r.setRenderTarget(canvas);
    try { paint(); } finally { r.setRenderTarget(screen, i); }
    const from = backend.get(canvas.texture).texture, to = backend.get(screen.texture).texture;
    if (!from || !to) return;
    const { device } = backend, encoder = device.createCommandEncoder();
    const view = to.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, baseMipLevel: 0, mipLevelCount: 1 });
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    const show = this.prepare(device, to.format);
    pass.setPipeline(show);
    pass.setBindGroup(0, this.groupOf(device, show, from, part));
    pass.draw(3);
    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  dispose(): void {
    this.canvas?.dispose();
    for (const b of this.parts.values()) b.destroy();
    this.parts.clear();
    this.canvas = this.pipeline = this.source = null;
  }

  private fit(screen: WebGLRenderTarget, width: number, height: number): WebGLRenderTarget {
    if (!this.canvas) {
      // XRRenderTarget → RenderTarget → EventDispatcher → Object
      const TargetC = baseCtor(screen, 2) as new (w: number, h: number, o: object) => WebGLRenderTarget, { type, format, colorSpace } = screen.texture;
      this.canvas = new TargetC(width, height, { type, format, colorSpace, depthBuffer: false, generateMipmaps: false });
    }
    this.canvas.setSize(width, height);
    return this.canvas;
  }

  private prepare(device: GPUDevice, format: GPUTextureFormat): GPURenderPipeline {
    if (this.pipeline?.format !== format) {
      const module = device.createShaderModule({ code: CODE });
      this.pipeline = { format, show: device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'whole' }, fragment: { module, entryPoint: 'show', targets: [{ format }] }, primitive: { topology: 'triangle-list' } }) };
      this.source = null;
    }
    return this.pipeline.show;
  }

  private groupOf(device: GPUDevice, show: GPURenderPipeline, texture: GPUTexture, part: Part): GPUBindGroup {
    if (this.source?.texture !== texture) this.source = { texture, groups: new Map() };
    const { groups } = this.source, key = part.join();
    let group = groups.get(key);
    if (!group) {
      this.sampler ??= device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
      let buffer = this.parts.get(key);
      if (!buffer) {
        this.parts.set(key, buffer = device.createBuffer({ size: 16, usage: 0x40 | 0x8 })); // UNIFORM | COPY_DST
        device.queue.writeBuffer(buffer, 0, new Float32Array(part));
      }
      group = device.createBindGroup({ layout: show.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView() }, { binding: 1, resource: this.sampler }, { binding: 2, resource: { buffer } }] });
      groups.set(key, group);
    }
    return group;
  }
}
