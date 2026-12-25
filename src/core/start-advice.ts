// Why there is nothing to enter yet, in the player's words, and what to do about it. Read on the PC screen, before VR.

export interface StartState {
  secure: boolean;
  webxr: boolean;
  /** null: the browser has not answered yet */
  headset: boolean | null;
  /** three.js renderers, or a page that draws with WebGPU itself */
  views: number;
  /** a 3D scene to go into */
  ready: boolean;
  /** the page draws with three.js, but only with cameras that see everything flat */
  flat: boolean;
  /** what draws the page's largest picture, if not three.js */
  other: OtherEngine | null;
  /** why WebGPU can't go into VR here */
  gpu: string | null;
}
export interface OtherEngine { /** null: unknown */ name: string | null; how: 'other' | 'worker' | 'late' }

export const NO_HEADSET = 'No headset found: connect it to the PC (Quest Link, Virtual Desktop, SteamVR), then press Enter VR';
export const VR_BUSY = 'VR is busy: another tab or program is using the headset. Leave VR there, then press Enter VR again';
export const VR_REFUSED = 'The browser did not allow VR here: press the icon to the left of the address, allow VR for this site, then press Enter VR again';
export const NO_WEBXR = 'This browser has no VR: open the page in Chrome or Edge on a PC';
const NOT_SECURE = 'The browser allows VR only on https pages: open the address with https://';
const NO_SCENE = 'No 3D scene on this page yet: start the game first. tab2vr works with games made with three.js';
const NOT_STARTED = 'No 3D scene yet: start the game, then press Enter VR';
const FLAT = 'This view is drawn without depth, so there is nothing to step into: if the game has a 3D view, open it';
const LATE = 'tab2vr came too late to see this game: reload the page';
export const READY = 'Ready: press Enter VR and put on the headset';

/** The line of the panel until the player presses Enter VR. */
export function startAdvice(s: StartState): string {
  if (!s.secure) return NOT_SECURE;
  if (!s.webxr) return NO_WEBXR;
  if (!s.views && s.other) {
    if (s.other.how === 'late') return LATE;
    if (s.other.how === 'worker') return 'tab2vr can\'t show this page in VR: it draws its 3D in the background, out of reach of tab2vr';
    return `tab2vr can't show this page in VR: it is made with ${s.other.name ?? 'something other than three.js'}, and tab2vr works with three.js`;
  }
  if (!s.views) return NO_SCENE;
  if (s.gpu) return s.gpu[0]!.toUpperCase() + s.gpu.slice(1); // known before there is a scene: no need to play up to it
  if (!s.ready) return s.flat ? FLAT : NOT_STARTED;
  return s.headset === false ? NO_HEADSET : READY;
}

/** Why the browser gave no VR session. Null: not known, see NO_SESSION. */
export function refusal(e: unknown, headset: boolean | null): string | null {
  const { name, message } = (e ?? {}) as { name?: string; message?: string };
  if (name === 'InvalidStateError' || /already|existing.*session/i.test(message ?? '')) return VR_BUSY;
  if (name === 'NotAllowedError' || name === 'SecurityError') return VR_REFUSED;
  return headset === false ? NO_HEADSET : null;
}

const contexts = new WeakMap<HTMLCanvasElement, WebGLRenderingContext>(), away = new WeakSet<HTMLCanvasElement>();
/** The page has asked this canvas for WebGL. */
export function noteGl(canvas: HTMLCanvasElement, gl: RenderingContext): void { contexts.set(canvas, gl as WebGLRenderingContext); }

/** The page may hand a canvas to a worker, where no extension can follow it. */
export function watchWorkers(win: Window & typeof globalThis): void {
  const proto = win.HTMLCanvasElement.prototype, { transferControlToOffscreen: original } = proto;
  if (!original) return;
  proto.transferControlToOffscreen = function (this: HTMLCanvasElement) {
    const out = original.call(this);
    away.add(this);
    return out;
  };
}

/** A page may ask for WebGL only to see that it is there, long before its engine has arrived. */
function draws(canvas: HTMLCanvasElement): boolean {
  const gl = contexts.get(canvas);
  return !gl || !!gl.getParameter(gl.CURRENT_PROGRAM);
}

const WAIT_MS = 5000; // an engine that has just begun may still be a loading screen, or three.js that has not told of itself
/** Watches for a page that draws its world without three.js. */
export class OtherEngines {
  private since: { canvas: HTMLCanvasElement; at: number } | null = null;
  constructor(private readonly win: Window & typeof globalThis) {}

  find(): OtherEngine | null {
    const { win } = this, now = win.performance.now();
    let canvas: HTMLCanvasElement | null = null, most = 0;
    for (const c of win.document.querySelectorAll('canvas')) {
      if (!contexts.has(c) && !away.has(c) && !c.dataset.engine) continue;
      const { width, height } = c.getBoundingClientRect(), area = width * height;
      if (Math.min(width, height) > 200 && area > most) { most = area; canvas = c; }
    }
    if (!canvas) { this.since = null; return null; }
    if (this.since?.canvas !== canvas) this.since = { canvas, at: now };
    if (now - this.since.at < WAIT_MS) return null;
    if (away.has(canvas)) return { name: null, how: 'worker' };
    const told = canvas.dataset.engine ?? ''; // three.js and Babylon.js both sign their canvas
    if (/^three/i.test(told)) return { name: 'three.js', how: 'late' };
    const name = /^babylon/i.test(told) ? 'Babylon.js' : this.named(canvas);
    return name || draws(canvas) ? { name, how: 'other' } : null;
  }

  private named(canvas: HTMLCanvasElement): string | null {
    const w = this.win as unknown as Record<string, unknown>;
    if (/unity/i.test(canvas.id) || 'createUnityInstance' in w || 'unityInstance' in w || 'UnityLoader' in w) return 'Unity';
    if ('BABYLON' in w) return 'Babylon.js';
    if ((w.pc as { Application?: unknown } | undefined)?.Application) return 'PlayCanvas';
    if ('PIXI' in w) return 'PixiJS';
    if ('Phaser' in w) return 'Phaser';
    return null;
  }
}

/** Takes out of the diagnostics what tells of the player rather than of the page: they are pasted into public issues. */
export function withoutPrivate(json: string): string {
  return json
    .replace(/\b((?:https?|wss?|blob:https?|file):\/\/[^\s"'\\?#<>]*)[?#][^\s"'\\<>)]*/gi, '$1')
    .replace(/([\\/](?:Users|home)[\\/]+)[^\\/"\s]+/gi, '$1…')
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi, '…@…')
    .replace(/\beyJ[\w-]{10,}(?:\.[\w-]+)*/g, '…')
    .replace(/\b((?:token|key|secret|password|session|auth\w*|bearer)["']?\s*[=: ]\s*["']?)[\w.~+/-]{12,}/gi, '$1…');
}
