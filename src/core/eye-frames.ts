// WebGL pages that finish their picture themselves (sky, clouds, haze, glow, colours): the page's whole frame runs
// once for each eye, straight into that eye's half of the headset's picture. The page's own camera stands in for the eye.
// Both runs get the same time, so the second one moves nothing: the page must count its steps from the time of the frame.
import { PageRatio } from './page-ratio';
import { Upright } from './upright';
import { narrowSpots } from './blur-width';
import type { DirectionalLight, Frustum, Matrix4, Object3D, Quaternion, Vector2, Vector3 } from 'three';
import { Left, unround, withAreaLimit, withoutLimits, type Detail, type Told } from './detail';
import { EyeSize, type Size } from './eye-size';
import { withSize } from './eye-pipeline';
import type { EyeNumbers } from './eye-numbers';
import type { FrameQueue } from './loop';
import type { FinishPass } from './page-finish';
import { isMirrored } from './mirror';
import { reflectsBelow } from './passes';
import type { LastPicture } from './last-picture';
import { drawAim, drawMarks, type Mark } from './marks';
import type { V3 } from './orbit';
import { dotsOf, lensPower } from './dots';
import { aheadOf } from './eye-middle';
import type { FlatCamera } from './overlays';
import { onlyCovers } from './headset-layer';
import { AskedSize, OwnSize } from './own-size';
import { SameLevels } from './same-levels';
import { SmoothEdges } from './smooth-edges';
import { CanvasSize } from './canvas-size';
import type { Rig } from './rig';
import type { Settings } from './settings';
import { heldBy, moveHeld, type Held } from './held';
import { lensFor, openedFrom, put, SideView, surrounds } from './side-views';
import { LateSize } from './late-size';
import { SizeReads } from './size-reads';
import { sizesPicture } from './own-look';
import { apartBy, SeveralPlaces } from './several-places';
import { withCameraAt, type Moved } from './skipped-frame';
import { asScreen, type LensCheck } from './lens-check';
import { FlatAspect } from './flat-aspect';
import type { Seen } from './view-chain';
import type { PerspectiveCamera, Scene, WebGLRenderer, WebGLRenderTarget } from './three';

/** Before the page places its camera, it may already look for what the camera sees: a little more than the eye does. */
const MARGIN = 1.1;
/** Where the crosshair hangs, scene units: no page tells how far it is to what the player aims at. */
export const AIM_AT = 12;
/** Where the hands with a weapon are, seen from the page's camera, meters. It need not be exact: this point stays in its place when they get smaller. */
const HANDS = [0.12, -0.12, -0.45] as const;
/** How fast the sight comes before the eyes, 1/s: about as fast as games raise a weapon. */
const RAISE = 14;
/** The page has not drawn even after a change of its window: how long to leave it alone, ms. */
const TRIAL = 90; // frames until a page is known to get over its new size: many take it only once their window has come to rest
const STUCK = 5; // failed frames in a row that are more than a usual error of the page
const REST = 2000;

const WHOLE = { weaponParallax: 1, weaponSize: 1 } as const;

type Lens = Pick<PerspectiveCamera, 'fov' | 'aspect' | 'view'>;
type EyeCamera = PerspectiveCamera & { viewport?: { x: number; y: number; z: number; w: number } };

/** A projection of the headset with the page's own near and far: the page's shaders read distances from its depth. */
export function withDepthRange(projection: Matrix4, { near, far, reversedDepth }: { near: number; far: number; /** near is 1, far is 0 */ reversedDepth?: boolean }): void {
  const e = projection.elements;
  if (reversedDepth) { e[10] = near / (far - near); e[14] = (far * near) / (far - near); return; }
  e[10] = -(far + near) / (far - near);
  e[14] = (-2 * far * near) / (far - near);
}

/** The narrowest usual view (even to all sides) that holds everything this projection shows: `fov` in degrees, and `aspect`. */
export function lensOf(projection: Matrix4, zoom = 1): { fov: number; aspect: number } {
  const e = projection.elements;
  const x = (1 + Math.abs(e[8]!)) / e[0]!, y = (1 + Math.abs(e[9]!)) / e[5]!;
  return { fov: (Math.atan(y * zoom) * 360) / Math.PI, aspect: x / y };
}

/** Which part of the view of `lensOf` this projection shows, as the `view` of a camera: together they give the same projection, uneven sides included. */
export function viewOf(projection: Matrix4): NonNullable<PerspectiveCamera['view']> {
  const e = projection.elements;
  const x = 1 + Math.abs(e[8]!), y = 1 + Math.abs(e[9]!);
  return {
    enabled: true, fullWidth: (2 * x) / e[0]!, fullHeight: (2 * y) / e[5]!,
    offsetX: (e[8]! - 1 + x) / e[0]!, offsetY: (y - e[9]! - 1) / e[5]!, width: 2 / e[0]!, height: 2 / e[5]!,
  };
}

/** The even projection that holds everything `eye` shows, to whichever side its lens sees further; near and far stay. */
export function evenLens(out: Matrix4, eye: Matrix4): Matrix4 {
  out.copy(eye);
  const e = out.elements;
  e[0]! /= 1 + Math.abs(e[8]!);
  e[5]! /= 1 + Math.abs(e[9]!);
  e[8] = e[9] = 0;
  return out;
}

/** Another camera in the same place, looking the same way: the page draws with it what the player holds. */
export function standsWith(camera: PerspectiveCamera, main: PerspectiveCamera, place: Matrix4 = main.matrixWorld): boolean {
  return camera !== main && camera.isPerspectiveCamera && camera.matrixWorld.elements.every((n, i) => Math.abs(n - place.elements[i]!) < 1e-4);
}

/**
 * This camera leaves out what is on the other side of some plane that is not straight ahead: it draws what a mirror or the surface
 * of the water shows. Under the water it even stands where the player's does, but its lens has to stay as the page has made it.
 */
export function cutsAway(camera: PerspectiveCamera): boolean {
  const e = camera.projectionMatrix.elements;
  return Math.abs(e[2]!) > 1e-5 || Math.abs(e[6]!) > 1e-5;
}

/**
 * Where the eye is around a camera that stays still in a scene of its own: as it is around the page's camera in the world.
 * `parallax`: how much of the difference between the eyes to keep. With less, what this camera draws looks further away and larger,
 * but takes as much of the view as before, and the eyes need not cross to see it. 1: all of it, 0: flat.
 */
export function eyeApart(out: Matrix4, still: Matrix4, page: Matrix4, eye: Matrix4, parallax = 1): Matrix4 {
  out.copy(page).invert().multiply(eye);
  for (const i of [12, 13, 14]) out.elements[i]! *= parallax;
  return out.premultiply(still);
}

/**
 * What stands around `page` is to look `size` times as large: where the eye has to be instead. The point `at` (as `page` sees it)
 * stays where it is for both eyes, and as far away.
 */
export function smaller(eye: Matrix4, page: Matrix4, at: readonly [number, number, number], size: number): Matrix4 {
  eye.premultiply(page.clone().invert());
  for (const i of [0, 1, 2] as const) eye.elements[12 + i]! = at[i] + (eye.elements[12 + i]! - at[i]) / size;
  return eye.premultiply(page);
}

/**
 * Where the weapon has to stand for its sight to be right before the eye: moved from the page's camera to the eye (`k`: how much
 * of the way), and turned to the same point `far` ahead of the page's camera, where shots go.
 */
export function sightAt(out: Matrix4, page: Matrix4, eye: Matrix4, v: Vector3, q: Quaternion, k: number, far: number): Matrix4 {
  const from = v.clone().setFromMatrixPosition(page);
  const ahead = v.clone().set(0, 0, -1).transformDirection(page);
  const target = from.clone().addScaledVector(ahead, far);
  const to = from.lerp(v.clone().setFromMatrixPosition(eye), k);
  const turn = q.clone().setFromUnitVectors(ahead, target.sub(to).normalize());
  return out.extractRotation(page).premultiply(page.clone().makeRotationFromQuaternion(turn)).setPosition(to);
}

/** The camera and what follows it, however the page updates it: some set `matrixAutoUpdate` to false and compose the matrix themselves. */
function recompose(c: PerspectiveCamera): void { if (!c.matrixAutoUpdate) c.updateMatrix(); }

const SAME_SHAPE = 0.02;
const SETTLED = 8, LATER = 600, SEARCHES = 3; // frames until a page is searched for who asks for its size, the first time and later

/** What a page may read to learn how big its picture has to be. */
const BOX = { clientWidth: 0, offsetWidth: 0, clientHeight: 1, offsetHeight: 1 } as const;

/**
 * `run` tells the page a size that only its picture is to have. What it has put in place around the canvas for that size (a menu that
 * is scaled to fit the window) goes back: people see that on the screen in VR, which is as large as the window really is. So does a frame that
 * holds the canvas together with the menus: they would grow with it, out of the window. One around the canvas alone is left as the page made it.
 */
function keepsHtml(canvas: HTMLElement, run: () => void): void {
  const Observer = canvas.ownerDocument?.defaultView?.MutationObserver, { body } = canvas.ownerDocument ?? {};
  if (!Observer || !body) return run();
  const watch = new Observer(() => {});
  watch.observe(body, { attributes: true, attributeFilter: ['style'], attributeOldValue: true, subtree: true });
  try { run(); } finally {
    const before = new Map<Element, string | null>();
    for (const { target, oldValue } of watch.takeRecords()) if (!before.has(target as Element)) before.set(target as Element, oldValue);
    watch.disconnect();
    for (const [el, style] of before) {
      // Left at the size of an eye, the canvas no longer fills the window: its texts would pass for a menu, and a drag would end beside it.
      if (el === canvas) { sizeBack(canvas, style); continue; }
      if (el.localName === 'canvas' || (el.contains(canvas) && !holdsMenus(el))) continue;
      if (style === null) el.removeAttribute('style'); else el.setAttribute('style', style);
    }
  }
}

