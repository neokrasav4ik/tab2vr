// Decides what each renderer.render() call is for.
//   main — the world as the player sees it: drawn into the headset
//   aux  — helper passes (reflections, simulations, previews): drawn as usual, with XR off
//   post — the page's own full-screen effects and flat overlays: skipped in VR

export type PassKind = 'main' | 'aux' | 'post';

export interface PassInfo {
  isScene: boolean;
  isPerspective: boolean;
  isMainScene: boolean;
  /** render() called from inside another render() (e.g. Reflector) */
  nested: boolean;
  /** the pass is drawn to the screen, not into a render target */
  toScreen: boolean;
  /** the target can hold the player's view: the screen, or a buffer of comparable size */
  viewSized: boolean;
  /** the main scene has already been drawn in this frame */
  afterMain: boolean;
}

export function classifyPass(p: PassInfo): PassKind {
  if (p.nested) return 'aux';
  if (p.isMainScene && p.isPerspective && p.viewSized) return 'main';
  if (p.toScreen) return 'post';
  // Full-screen quads before the main scene are simulations (GPGPU); after it, post-processing.
  if (!p.isScene) return p.afterMain ? 'post' : 'aux';
  return 'aux';
}

interface PassTarget { width: number; height: number; isWebGLCubeRenderTarget?: boolean; depthTexture?: { compareFunction?: number | null } | null }

/** Is a render target big enough to be the player's view rather than a mirror or a minimap? */
export function isViewSized(target: PassTarget | null, canvasWidth: number): boolean {
  if (!target) return true;
  if (target.isWebGLCubeRenderTarget) return false;
  // A depth that is only compared with is a light's map of its shadows, however large. Taken for the player's, that view would be from a headlight.
  if (typeof target.depthTexture?.compareFunction === 'number') return false;
  return target.width >= canvasWidth * 0.4;
}

/**
 * The same while the page has been told that its picture is smaller than its window. Its mirrors keep their size, and may be larger
 * than the world now. But the world has the shape of the picture, or it is what the player's camera draws.
 */
export function isViewSizedIn(target: PassTarget | null, picture: { width: number; height: number }, players: boolean): boolean {
  if (!isViewSized(target, picture.width)) return false;
  return !target || players || Math.abs((target.width / target.height) * (picture.height / picture.width) - 1) < 0.03;
}

const STALE_MS = 500;      // the main scene (or its camera) hasn't been drawn for this long → another one takes over
const TAKEOVER_FRAMES = 30; // a clearly heavier scene takes over after this many draws in a row

/**
 * The page may draw the main scene from several cameras: the player's and, into a smaller buffer, a reflection's.
 * The one with the biggest picture is the player's; among equal ones, the last.
 * Where it is known which picture goes to the screen (`shown`), its camera is the player's, however large the others are: what puddles
 * reflect may be drawn from a view of its own, straight up, into a buffer larger than a small window.
 */
export class CameraSelector<C extends object> {
  private main: C | null = null;
  private width = 0;
  private lastSeen = 0;
  private shown = false;
  private next: C | null = null;
  private nextSince = 0;
  /** `width`: of the picture this camera draws. Returns true if it is (now) the player's camera. */
  seen(camera: C, width: number, now: number, shown = false): boolean {
    if (camera !== this.main) {
      const gone = now - this.lastSeen > STALE_MS;
      if (this.shown && !shown) {
        if (!gone) return false;
        if (this.next !== camera) { this.next = camera; this.nextSince = now; }
        if (now - this.nextSince <= STALE_MS) return false; // a page that stood still for a moment
      } else if (shown === this.shown && width < this.width && !gone) return false;
      this.shown = shown;
    } else this.shown ||= shown;
    this.next = null;
    this.main = camera;
    this.width = width;
    this.lastSeen = now;
    return true;
  }
  /** The player's camera is known from what goes to the screen, not only from the size of its picture, and is still in use. */
  known(now: number): boolean { return this.shown && now - this.lastSeen <= STALE_MS; }
  reset(): void { this.main = this.next = null; this.width = 0; this.shown = false; }
}

interface Standing { matrixWorld: { elements: ArrayLike<number> } }

/** Does this camera draw what the water or the floor shows to the other one? It stands as far below the surface and looks up as steeply. */
export function reflectsBelow(camera: Standing, player: Standing): boolean {
  const { elements: a } = camera.matrixWorld, { elements: b } = player.matrixWorld;
  const low = b[13]! - a[13]!, near = (x: number, y: number) => Math.abs(x - y) < 0.005;
  if (low < 0.05 || Math.hypot(a[12]! - b[12]!, a[14]! - b[14]!) > low * 0.01) return false;
  if (Math.abs(b[9]!) < 0.01) return false; // looking straight ahead, any camera below him would seem to be one
  return near(a[8]!, b[8]!) && near(a[9]!, -b[9]!) && near(a[10]!, b[10]!);
}

/** Picks the main scene among the perspective scenes the page draws. */
export class SceneSelector<S extends object> {
  main: S | null = null;
  private lastSeen = 0;
  private mainWeight = 0;
  private rival: S | null = null;
  private rivalCount = 0;
  /** The main scene is in the picture that goes to the screen. */
  private shown = false;
  private next: S | null = null;
  private nextSince = 0;
  private readonly weights = new WeakMap<S, number>();

  /**
   * Call for every candidate scene. Returns true if it is (now) the main one.
   * `weight` is the triangle count of its last draw; pass null while in VR, so the view doesn't jump.
   * `shown`: it is a part of the picture that goes to the screen. What a page draws elsewhere may be what a wet street reflects, from a
   * scene made for that and with the player's camera: it does not take over from the world because the page has stood still for a moment.
   */
  seen(scene: S, now: number, weight: number | null, shown = false): boolean {
    if (weight !== null) this.weights.set(scene, weight);
    if (scene === this.main) {
      this.lastSeen = now;
      this.shown ||= shown;
      this.next = null;
      if (weight !== null) this.mainWeight = weight;
      return true;
    }
    const known = weight ?? this.weights.get(scene);
    if (!this.main || (shown && !this.shown && (known === undefined || known * 2 >= this.mainWeight))) return this.take(scene, now, known ?? 0, shown);
    if (now - this.lastSeen > STALE_MS) {
      if (shown || !this.shown) return this.take(scene, now, weight ?? 0, shown);
      if (this.next !== scene) { this.next = scene; this.nextSince = now; }
      return now - this.nextSince > STALE_MS && this.take(scene, now, weight ?? 0, shown);
    }
    if (weight === null || weight <= this.mainWeight * 2) {
      if (this.rival === scene) this.rival = null;
      return false;
    }
    if (this.rival !== scene) { this.rival = scene; this.rivalCount = 0; }
    return ++this.rivalCount >= TAKEOVER_FRAMES && this.take(scene, now, weight, shown);
  }

  /** The page has drawn its picture, and does not say from which scene: it is still the same one. */
  stays(now: number): void { this.lastSeen = now; this.next = null; }

  private take(scene: S, now: number, weight: number, shown: boolean): true {
    this.main = scene; this.lastSeen = now; this.mainWeight = weight; this.shown = shown; this.rival = this.next = null;
    return true;
  }
}
