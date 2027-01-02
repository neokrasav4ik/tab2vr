// Pages that draw with three.js's WebGPURenderer: what is different from WebGL.
// The browser shows WebGPU in a headset only through XRGPUBinding, which is behind a flag in Chrome.
import type { ThreeNode } from './eye-position';
import type { Mesh, Object3D, PerspectiveCamera, Scene, WebGLRenderer, WebGLRenderTarget } from './three';
import type { Log } from './log';

export const MIN_REVISION = 185; // the first three.js that can give a WebGPU picture to a headset
const NO_TONE_MAPPING = 0;
const LINEAR = 'srgb-linear';

/** The parts of WebGPURenderer we use on top of what it has in common with WebGLRenderer. */
export interface GpuRenderer {
  isWebGPURenderer: true;
  backend: { isWebGPUBackend?: boolean; /** it draws with WebGL 2 all the same, see gl-card.ts */ isWebGLBackend?: boolean; device?: GpuDevice; getDrawingBufferSize?(): { width: number; height: number; x: number; y: number } };
  /** r185 and newer: a node of three.js's own that every renderer has. */
  contextNode?: ThreeNode;
  toneMapping: number;
  outputColorSpace: string;
  dithering?: boolean;
  getOutputRenderTarget(): WebGLRenderTarget | null;
  setOutputRenderTarget(target: WebGLRenderTarget | null): void;
  /** The page's canvas, as three.js sees it. */
  getCanvasTarget?(): { dispose(): void };
  getMRT(): object | null;
  setMRT(mrt: object | null): void;
  /** What the page has given to `setAnimationLoop`, perhaps before we found the renderer. */
  getAnimationLoop?(): XRFrameRequestCallback | null;
}
interface GpuDevice extends EventTarget {
  lost: Promise<{ reason: string; message: string }>;
  adapterInfo?: { vendor: string; architecture: string; description: string };
}
type Adapter = object;
interface Options { xrCompatible?: boolean }

export function asGpu(renderer: WebGLRenderer): GpuRenderer | null {
  const r = renderer as unknown as GpuRenderer;
  return r.isWebGPURenderer ? r : null;
}

export const hasGpuBinding = (win: Window): boolean => 'XRGPUBinding' in win;

/**
 * A device can draw to the headset only if its adapter was asked to, before the page created it.
 * Without a headset such an adapter may not exist: the page then gets the one it asked for.
 */
export class GpuDevices {
  private readonly adapters = new WeakSet<Adapter>();
  private readonly devices = new WeakSet<object>();

  constructor(win: Window, log: Log) {
    const w = win as unknown as {
      GPU?: { prototype: { requestAdapter(o?: Options): Promise<Adapter | null> } };
      GPUAdapter?: { prototype: { requestDevice(...a: unknown[]): Promise<object> } };
    };
    if (!w.GPU || !w.GPUAdapter || !hasGpuBinding(win)) return;
    const self = this;
    const gpu = w.GPU.prototype, adapter = w.GPUAdapter.prototype;
    const { requestAdapter } = gpu, { requestDevice } = adapter;
    gpu.requestAdapter = async function (options) {
      const found = await requestAdapter.call(this, { ...options, xrCompatible: true }).catch(() => null);
      if (found) { self.adapters.add(found); return found; }
      log.info('no WebGPU adapter for a headset, the page gets a usual one');
      return requestAdapter.call(this, options);
    };
    adapter.requestDevice = async function (...args) {
      const device = await requestDevice.apply(this, args);
      if (self.adapters.has(this)) self.devices.add(device);
      return device;
    };
  }

  ready(renderer: GpuRenderer): boolean {
    const { device } = renderer.backend;
    return !!device && this.has(device);
  }
  has(device: object): boolean { return this.devices.has(device); }
}

export const isOld = (revision: string): boolean => parseInt(revision, 10) < MIN_REVISION;

/** Why this page can't go into VR, in the player's words. Null: it can. */
export function gpuProblem(s: { /** null: no three.js */ revision: string | null; /** an old three.js that can be taught, see old-gpu.ts */ learns?: boolean; webgpu: boolean; /** it draws with WebGL in place of WebGPU */ gl?: boolean; binding: boolean; deviceReady: boolean; lost: boolean }): string | null {
  if (s.lost) return 'the graphics device was lost: reload the page. If it happens again, restart the browser';
  if (s.revision !== null && isOld(s.revision) && !s.learns) return `the page draws with WebGPU in three.js r${s.revision}: VR needs r${MIN_REVISION} or newer, so only the author of the game can make it work`;
  if (s.gl) return s.learns ? null : 'this version of three.js can\'t show in VR how it draws without WebGPU, so only the author of the game can make it work';
  if (!s.webgpu) return 'the game did not get WebGPU, and tab2vr can\'t show how it draws without WebGPU: update the browser, turn on graphics acceleration in its settings and reload the page';
  if (!s.binding) return 'WebGPU in VR is off in this browser: open chrome://flags/#webxr-webgpu-binding, choose Enabled and restart the browser';
  if (!s.deviceReady) return 'the page started without the headset: connect it and reload the page';
  return null;
}

/** Does it need a headset that takes pictures of WebGPU? */
export const takesGpu = (r: GpuRenderer | null): boolean => !!r && !r.backend.isWebGLBackend;