/** The page has given its canvas a width and a height in px: those it had before, and the rest of its style stays as it is now. */
function sizeBack(canvas: HTMLElement, before: string | null): void {
  const { style } = canvas, was = (name: string) => new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;!]+?)\\s*(!\\s*important)?\\s*(?:;|$)`, 'i').exec(before ?? '');
  for (const name of ['width', 'height']) {
    if (!/px$/.test(style?.getPropertyValue(name) ?? '')) continue;
    const [, size = '', strong] = was(name) ?? [];
    if (style.getPropertyValue(name) !== size) style.setProperty(name, size, strong ? 'important' : '');
  }
}

/** Words or buttons of the page are in it, not only a canvas. */
function holdsMenus(el: Element): boolean {
  if (el.querySelector('button,a,input,select')) return true;
  const texts = el.ownerDocument.createTreeWalker(el, 4 /* text */);
  while (texts.nextNode()) if (texts.currentNode.nodeValue!.trim() && !texts.currentNode.parentElement!.closest('script,style,noscript,template,canvas')) return true;
  return false;
}

/** With what the canvas is in by now, if it has been moved since `known`: a page may ask that for its size. */
export function boxesOf({ parentElement: now }: HTMLElement, known: HTMLElement[]): HTMLElement[] { return !now || known.includes(now) ? known : [...known, now]; }

/** While `run` runs, these elements say that they are `width` x `height`. Nothing moves on the page. */
export function withBox(elements: readonly HTMLElement[], width: number, height: number, run: () => void): void {
  const undo: Array<() => void> = [];
  const fake = (el: HTMLElement, k: string, d: PropertyDescriptor) => {
    const own = Object.getOwnPropertyDescriptor(el, k);
    Object.defineProperty(el, k, { ...d, configurable: true });
    undo.push(() => { if (own) Object.defineProperty(el, k, own); else delete (el as unknown as Record<string, unknown>)[k]; });
  };
  try {
    for (const el of elements) {
      for (const [k, i] of Object.entries(BOX)) fake(el, k, { get: () => (i ? height : width) });
      const { x, y } = el.getBoundingClientRect();
      const rect = { x, y, left: x, top: y, width, height, right: x + width, bottom: y + height };
      fake(el, 'getBoundingClientRect', { value: () => ({ ...rect, toJSON: () => rect }), writable: true });
    }
    keepsHtml(elements[0]!, run);
  } finally { for (const back of undo.reverse()) back(); }
}

/** `run` sees a window of this size, with this many pixels to a px. Some pages ask for the part of it that is not zoomed or under a keyboard. */
export function withWindow(win: Window, width: number, height: number, ratio: number, run: () => void): void {
  const undo: Array<() => void> = [];
  const fake = (o: object, values: Record<string, number>) => {
    for (const [k, value] of Object.entries(values)) {
      const own = Object.getOwnPropertyDescriptor(o, k);
      if (own && !own.configurable) continue;
      Object.defineProperty(o, k, { value, configurable: true, writable: true });
      undo.push(() => { if (own) Object.defineProperty(o, k, own); else delete (o as Record<string, unknown>)[k]; });
    }
  };
  try {
    // The screen grows with it: a page that takes a window as large as the screen for full screen, and stops the game when that ends, sees no change.
    const { screen } = win;
    if (screen) fake(screen, { width: screen.width + width - win.innerWidth, height: screen.height + height - win.innerHeight });
    fake(win, { innerWidth: width, innerHeight: height, devicePixelRatio: ratio });
    if (win.visualViewport) fake(win.visualViewport, { width, height, scale: 1, offsetLeft: 0, offsetTop: 0 });
    run();
  } finally { for (const back of undo.reverse()) back(); }
}

/** A lens that sees what each of these sees. Pages leave out what is not in view, and that picture is drawn for the other eye too. */
export function aroundBoth(lenses: readonly Matrix4[]): Matrix4 {
  const all = lenses[0]!.clone(), e = all.elements;
  for (const [size, middle] of [[0, 8], [5, 9]] as const) {
    const from = Math.min(...lenses.map(({ elements: l }) => (l[middle]! - 1) / l[size]!)), to = Math.max(...lenses.map(({ elements: l }) => (l[middle]! + 1) / l[size]!));
    e[size] = 2 / (to - from);
    e[middle] = (to + from) / (to - from);
  }
  return all;
}

/** A lens that looks as far to every side, `k` times as strong, and where its picture is for the eye's part of it to be where it was. */
export function roundEye(eye: EyeCamera, k: number): EyeCamera {
  const { x, y, z, w } = eye.viewport!, e = eye.projectionMatrix.elements, [mx, my] = [e[8]!, e[9]!];
  const projectionMatrix = evenLens(eye.projectionMatrix.clone(), eye.projectionMatrix);
  projectionMatrix.elements[0]! *= k;
  projectionMatrix.elements[5]! *= k;
  const [width, height] = [Math.round(z * (1 + Math.abs(mx))), Math.round(w * (1 + Math.abs(my)))];
  return { matrixWorld: eye.matrixWorld, projectionMatrix, viewport: { x: Math.round(x - Math.max(0, mx) * z), y: Math.round(y - Math.max(0, my) * w), z: width, w: height } } as EyeCamera;
}

const FEW_SHEETS = 4;
type Uniforms = { uniforms?: Record<string, { value: unknown }> };
type Sheet = Object3D & { material?: Uniforms | Uniforms[] };

/** 1: there, -1: at the other place, 0: right between them. */
export const closer = (there: number, other: number): number => (there + other ? (other - there) / (other + there) : 0);

/** Where the page draws what it sees through a glass. `eye`: a camera of our own, which is put where the page's stands. */
export interface Glass { eye: EyeCamera; target: WebGLRenderTarget }
/** Half of the height that a camera of the page sees, at a distance of 1. */
export const halfOf = ({ fov, zoom }: PerspectiveCamera): number => Math.tan((fov * Math.PI) / 360) / (zoom || 1);

export class EyeFrames {
  /** Size of one eye's picture that the page works with, pixels. */
  width = 0;
  height = 0;
  /** The page's picture goes here instead of its canvas. */
  target: WebGLRenderTarget | null = null;
  /** The page draws its world straight to the screen, and copies it from there: it must know the true size of the eye. */
  whole = false;
  /** That, while it is the headset's and not one of ours. */
  private screen: WebGLRenderTarget | null = null;
  /** The page has drawn its picture for this eye. */
  drawn = false;
  /** The page has left out this frame of the headset: `last` is drawn for both eyes. */
  leftOut = false;
  /** In this frame the page has drawn a picture of its own, and not `last` for it. */
  fresh = false;
  /** Show where the page's camera aims, when the head looks elsewhere, or the middle of what the head sees. */
  aiming: 'page' | 'head' | null = null;
  /**
   * The player looks through the sight of the weapon. It is close by, and each eye would see it before another place, none of them
   * where shots go. So each eye gets the weapon right before itself: the sight is on the same far point for both.
   */
  sighting = false;
  /** How far along the page's line of fire the crosshair is, scene units. */
  aimAt = AIM_AT;
  sight: { world: Matrix4; lens: Matrix4 } | null = null;
  /** What the page has drawn last, for the frames that it skips. */
  last: LastPicture | null = null;
  /**
   * all: the page finds its camera at the head already before it places it, and from its first update on. That suits pages that are known.
   * matrices: only what it looks for things with. The camera itself stays where the page has put it until it draws: pages place it late, or
   * add steps to it. none: not even that, for the page may shoot with them, and the hand aims.
   */
  poses: 'all' | 'matrices' | 'none' = 'all';
  /** The page draws only for the first eye, and `last` for the other one. */
  once = false;
  /** What the page does with the colours on another canvas. */
  finish: FinishPass | null = null;
  /**
   * How the page has made what it hands to its shaders. It may do that before it is told where the eye is, and it compares its view with the
   * one of its last frame, which was the view of the first eye: for the other one everything would be smeared as soon as the head turns.
   */
  numbers: EyeNumbers | null = null;
  /** The page's last step bends the picture like a lens. It does so around the middle, and for the uneven lenses of a headset that is another direction for each eye. */
  bend: LensCheck | null = null;
  /** How sharp the page draws. Null: as it does by itself at the size of the eye. */
  detail: Detail | null = null;
  readonly edges: SmoothEdges;
  /** Both eyes see a thing with the same triangles. */
  readonly levels: SameLevels;
  /** The page's last step gets a canvas as large as the page believes. For pages without a profile. */
  private ownSize: { canvas: OwnSize; asked: AskedSize } | null = null;
  /** pixels of the largest picture of the world in this frame */
  private world: readonly [number, number] = [0, 0];
  private sides: SideView[] = [];
  /** Where the page's camera was when the eyes were placed around it. */
  private readonly at: Matrix4;
  /** The lens of the first eye: the page has calculated with it. */
  private firstLens: Matrix4 | null = null;
  /** How large the eye sees a thing, as a part of how large the page's own lens has it. */
  private opened = 1;
  /** What both eyes see together, if the page is asked only once for the two of them. */
  private wideLens: Matrix4 | null = null;
  /** What the page has put off when it was told its new size: it looks at its window only then. */
  private later: Array<() => void> = [];
  /** which eye is drawn, and whether the world was drawn for the first one */
  private index = 0;
  private eyes: readonly EyeCamera[] = [];
  /** Which of the two the page is drawing for: 0 or 1. */
  get eyeNow(): number { return this.index; }
  private saw = false;
  /** 0: the weapon is where the page holds it, 1: before the eyes. */
  private raised = 0;
  private raisedAt = 0;
  private eye: EyeCamera | null = null;
  private applied = false;
  private placed = false;
  /** The page has been told the size of an eye. */
  private sized = false;
  private readonly sizes = new EyeSize();
  /** see `withoutLimits` */
  private readonly shares = new Map<number, number>();
  private readonly limits = new Left();
  /** What the page was told before, until it has drawn for a while at its new size. */
  private trial: { before: Told; frames: number; fails: number; running: number; back: boolean; /** what its canvas says is new, too */ canvas?: boolean } | null = null;
  private heard: Told | null = null;
  private resizing = false;
  private rest = -Infinity;
  private readonly update: PerspectiveCamera['updateMatrixWorld'];
  private readonly project: PerspectiveCamera['updateProjectionMatrix'];
  private readonly own: Array<[string, PropertyDescriptor | undefined]>;
  private readonly pos: Vector3;
  private readonly quat: Quaternion;
  /** What the page's camera had before the page placed it in this run. */
  private readonly early: { pos: Vector3; quat: Quaternion };
  /** What it has had since the page placed it. */
  private readonly given: { pos: Vector3; quat: Quaternion };
  private posed = false;
  private seen = false;
  private readonly aspect: FlatAspect;
  /** The page's own matrix while it sees the eye's. */
  private readonly kept: Matrix4;
  /** `matrixWorldAutoUpdate` of the camera is on only while an eye is drawn. */
  private unasked = false;
  private followed = false;
  /** With `lens`: the page's own `fov`, `aspect` and `view`, and those of the eye. */
  private lenses: { own: Lens; eye: Lens } | null = null;
  /** Cameras of the page that draw what a mirror shows, with a copy of the eye's projection. */
  private readonly mirrors = new Set<PerspectiveCamera>();
  private unturn: (() => void) | null = null;
  private readonly scl: Vector3;
  private readonly mat: Matrix4;
  private readonly outOf: Matrix4;
  /** Where the page itself has put its camera in this run, world. */
  private readonly pageWorld: Matrix4;
  /** The canvas and what holds it: pages take the size of their picture from either, or from the window. */
  private readonly before: HTMLElement[];
  private get boxes(): HTMLElement[] { return boxesOf(this.renderer.domElement, this.before); }
  private readonly onResize = () => { if (!this.resizing) this.sized = false; };

  constructor(
    private readonly win: Window & typeof globalThis, private readonly renderer: WebGLRenderer, readonly camera: PerspectiveCamera,
    private readonly rig: Rig, private readonly settings: Settings, private readonly marks: readonly Mark[],
    private readonly tries = 1, private readonly redraws = false, private readonly lens: boolean | 'exact' = false,
    turns = false,
    private readonly profileDensity = 1,
    before?: EyeFrames | null,
  ) {
    this.upright = before?.upright ?? new Upright(camera.fov);
    this.ratio = before?.ratio ?? new PageRatio(win, renderer.domElement);
    const canvas = renderer.domElement; // before the session: an emulator takes the canvas away from its place
    this.before = canvas.parentElement ? [canvas, canvas.parentElement] : [canvas];
    this.pos = camera.position.clone();
    this.quat = camera.quaternion.clone();
    this.scl = camera.scale.clone();
    this.early = { pos: this.pos.clone(), quat: this.quat.clone() };
    this.given = { pos: this.pos.clone(), quat: this.quat.clone() };
    this.mat = camera.matrixWorld.clone();
    this.outOf = camera.matrixWorld.clone();
    this.kept = camera.matrixWorld.clone();
    this.pageWorld = camera.matrixWorld.clone();
    this.at = camera.matrixWorld.clone();
    this.own = ['updateMatrixWorld', 'updateWorldMatrix', 'updateProjectionMatrix'].map((k) => [k, Object.getOwnPropertyDescriptor(camera, k)]);
    this.update = camera.updateMatrixWorld;
    this.project = camera.updateProjectionMatrix;
    this.aspect = new FlatAspect(camera, win, () => this.told[0] / this.told[1], () => (this.upright.on ? this.width / this.height : NaN));
    const self = this;
    // The page has just placed its camera: from here to the end of the frame it is the eye.
    camera.updateMatrixWorld = function (this: PerspectiveCamera, force?: boolean) {
      if (self.eye && !self.applied && self.poses === 'all') self.apply();
      if (self.applied) self.updateEye(!!force); else self.update.call(this, force);
      if (self.eye && !self.applied && self.poses === 'matrices') {
        if (!self.placed) self.follow();
        self.see(1);
        self.stands = true;
      }
    };
    // Where does it look? three.js answers from the camera's own turn, and writes that into the matrices. Before the page has placed its
    // camera that is the right answer: it may be about to turn its player that way, and would turn him by his own head.
    const { updateWorldMatrix } = camera;
    camera.updateWorldMatrix = function (this: PerspectiveCamera, ...args: Parameters<PerspectiveCamera['updateWorldMatrix']>) {
      updateWorldMatrix.apply(this, args);
      if (self.mirrored && self.stands && self.seen && self.eye && !self.applied && self.poses === 'matrices') self.see(1);
    };
    camera.updateProjectionMatrix = function (this: PerspectiveCamera) {
      if (self.eye) self.setProjection();
      else self.aspect.whole(() => { self.project.call(this); });
    };
    if (turns) this.turnToEye();
    this.levels = new SameLevels(camera, () => (this.eye && this.applied ? this.index : null));
    this.edges = new SmoothEdges(win.navigator?.userAgent);
    this.edges.watch(renderer);
    win.addEventListener('resize', this.onResize);
  }

  /**
   * The page keeps how its camera is turned and works out directions from that (which grass is in view, which side of
   * the smoke faces the player). Once it has placed the camera, those are the eye's. What it calculates earlier in its
   * frame (where shots go) and the turn itself (how the weapon is held) stay the page's.
   */
  private turnToEye(): void {
    const self = this, vector = Object.getPrototypeOf(this.pos) as Vector3, { applyQuaternion } = vector;
    vector.applyQuaternion = function (this: Vector3, q) {
      const pages = self.applied && q !== self.quat && q.x === self.quat.x && q.y === self.quat.y && q.z === self.quat.z && q.w === self.quat.w;
      return applyQuaternion.call(this, pages ? self.camera.quaternion : q) as Vector3;
    };
    this.unturn = () => { vector.applyQuaternion = applyQuaternion; };
  }

  /** `page` runs the page's frame, for the n-th time in this frame of the headset. Returns what its first run returned. */
  run(target: WebGLRenderTarget, page: (n: number) => number): number {
    const { glass } = this, real = glass ? [glass.eye] : this.renderer.xr.getCamera().cameras as EyeCamera[];
    if (!real.length || !real[0]!.viewport) return page(0);
    if (glass) target = glass.target;
    if (!!glass !== this.through) { // its picture has the shape of the page's window
      this.through = !!glass;
      this.sized = false;
      this.detail?.begin();
    }
    const { strength = 0 } = (glass ? null : this.bend) ?? {}, eyes = strength ? real.map((e) => roundEye(e, strength)) : real;
    const { viewport, scissor, scissorTest } = target;
    const full = viewport.clone(), cut = scissor.clone();
    const { shadowMap, xr } = this.renderer;
    const { enabled } = xr, { autoUpdate } = shadowMap;
    const [headset, lens] = [real, eyes].map(([e]) => [e!.viewport!.z, e!.viewport!.w] as const) as [Size, Size];
    if (!glass && this.sizes.take(headset, lens)) {
      this.sized = false;
      this.detail?.begin(); // what the page draws until it has made its buffers anew is not its answer
    }
    [this.width, this.height] = glass ? headset : this.sizes.size;
    this.firstLens = eyes[0]!.projectionMatrix;
    this.wideLens = this.once || this.last?.ready ? aroundBoth(eyes.map((e) => e.projectionMatrix)) : null;
    this.world = [0, 0];
    this.fresh = this.leftOut = false;
    this.levels.begin();
    this.edges.turn(!!this.detail?.smooth);
    this.target = this.screen = target;
    this.placed = false;
    this.held = new Map();
    this.raise();
    this.numbers?.watch(this.saw);
    this.saw = false;
    if (this.followed) xr.updateCamera(this.rig.eye);
    xr.enabled = false; // for the page these are usual flat pictures
    let ran = 0;
    try {
      withSize(this.renderer as never, ...this.told, () => {
        if (!this.sized || this.lateSize?.astray) this.resize();
        if (this.later.length) this.sayLater();
        let runs = 0, skipped = false;
        eyes.forEach((eye, i) => {
          if (i && this.once && this.last?.ready) skipped = true;
          const { x, y, z, w } = eye.viewport!, cut = real[i]!.viewport!;
          viewport.set(x, y, z, w);
          scissor.set(cut.x, cut.y, cut.z, cut.w);
          target.scissorTest = true;
          this.eye = eye;
          this.index = i;
          this.eyes = eyes;
          if (i) shadowMap.autoUpdate = false; // shadows don't depend on the eye
          this.stands = this.aspect.drawing = false;
          if (this.followed && this.poses === 'all') this.pose();
          else if (this.followed && this.poses === 'matrices') this.see(MARGIN);
          try {
            this.drawn = false;
            const tries = this.redraws && this.win.performance.now() < this.rest ? 1 : this.tries;
            // Once the page has skipped the first eye, it must not get further for the second one.
            for (let k = 0; k < tries && !this.drawn && !skipped; k++) {
              if (k && this.redraws) this.resize();
              this.last?.begin(this.win.performance.now(), this.once);
              for (const s of this.sides) s.see((v) => (this.followed ? { place: this.besideEye(v), projection: this.eye!.projectionMatrix } : null));
              let n: number;
              try { if (this.canvasSize?.on) { n = 0; this.canvasSize.during(this.told, () => { n = page(runs); }); } else n = page(runs); } finally { for (const s of this.sides) s.rest(); }
              if (!i && this.applied) this.look(this.camera);
              if (!i) { this.comeHome(); this.places.end(this.rig.meter); }
              if (!runs++) ran = n;
              this.last?.end(this.drawn, this.applied && !i ? eye.matrixWorld : null);
              if (this.drawn) this.fresh = true;
              if (!i && this.drawn) this.edges.endEye();
            }
            if (!this.drawn && tries > 1) this.rest = this.win.performance.now() + REST;
            if (!this.drawn) this.last?.missed(this.win.performance.now());
            if (!this.drawn && this.last?.ready) {
              if (!skipped) this.numbers?.skipped();
              if (!i && !this.applied) { this.leftOut = true; this.placed = false; } // the rig follows the camera to where that would be by now
              skipped = true;
              this.drawAgain(this.last);
            }
            if (this.drawn || skipped) this.finish?.draw(target, real[i]!.viewport!, this.pageShare());
            if (!glass && i === eyes.length - 1 && this.last?.ready && this.applied) this.bend?.poll(this.last, target, (to, draw) => {
              const { target: own } = this;
              asScreen(to, target);
              this.target = to;
              try { draw(); } finally { this.target = own; }
            });
            if (this.applied) drawMarks(this.win.document, this.renderer, target, real[i]!.viewport!, real[i]!.projectionMatrix, this.marks);
            if (!glass && this.applied && this.aiming) drawAim(this.renderer, target, real[i]!.viewport!, real[i]!.projectionMatrix, this.aiming === 'head' ? this.gaze(eyes) : this.aim(eye));
          } finally {
            this.drawBegins();
            this.restore();
            this.aspect.drawing = false;
            shadowMap.autoUpdate = autoUpdate;
          }
        });
      });
    } finally {
      this.numbers?.pause();
      viewport.copy(full);
      scissor.copy(cut);
      target.scissorTest = scissorTest;
      xr.enabled = enabled;
      this.target = this.screen = null;
      this.settle();
    }
    return ran;
  }

  /** What the page has just seen its world through, and has put its marks over it by. */
  private look({ matrixWorld, projectionMatrix }: PerspectiveCamera): void {
    this.sight ??= { world: matrixWorld.clone(), lens: projectionMatrix.clone() };
    this.sight.world.copy(matrixWorld);
    this.sight.lens.copy(projectionMatrix);
  }

  /** The camera that `last` draws with, and where the page has left it: what the player holds has been put around that place. */
  private left: { camera: PerspectiveCamera; world: Matrix4 } | null = null;
  /** All the eyes, while the page draws with its camera for the first one. */
  firstOf(camera: PerspectiveCamera): readonly EyeCamera[] | null { return this.eye && this.applied && !this.index && camera === this.camera ? this.eyes : null; }
  /** The page draws for the first eye. */
  get isFirst(): boolean { return !!this.eye && !this.index; }
  /** The page draws once, and the second eye gets the same picture from its own place. */
  get repeats(): boolean { return this.once && !!this.last?.ready; }
  /** The same as `firstOf`, also when the camera is only put to the eye as three.js updates it, which is about to happen. */
  firstSoon(camera: PerspectiveCamera): readonly EyeCamera[] | null {
    const soon = this.poses === 'all' && !camera.parent && camera.matrixWorldAutoUpdate !== false;
    return this.eye && (this.applied || soon) && !this.index && camera === this.camera ? this.eyes : null;
  }
  /** The shadows are those of the first eye: not the page's wish. */
  get isSecond(): boolean { return !!this.eye && this.index > 0; }

  private drawAgain(last: LastPicture): void {
    const { camera: c, renderer: { shadowMap } } = this;
    this.draws(c);
    if (!this.applied) c.updateMatrixWorld();
    this.updateEye(); // and what hangs on it: the rest of the world stays where it was
    shadowMap.autoUpdate = false;
    this.withNumbers(null, () => { last.steps = (scene, camera, target, draw) => { this.fromMiddle(scene, camera, target, draw); }; try { last.play((camera, draw, away) => {
      const world = camera.matrixWorld.clone(), place = c.matrixWorld.clone();
      this.from(camera, world, away ? place.premultiply(away) : place, () => { this.left = { camera, world }; try { draw(); } finally { this.left = null; } });
    }, this.index, this.once && this.index > 0); } finally { last.steps = null; } });
  }

  /** A step over the whole picture counts from where this eye looks straight ahead. */
  fromMiddle(scene: Object3D, camera: FlatCamera, target: WebGLRenderTarget | null, draw: () => void): void {
    if (!this.eye || !this.applied) return draw();
    aheadOf(this.renderer.getContext(), this.eye.projectionMatrix, this.told, { scene, camera, target, toScreen: !target || target === this.target || target === this.screen }, draw);
  }

  /** While `draw` runs, everything the page has made of its camera's matrices is about this eye. `scene`: where its objects are. */
  withNumbers(scene: Scene | null, draw: () => void, camera?: PerspectiveCamera, step?: Object3D): void {
    const { numbers, index, eye } = this;
    if (!numbers || !eye || !this.applied) return draw();
    if (!index) this.saw = true;
    // A step over the whole picture is one sheet, alone in its scene; a screen with hundreds of things in it is something else.
    const sheets = step && !camera?.isPerspectiveCamera && step.children.length <= FEW_SHEETS ? [step, ...step.children].flatMap((o) => (o as Sheet).material ?? []) : [];
    for (const m of sheets) if (m.uniforms) numbers.given(m.uniforms, (m as { fragmentShader?: string }).fragmentShader);
    const sides = this.sides.map((s) => ({ world: this.besideEye(s), projection: eye.projectionMatrix }));
    numbers.body = this.rig.world;
    numbers.look(index, eye.matrixWorld, eye.projectionMatrix, sides);
    const blurs = numbers.blurs = !!step && !camera!.isPerspectiveCamera && !!this.last?.isBlur(step);
    const back = numbers.toEye(index, scene);
    numbers.blurs = false;
    // Steps of the picture may be handed the place of a camera itself.
    const moved = sides.length && !camera?.isPerspectiveCamera ? this.sides.filter((s) => !s.camera.parent).map((s) => ({ c: s.camera, own: s.camera.position.clone(), to: sides[this.sides.indexOf(s)]!.world })) : [];
    for (const { c, to } of moved) c.position.setFromMatrixPosition(to);
    const wide = narrowSpots(sheets, this.opened);
    try { if (blurs && !this.last!.isPlaying) this.last!.steadily(step!, index, draw); else draw(); } finally { wide(); for (const { c, own } of moved) c.position.copy(own); back(); }
  }

  /** The page is about to draw with its camera. If it writes the camera's place in the world itself, it has never asked it to update. */
  draws(camera: PerspectiveCamera): void {
    if (this.once && camera === this.camera && this.applied && this.eye && this.drawing) this.placeAgain();
    if (camera !== this.camera || !this.eye || this.applied) return;
    this.unsee();
    if (camera.matrixWorldAutoUpdate !== false) {
      if (this.poses === 'all') return; // three.js is about to update it
      camera.parent?.updateWorldMatrix(true, false);
      this.apply();
      return this.updateEye();
    }
    camera.matrixWorldAutoUpdate = this.unasked = true;
    if (camera.parent) this.mat.copy(camera.parent.matrixWorld).invert().multiply(camera.matrixWorld); else this.mat.copy(camera.matrixWorld);
    this.mat.decompose(camera.position, camera.quaternion, this.scl);
    if (this.poses !== 'all') this.apply();
    camera.updateMatrixWorld(true);
  }

  /** The page updated its camera once before it placed it for this frame: that was where the camera stood in the frame before. */
  private placeAgain(): void {
    const { camera: c, given, early, lenses } = this;
    // Closer to where the eye is than to where the page had its camera: the page only shakes it. A step of a walk may end anywhere
    // near the eye, and then the turn tells; with the head straight it is the place that does.
    const moved = c.position.equals(given.pos) ? 0 : closer(c.position.distanceTo(this.pos), c.position.distanceTo(given.pos));
    const turned = c.quaternion.equals(given.quat) ? 0 : closer(c.quaternion.angleTo(this.quat), c.quaternion.angleTo(given.quat));
    if (moved + turned <= 0 && !this.elsewhere()) return;
    early.pos.copy(given.pos);
    early.quat.copy(given.quat);
    this.posed = true;
    this.placed = false;
    this.apply();
    if (lenses && this.lenses) this.lenses.own = lenses.own;
    this.updateEye();
  }

  /** The worlds that the page puts its one camera into, one after another. */
  private readonly places = new SeveralPlaces();
  /** From the world that the player is in to the one that is drawn now, while that is another one. */
  private way: Matrix4 | null = null;
  private homeAt: Matrix4 | null = null;
  /** The lens that the page gave its camera, and the one of the eye that the camera has had from here since. */
  private shape = '';
  private lent = '';
  private lensNow(): string { const { fov, aspect, zoom } = this.camera; return [fov, aspect, zoom].map((n) => +n.toFixed(3)).join(); }

  /** The page has put its camera somewhere else altogether, to draw another world for the same picture. A map or a screen in its world has another shape. */
  private elsewhere(): boolean {
    const { camera: c, renderer } = this, to = renderer.getRenderTarget(), meter = this.rig.meter;
    if (cutsAway(c) || (this.lensNow() !== this.shape && this.lensNow() !== this.lent)) return false;
    // A page that has not heard of the size of an eye still has its buffers in the shape of its window.
    const { innerWidth, innerHeight } = this.win, like = (w: number, h: number) => Math.abs((to!.width * h) / (to!.height * w) - 1) < SAME_SHAPE;
    if (to && to !== this.target && to !== this.screen && (to.width * 4 < this.told[0] || !(like(...this.told) || like(innerWidth, innerHeight)))) return false;
    this.mat.compose(c.position, c.quaternion, c.scale);
    if (c.parent) this.mat.premultiply(c.parent.matrixWorld);
    // Near the eye it is only shaken, unless there was a world in the last frame: on the way over into that one the eye comes past there.
    return apartBy(this.mat, this.pageWorld, meter) >= 1 && (this.places.expects(this.mat, meter) || apartBy(this.mat, this.eye!.matrixWorld, meter) >= 1);
  }

  /** The eyes stand in the player's own world again. */
  private comeHome(): void {
    if (!this.way) return;
    this.moveEyes(this.way.invert());
    put(this.at, this.homeAt!);
    this.way = null;
  }
  /** What the page has drawn in another world, once more: this eye stands there now, and so do the camera and all that is counted from it. */
  readonly worlds = {
    now: (): Matrix4 | null => this.way?.clone() ?? null,
    during: (way: Matrix4, draw: () => void): void => {
      if (!this.eye || !this.applied) return draw();
      const all = [this.eye.matrixWorld, this.at, this.pageWorld], own = all.map((m) => m.clone()), go = () => { this.toEye(1); this.updateEye(); };
      for (const m of all) m.premultiply(way);
      go();
      try { draw(); } finally { all.forEach((m, i) => { put(m, own[i]!); }); go(); }
    },
  };
  private moveEyes(way: Matrix4): void { for (const m of new Set(this.eyes.map((e) => e.matrixWorld))) m.premultiply(way); }

  /** Is this the page's second camera, for what the player holds? It stands with the eye, or where the page has put the first one. */
  holds(camera: PerspectiveCamera): boolean {
    return !!this.eye && this.applied && !cutsAway(camera) && (standsWith(camera, this.camera) || standsWith(camera, this.camera, this.pageWorld));
  }

  /** Where the middle of this eye's lens is. */
  get middle(): readonly [number, number] | null { const e = this.eye?.projectionMatrix.elements; return e && this.applied ? [e[8]!, e[9]!] : null; }

  /** The other worlds that the page's picture is made of. */
  setSides(seen: readonly Seen[], world: Seen | null): void {
    const wanted = new Map<PerspectiveCamera, { scenes: Scene[]; triangles: number }>(); // whatever it draws, a camera stands in one place
    for (const { scene, camera, triangles } of seen) if (camera !== this.camera && scene !== world?.scene) {
      const known = wanted.get(camera);
      if (known) { known.scenes.push(scene); known.triangles = Math.max(known.triangles, triangles); } else wanted.set(camera, { scenes: [scene], triangles });
    }
    const light = (triangles: number) => triangles < (world?.triangles ?? 0) * 0.1;
    for (const v of this.sides) { const w = wanted.get(v.camera); if (w) v.show(w.scenes, light(w.triangles)); }
    if (wanted.size === this.sides.length && this.sides.every((v) => wanted.has(v.camera))) return;
    for (const v of this.sides) if (!wanted.has(v.camera)) v.dispose();
    this.sides = [...this.sides.filter((v) => wanted.has(v.camera)), ...[...wanted].filter(([c]) => !this.isSide(c)).map(([c, w]) => new SideView(w.scenes, c, light(w.triangles)))];
    if (this.numbers) this.numbers.sides = this.sides.map((s) => s.camera);
  }

  /** What the page takes its picture for, px: as large as it has been told, which changes with the sharpness. */
  get pictureSize(): { w: number; h: number } { const [w, h] = this.told; return { w: w / this.density, h: h / this.density }; }

  /** The shapes that a camera of the page may have now: of an eye's picture, and of its lens. */
  get shapes(): number[] { return [this.width / this.height, ...(this.upright.on ? [1] : []), ...(this.eye ? [lensOf(this.eye.projectionMatrix, 1).aspect] : [])]; }

  isSide(camera: PerspectiveCamera): boolean { return this.sides.some((s) => s.camera === camera); }

  /** Where the eye stands around another camera of the page, if the page has put that one where `v.page` is. */
  private besideEye(v: SideView, sky = false): Matrix4 {
    const { at } = this, eye = this.eye!.matrixWorld, { weaponParallax, weaponSize } = this.settings, raised = v.around || v.small < 1 ? 0 : this.raised;
    const from = raised ? sightAt(at.clone(), at, eye, this.pos, this.quat, raised, AIM_AT) : at;
    const place = eyeApart(at.clone(), v.page, this.unbobbed(from, raised), eye, sky ? 0 : v.around ? 1 : weaponParallax * v.small), size = weaponSize + (1 - weaponSize) * raised;
    return v.around || sky || v.small < 1 || size === 1 ? place : smaller(place, v.page, HANDS, size);
  }

  /** The view does not bob, and so what the player holds does not either. A sight before the eye is in line with the shots as it is. */
  private unbobbed(page: Matrix4, raised: number): Matrix4 {
    const down = this.rig.high * (1 - raised);
    if (!down) return page;
    const to = page.clone();
    this.rig.down.forEach((v, i) => { to.elements[12 + i]! += v * down; });
    return to;
  }

  private drawSide(v: SideView, draw: () => void): void {
    const { camera: c } = v, before = !this.applied;
    if (before) this.draws(this.camera);
    if (!this.applied) return draw();
    if (this.drawing) v.settle();
    v.look(this.win.performance.now(), this.rig.meter);
    v.around ||= this.sides.some((o) => o.around && o.standsWith(v)); // a part of the same cockpit, like the hood of the car
    const own = c.projectionMatrix.clone(), base = v.found.clone(), opened = this.seesMore(own);
    // What is drawn before the world and has little in it is a sky: no head gets any nearer to it.
    v.quiet(() => this.from(c, v.page, opened ? this.eyeAt(v.page) : this.besideEye(v, before && v.light), () => {
      if (opened) return this.straight(c, draw);
      lensFor(c.projectionMatrix, own, [this.firstLens!, this.eye!.projectionMatrix, v.lens], this.eye!.projectionMatrix, base);
      c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      draw();
    }));
  }

  /** Draws for the first eye, into buffers of the page. */
  noteDraw(target: WebGLRenderTarget, world: boolean): void { if (!this.index && this.drawing) this.edges.note(target, world); }

  /** The page itself is drawing, not `last`. */
  private get drawing(): boolean { return !this.last?.isPlaying; }

  /** That second camera sees from the eye and as wide as the eye does. `apart`: it stays still in a scene of its own. */
  asEye(camera: PerspectiveCamera, draw: () => void, apart = false, scene: Scene | null = null): void {
    const side = this.eye && this.sides.find((s) => s.camera === camera);
    if (side) return this.drawSide(side, draw);
    // Before the page draws its first world, its camera already tells where the eye is: a copy of it stands there.
    if (!apart && this.eye && this.seen && standsWith(camera, this.camera) && this.seesMore(camera.projectionMatrix)) return this.straight(camera, draw);
    if (apart ? !this.eye || !this.applied : !this.holds(camera)) return draw();
    const { pageWorld } = this, still = !apart ? pageWorld : this.left?.camera === camera ? this.left.world : camera.matrixWorld;
    if (!apart && this.seesMore(camera.projectionMatrix)) {
      const ahead = () => this.straight(camera, draw);
      return standsWith(camera, this.camera) ? ahead() : this.from(camera, still, this.eyeAt(still), ahead);
    }
    const place = this.byHand(still, !!scene && this.inside(scene, camera));
    if (apart || place) return this.from(camera, still, place ?? this.eyeAt(still), () => this.widen(camera, draw));
    if (!standsWith(camera, this.camera)) return this.from(camera, still, this.mat.copy(this.eye!.matrixWorld), () => this.widen(camera, draw));
    this.widen(camera, draw);
  }

  /** Where the eye has to be around what is held, which the page has put around `still`. Null: right where the eye is, around the page's camera. */
  private byHand(still: Matrix4, inside: boolean): Matrix4 | null {
    const { pageWorld } = this, eye = this.eye!.matrixWorld, { weaponParallax, weaponSize } = inside ? WHOLE : this.settings, raised = inside ? 0 : this.raised;
    if (!raised && !this.rig.high && weaponParallax === 1 && weaponSize === 1) return null;
    const weapon = raised ? sightAt(pageWorld.clone(), pageWorld, eye, this.pos, this.quat, raised, AIM_AT) : pageWorld;
    const place = eyeApart(this.mat, still, this.unbobbed(weapon, raised), eye, weaponParallax);
    // A sight before the eye is as large as in the game: it is there to be looked through, and shots go where it shows.
    const size = weaponSize + (1 - weaponSize) * raised;
    return size === 1 ? place : smaller(place, still, HANDS, size);
  }

  private eyeAt(still: Matrix4): Matrix4 { return eyeApart(this.mat, still, this.pageWorld, this.eye!.matrixWorld); }

  /** The camera is the eye, and so is what hangs on it. What the player holds belongs where the page has it: around its own camera. */
  private updateEye(force = true): void {
    const { camera: c } = this;
    this.update.call(c, force);
    if (!this.holding || !this.eye || !c.children.length) return;
    const held = this.held.get(c) ?? heldBy(c, this.lenses?.own.fov ?? c.fov, this.lenses?.own.aspect ?? c.aspect, this.rig.meter);
    this.held.set(c, held);
    for (const h of held) {
      const place = this.byHand(this.pageWorld, h.around) ?? this.mat.copy(this.eye.matrixWorld);
      moveHeld(h, place.clone().invert().premultiply(this.eye.matrixWorld).multiply(this.pageWorld).multiply(this.outOf.copy(c.matrixWorld).invert()));
    }
  }

  /** What the player holds may hang on the page's camera itself. */
  holding = false;
  /** What does, in this frame, and what hangs on the other cameras of the page. */
  private held = new Map<PerspectiveCamera, readonly Held[]>();

  /**
   * The page turns a camera of its own to what the water shows to its player, and asks its camera where that one looks. The player looks
   * somewhere else in VR: the water would look for him outside of that picture, and find only its edge. The lens too: that of an eye sees
   * further down than up, and right before his feet the water shows what is high above him.
   */
  private mirrored = false;
  /** The page has placed its camera in this frame. */
  private stands = false;
  /** Where the page has its camera, while that one tells where the eye is. */
  get pagePlace(): Matrix4 | null { return this.seen ? this.kept : this.applied ? this.pageWorld : null; }
  noteReflection(camera: PerspectiveCamera): void {
    if (!camera.isPerspectiveCamera || camera === this.camera || this.mirrors.has(camera)) return;
    if (this.applied) {
      // The page has copied the lens of the eye: a mirror sees the other way round with it, and misses the outer side of the floor.
      if (!this.holds(camera) && isMirrored(this.camera.matrixWorld, this.pagePlace, camera.matrixWorld)) this.evenOut(camera);
      return;
    }
    if (this.poses !== 'matrices') return;
    if (!reflectsBelow(camera, { matrixWorld: this.kept }) && !(this.mirrored && reflectsBelow(camera, this.camera))) return;
    this.mirrored = true;
    this.evenOut(camera);
  }

  /**
   * In a mirror left and right change places, and one picture may have to serve both eyes: the uneven lens of one eye
   * would leave a part of it empty. From its second draw on, such a camera gets an even lens that holds both.
   */
  mirror(camera: PerspectiveCamera): void {
    if (!this.applied || !camera.isPerspectiveCamera || camera === this.camera || this.mirrors.has(camera) || this.holds(camera)) return;
    this.evenOut(camera);
  }

  /** Only if it has the lens of the page's camera. */
  private evenOut(camera: PerspectiveCamera): void {
    const p = camera.projectionMatrix, eye = this.camera.projectionMatrix;
    if (![0, 5].every((i) => Math.abs(p.elements[i]! - eye.elements[i]!) < 1e-6)) return;
    this.mirrors.add(camera);
    const { copy } = p;
    p.copy = (from) => (from === eye && this.eye ? evenLens(copy.call(p, from), p) : copy.call(p, from));
  }

  private readonly cockpits = new WeakMap<Scene, { at: number; yes: boolean }>();
  /** What is drawn with that camera is all around the player: it has to be as deep as the world outside. */
  private inside(scene: Scene, camera: PerspectiveCamera): boolean {
    const now = this.win.performance.now(), known = this.cockpits.get(scene);
    if (known && (known.yes || now - known.at < REST)) return known.yes;
    const yes = surrounds(scene, camera, this.pageWorld, this.rig.meter);
    this.cockpits.set(scene, { at: now, yes });
    return yes;
  }

  private raise(): void {
    const now = this.win.performance.now();
    const to = this.sighting ? 1 : 0;
    this.raised += (to - this.raised) * (1 - Math.exp((-RAISE * (now - this.raisedAt)) / 1000));
    if (Math.abs(to - this.raised) < 0.002) this.raised = to;
    this.raisedAt = now;
  }

  /** Does the page see more of the world with this lens than with its first camera? Then it is nothing that is held. */
  private seesMore(lens: Matrix4): boolean { return openedFrom(lens, [this.eye!.projectionMatrix, this.firstLens!]); }

  /** The lens of the page's, looking straight ahead. */
  private straight({ projectionMatrix: p, projectionMatrixInverse: inverse }: PerspectiveCamera, draw: () => void): void {
    const own = [p.clone(), inverse.clone()] as const;
    p.elements[8] = p.elements[9] = 0;
    inverse.copy(p).invert();
    try { draw(); } finally { p.copy(own[0]); inverse.copy(own[1]); }
  }

  private widen(camera: PerspectiveCamera, draw: () => void): void {
    const { projectionMatrix: p, projectionMatrixInverse: inverse } = camera;
    const own = [p.clone(), inverse.clone()] as const;
    p.copy(this.eye!.projectionMatrix);
    withDepthRange(p, camera);
    inverse.copy(p).invert();
    try { draw(); } finally { p.copy(own[0]); inverse.copy(own[1]); }
  }

  /** `place`: in the world. */
  /** `still`: where the page has this camera. What hangs on it stays there: moved with the eye it would look the same to both, and so flat. */
  private from(c: PerspectiveCamera, still: Matrix4, place: Matrix4, draw: () => void): void {
    // What hangs on the page's own camera has been put around that one by `updateEye`.
    const { held } = this, main = c === this.camera, holds = !main && c.children.length ? held.get(c) ?? heldBy(c, c.fov, c.aspect, this.rig.meter, still) : [];
    if (!main) held.set(c, holds);
    const stay = holds.length ? this.staying(c, still.clone(), holds) : null;
    const own = { position: c.position.clone(), quaternion: c.quaternion.clone(), matrix: c.matrix.clone() }, { matrixWorldAutoUpdate } = c, world = c.matrixWorld.clone();
    c.matrixWorldAutoUpdate = true;
    if (c.parent) place.premultiply(c.parent.matrixWorld.clone().invert());
    place.decompose(c.position, c.quaternion, this.scl);
    c.updateMatrix();
    c.updateMatrixWorld(true);
    try { draw(); } finally {
      stay?.();
      c.position.copy(own.position);
      c.quaternion.copy(own.quaternion);
      c.matrix.copy(own.matrix);
      c.updateMatrixWorld(true);
      c.matrixWorldAutoUpdate = matrixWorldAutoUpdate;
      if (!matrixWorldAutoUpdate) { c.matrixWorld.copy(world); c.matrixWorldInverse.copy(world).invert(); }
    }
  }

  /** three.js puts what hangs on a camera around it again before each draw. Gives back what ends this. */
  private staying(c: PerspectiveCamera, still: Matrix4, holds: readonly Held[]): () => void {
    const own = Object.getOwnPropertyDescriptor(c, 'updateMatrixWorld'), update = c.updateMatrixWorld;
    c.updateMatrixWorld = function (this: PerspectiveCamera, force?: boolean) {
      update.call(this, force);
      if (this !== c) return;
      const move = still.clone().multiply(c.matrixWorld.clone().invert());
      for (const h of holds) moveHeld(h, move);
    };
    return () => { if (own) Object.defineProperty(c, 'updateMatrixWorld', own); else delete (c as Partial<PerspectiveCamera>).updateMatrixWorld; };
  }

  /** The page's line of fire, while the world is drawn for the first eye. */
  get fire(): { from: V3; dir: V3 } | null {
    if (!this.applied || this.index || this.aiming !== 'page') return null;
    const e = this.pageWorld.elements as number[], long = Math.hypot(e[8]!, e[9]!, e[10]!) || 1;
    return { from: [e[12]!, e[13]!, e[14]!], dir: [-e[8]! / long, -e[9]! / long, -e[10]! / long] };
  }

  private aim(eye: EyeCamera): Vector3 {
    const p = this.pos.clone().set(0, 0, -this.aimAt).applyQuaternion(this.quat).add(this.pos);
    if (this.camera.parent) p.applyMatrix4(this.camera.parent.matrixWorld);
    return p.applyMatrix4(this.mat.copy(eye.matrixWorld).invert());
  }

  /** The same point for both eyes. Shots leave from the first one: that is the eye the page sees when it shoots. */
  private gaze(eyes: readonly EyeCamera[]): Vector3 {
    return this.pos.clone().set(0, 0, -AIM_AT).applyMatrix4(eyes[0]!.matrixWorld).applyMatrix4(this.mat.copy(this.eye!.matrixWorld).invert());
  }

  dispose(): void {
    this.restore();
    for (const s of this.sides) s.dispose();
    this.levels.dispose();
    this.edges.dispose();
    this.bend?.dispose();
    this.last?.dispose();
    this.finish?.dispose();
    this.ownSize?.canvas.dispose();
    this.lateSize?.dispose();
    this.ratio.dispose();
    this.reads?.dispose();
    this.numbers?.dispose();
    this.unturn?.();
    this.unview?.();
    this.gone = true;
    this.aspect.dispose();
    for (const f of this.later.splice(0)) f();
    this.heardSize = this.ownSize?.asked; // these may have asked for a size just now
    this.heardSize?.dispose();
    for (const c of this.mirrors) delete (c.projectionMatrix as Partial<Matrix4>).copy;
    this.win.removeEventListener('resize', this.onResize);
    for (const [k, d] of this.own) {
      if (d) Object.defineProperty(this.camera, k, d);
      else delete (this.camera as unknown as Record<string, unknown>)[k];
    }
  }

  /** After the session, when three.js has its canvas back: the page takes the size of its window again. */
  leave(): void { this.dispatch(); }

  /** `puts`: what the page puts off at a new size sees that size too. For pages without a profile. */
  puts = false;
  /** The page's animation frames: the same for what it puts off until the next one of them. */
  frames: FrameQueue | null = null;
  private gone = false;
  private lateSize: LateSize | null = null;
  private reads: SizeReads | null = null;
  /** Frames in a row with a world in the shape of the page's window, and how often the page has been searched for who asks for that. */
  private monitors = 0;
  private searches = 0;

  /** Pages look for visible things with the camera of the last frame: it already looks where the head looks now. */
  private pose(): void {
    const { camera: c, early } = this;
    this.pos.copy(c.position);
    this.quat.copy(c.quaternion);
    this.posed = true;
    this.toEye(MARGIN);
    early.pos.copy(c.position);
    early.quat.copy(c.quaternion);
    this.update.call(c, true);
  }

  /** From here to the end of the page's frame its camera has the shape of an eye, also for what the page reads. */
  drawBegins(): void { if (this.eye) this.aspect.drawing = true; }

  private apply(): void {
    const { camera: c, early } = this;
    this.drawBegins();
    // What the page hasn't touched is what it left there itself, not the head: or the head would push the camera away, frame by frame.
    // Each number for itself: a page that sets only `x` leaves the eye's `z` in there.
    if (this.posed) for (const k of ['x', 'y', 'z'] as const) if (c.position[k] === early.pos[k]) c.position[k] = this.pos[k];
    if (this.posed && c.quaternion.equals(early.quat)) c.quaternion.copy(this.quat);
    this.pos.copy(c.position);
    this.quat.copy(c.quaternion);
    if (!this.applied) this.shape = this.lensNow();
    // The page may have put its camera where it was a moment ago, to compare: now it is where it draws from.
    if (this.placed && this.once && !this.index && this.poses !== 'all') { c.updateWorldMatrix(true, false); if (!c.matrixWorld.equals(this.at)) this.placed = false; }
    if (!this.placed) { // both eyes look from the same place
      this.placed = true;
      this.follow();
    }
    if (this.glass) this.throughGlass(this.glass.eye);
    this.applied = true;
    this.pageWorld.compose(this.pos, this.quat, c.scale);
    if (c.parent) this.pageWorld.premultiply(c.parent.matrixWorld);
    this.toEye(1);
    this.given.pos.copy(c.position);
    this.given.quat.copy(c.quaternion);
    if (this.eye) this.opened = this.eye.projectionMatrix.elements[5]! / lensPower(c);
    if (!this.index && this.eye) dotsOf(this.renderer.getContext())?.sees(...this.told, this.density, this.eye.projectionMatrix.elements[5]!, lensPower(c));
    if (this.lens) {
      this.lenses = {
        own: { fov: c.fov, aspect: c.aspect, view: c.view },
        eye: { ...lensOf(c.projectionMatrix, c.zoom), view: this.lens === 'exact' ? viewOf(c.projectionMatrix) : c.view },
      };
      Object.assign(c, this.lenses.eye);
    }
    this.lent = this.lensNow();
  }

  /** The page looks through a glass: it draws once, with its own camera and lens, into this picture instead of the eyes. */
  glass: Glass | null = null;
  private through = false;
  private throughGlass({ matrixWorld, projectionMatrix: { elements: e } }: EyeCamera): void {
    const { camera: c } = this, half = halfOf(c), [width, height] = this.told;
    put(matrixWorld, this.at);
    e.fill(0);
    e[0] = height / width / half;
    e[5] = 1 / half;
    e[10] = e[11] = -1; // the depth is put in as for an eye
    e[14] = -2 * c.near;
  }

  /** From the middle of the page's own picture to its upper edge, radians. */
  get pageHalf(): number | null { return this.eye && this.applied ? Math.atan(this.opened / this.eye.projectionMatrix.elements[5]!) : null; }

  /** Where the page has its camera in this frame. */
  get pageAt(): Matrix4 { return this.at; }

  /** Lets the rig follow the page's camera to where that would be by now. */
  onward: ((camera: PerspectiveCamera, follow: () => void) => void) | null = null;

  private follow(): void {
    this.followed = true;
    this.unsee(); // the rig asks the camera itself where it is, and has to hear of the page's place, not of the eye's
    this.way = null; // the eyes are placed anew
    const { camera: c } = this, follow = () => { this.rig.follow(c, this.settings); }, go = () => { if (this.onward) this.onward(c, follow); else follow(); };
    c.updateWorldMatrix(true, false);
    const other = this.once && !this.index ? this.places.meet(c.matrixWorld, this.rig.meter) : null;
    put(this.at, c.matrixWorld);
    if (other) {
      this.homeAt = other.home;
      withCameraAt(c, { o: c, to: other.home.elements, own: c.matrixWorld.clone().elements } as Moved, go);
    } else go();
    this.renderer.xr.updateCamera(this.rig.eye);
    if (other) this.moveEyes(this.way = other.way);
  }

  /** The matrices are the eye's, the camera stays where it is. */
  private see(margin: number): void {
    const { camera: c } = this;
    this.unsee();
    put(this.kept, c.matrixWorld);
    c.matrixWorld.copy(this.eye!.matrixWorld);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.setProjection(margin);
    this.seen = true;
  }

  /** Unless the page has written another place since. */
  private unsee(): void {
    const { camera: c } = this;
    if (this.seen && c.matrixWorld.equals(this.eye!.matrixWorld)) {
      c.matrixWorld.copy(this.kept);
      c.matrixWorldInverse.copy(this.kept).invert();
    }
    this.seen = false;
  }

  private toEye(margin: number): void {
    const { camera: c } = this;
    this.mat.copy(this.eye!.matrixWorld);
    if (c.parent) this.mat.premultiply(c.parent.matrixWorld.clone().invert());
    this.mat.decompose(c.position, c.quaternion, this.scl);
    recompose(c);
    this.setProjection(margin);
  }

  /**
   * What the page's camera would see from the eyes, while it is still where the page has it: by this product pages find out what to draw.
   * Only where three.js's Frustum can't be watched instead (see `watchViews`): a page may use the product for its labels, too.
   * Null: there is no eye yet, or the camera is the eye already.
   */
  ahead(): Matrix4 | null {
    if (!this.eye || this.applied || !this.followed || this.unview) return null;
    return this.lensOfEye(new (this.mat.constructor as typeof Matrix4)(), MARGIN).multiply(this.outOf.copy(this.eye.matrixWorld).invert());
  }

  private setProjection(margin = 1): void {
    const { camera: c } = this;
    this.lensOfEye(c.projectionMatrix, margin);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }

  private lensOfEye(to: Matrix4, margin: number): Matrix4 {
    const { camera: c } = this;
    to.copy((margin > 1 && this.wideLens) || this.eye!.projectionMatrix);
    withDepthRange(to, c);
    for (const i of [0, 5, 8, 9]) to.elements[i]! /= margin;
    return to;
  }

  /**
   * Many pages work out themselves which parts of their world are in view, with three.js's Frustum and their camera. Whatever they have done
   * to the camera by then, they mean what will be seen: that is where the head looks. Their aim and their labels don't go through this.
   */
  watchViews(scene: Object3D): void {
    let some: Frustum | undefined;
    scene.traverse((o: Object3D) => { some ??= (o as Partial<DirectionalLight>).shadow?.getFrustum?.(); });
    const proto = some && Object.getPrototypeOf(some) as Frustum, own = proto?.setFromProjectionMatrix;
    if (!proto || !own || this.unview) return;
    const self = this, view = this.mat.clone();
    proto.setFromProjectionMatrix = function (this: Frustum, m: Matrix4, ...rest: never[]) {
      const { eye, camera: c } = self;
      if (eye && !self.applied && self.followed && view.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).equals(m)) {
        const lens = self.lensOfEye(view, MARGIN);
        m = lens.multiply(self.outOf.copy(eye.matrixWorld).invert());
      }
      return own.call(this, m, ...rest);
    };
    this.unview = () => { proto.setFromProjectionMatrix = own; };
  }
  private unview: (() => void) | null = null;

  private restore(): void {
    if (this.eye && this.seen) { this.unsee(); this.project.call(this.camera); }
    this.eye = null;
    if (!this.applied && !this.posed) return;
    const { camera: c } = this;
    this.applied = this.posed = false;
    c.position.copy(this.pos);
    c.quaternion.copy(this.quat);
    recompose(c);
    if (this.lenses) { // unless the page has changed them since
      const { own, eye } = this.lenses;
      if (c.fov === eye.fov) c.fov = own.fov;
      if (c.aspect === eye.aspect) c.aspect = own.aspect;
      if (c.view === eye.view) c.view = own.view;
      this.lenses = null;
    }
    this.project.call(c);
    this.update.call(c, true);
    if (this.unasked) c.matrixWorldAutoUpdate = this.unasked = false;
  }

  /**
   * The page sizes its buffers when its window changes: let it think that the window is one eye, wherever it looks.
   * Told two sizes one after another, it may keep a buffer of the first one, and then nothing at all is drawn into the rest.
   */
  private resize(): void {
    const told = this.detail?.told ?? null;
    if (!this.trial?.back && !this.trial?.canvas && told && this.heard && told !== this.heard) this.trial = { before: this.heard, frames: 0, fails: 0, running: 0, back: false };
    this.heard = told;
    this.makeRoom();
    const late = this.puts && this.frames ? this.lateSize ??= new LateSize(this.renderer, () => this.win.performance.now()) : null;
    late?.begin();
    this.asEyeSized(() => this.dispatch(true));
    this.sized = true;
    if (late?.waits) this.frames!.next((cb) => { if (this.gone) cb(); else this.asEyeSized(cb); });
  }

  /** How much of the height of an eye the page's own picture is: what the page draws a number of pixels wide has its size there. */
  private pageShare(): number {
    const { own, eye } = this.lenses ?? {}, half = (l: Lens): number => Math.tan((l.fov * Math.PI) / 360), share = own && eye ? half(own) / half(eye) : 1;
    return share > 0 && share < 4 ? share : 1;
  }

  /**
   * three.js leaves its canvas alone during a session, whatever size the page asks for. A page that copies its picture from there asks for
   * as many pixels as it has been told, and WebGPU refuses to copy more than there are.
   */
  private makeRoom(): void {
    if (!this.finish) return;
    const canvas = this.renderer.domElement, [width, height] = this.told;
    if (canvas.width < width) canvas.width = width;
    if (canvas.height < height) canvas.height = height;
  }

  /**
   * A frame of the page has failed. 'size': because of its new size; it gets the old one back, and keeps it. 'again': it is getting used to a size.
   * `usual`: it fails like this at its old size, too. Then the new one is only to blame when no frame gets through.
   */
  failed(usual: boolean): 'size' | 'again' | null {
    const { trial, detail } = this;
    if (!trial || !detail) return null;
    trial.fails++;
    if (trial.back || (usual && trial.running < STUCK)) return 'again'; // it may take a while until it takes its old size
    trial.back = true;
    trial.frames = 0;
    if (trial.canvas) this.canvasSize?.giveUp();
    this.ratio.giveUp();
    detail.stay(trial.before);
    this.sized = false;
    return 'size';
  }

  /** After each frame: the page is over its new size, or has its old one again, or something else is wrong with it. */
  private settle(): void {
    const { trial } = this;
    if (!trial) return;
    if (++trial.frames > TRIAL || (trial.back && trial.frames > 1 && !trial.fails)) this.trial = null;
    trial.running = trial.fails ? trial.running + 1 : 0;
    trial.fails = 0;
  }

  /** A page that would take an eye for a phone. The same one for the whole session. */
  readonly upright: Upright;

  /** Pixels to a px, for a page with a HUD of its own. The same one for the whole session. */
  readonly ratio: PageRatio;
  /** Pixels that the page is to draw for each px that it is told. */
  private get density(): number { return this.profileDensity === 1 ? this.ratio.of(this.told) : this.profileDensity; }

  /** Pixels that the page is to draw for an eye. */
  private get told(): [number, number] {
    const { scale = 1, free = false } = (this.whole ? null : this.detail?.told) ?? {}, size = [this.width * scale, this.height * scale] as const;
    return (this.upright?.shape(...size) ?? size).map(free ? unround : Math.round) as [number, number];
  }

  /** `before`: what drew for the eyes until now, and has heard the page ask for a size. */
  keepSize(before?: EyeFrames | null): void { this.ownSize ??= { canvas: new OwnSize(this.renderer), asked: new AskedSize(this.renderer, before?.heardSize) }; }
  private heardSize?: AskedSize;

  /** `paint` draws `scene` where the picture of this eye belongs, which is set as the target already. `first`: nothing is there yet. */
  onCanvas(scene: Object3D, camera: PerspectiveCamera, first: boolean, paint: () => void): void {
    const { ownSize: own, target, eye } = this;
    if (!own || own.canvas.trouble || !first || !eye || !target || target !== this.screen || !onlyCovers(scene, camera)) return paint();
    const place = { ...eye.viewport! }, size = OwnSize.needed(scene, own.asked, this.told, place);
    if (!size) return paint();
    own.canvas.draw(target, place, ...size, paint);
  }

  /** The page has drawn its world into this. */
  drewWorld({ width, height }: WebGLRenderTarget): void { if (width * height > this.world[0] * this.world[1]) this.world = [width, height]; }

  /** After a frame: the page may have to draw larger or smaller from the next one on. */
  tune(period: number, now: number): void {
    const [w, h] = this.world;
    this.findAsker(w / h);
    if (this.detail) this.detail.canSmooth = this.edges.possible;
    if (this.puts && this.detail && !this.whole && !this.finish && !this.trial && (this.canvasSize ??= new CanvasSize(this.renderer)).see(this.world, this.told, now)) {
      this.detail.anew(this.canvasSize.on ? 'the page draws as large as its canvas, which says the size of the eye now' : 'its canvas is as it was, that was no help');
      this.trial = { before: this.detail.told, canvas: this.canvasSize.on, frames: 0, fails: 0, running: 0, back: false };
      this.sized = false;
      return;
    }
    const answer = this.profileDensity === 1 ? this.ratio.see(this.world, this.told, now) : null;
    if (answer === 'wait') return;
    if (answer) {
      this.sized = false;
      if (this.ratio.isVain) return this.detail?.anew('the world of the page does not go by the pixels of a px, its HUD stays as it is');
    }
    if (this.detail?.frame(Math.sqrt((w * h) / (this.width * this.height)), h && (w / h) * (this.told[1] / this.told[0]), period, now)) this.sized = false;
    if (this.sized && this.upright.see(this.lenses?.own.fov ?? this.camera.fov, this.width / this.height)) this.sized = false;
  }

  /** For pages without a profile: what the page takes from the size of its canvas. */
  private canvasSize: CanvasSize | null = null;

  /** `shape`: of the world. A page that never answers may ask for its window in every frame. */
  private findAsker(shape: number): void {
    if (!shape || !this.puts) return;
    const { innerWidth, innerHeight } = this.win, [width, height] = this.told, like = (k: number) => Math.abs(shape / k - 1) < SAME_SHAPE;
    const right = like(width / height), wrong = !right && like(innerWidth / innerHeight);
    if (this.reads?.found === null) return this.reads.frame(right);
    this.monitors = wrong ? this.monitors + 1 : 0;
    if (this.searches >= SEARCHES || this.monitors < (this.searches ? LATER : SETTLED)) return;
    this.searches++;
    this.monitors = 0;
    this.reads?.dispose();
    this.reads = new SizeReads(this.win, this.boxes, () => this.told.map((n) => n / this.density) as [number, number], () => this.seenRatio);
  }

  /** From the next frame on `detail` says how large. */
  retell(detail: Detail): void { this.detail = detail; this.sized = false; }

  /** The page may have taken another size by itself. */
  tellAgain(): void { this.sized = false; }

  /** What the page reads as the pixels to a px of its window. A profile has its own idea of that. */
  private get seenRatio(): number { return this.profileDensity === 1 ? this.density : 1; }

  private asEyeSized(run: () => void): void {
    const { win, renderer, density, seenRatio: ratio } = this;
    const [width, height] = this.told.map((n) => n / density) as [number, number];
    const { getSize, getPixelRatio } = renderer; // of withSize
    if (density !== 1) {
      renderer.getSize = (size) => size.set(width, height);
      renderer.getPixelRatio = () => density;
    }
    const limited = this.detail?.told.free ? () => withoutLimits(win.Math, [width, height], run, 1, this.shares, this.limits, ratio) : () => { withAreaLimit(win.Math, width * height, null, run, this.limits); };
    const tell = () => { withWindow(win, width, height, ratio, () => withBox(this.boxes, width, height, limited)); }, { canvasSize } = this;
    const fine = () => { this.ratio.during(this.told, ratio, tell); };
    const all = () => { if (canvasSize) canvasSize.during(this.told, fine); else fine(); }; // many ask their canvas as soon as the window has changed, and never again
    try { this.aspect.whole(() => { if (this.lateSize) this.lateSize.tell(all); else all(); }); } finally {
      Object.assign(renderer, { getSize, getPixelRatio });
    }
  }

  /** What the page puts off until its next frame while `run` runs is about the size it is told now. */
  private putOff(run: () => void): void {
    if (this.puts && this.frames) this.frames.ahead(run, (cb) => { if (this.gone) cb(); else this.asEyeSized(cb); }); else run();
  }

  /** The page has taken its new size as it heard of it: what it has put off may be about something else. */
  private took = false;
  /** What it has put off. */
  private sayLater(): void {
    const looks: Array<() => void> = [], { took } = this;
    this.asEyeSized(() => { for (const f of this.later.splice(0)) if (!sizesPicture(this.renderer, this.target, this.camera, f) && took) looks.push(f); });
    for (const f of looks) f();
  }

  private dispatch(waits = false): void {
    this.resizing = true;
    const { win } = this, { setTimeout } = win;
    // Many pages wait until the window has come to rest, and ask for its size only then.
    if (waits && this.puts) win.setTimeout = ((f: unknown, ms?: number, ...args: unknown[]) => setTimeout.call(win, typeof f === 'function' ? () => { if (this.gone) f(...args); else this.later.push(() => { this.putOff(() => { f(...args); }); }); } : f as () => void, ms, ...args)) as typeof win.setTimeout;
    const tell = () => { this.win.dispatchEvent(new this.win.Event('resize')); };
    try { if (waits) this.putOff(() => { this.took = sizesPicture(this.renderer, this.target, this.camera, tell); }); else tell(); } finally { this.resizing = false; win.setTimeout = setTimeout; }
  }
}
