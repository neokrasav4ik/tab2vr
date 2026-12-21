// Starting an XR session on the page's own renderer.
import type { Log } from './log';
import type { Settings } from './settings';
import type { WebGLRenderer } from './three';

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

/** Hands the session to three.js. Throws if three.js refuses it. */
export async function bindSession(win: Window, renderer: WebGLRenderer, session: XRSession, s: Settings, log: Log): Promise<XrInfo> {
  const xr = renderer.xr;
  xr.enabled = true;
  xr.cameraAutoUpdate = true;
  xr.setReferenceSpaceType('local');
  xr.setFramebufferScaleFactor(s.framebufferScale);
  const restore = s.hideLayers ? hideLayers(win, log) : () => {};
  try { await xr.setSession(session); } finally { restore(); }
  const l = xr.getBaseLayer?.() as (XRWebGLLayer & Partial<XRProjectionLayer>) | null | undefined;
  const width = l?.framebufferWidth ?? l?.textureWidth ?? 0;
  const height = l?.framebufferHeight ?? l?.textureHeight ?? 0;
  return { width, height, scale: s.framebufferScale, layer: l?.constructor.name ?? '?', frameRate: session.frameRate ?? null };
}
