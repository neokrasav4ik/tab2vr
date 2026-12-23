// Hands finished pictures to the headset with WebGPU, without three.js.
import type { GpuOver } from './gpu-screen';

interface SubImage { colorTexture: GPUTexture; viewport: { x: number; y: number; width: number; height: number }; getViewDescriptor(): GPUTextureViewDescriptor }
type Layer = XRLayer & { textureWidth: number; textureHeight: number };
interface Binding {
  getPreferredColorFormat(): GPUTextureFormat;
  createProjectionLayer(init: { colorFormat: GPUTextureFormat }): Layer;
  getViewSubImage(layer: Layer, view: XRView): SubImage;
}

const CODE = `
override DECODE = false;
@group(0) @binding(0) var picture: texture_2d<f32>;
@group(0) @binding(1) var soft: sampler;
@group(0) @binding(2) var<uniform> gain: f32;
@group(1) @binding(0) var<uniform> places: array<mat4x4f, 4>;
struct Point { @builtin(position) at: vec4f, @location(0) uv: vec2f }
fn out(c: vec3f) -> vec3f { // the layer turns linear colours into the screen's by itself, if it is made that way
  return select(c, select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)), DECODE);
}
@vertex fn whole(@builtin(vertex_index) i: u32) -> Point {
  let p = vec2f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0);
  return Point(vec4f(p, 0.0, 1.0), vec2f(p.x + 1.0, 1.0 - p.y) / 2.0);
}
@fragment fn page(p: Point) -> @location(0) vec4f {
  return vec4f(out(clamp(textureSampleLevel(picture, soft, p.uv, 0.0).rgb * gain, vec3f(0.0), vec3f(1.0))), 1.0);
}
@vertex fn quad(@builtin(vertex_index) i: u32, @builtin(instance_index) n: u32) -> Point {
  let c = vec2f(f32(i & 1u), f32(i >> 1u));
  let p = places[n] * vec4f(c - 0.5, 0.0, 1.0);
  return Point(vec4f(p.xy, p.w * 0.5, p.w), vec2f(c.x, 1.0 - c.y)); // never too near or too far
}
@fragment fn menu(p: Point) -> @location(0) vec4f {
  let c = textureSampleLevel(picture, soft, p.uv, 0.0);
  return vec4f(out(c.rgb / max(c.a, 0.001)) * c.a, c.a);
}`;

export class GpuEyes {
  readonly width: number;
  readonly height: number;
  readonly layerName: string;
  private readonly binding: Binding;
  private readonly layer: Layer;
  private readonly page: GPURenderPipeline;
  private readonly menu: GPURenderPipeline;
  private readonly sampler: GPUSampler;
  private readonly gain: GPUBuffer;
  private source: { texture: GPUTexture; group: GPUBindGroup } | null = null;

  constructor(win: Window, session: XRSession, readonly device: GPUDevice) {
    const { XRGPUBinding } = win as unknown as { XRGPUBinding: new (s: XRSession, d: GPUDevice) => Binding };
    this.binding = new XRGPUBinding(session, device);
    const format = this.binding.getPreferredColorFormat();
    // At the full size: Chrome on Windows cuts smaller layers in the wrong place (crbug.com/529457611).
    this.layer = this.binding.createProjectionLayer({ colorFormat: format });
    this.width = this.layer.textureWidth;
    this.height = this.layer.textureHeight;
    this.layerName = this.layer.constructor.name;
    void session.updateRenderState({ layers: [this.layer] });

    const module = device.createShaderModule({ code: CODE });
    const constants = { DECODE: format.endsWith('-srgb') ? 1 : 0 };
    const pipeline = (vertex: string, fragment: string, topology: GPUPrimitiveTopology, blend?: GPUBlendState) => device.createRenderPipeline({
      layout: 'auto', vertex: { module, entryPoint: vertex }, primitive: { topology },
      fragment: { module, entryPoint: fragment, constants, targets: [{ format, ...(blend && { blend }) }] },
    });
    const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };
    this.page = pipeline('whole', 'page', 'triangle-list');
    this.menu = pipeline('quad', 'menu', 'triangle-strip', { color: over, alpha: over });
    this.sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    this.gain = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  }

  /** `brightness`: 1 is the page's own. */
  begin(brightness: number): void {
    this.device.queue.writeBuffer(this.gain, 0, new Float32Array([brightness ** (1 / 2.2)])); // as if the light were that much stronger
  }

  /** The page's picture for this eye, and the menu over it. */
  show(texture: GPUTexture | null, view: XRView, over: readonly GpuOver[]): void {
    const { device } = this;
    const { colorTexture, viewport: v, getViewDescriptor } = this.subImage(view);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginRenderPass({ colorAttachments: [{ view: colorTexture.createView(getViewDescriptor()), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] });
    pass.setViewport(v.x, v.y, v.width, v.height, 0, 1);
    if (texture) {
      pass.setPipeline(this.page);
      pass.setBindGroup(0, this.groupOf(texture));
      pass.draw(3);
    }
    if (over.length) {
      pass.setPipeline(this.menu);
      for (const o of over) o.draw(pass, this.menu, this.sampler, view);
    }
    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  private subImage(view: XRView): SubImage {
    const image = this.binding.getViewSubImage(this.layer, view);
    return { colorTexture: image.colorTexture, viewport: image.viewport, getViewDescriptor: () => image.getViewDescriptor() };
  }

  private groupOf(texture: GPUTexture): GPUBindGroup {
    if (this.source?.texture !== texture) {
      const entries = [{ binding: 0, resource: texture.createView() }, { binding: 1, resource: this.sampler }, { binding: 2, resource: { buffer: this.gain } }];
      this.source = { texture, group: this.device.createBindGroup({ layout: this.page.getBindGroupLayout(0), entries }) };
    }
    return this.source.group;
  }

  dispose(): void { this.gain.destroy(); this.source = null; }
}
