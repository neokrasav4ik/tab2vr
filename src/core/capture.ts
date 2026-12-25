// Finds the page's WebGLRenderer(s) and WebGPURenderer(s) through three.js's own devtools hook.
// Fallback for a late start: catch scenes in WeakMap.get, then the renderer in scene.onBeforeRender.
import { noteCanvas } from './page-canvases';
import { noteGl } from './start-advice';
import { noteTextures } from './slanted';
import { keepGlowClear } from './clear-glow';
import { watchMiddles } from './eye-middle';
import { keepVertexShadows } from './vertex-shadows';
import type { Scene, WebGLRenderer } from './three';

export interface CaptureOptions {
  win: Window & typeof globalThis;
  antialias: boolean;
  onRenderer(renderer: WebGLRenderer, how: 'devtools' | 'late'): void;
  /** The page has made a scene, long before it draws one. */
  onScene?(scene: Scene): void;
}

export function installCapture({ win, antialias, onRenderer, onScene }: CaptureOptions): void {
  let found = false;
  const report = (r: WebGLRenderer, how: 'devtools' | 'late') => { found = true; onRenderer(r, how); };

  const w = win as unknown as { __THREE_DEVTOOLS__?: EventTarget };
  const hub = (w.__THREE_DEVTOOLS__ ??= new EventTarget());
  hub.addEventListener('observe', (e) => {
    const o = (e as CustomEvent).detail as { isWebGLRenderer?: boolean; isWebGPURenderer?: boolean; isScene?: boolean } | null;
    if (o?.isScene) return onScene?.(o as unknown as Scene);
    // Older versions have no isWebGLRenderer flag.
    if (o && (o.isWebGLRenderer || o.isWebGPURenderer || ('xr' in o && 'render' in o && 'getContext' in o))) {
      report(o as unknown as WebGLRenderer, 'devtools');
    }
  });

  const proto = win.HTMLCanvasElement.prototype;
  const origGetContext = proto.getContext as (this: HTMLCanvasElement, type: string, attrs?: object) => RenderingContext | null;
  proto.getContext = function (this: HTMLCanvasElement, type: string, attrs?: object) {
    if (type !== 'webgl2' && type !== 'webgl') {
      const context = origGetContext.call(this, type, attrs);
      noteCanvas(this, type, context);
      return context;
    }
    const gl = origGetContext.call(this, type, { ...attrs, xrCompatible: true, ...(antialias ? { antialias: true } : {}) });
    noteTextures(gl);
    keepVertexShadows(gl);
    keepGlowClear(gl);
    watchMiddles(gl);
    if (gl) noteGl(this, gl);
    noteCanvas(this, type, gl);
    return gl;
  } as typeof proto.getContext;

  let attempts = 0;
  const late = () => {
    if (found || ++attempts > 60) return;
    const scenes = new Set<Scene>();
    const WM = win.WeakMap.prototype;
    const origGet = WM.get;
    WM.get = function (k) {
      try { if ((k as Partial<Scene>)?.isScene) scenes.add(k as unknown as Scene); } catch { /* a window of another site: nothing may be read from it */ }
      return origGet.call(this, k);
    };
    win.setTimeout(() => {
      WM.get = origGet;
      if (!found) {
        for (const scene of scenes) {
          const own = Object.getOwnPropertyDescriptor(scene, 'onBeforeRender');
          scene.onBeforeRender = function (this: Scene, ...args: Parameters<Scene['onBeforeRender']>) {
            if (own) Object.defineProperty(scene, 'onBeforeRender', own);
            else delete (scene as Partial<Scene>).onBeforeRender;
            if (!found) report(args[0] as WebGLRenderer, 'late');
            scene.onBeforeRender.apply(this, args);
          };
        }
      }
      win.setTimeout(late, 1000);
    }, 300);
  };
  if (win.document.readyState === 'complete') win.setTimeout(late, 100);
  else win.addEventListener('load', () => win.setTimeout(late, 500));
}
