// three.js before r137 has another way to ask for the cameras of the eyes: `getCamera(camera)` places them by that camera and gives them back,
// while later ones do the first in `updateCamera(camera)`. Many pages still load r128, so it is given the later way here.
import type { Texture } from 'three';
import { baseCtor, cloneCamera, type Mesh, type PerspectiveCamera, type WebGLRenderer, type WebGLRenderTarget } from './three';

type Eyes = ReturnType<WebGLRenderer['xr']['getCamera']>;
interface OldXr { getCamera(camera?: PerspectiveCamera): Eyes; updateCamera?: (camera: PerspectiveCamera) => void }

/** Before r123 matrices and turns had `getInverse(of)` and `inverse()` in place of `invert()`. Added to the page's classes, whose own code never looks for it. */
export function withInvert(like: PerspectiveCamera): void {
  const matrix = Object.getPrototypeOf(like.matrixWorld) as { invert?: unknown; getInverse?(m: unknown): unknown };
  const turn = Object.getPrototypeOf(like.quaternion) as { invert?: unknown; inverse?(): unknown };
  const add = (proto: object, value: unknown) => Object.defineProperty(proto, 'invert', { value, configurable: true, writable: true });
  if (!matrix.invert && matrix.getInverse) add(matrix, function (this: typeof matrix) { return this.getInverse!(this); });
  if (!turn.invert && turn.inverse) add(turn, function (this: typeof turn) { return this.inverse!(); });
}

/** `like`: any camera of the page, to ask for the eyes before the first picture. */
export function modernXr(renderer: WebGLRenderer, like: PerspectiveCamera): () => void {
  withInvert(like);
  const xr = renderer.xr as unknown as OldXr, { getCamera, updateCamera } = xr;
  if (updateCamera || getCamera.length === 0) return () => {};
  let eyes: Eyes | null = null;
  // The oldest only tell the camera of the picture where it is in the world, and not where on its rig.
  const place = (camera: PerspectiveCamera): Eyes => { const all = getCamera.call(xr, camera); camera.matrix.copy(all.matrix); return all; };
  xr.updateCamera = (camera) => { eyes = place(camera); };
  // three.js itself asks with the camera of the picture, and we without one.
  xr.getCamera = (camera) => (camera || !eyes ? (eyes = place(camera ?? cloneCamera(like))) : eyes);
  return () => { xr.getCamera = getCamera; delete xr.updateCamera; };
}

/**
 * Later versions draw to a render target that stands for the headset's buffer, old ones to `null`. A page that finishes its picture itself is
 * drawn for each eye with that target, so an old version gets one, too. `sample`: any render target of the page, for the class.
 */
export class HeadsetTarget {
  private constructor(private readonly renderer: WebGLRenderer, readonly target: WebGLRenderTarget) {}

