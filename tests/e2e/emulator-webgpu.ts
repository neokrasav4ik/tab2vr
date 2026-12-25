// WebGPU for the WebXR emulator, which knows only WebGL. Load it after the emulator and before tab2vr.
// It is as strict as the browser: the session must be asked for WebGPU, and the device must be made for a headset.
type Win = typeof window & Record<string, unknown>;
const win = window as Win;
const native = { width: innerWidth / 2, height: innerHeight }; // one eye at scale 1
const xrAdapters = new WeakSet<GPUAdapter>(), xrDevices = new WeakSet<GPUDevice>();
const state = { layers: [] as Array<{ width: number; height: number; scaleFactor: unknown }> };
win['__xrGpu'] = state;

const { requestAdapter } = GPU.prototype, { requestDevice } = GPUAdapter.prototype;
GPU.prototype.requestAdapter = async function (options) {
  const { xrCompatible = false, ...rest } = (options ?? {}) as GPURequestAdapterOptions & { xrCompatible?: boolean };
  if (xrCompatible && win['__noXrAdapter']) return null;
  const adapter = await requestAdapter.call(this, rest);
  if (adapter && xrCompatible) xrAdapters.add(adapter);
  return adapter;
};
GPUAdapter.prototype.requestDevice = async function (descriptor) {
  const device = await requestDevice.call(this, descriptor);
  if (xrAdapters.has(this)) xrDevices.add(device);
  return device;
};

class Layer extends EventTarget {
  readonly ignoreDepthValues = true;
  readonly textureArrayLength = 2;
  /** like in a headset, every frame comes in another texture */
  private readonly textures: GPUTexture[];
  private turn = 0;
  constructor(readonly device: GPUDevice, readonly format: GPUTextureFormat, readonly textureWidth: number, readonly textureHeight: number) {
    super();
    this.textures = [0, 1].map(() => device.createTexture({
      size: [textureWidth, textureHeight, 2], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    }));
  }
  get texture(): GPUTexture { return this.textures[this.turn]!; }
  next(): void {
    this.turn = 1 - this.turn;
    const encoder = this.device.createCommandEncoder();
    for (const baseArrayLayer of [0, 1]) {
      encoder.beginRenderPass({ colorAttachments: [{ view: this.texture.createView({ dimension: '2d', baseArrayLayer, arrayLayerCount: 1 }), loadOp: 'clear', storeOp: 'store' }] }).end();
    }
    this.device.queue.submit([encoder.finish()]);
  }
}
Object.defineProperty(Layer, 'name', { value: 'XRProjectionLayer' });

class Binding {
  readonly nativeProjectionScaleFactor = 1;
  constructor(session: XRSession, private readonly device: GPUDevice) {
    if (!session.enabledFeatures?.includes('webgpu')) throw new DOMException('The session was not asked for WebGPU', 'InvalidStateError');
    if (!xrDevices.has(device)) throw new DOMException('The device is not XR compatible', 'InvalidStateError');
  }
  getPreferredColorFormat(): GPUTextureFormat { return navigator.gpu.getPreferredCanvasFormat(); }
  createProjectionLayer(init: { colorFormat: GPUTextureFormat; scaleFactor?: number }): Layer {
    const k = init.scaleFactor ?? 1;
    const layer = new Layer(this.device, init.colorFormat, Math.round(native.width * k), Math.round(native.height * k));
    state.layers.push({ width: layer.textureWidth, height: layer.textureHeight, scaleFactor: init.scaleFactor });
    return layer;
  }
  getViewSubImage(layer: Layer, view: XRView): object {
    return {
      colorTexture: layer.texture, depthStencilTexture: undefined,
      viewport: { x: 0, y: 0, width: layer.textureWidth, height: layer.textureHeight },
      getViewDescriptor: () => ({ dimension: '2d', baseArrayLayer: view.eye === 'right' ? 1 : 0, arrayLayerCount: 1, mipLevelCount: 1 }),
    };
  }
}
win['XRGPUBinding'] = Binding;

/**
 * Shows both eyes side by side over the page, as the emulator does with WebGL. Does it like Chrome on Windows (crbug.com/529457611):
 * the layers are put side by side into a buffer of the full size, which is then cut in the middle, whatever size the layers have.
 */
