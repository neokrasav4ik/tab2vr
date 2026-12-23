// The buffer of the headset has several samples per pixel if the page has asked for smooth edges on its canvas. In the full picture that buffer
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

export class FlatLayer {
  /** the one that three.js knows, and how to make a usual one */
  private made: { layer: Layer; usual: () => Layer; session: XRSession } | null = null;

  /** three.js makes its layer while this lasts. Returns the end of it. */
  listen(win: Window): () => void {
    const w = win as unknown as { XRWebGLLayer?: LayerClass }, own = Object.getOwnPropertyDescriptor(w, 'XRWebGLLayer'), Real = w.XRWebGLLayer;
    if (!Real || !own?.configurable) return () => {};
    const make = (session: XRSession, gl: WebGL2RenderingContext, init?: XRWebGLLayerInit): Layer => {
      if (init?.antialias === false || !gl.getContextAttributes()?.antialias) return new Real(session, gl, init);
      const layer = new Real(session, gl, { ...init, antialias: false });
      this.made = { layer, session, usual: () => new Real(session, gl, init) };
      return layer;
    };
    Object.defineProperty(w, 'XRWebGLLayer', { ...own, value: new Proxy(Real, { construct: (_, args) => make(...(args as Parameters<typeof make>)) }) });
    return () => { Object.defineProperty(w, 'XRWebGLLayer', own); };
  }

  get isFlat(): boolean { return !!this.made; }

  /** From the next frame on, for the rest of the session. three.js keeps its layer, and through that gets to the new one. */
  smooth(): void {
    if (!this.made) return;
    const { layer, usual, session } = this.made, next = usual();
    this.made = null;
    session.updateRenderState({ baseLayer: next });
    const proto = Object.getPrototypeOf(layer) as Layer, own = Object.getOwnPropertyDescriptor(proto, 'framebuffer')!;
    const isNext = () => session.renderState.baseLayer === next;
    Object.defineProperty(layer, 'framebuffer', { configurable: true, get: () => (isNext() ? next.framebuffer : own.get!.call(layer) as WebGLFramebuffer) });
    layer.getViewport = (view) => (isNext() ? next : proto).getViewport.call(isNext() ? next : layer, view);
  }
}