  static for(renderer: WebGLRenderer, sample: WebGLRenderTarget): HeadsetTarget | null {
    const TargetC = baseCtor(sample, 2) as (new (w: number, h: number, o: object) => WebGLRenderTarget) | null; // → EventDispatcher
    if (!TargetC || !renderer.properties?.get) return null;
    const target = new TargetC(1, 1, { depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
    const r = renderer as unknown as { outputEncoding?: number };
    if (r.outputEncoding !== undefined) (target.texture as unknown as { encoding: number }).encoding = r.outputEncoding;
    return new HeadsetTarget(renderer, target);
  }

  /** At the start of a frame. */
  begin(layer: XRWebGLLayer): WebGLRenderTarget {
    const { target, renderer } = this, { framebufferWidth: w, framebufferHeight: h } = layer;
    if (target.width !== w || target.height !== h) {
      Object.assign(target, { width: w, height: h });
      target.viewport.set(0, 0, w, h);
      target.scissor.set(0, 0, w, h);
    }
    (renderer.properties.get(target) as { __webglFramebuffer: WebGLFramebuffer | null }).__webglFramebuffer = layer.framebuffer ?? null;
    renderer.setRenderTarget(target);
    return target;
  }

  /** At its end. A page that never sets a target itself would keep this one: also when the headset's buffer is another, and after VR. */
  end(): void {
    if (this.renderer.getRenderTarget() === this.target) this.renderer.setRenderTarget(null);
  }
}

/** Small games may have no texture at all, and an old three.js has none for the headset either: one with everything that three.js looks at. */
export function plainTexture(mesh: Mesh): (new (image: HTMLCanvasElement) => Texture) | null {
  const Events = baseCtor(mesh, 1) as (new () => object) | null, Matrix = mesh.normalMatrix?.constructor as (new () => object) | undefined;
  if (!Events || !Matrix) return null;
  const point = (x: number, y: number) => ({ x, y, set() {} });
  return function (image: HTMLCanvasElement) {
    const own = {
      isTexture: true, uuid: crypto.randomUUID?.() ?? String(Math.random()), name: '', image, mipmaps: [], mapping: 300, wrapS: 1001, wrapT: 1001, magFilter: 1006, minFilter: 1006,
      anisotropy: 1, format: 1023, internalFormat: null, type: 1009, offset: point(0, 0), repeat: point(1, 1), center: point(0, 0), rotation: 0, matrixAutoUpdate: false,
      matrix: new Matrix(), generateMipmaps: false, premultiplyAlpha: false, flipY: true, unpackAlignment: 4, encoding: 3000, version: 0, onUpdate: null,
      source: { data: image, uuid: 'tab2vr', version: 0 }, updateMatrix() {},
      dispose(this: { dispatchEvent(e: object): void }) { this.dispatchEvent({ type: 'dispose' }); },
    };
    const texture = Object.assign(Object.create(Events.prototype as object) as object, own);
    Object.defineProperty(texture, 'needsUpdate', { set: (v: boolean) => { if (v) { texture.version++; texture.source.version++; } } });
    return texture;
  } as unknown as new (image: HTMLCanvasElement) => Texture;
}

/** Some pages never draw to a target of their own: one like it, made of the classes that the page does have. `mesh`: any of its things. */
export function targetFor(renderer: WebGLRenderer, mesh: Mesh): WebGLRenderTarget | null {
  const TextureC = plainTexture(mesh) as (new () => Texture) | null, box = (renderer.xr as unknown as OldXr).getCamera().cameras[0]?.viewport;
  const Events = baseCtor(mesh, 1) as (new () => { dispatchEvent(e: { type: string }): void }) | null;
  if (!TextureC || !Events || !box) return null;
  class Target extends Events {
    readonly isWebGLRenderTarget = true;
    depth = 1;
    viewport = box!.clone();
    scissor = box!.clone();
    scissorTest = false;
    texture: Texture = new TextureC!();
    depthBuffer: boolean;
    stencilBuffer: boolean;
    depthTexture: unknown = null;
    constructor(public width = 1, public height = 1, { depthBuffer = true, stencilBuffer = false }: { depthBuffer?: boolean; stencilBuffer?: boolean } = {}) {
      super();
      this.depthBuffer = depthBuffer;
      this.stencilBuffer = stencilBuffer;
      Object.assign(this.texture, { generateMipmaps: false, minFilter: LINEAR });
      this.fit();
    }
    setSize(width: number, height: number): void {
      if (this.width === width && this.height === height) return this.fit();
      Object.assign(this, { width, height });
      this.fit();
      this.dispose();
    }
    clone(): Target { return new Target().copy(this); }
    copy(from: Target): this {
      const { width, height, depthBuffer, stencilBuffer, depthTexture } = from;
      Object.assign(this, { width, height, depthBuffer, stencilBuffer, depthTexture, texture: new TextureC!() });
      for (const k of ['type', 'format', 'internalFormat', 'encoding', 'wrapS', 'wrapT', 'minFilter', 'magFilter', 'generateMipmaps', 'flipY'] as const) (this.texture as unknown as Record<string, unknown>)[k] = (from.texture as unknown as Record<string, unknown>)[k];
      this.fit();
      return this;
    }
    dispose(): void { this.dispatchEvent({ type: 'dispose' }); }
    private fit(): void {
      this.viewport.set(0, 0, this.width, this.height);
      this.scissor.set(0, 0, this.width, this.height);
      this.texture.image = { width: this.width, height: this.height, depth: 1 };
    }
  }
  return new Target() as unknown as WebGLRenderTarget;
}
const LINEAR = 1006;
