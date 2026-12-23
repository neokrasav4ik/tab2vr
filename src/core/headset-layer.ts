// The buffer of the headset. It has several samples per pixel if the page has asked for smooth edges on its canvas. In the full picture that buffer
// gets nothing but finished pictures: their edges have been smoothed in the page's own buffers, and the samples cost time and a lot of memory for
// nothing. So it is made without them. If something with edges of its own comes straight to it after all, the session gets a usual buffer from
// the next frame on.
import type { Mesh, Object3D } from './three';
import { covers, type FlatCamera } from './overlays';

type Layer = XRWebGLLayer;
type LayerClass = new (session: XRSession, gl: WebGL2RenderingContext, init?: XRWebGLLayerInit) => Layer;

/** Is there nothing in it but full-screen steps? */
export function onlyCovers(object: Object3D, camera: FlatCamera): boolean {
  let some = false, all = true;
  object.traverseVisible((o) => {
    if (!(o as Partial<Mesh>).material) return;
    some = true;
    all &&= !!(o as Mesh).isMesh && covers(o as Mesh, camera);
  });
  return some && all;
}

export interface LayerKind { /** times the size that the headset recommends */ scale: number; /** several samples on edges */ smooth: boolean }

export class HeadsetLayer {
  /** the one that three.js knows, and how to make another */
  private made: { layer: Layer; make: (kind: LayerKind) => Layer; session: XRSession } | null = null;
  private kind: LayerKind = { scale: 1, smooth: false };
  private wanted = false;
  private readonly others = new Set<Layer>();

  /** `finished`: it gets nothing but finished pictures. */
  constructor(private readonly finished: boolean) {}

  /** three.js makes its layer while this lasts. Returns the end of it. */
  listen(win: Window): () => void {
    const w = win as unknown as { XRWebGLLayer?: LayerClass }, own = Object.getOwnPropertyDescriptor(w, 'XRWebGLLayer'), Real = w.XRWebGLLayer;
    if (!Real || !own?.configurable) return () => {};
    const create = (session: XRSession, gl: WebGL2RenderingContext, init: XRWebGLLayerInit = {}): Layer => {
      this.wanted = init.antialias !== false && !!gl.getContextAttributes()?.antialias; // three.js passes on what the page's canvas has
      const make = ({ scale, smooth }: LayerKind) => new Real(session, gl, { ...init, antialias: smooth, framebufferScaleFactor: scale });
      this.kind = { scale: init.framebufferScaleFactor ?? 1, smooth: this.wanted && !this.finished };
      const layer = make(this.kind);
      this.made = { layer, session, make };
      return layer;
    };
    Object.defineProperty(w, 'XRWebGLLayer', { ...own, value: new Proxy(Real, { construct: (_, args) => create(...(args as Parameters<typeof create>)) }) });
    return () => { Object.defineProperty(w, 'XRWebGLLayer', own); };
  }

  /** what three.js has made */
  get layer(): Layer | null { return this.made?.layer ?? null; }
  get now(): Readonly<LayerKind> { return this.kind; }
  get canChange(): boolean { return !!this.made; }
  /** Made without samples although the page has asked for them. */
  get isFlat(): boolean { return !!this.made && this.wanted && !this.kind.smooth; }

  /** The samples that the page has asked for. */
  smooth(): void { this.change({ smooth: true }); }

  asMade(scale: number): void {
    const smooth = this.wanted && !this.finished;
    if (this.kind.scale !== scale || this.kind.smooth !== smooth) this.change({ scale, smooth });
  }

  /** From the next frame on. three.js keeps its layer, and through that gets to the new one. */
  change(kind: Partial<LayerKind>): void {
    if (!this.made) return;
    const { layer, make, session } = this.made, next = make({ ...this.kind, ...kind });
    if (!this.others.size) this.lead(layer, session);
    this.others.add(next);
    session.updateRenderState({ baseLayer: next });
    this.kind = { ...this.kind, ...kind };
  }

  private lead(layer: Layer, session: XRSession): void {
    const proto = Object.getPrototypeOf(layer) as Layer;
    const other = (): Layer | null => {
      const now = session.renderState.baseLayer as Layer | null | undefined;
      if (!now || !this.others.has(now)) return null;
      for (const o of this.others) if (o !== now) { if (this.shown.has(o)) this.others.delete(o); } // it is over with the ones before
      this.shown.add(now);
      return now;
    };
    for (const k of ['framebuffer', 'framebufferWidth', 'framebufferHeight'] as const) {
      const get = Object.getOwnPropertyDescriptor(proto, k)?.get;
      if (get) Object.defineProperty(layer, k, { configurable: true, get: () => { const o = other(); return o ? o[k] : get.call(layer) as unknown; } });
    }
    layer.getViewport = (view) => { const o = other(); return o ? o.getViewport(view) : proto.getViewport.call(layer, view); };
  }
  private readonly shown = new WeakSet<Layer>();
}
