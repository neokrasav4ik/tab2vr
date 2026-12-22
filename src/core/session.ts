// Starting an XR session on the page's own renderer.
import type { Log } from './log';
import type { Settings } from './settings';
import type { WebGLRenderer } from './three';
import { asGpu } from './webgpu';

/**
 * three.js picks WebXR Layers when XRWebGLBinding has createProjectionLayer. On Windows/Chromium that path
 * may deliver no frames (white screen), so the method is hidden while three.js sets the session up.
 */
export function hideLayers(win: Window, log: Log): () => void {
  const proto = (win as unknown as { XRWebGLBinding?: { prototype: object } }).XRWebGLBinding?.prototype;
  const d = proto && Object.getOwnPropertyDescriptor(proto, 'createProjectionLayer');
  if (!proto || !d) return () => {};
  if (!d.configurable) { log.info('cannot hide WebXR Layers'); return () => {}; }
  delete (proto as Record<string, unknown>)['createProjectionLayer'];
  return () => { Object.defineProperty(proto, 'createProjectionLayer', d); };
}

export interface XrInfo { width: number; height: number; scale: number; layer: string; frameRate: number | null }

/** A WebGPU page can only be shown in a session that was asked for it. */
export function sessionOptions(gpu: boolean): XRSessionInit {
  return gpu ? { requiredFeatures: ['webgpu'], optionalFeatures: ['local-floor', 'layers'] } : { optionalFeatures: ['local-floor'] };
}

/** Hands the session to three.js. Throws if three.js refuses it. */
export async function bindSession(win: Window, renderer: WebGLRenderer, session: XRSession, s: Settings, log: Log): Promise<XrInfo> {
  const xr = renderer.xr;
  xr.enabled = true;
  xr.cameraAutoUpdate = true;
  xr.setReferenceSpaceType('local');
  // Chrome on Windows gives a WebGPU page a buffer of the full size whatever scale it asks for, and then cuts it in the middle
  // (crbug.com/529457611): with a smaller layer each eye sees parts of both pictures. EyePipeline applies the scale inside instead.
  const gpu = asGpu(renderer), scale = gpu ? 1 : s.framebufferScale;
  xr.setFramebufferScaleFactor(scale);
  const restore = !gpu && s.hideLayers ? hideLayers(win, log) : () => {};
  try { await xr.setSession(session); } finally { restore(); }
  const l = xr.getBaseLayer?.() as (XRWebGLLayer & Partial<XRProjectionLayer>) | null | undefined;
  const width = l?.framebufferWidth ?? l?.textureWidth ?? 0;
  const height = l?.framebufferHeight ?? l?.textureHeight ?? 0;
  return { width, height, scale, layer: l?.constructor.name ?? '?', frameRate: session.frameRate ?? null };
}

/**
 * React Three Fiber hands its loop to `renderer.xr` when a session starts. With WebGL that would replace ours,
 * and WebGPURenderer has no such method at all, so the page's error would stop the session.
 */
export function takeXrLoop(renderer: WebGLRenderer, onLoop: (loop: XRFrameRequestCallback | null) => void): () => void {
  const xr = renderer.xr as { setAnimationLoop?: (loop: XRFrameRequestCallback | null) => void };
  const own = Object.getOwnPropertyDescriptor(xr, 'setAnimationLoop');
  xr.setAnimationLoop = onLoop;
  return () => {
    if (own) Object.defineProperty(xr, 'setAnimationLoop', own);
    else delete xr.setAnimationLoop;
  };
}

export interface EntryLimits { /** the player may have to allow VR in the browser first */ session: number; connect: number; end: number; /** a game may load its next world for a long time */ renderer: number }
export const ENTRY_LIMITS: EntryLimits = { session: 40_000, connect: 15_000, end: 5_000, renderer: 180_000 };

/** One attempt to enter VR. The headset may never answer, and the player may change their mind: either way the page must stay usable. */
export class Entry {
  private readonly started: number;
  private reason: Error | null = null;
  private readonly stops = new Set<(e: Error) => void>();

  constructor(private readonly win: Window) { this.started = win.performance.now(); }

  /** ms since the start */
  get for(): number { return this.win.performance.now() - this.started; }
  get cancelled(): boolean { return this.reason !== null; }

  cancel(reason: string): void {
    this.reason ??= new Error(reason);
    for (const stop of [...this.stops]) stop(this.reason);
  }

  /** Waits no longer than `ms`. What comes after that, or after a cancel, goes to `late`. */
  wait<T>(work: Promise<T>, ms: number, timeout: string, late: (result: T) => void = () => {}): Promise<T> {
    return new Promise((resolve, reject) => {
      let over = false;
      const finish = (f: () => void) => {
        if (over) return;
        over = true;
        this.win.clearTimeout(timer);
        this.stops.delete(stop);
        f();
      };
      const stop = (e: Error) => finish(() => reject(e));
      const timer = this.win.setTimeout(() => stop(new Error(timeout)), ms);
      this.stops.add(stop);
      work.then((v) => { if (over) late(v); else finish(() => resolve(v)); }, (e: Error) => stop(e));
      if (this.reason) stop(this.reason);
    });
  }
}

/**
 * three.js goes on connecting even if the session has ended meanwhile, and then believes to be in VR for ever.
 * The reference space is the last thing it waits for, so that is where it is stopped.
 */
export function stopLateStart(session: XRSession, over: () => boolean): () => void {
  const original = session.requestReferenceSpace, own = Object.getOwnPropertyDescriptor(session, 'requestReferenceSpace');
  session.requestReferenceSpace = async function (this: XRSession, type: XRReferenceSpaceType) {
    const space = await original.call(session, type);
    if (over()) throw new Error('the session is over');
    return space;
  } as XRSession['requestReferenceSpace'];
  return () => {
    if (own) Object.defineProperty(session, 'requestReferenceSpace', own);
    else delete (session as Partial<XRSession>).requestReferenceSpace;
  };
}

/**
 * What a renderer wants to do when its session ends, from what it asks the session for until `stop`. A renderer that the page has
 * thrown away is told that the session is over, while the session goes on with another one.
 */
export class EndListeners {
  private readonly listeners: EventListener[] = [];

  constructor(private readonly session: XRSession) {
    const { listeners } = this, original = session.addEventListener;
    session.addEventListener = function (this: XRSession, ...args: Parameters<XRSession['addEventListener']>) {
      if (args[0] === 'end' && typeof args[1] === 'function') listeners.push(args[1] as EventListener);
      original.apply(session, args);
    } as XRSession['addEventListener'];
  }

  stop(): void { delete (this.session as Partial<XRSession>).addEventListener; }

  tell(): void {
    for (const listener of this.listeners.splice(0)) {
      this.session.removeEventListener('end', listener);
      listener.call(this.session, new Event('end'));
    }
  }
}

/**
 * A session that ends before three.js has noted the canvas's size leaves the canvas with none.
 * The returned function gives the size back in that case; any other size is the page's business.
 */
export function keepSize(renderer: WebGLRenderer): () => void {
  const size = () => {
    const v = { x: 0, y: 0, set(x: number, y: number) { v.x = x; v.y = y; return v; } };
    renderer.getSize(v as unknown as Parameters<WebGLRenderer['getSize']>[0]);
    return { width: v.x, height: v.y, ratio: renderer.getPixelRatio() };
  };
  const before = size();
  return () => {
    const now = size();
    if (now.width && now.height && now.ratio) return;
    renderer.setPixelRatio(before.ratio);
    renderer.setSize(before.width, before.height, false);
  };
}