export function gpuDescription(r: GpuRenderer): string {
  return deviceDescription(r.backend.device);
}

export function deviceDescription(device: Pick<GpuDevice, 'adapterInfo'> | undefined): string {
  const i = device?.adapterInfo;
  return ['WebGPU', i?.vendor, i?.architecture, i?.description].filter(Boolean).join(' ');
}

/**
 * A page may leave the last step of its colours to the browser: its canvas is written through an sRGB view, and three.js gives it linear colours.
 * The headset's picture has no such view, there three.js takes that step itself. Returns how to put it back.
 * `draw`: a frame of the page's world. In r186 the headset stays black if three.js takes that step there for the first time.
 */
export function finishColors(r: GpuRenderer, canvas: HTMLCanvasElement, draw: () => void): () => void {
  const { outputColorSpace } = r;
  if (outputColorSpace !== LINEAR) return () => {};
  const context = canvas.getContext('webgpu') as (GPUCanvasContext & { getConfiguration?(): GPUCanvasConfiguration | null }) | null; // the one it has
  if (![...(context?.getConfiguration?.()?.viewFormats ?? [])].some((f) => f.endsWith('-srgb'))) return () => {};
  r.outputColorSpace = 'srgb';
  draw();
  return () => { r.outputColorSpace = outputColorSpace; };
}

/** The headset takes one picture. A page that draws several at once (colours, outlines…) may leave the renderer set up for that. */
export function withOnePicture(r: GpuRenderer, draw: () => void): void {
  const mrt = r.getMRT();
  r.setMRT(null);
  try { draw(); } finally { r.setMRT(mrt); }
}

/**
 * Draws over the finished picture with colours that go to the headset as they are: three.js tone-maps
 * the whole picture, not single materials. The render target must be the headset's buffer.
 */
export function withPlainOutput(r: GpuRenderer, draw: () => void): void {
  const { toneMapping, outputColorSpace, dithering } = r;
  const target = r.getOutputRenderTarget();
  const depthBuffer = target?.depthBuffer;
  Object.assign(r, { toneMapping: NO_TONE_MAPPING, outputColorSpace: LINEAR, dithering: false });
  // three.js takes the eyes one by one only when there is a depth buffer; it had none if the picture came from another buffer.
  if (target) target.depthBuffer = true;
  try { withOnePicture(r, draw); } finally {
    Object.assign(r, { toneMapping, outputColorSpace, dithering });
    if (target) target.depthBuffer = depthBuffer!;
  }
}

/** With MSAA straight to the headset three.js throws the picture away after the first draw, and the menu has nothing to go over. */
export function keepPicture(r: GpuRenderer): void {
  const target = r.getOutputRenderTarget() as (WebGLRenderTarget & { storeMultisampledColorBuffer?: boolean }) | null;
  if (target) target.storeMultisampledColorBuffer = true;
}

/** Helper passes must not notice the headset: three.js's own scene passes take its camera as soon as they see its buffer. */
export function withoutHeadset(r: GpuRenderer, draw: () => void): void {
  const target = r.getOutputRenderTarget();
  r.setOutputRenderTarget(null);
  try { draw(); } finally { r.setOutputRenderTarget(target); }
}

interface TslNode { isPassNode?: boolean; getChildren?(): Iterable<TslNode>; traverse?(callback: (n: TslNode) => void): void }
/** TSL pass(scene, camera): a node that draws the scene when the picture that uses it is drawn. */
interface PassNode extends TslNode { scene: Scene; camera: PerspectiveCamera; getLayers?(): { mask: number } | null }
export interface ScenePass { scene: Scene; camera: PerspectiveCamera; mask: number }

/**
 * Every node of a graph, once. The traverse() of older three.js goes again through a node for each way that leads to it, and a
 * picture made in steps has very many ways: a page then stood still for seconds.
 */
function eachNode(first: TslNode, look: (n: TslNode) => void): void {
  if (!first.getChildren) { first.traverse?.(look); return; }
  const seen = new Set<TslNode>(), left = [first];
  for (let n = left.pop(); n; n = left.pop()) {
    if (seen.has(n)) continue;
    seen.add(n);
    look(n);
    left.push(...[...n.getChildren?.() ?? []].reverse()); // in the order of traverse(): the first scene found counts
  }
}

/** Finds the scenes that a RenderPipeline draws, from its full-screen quad. */
export class ScenePasses {
  private readonly known = new WeakMap<object, PassNode[]>();

  of(quad: Object3D): ScenePass[] {
    const output = ((quad as Mesh).material as unknown as { fragmentNode?: TslNode | null } | undefined)?.fragmentNode;
    if (!output) return [];
    let passes = this.known.get(output);
    if (!passes) {
      const found: PassNode[] = [];
      eachNode(output, (n) => { if (n.isPassNode && (n as PassNode).scene?.isScene) found.push(n as PassNode); });
      this.known.set(output, passes = found);
    }
    // The page may change the camera of a pass at any time.
    return passes.filter((p) => p.camera?.isPerspectiveCamera)
      .map((p) => ({ scene: p.scene, camera: p.camera, mask: p.getLayers?.()?.mask ?? p.camera.layers.mask }));
  }
}
