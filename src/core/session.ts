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