class Mirror {
  readonly canvas = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight });
  private readonly context: GPUCanvasContext;
  private readonly pipeline: GPURenderPipeline;
  constructor(private readonly layer: Layer) {
    this.canvas.style.cssText = 'position:fixed;inset:0;z-index:500;pointer-events:none';
    document.body.append(this.canvas);
    this.context = this.canvas.getContext('webgpu')!;
    this.context.configure({ device: layer.device, format: layer.format, alphaMode: 'opaque' });
    const module = layer.device.createShaderModule({ code: `
      @group(0) @binding(0) var eyes: texture_2d_array<f32>;
      @vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
        return vec4f(f32(i & 1u) * 4.0 - 1.0, f32(i >> 1u) * 4.0 - 1.0, 0.0, 1.0);
      }
      @fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
        let size = vec2i(textureDimensions(eyes));
        let at = vec2i(p.xy);
        let layer = at.x / size.x;
        if (layer > 1 || at.y >= size.y) { return vec4f(0.0, 0.0, 0.0, 1.0); }
        return textureLoad(eyes, vec2i(at.x - layer * size.x, at.y), layer, 0);
      }` });
    this.pipeline = layer.device.createRenderPipeline({ layout: 'auto', vertex: { module }, fragment: { module, targets: [{ format: layer.format }] } });
  }
  show(): void {
    const { device, texture } = this.layer;
    const encoder = device.createCommandEncoder();
    const draw = encoder.beginRenderPass({ colorAttachments: [{ view: this.context.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] });
    draw.setPipeline(this.pipeline);
    draw.setBindGroup(0, device.createBindGroup({ layout: this.pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: texture.createView({ dimension: '2d-array' }) }] }));
    draw.draw(3);
    draw.end();
    device.queue.submit([encoder.finish()]);
  }
}

const xr = navigator.xr!;
const requestSession = xr.requestSession.bind(xr);
// A frame of the same site has the headset of the page around it (emulator.ts), which is wrapped there already. A page may take the frame away,
// and what comes from the frame's own functions after that never arrives.
const shared = (() => { try { return parent !== window && parent.navigator.xr === xr; } catch { return false; } })();
if (!shared) xr.requestSession = async (sessionMode, options) => {
  if (!options?.requiredFeatures?.includes('webgpu')) return requestSession(sessionMode, options);
  const mine = (f: string) => f === 'webgpu' || f === 'layers';
  const session = await requestSession(sessionMode, {
    requiredFeatures: options.requiredFeatures.filter((f) => !mine(f)), optionalFeatures: (options.optionalFeatures ?? []).filter((f) => !mine(f)),
  });
  const features = [...(session.enabledFeatures ?? []), 'webgpu', 'layers'];
  Object.defineProperty(session, 'enabledFeatures', { value: features });
  // For WebGPU the lenses count the depth from 0 to 1, not from -1 to 1. Whoever replaces them later starts from these.
  const lens = Object.getOwnPropertyDescriptor(XRView.prototype, 'projectionMatrix')!;
  Object.defineProperty(XRView.prototype, 'projectionMatrix', { configurable: true, get(this: XRView) {
    const m = new Float32Array(lens.get!.call(this) as Float32Array);
    for (let i = 2; i < 16; i += 4) m[i] = (m[i]! + m[i + 1]!) / 2;
    return m;
  } });
  session.addEventListener('end', () => Object.defineProperty(XRView.prototype, 'projectionMatrix', lens));

  let layer: Layer | null = null, mirror: Mirror | null = null;
  // The emulator runs frames only for a WebGL layer: give it one that nobody draws to.
  const gl = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight }).getContext('webgl2')!;
  const updateRenderState = session.updateRenderState.bind(session);
  session.updateRenderState = async ({ layers, ...rest } = {}) => {
    if (layers) {
      layer = layers[0] as unknown as Layer;
      mirror?.canvas.remove();
      mirror = new Mirror(layer);
      await updateRenderState({ ...rest, baseLayer: new XRWebGLLayer(session, gl) });
    } else await updateRenderState(rest);
  };
  const requestAnimationFrame = session.requestAnimationFrame.bind(session);
  session.requestAnimationFrame = (callback) => requestAnimationFrame((time, frame) => {
    layer?.next();
    try { callback(time, frame); } finally { mirror?.show(); }
  });
  session.addEventListener('end', () => mirror?.canvas.remove());
  return session;
};
