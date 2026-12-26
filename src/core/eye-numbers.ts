// Pages that finish their picture themselves work with their camera's matrices: they keep them, multiply and invert them,
// and compare this frame's view with the last one's. When their picture is drawn for each eye, all of that has to be about the eye.
// How the page got such a matrix is noted while it calculates, and calculated again for each eye.
import { hookMath, type MathHooks, type MathWatcher } from './math-hooks';
import type { Matrix4, Vector2, Vector3 } from 'three';
import type { Way, Ways } from './head-blur';
import { ScreenSpots, type Spot, spotFor } from './screen-spots';
import type { PerspectiveCamera, Scene } from './three';

export const SOURCES = ['matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse'] as const;
type Source = (typeof SOURCES)[number];
/** One of the camera's matrices in some frame (with the page's shift by a part of a pixel, for smoother edges), or something made of those. */
export type Recipe =
  | { op: 'camera'; key: Source; frame: number; shift: readonly [number, number]; /** another camera of the page; without: the first */ side?: PerspectiveCamera }
  | { op: 'turn'; a: Recipe; size: number }
  | { op: 'product'; a: Recipe; b: Recipe; size: number }
  | { op: 'inverse'; a: Recipe; size: number };
/** How far the middle of the lens is off the middle of the picture, as two numbers of the projection. */
interface Middle { op: 'middle'; shift: readonly [number, number]; /** -1: the page adds it to the picture instead of taking it from the lens */ sign?: 1 | -1 }
/** Which way the camera's right, up or back points (`sign` -1: the other way). */
interface Axis { op: 'axis'; column: 0 | 1 | 2; sign: 1 | -1 }
/** How far the lens looks to the side and up, one step ahead of it. */
interface Reach { op: 'reach'; /** 2: from edge to edge */ times: 1 | 2 }
/**
 * From a pixel of the picture to a place on a flat thing in the world, a phone or a dial, that the page draws once more over its picture: three rows
 * for `right`, `down` and the depth. `size`: of the picture, in pixels. `rest`: what else the page keeps in that matrix.
 */
interface Glass { op: 'glass'; right: V3; down: V3; corner: V3; size: readonly [number, number]; rest: readonly number[] }
type V3 = readonly [number, number, number];
type Sight = Middle | Axis | Reach | Glass | Spot;
/** What an eye sees. `sides`: through the page's other cameras. */
export interface EyeView { world: Matrix4; projection: Matrix4; sides?: readonly EyeView[] }
/** `cameras`: whose views the `sides` are. A recipe is asked again later on, and by then the page's picture may have other parts. */
interface Known extends EyeView { cameras: readonly PerspectiveCamera[]; /** where the player's body was, without the head */ body?: Matrix4 }
export type Target = Matrix4 | Vector3 | Vector2;
/** How the page made a matrix. `place`: only where that matrix puts things. */
export interface Made { recipe: Recipe | Sight; place: boolean }
interface Note extends Made { recipe: Recipe; value: number[]; seen: number; lasting: boolean; /** made anew in this very frame, in several steps */ passing: boolean; /** what it is for each eye, and which `sight` that is about */ eyes: Array<{ sight: number; value: readonly number[] }> }

const KEEP = 2; // frames that the page has not calculated it again: it was a passing calculation
const TRUST = 8; // walks through the scene that found nothing of an object among what the page makes anew every frame
const WALK = 60; // frames: so often it is looked for all the same
const LONGEST = 12; // steps of a recipe: a page that adds to the same matrix for ever is doing something else
const MARK = [1.0372941e-10, -1.0619473e-10] as const; // too little to move anything, but no other number of the page is the same
const TURN = [1.1372941e-10, -1.0719473e-10, 1.2130571e-10, -1.1983127e-10, 1.0913339e-10, 1.1519261e-10, -1.0258193e-10, 1.1741937e-10, 1.0496411e-10] as const; // the same for the camera's three axes
const ALIKE = 1e-12; // less than the marks
const SMALL = 0.03; // more than this is not a part of a pixel, but how the page's lens is

const AXES = [0, 1, 2, 4, 5, 6, 8, 9, 10] as const; // where they are in a matrix

const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sum = (...parts: ReadonlyArray<readonly [V3, number]>): V3 => [0, 1, 2].map((i) => parts.reduce((n, [v, k]) => n + v[i]! * k, 0)) as unknown as V3;
const axisOf = (m: ArrayLike<number>, column: number): V3 => {
  const v: V3 = [m[column * 4]!, m[column * 4 + 1]!, m[column * 4 + 2]!];
  return sum([v, 1 / Math.hypot(...v)]);
};
/** Where a thing stands, turned and sized, or a lens: its columns are at right angles, or its rows. A way from pixels to a thing that is seen from the side has neither. */
const isUpright = (e: ArrayLike<number>): boolean => ([[0, 4, 8, 1], [0, 1, 2, 4]] as const).some(([a, b, c, step]) => {
  const [u, v, w] = [a, b, c].map((k): V3 => [e[k]!, e[k + step]!, e[k + 2 * step]!]) as [V3, V3, V3], square = (p: V3, q: V3): boolean => Math.abs(dot(p, q)) <= 1e-6 * Math.hypot(...p) * Math.hypot(...q);
  return square(u, v) && square(v, w) && square(w, u);
});
const isMatrix = (t: Target): t is Matrix4 => 'elements' in t;
const isPlace = (t: unknown): t is Vector3 => !!(t as Vector3 | null)?.isVector3;
const isPair = (t: unknown): t is Vector2 => !!(t as Vector2 | null)?.isVector2;
const read = (t: Target): number[] => (isMatrix(t) ? [...t.elements] : isPair(t) ? [t.x, t.y] : [t.x, t.y, t.z]);
const write = (t: Target, v: readonly number[]): void => { if (isMatrix(t)) t.fromArray(v as number[]); else t.set(v[0]!, v[1]!, v[2]!); };
const same = (t: Target, v: readonly number[]): boolean => {
  if (!isMatrix(t)) return t.x === v[0] && t.y === v[1] && (isPair(t) || t.z === v[2]);
  const e = t.elements;
  for (let i = 0; i < 16; i++) if (e[i] !== v[i]) return false;
  return true;
};
const sees = (v: EyeView, world: Matrix4, projection: Matrix4): boolean => same(world, v.world.elements) && same(projection, v.projection.elements);
const through = (v: Known | undefined, camera: PerspectiveCamera): EyeView | undefined => v?.sides?.[v.cameras.indexOf(camera)];
const sizeOf = (r: Recipe): number => (r.op === 'camera' ? 1 : r.size);

/** By how much the page has shifted its picture, in the numbers of its projection. */
export function shiftOf(projection: { elements: ArrayLike<number> }): [number, number] {
  const x = projection.elements[8]!, y = projection.elements[9]!;
  return Math.abs(x) < SMALL && Math.abs(y) < SMALL ? [x, y] : [0, 0];
}

/** The eye's lens with the page's depth, whichever way round that goes, and the page's shift. */
export function eyeLens(out: Matrix4, eye: Matrix4, page: { elements: ArrayLike<number> }, shift: readonly [number, number]): Matrix4 {
  out.copy(eye);
  const e = out.elements;
  e[8]! += shift[0];
  e[9]! += shift[1];
  e[10] = page.elements[10]!;
  e[14] = page.elements[14]!;
  return out;
}

export class EyeNumbers {
  private readonly notes = new Map<Target, Note>();
  /** Matrices and places of objects follow the camera, not the eyes: a cockpit drawn "at each eye" would be flat. */
  private readonly ofObjects = new WeakMap<Target, boolean>();
  /** what holds an eye's numbers at the moment */
  private lent: ReadonlyArray<readonly [Target, Made]> | null = null;
  /** The notes that are not about objects: gone through in every draw, so put together only when there are others. */
  private mine: Array<[Target, Note]> | null = null;
  /** Something has been calculated again and nobody knows yet if it is an object's. */
  private unsorted = false;
  /** Cameras of the page whose matrices are known to be where they stand. */
  private readonly left = new WeakSet<PerspectiveCamera>();
  private frame = 0;
  /** The page's last frame that has drawn something: what it has calculated since is about now. */
  private from = 0;
  private lastFrom = 0;
  /** The marked middle of the page's own lens, and pairs of numbers that have been seen to hold it. */
  private middle: readonly [number, number] = [0, 0];
  private readonly middles = new Set<Vector2>();
  /** Pages that work out by hand where a point of their picture looks to: the camera's axes, the reach of its lens and the shift of the picture. */
  private readonly sights = new Map<Target, 'axis' | 'reach' | 'shift' | 'glass'>();
  /** The page's camera when it has last drawn a step: its axes, and those four numbers of its lens. */
  private stands: { axes: readonly number[]; lens: readonly [number, number, number, number]; /** by its angle: we may have widened the lens with the zoom */ angle: readonly [number, number]; at: V3 } | null = null;
  /** the axes as they were marked */
  private turned: readonly number[] = [];
  /** Where on the screen the page has put things of its world, for a step that draws over the whole picture. */
  private readonly spots = new ScreenSpots();
  private watching = false;
  /** the camera's own matrices, in the order of SOURCES */
  private own: readonly unknown[];
  private searched = false;
  /** Walks in a row that found nothing of an object among what is made anew, and the frame of the last one. */
  private vain = 0;
  private walked = 0;
  /** The count has moved on with this frame. */
  private counted = false;
  private readonly restore: Array<() => void> = [];
  private readonly hooks: MathHooks;
  private readonly watcher: MathWatcher;
  /** For each eye: what it saw when it was last drawn, and before that. `earlier`: what `before` was in the page's last frame. */
  private readonly views: Array<{ now: Known; before: Known; earlier: Known }> = [];
  /** The page's other cameras, for other parts of its picture. */
  sides: readonly PerspectiveCamera[] = [];
  /** Another number when an eye sees something else: a page may draw fifty times in a frame, and nearly always for the same view. */
  private sight = 0;
  /** Pages look for what is in view before they draw, and some before they have placed their camera: what the eyes will see then. Null: the camera is the eye already. */
  ahead: (() => Matrix4 | null) | null = null;
  /** Where the player's body is. Null: not known. */
  body: Matrix4 | null = null;
  /** The step that is drawn compares two views only for the blur of what moves. */
  blurs = false;
  /** What the eyes would have seen before with the head as it is now. */
  private readonly heldStill = new WeakMap<Known, { before: Known; view: Known }>();
  /** Near and far of all the page's cameras, in the numbers of their projections: an eye's lens takes them over. */
  private depths: readonly number[] = [];

  /**
   * `eyesOwn`: the camera itself has the lens of the eye while the page runs, so the page's own shift can't be told from that.
   */
  constructor(private readonly camera: PerspectiveCamera, private readonly eyesOwn = false) {
    this.own = this.sources();
    this.hooks = hookMath(camera);
    this.watcher = this.makeWatcher();
    if (eyesOwn) return;
    // A page may read from its projection how far its lens looks aside. That is hardly ever anything, but for an eye it is a lot.
    // Two numbers don't tell where they come from, so these are marked.
    const own = Object.getOwnPropertyDescriptor(camera, 'updateProjectionMatrix'), { updateProjectionMatrix } = camera;
    const mark = (): void => {
      const e = camera.projectionMatrix.elements;
      this.middle = [e[8]! += MARK[0], e[9]! += MARK[1]];
    };
    const marked = function (this: PerspectiveCamera): void {
      updateProjectionMatrix.call(this);
      if (this === camera) mark();
    };
    camera.updateProjectionMatrix = marked;
    mark();
    const turn = Object.getOwnPropertyDescriptor(camera, 'updateMatrixWorld'), { updateMatrixWorld } = camera;
    const markTurn = (): void => {
      const { elements: e } = camera.matrixWorld;
      if (this.turned.length && AXES.every((k, i) => e[k] === this.turned[i])) return; // it has not moved
      this.turned = AXES.map((k, i) => (e[k]! += TURN[i]!));
    };
    const turned = function (this: PerspectiveCamera, force?: boolean): void {
      updateMatrixWorld.call(this, force);
      if (this === camera) markTurn();
    };
    camera.updateMatrixWorld = turned;
    this.restore.push(() => {
      if (camera.updateMatrixWorld !== turned) return;
      if (turn) Object.defineProperty(camera, 'updateMatrixWorld', turn); else delete (camera as Partial<PerspectiveCamera>).updateMatrixWorld;
    });
    this.restore.push(() => {
      if (camera.updateProjectionMatrix !== marked) return;
      if (own) Object.defineProperty(camera, 'updateProjectionMatrix', own); else delete (camera as Partial<PerspectiveCamera>).updateProjectionMatrix;
    });
  }

  /** Only while the page calculates: three.js itself goes through thousands of matrices in every draw, and none of those is of interest. */
  private watches(on: boolean): void {
    this.watching = on;
    if (on) this.hooks.watcher = this.watcher; else if (this.hooks.watcher === this.watcher) this.hooks.watcher = null;
  }

  private makeWatcher(): MathWatcher {
    return {
      copy: (own, to, from) => {
        const recipe = this.recipeOf(from);
        own.call(to, from);
        this.note(to, recipe);
        return to;
      },
      clone: (own, from) => {
        const recipe = this.recipeOf(from), m = own.call(from);
        this.note(m, recipe);
        return m;
      },
      product: (own, to, a, b) => {
        // Nearly always one of them is an object's, and a large scene has thousands.
        const x = this.knows(a) && this.knows(b) ? this.recipeOf(a) : null, y = x && this.recipeOf(b);
        const seen = a === this.camera.projectionMatrix && b === this.camera.matrixWorldInverse ? this.ahead?.() : null;
        if (seen) to.fromArray(seen.elements); else own.call(to, a, b);
        this.note(to, x && y && { op: 'product', a: x, b: y, size: sizeOf(x) + sizeOf(y) });
        return to;
      },
      inverse: (own, m) => {
        const a = this.recipeOf(m);
        own.call(m);
        this.note(m, a && { op: 'inverse', a, size: sizeOf(a) + 1 });
        return m;
      },
      turn: (own, to, from) => {
        const a = this.recipeOf(from);
        own.call(to, from);
        this.note(to, a && { op: 'turn', a, size: sizeOf(a) + 1 });
        return to;
      },
      placeOf: (own, to, m) => {
        own.call(to, m);
        this.note(to, this.recipeOf(m), true);
        return to;
      },
      project: (own, v, camera) => {
        const { x, y, z } = v;
        own.call(v, camera);
        if ((camera as unknown) === this.camera) this.spots.project(this.camera, [x, y, z], v.x, v.y);
        return v;
      },
      direct: (own, v, m) => {
        const { x, y, z } = v;
        own.call(v, m);
        if (m === this.camera.matrixWorldInverse) this.spots.direct(this.camera, [x, y, z], [v.x, v.y, v.z]);
        return v;
      },
    };
  }

  /** The page starts its frame. `drew`: it has drawn its picture in the last one. */
  watch(drew: boolean): void {
    this.sight++;
    this.own = this.sources();
    this.searched = false;
    this.counted = drew;
    if (drew) {
      this.spots.begin();
      this.frame++;
      this.lastFrom = this.from;
      this.from = this.frame;
      for (const v of this.views) { v.earlier = v.before; v.before = v.now; }
      for (const [t, n] of this.notes) if (this.frame - n.seen > KEEP) { this.notes.delete(t); this.mine = null; }
    }
    this.watches(true);
  }

  pause(): void { this.watches(false); }

  /** Calculations of our own in the middle of the page's: noted, they would be taken for the page's and gone through for every eye. */
  aside(f: () => void): void {
    const { watching } = this;
    this.watches(false);
    try { f(); } finally { this.watches(watching); }
  }

  /** The same frame of the page once more, from another place. */
  again(): void { this.sight++; for (const v of this.views) v.before = v.now; }

  /**
   * The page's last frame once more, compared with the same view as then. Things that move are where they were, and so is where the page
   * thinks they came from: compared with a later view, a handlebar that rides along would seem to jump, and smear.
   */
  same(): void { this.sight++; for (const v of this.views) v.before = v.earlier; }

  /**
   * The page has not drawn its world in this frame, the last one is drawn once more. What it calculated then is still what is now,
   * and doesn't get old: without its notes the picture would be compared with the page's own view, not the eye's, and smear.
   */
  skipped(): void {
    if (!this.counted) return;
    this.counted = false;
    this.sight++;
    this.from = this.lastFrom;
    for (const n of this.notes.values()) n.seen++;
  }

  /** What eye `i` sees in this frame. */
  look(i: number, world: Matrix4, projection: Matrix4, sides: readonly EyeView[] = []): void {
    const known = this.views[i]?.now;
    if (this.otherDepths()) this.sight++;
    // Without a view through each of the other cameras, what those are at the moment counts, and that may be anything.
    if (known && known.cameras === this.sides && sides.length === this.sides.length && sees(known, world, projection) && sides.length === (known.sides?.length ?? 0)
      && (this.body && known.body ? same(this.body, known.body.elements) : !this.body === !known.body)
      && sides.every((v, k) => sees(known.sides![k]!, v.world, v.projection))) return;
    this.sight++;
    const now = { world: world.clone(), projection: projection.clone(), cameras: this.sides, ...(this.body && { body: this.body.clone() }), ...(sides.length && { sides: sides.map((v) => ({ world: v.world.clone(), projection: v.projection.clone() })) }) };
    if (this.views[i]) this.views[i]!.now = now; else this.views[i] = { now, before: now, earlier: now };
  }

  private otherDepths(): boolean {
    const { depths, sides } = this, n = sides.length + 1;
    let other = depths.length !== n * 2;
    for (let k = 0; k < n && !other; k++) {
      const e = (k ? sides[k - 1]! : this.camera).projectionMatrix.elements;
      other = e[10] !== depths[k * 2] || e[14] !== depths[k * 2 + 1];
    }
    if (other) this.depths = [this.camera, ...sides].flatMap(({ projectionMatrix: { elements: e } }) => [e[10]!, e[14]!]);
    return other;
  }

  /** There may be a recipe for this. */
  private knows(t: Matrix4): boolean { return this.notes.has(t) || this.own.includes(t); }

  /** The camera's own matrix: it holds the eye's numbers while the eye is drawn. */
  owns(value: unknown): boolean { return SOURCES.some((k) => this.camera[k] === value) || this.own.includes(value); }

  /** How the page made what is in there now. Null: without its camera. */
  recipeOf(t: unknown): Recipe | null {
    // Asked for every matrix of every object in the scene, and hardly any of them is one of these.
    const { own } = this;
    if (t === own[0] || t === own[1] || t === own[2] || t === own[3]) {
      const key = SOURCES[own.indexOf(t)]!;
      return { op: 'camera', key, frame: this.frame, shift: key.startsWith('projection') && !this.eyesOwn ? shiftOf(this.camera.projectionMatrix) : [0, 0] };
    }
    const at = this.own.length > 4 ? this.own.indexOf(t, 4) : -1;
    if (at >= 0) return { op: 'camera', key: SOURCES[at % 4]!, frame: this.frame, shift: [0, 0], side: this.sides[(at >> 2) - 1] };
    if (!this.notes.size) return null;
    const n = this.notes.get(t as Target);
    return n && !n.place && same(t as Target, n.value) ? n.recipe : null;
  }

  /** The same for eye `i`. */
  forEye(r: Recipe, i: number): Matrix4 {
    if (r.op === 'inverse') return this.forEye(r.a, i).invert();
    if (r.op === 'turn') { const a = this.forEye(r.a, i); return a.clone().identity().extractRotation(a); }
    if (r.op === 'product') { const a = this.forEye(r.a, i); return a.multiplyMatrices(a, this.forEye(r.b, i)); }
    const { now, before } = this.views[i]!, whole = r.frame >= this.from ? now : this.withoutHead(now, before), other = r.side;
    const v = other ? through(whole, other) ?? through(now, other) ?? { world: other.matrixWorld, projection: other.projectionMatrix } : whole;
    if (r.key === 'matrixWorld') return v.world.clone();
    if (r.key === 'matrixWorldInverse') return v.world.clone().invert();
    const lens = eyeLens(v.projection.clone(), v.projection, (other ?? this.camera).projectionMatrix, r.shift);
    return r.key === 'projectionMatrix' ? lens : lens.invert();
  }

  /**
   * The eye's view before, for a page that only blurs by it. A head turns all the time, and the player's eyes stay on what they look at:
   * a blur along with the head would smear just that. So only the way the body has gone since then is left in it.
   */
  private withoutHead(now: Known, before: Known): Known {
    return this.blurs ? this.asBody(now, before) : before;
  }

  private asBody(now: Known, before: Known): Known {
    if (now === before || !now.body || !before.body) return before;
    const kept = this.heldStill.get(now);
    if (kept?.before === before) return kept.view;
    const way = before.body.clone().multiply(now.body.clone().invert()), back = (v: EyeView): Matrix4 => way.clone().multiply(v.world);
    const view: Known = { ...before, world: back(now), ...(before.sides && { sides: before.sides.map((v, k) => (now.sides?.[k] ? { ...v, world: back(now.sides[k]!) } : v)) }) };
    this.heldStill.set(now, { before, view });
    return view;
  }

  /** By how much what is far away has moved in the picture of eye `i` since the page's last frame. Null: it has not, or nobody knows. */
  waysOf(i: number): Ways | null {
    const { now, before } = this.views[i] ?? {};
    if (!now || !before || now === before || !now.body || !before.body) return null;
    const { elements: n } = now.world, way = ({ world: { elements: w }, projection: { elements: p } }: Known): Way => {
      const q = now.projection.elements, turn = (r: number, c: number): number => { let s = 0, a = 0, b = 0; for (let k = 0; k < 3; k++) { s += w[r * 4 + k]! * n[c * 4 + k]!; a += w[r * 4 + k]! ** 2; b += n[c * 4 + k]! ** 2; } return s / Math.sqrt(a * b); };
      const out: number[] = [], rows = [0, 1, 2].map((r) => {
        const [x, y, z] = [turn(r, 0), turn(r, 1), turn(r, 2)]; // of a direction as the eye sees it now
        return [x / q[0]!, y / q[5]!, (x * q[8]!) / q[0]! + (y * q[9]!) / q[5]! - z];
      });
      for (let c = 0; c < 3; c++) { out[c] = p[0]! * rows[0]![c]! + p[8]! * rows[2]![c]!; out[3 + c] = p[5]! * rows[1]![c]! + p[9]! * rows[2]![c]!; out[6 + c] = -rows[2]![c]!; }
      return out;
    };
    return { seen: way(before), body: way(this.asBody(now, before)) };
  }

  /** Is there something of the page's last view in this? */
  isOld(t: unknown): boolean {
    const old = (r: Recipe): boolean => (r.op === 'camera' ? r.frame < this.from : old(r.a) || (r.op === 'product' && old(r.b))), r = this.recipeOf(t);
    return !!r && old(r);
  }

  /** Each eye gets a value of its own for this. */
  hasOwn(t: unknown): boolean { return this.notes.has(t as Target) || this.middles.has(t as Vector2) || this.sights.has(t as Target); }

  /** What this would be for an eye, if the page has made it of its camera's matrices. */
  liveOf(t: unknown): ((i: number) => Matrix4 | Vector3) | null {
    const recipe = this.recipeOf(t);
    if (recipe) return (i) => this.forEye(recipe, i);
    if (this.spots.has(t)) {
      const spot = (this.lent?.find(([held]) => held === t)?.[1].recipe as Spot | undefined) ?? this.spots.spotOf(t);
      return spot && ((i) => { const v = t.clone(); write(v, this.valueFor({ recipe: spot, place: false }, i)); return v as Vector3; });
    }
    const n = this.notes.get(t as Target);
    if (!n?.place && (t as Vector3 | null)?.isVector3) { // or just the place of a camera, as the page has set it
      const c = this.sides.find((c) => !c.parent && c.position.equals(t as Vector3) && c.position.lengthSq() > 0);
      if (c) return (i) => (t as Vector3).clone().setFromMatrixPosition((through(this.views[i]?.now, c) ?? { world: c.matrixWorld }).world);
    }
    if (!n?.place || !same(t as Target, n.value)) return null;
    return (i) => (t as Vector3).clone().fromArray(this.valueFor(n, i) as number[]);
  }

  /** The page draws with this camera: its matrices are where that one stands, not numbers for a shader. */
  leave(camera: PerspectiveCamera): void { 
    if (this.left.has(camera)) return;
    this.left.add(camera);
    for (const k of SOURCES) if (camera[k]) this.ofObjects.set(camera[k], true);
    this.mine = null;
  }

  /** While an eye is drawn: how the page made what this held before. */
  madeOf(t: unknown): Made | null { return this.lent?.find(([held]) => held === t)?.[1] ?? null; }

  /** How large the page's pictures may be, in pixels. */
  pictures: (() => Iterable<readonly [number, number]>) | null = null;

  /** The page's shader reads this in one of the page's draws. `flat`: it draws no world, but a sheet over the picture. */
  seen(value: unknown, flat = false): void {
    if (isPair(value) && value.x === this.middle[0] && value.y === this.middle[1]) this.middles.add(value);
    if (flat && !this.lent && this.spots.any && (isPair(value) || isPlace(value)) && !this.notes.has(value)) this.spots.look(value);
    if (flat && (value as { isMatrix4?: boolean } | null)?.isMatrix4 && !this.sights.has(value as Matrix4) && !this.notes.has(value as Matrix4) && this.glassOf(value as Matrix4)) this.sights.set(value as Matrix4, 'glass');
    if ((!isPair(value) && !isPlace(value)) || this.sights.has(value) || this.notes.has(value) || this.middles.has(value as Vector2)) return;
    for (const kind of ['axis', 'reach', 'shift'] as const) if (this.sightOf(value, kind)) { this.sights.set(value, kind); return; }
  }

  /** The page is about to draw a sheet over its picture, with these numbers. */
  given(uniforms: Record<string, { value: unknown } | undefined>): void {
    if (!this.spots.any || this.lent || !this.spots.asks(uniforms)) return;
    for (const k in uniforms) { const value = uniforms[k]?.value; if ((isPair(value) || isPlace(value)) && !this.notes.has(value)) this.spots.look(value); }
  }

  /** The page works out by hand where a point of its picture looks to, and only knows lenses that look straight ahead: it has nothing that says how far theirs is off. */
  get evenOnly(): boolean {
    const { sights } = this;
    return !this.middles.size && [...sights].some(([t, kind]) => kind === 'reach' && isPair(t)) && ![...sights.values()].includes('shift');
  }

  /** Is this the camera's axis, the reach of its lens, or the shift of the picture, as the page has them now? */
  private sightOf(t: Target, kind: 'axis' | 'reach' | 'shift' | 'glass'): Sight | null {
    if (kind === 'glass') return isMatrix(t) ? this.glassOf(t) : null;
    if (!this.stands || isMatrix(t)) return null;
    const { axes, lens: [w, h, x, y], angle } = this.stands;
    if (kind === 'axis') {
      if (!isPlace(t)) return null;
      for (const column of [0, 1, 2] as const) {
        const [a, b, c] = [axes[column * 3]!, axes[column * 3 + 1]!, axes[column * 3 + 2]!], long = Math.hypot(a, b, c);
        const is = (k: number): boolean => Math.abs(t.x - a * k) < ALIKE && Math.abs(t.y - b * k) < ALIKE && Math.abs(t.z - c * k) < ALIKE;
        for (const sign of [1, -1] as const) if (is(sign) || is(sign / long)) return { op: 'axis', column, sign };
      }
      return null;
    }
    if (!isPair(t)) return null;
    if (kind === 'reach') {
      const is = (a: number, b: number): boolean => Math.abs(t.x / a - 1) < 1e-9 && Math.abs(t.y / b - 1) < 1e-9;
      for (const times of [1, 2] as const) if (is(times / w, times / h) || is(angle[0] * times, angle[1] * times)) return { op: 'reach', times };
      return null;
    }
    const own = (t.x || t.y) && Math.abs(t.x) < SMALL && Math.abs(t.y) < SMALL && Math.abs(t.x + x - MARK[0]) < ALIKE && Math.abs(t.y + y - MARK[1]) < ALIKE;
    return own ? { op: 'middle', shift: [x, y], sign: -1 } : null;
  }

  /** The two sides of such a thing are at a right angle. With another lens, size or place of the camera than the page has used, they come out crooked. */
  private glassOf({ elements: e }: Matrix4): Glass | null {
    const { stands, pictures } = this;
    if (!stands || !pictures || !e[0] || !e[10] || isUpright(e)) return null;
    const [x, y, z] = [0, 1, 2].map((k) => { const v = stands.axes.slice(k * 3, k * 3 + 3) as unknown as V3; return sum([v, 1 / Math.hypot(...v)]); }) as [V3, V3, V3];
    const { angle, at, lens } = stands;
    // The page may count the zoom of its lens or not, and we may have widened the lens with that.
    for (const [w, h] of [angle, [1 / lens[0], 1 / lens[1]] as const]) for (const size of pictures()) {
      const [u, v, n] = [0, 4, 8].map((k) => {
        const a = (e[k]! * size[0]) / (2 * w), b = (-e[k + 1]! * size[1]) / (2 * h);
        return sum([x, a], [y, b], [z, h * b - w * a - e[k + 2]!]);
      }) as [V3, V3, V3], long = dot(u, cross(v, n));
      if (!(long > 0)) continue;
      let k = 1 / Math.sqrt(long);
      if (dot(cross(u, v), z) * k > 0) k = -k; // it is ahead, not behind
      const right = sum([cross(v, n), k]), down = sum([cross(n, u), k]), a = Math.hypot(...right), b = Math.hypot(...down);
      if (!(a > 1e-4 && b > 1e-4 && a < 1e3 && b < 1e3) || Math.abs(dot(right, down)) > 1e-6 * a * b) continue;
      const middle = sum([cross(u, v), k], [right, 0.5], [down, 0.5]), far = -dot(middle, z);
      if (!(far > 0 && Math.abs(dot(middle, x)) < 3 * w * far && Math.abs(dot(middle, y)) < 3 * h * far)) continue; // nowhere near the picture
      return { op: 'glass', right, down, corner: sum([at, 1], [cross(u, v), k]), size, rest: [e[3]!, e[7]!, e[11]!, e[12]!, e[13]!, e[14]!, e[15]!] };
    }
    return null;
  }

  private static glassFor({ right, down, corner, size, rest }: Glass, { projection: { elements: e }, world: { elements: m } }: EyeView): readonly number[] {
    const [x, y, z] = [axisOf(m, 0), axisOf(m, 1), axisOf(m, 2)], from = sum([[m[12]!, m[13]!, m[14]!], 1], [corner, -1]);
    const across = sum([x, 2 / (e[0]! * size[0])]), below = sum([y, -2 / (e[5]! * size[1])]), first = sum([x, (e[8]! - 1) / e[0]!], [y, (e[9]! + 1) / e[5]!], [z, -1]);
    const rows = [cross(from, down), cross(right, from), cross(right, down)].map((v, i) => [dot(across, v), dot(below, v), dot(first, v), rest[i]!]);
    return [...rows.flat(), ...rest.slice(3)];
  }

  valueFor({ recipe, place }: Made, i: number): readonly number[] {
    if (recipe.op === 'glass') return EyeNumbers.glassFor(recipe, this.views[i]!.now);
    if (recipe.op === 'spot') return spotFor(recipe, this.views[i]!.now.world, this.views[i]!.now.projection);
    if (recipe.op === 'middle' || recipe.op === 'reach' || recipe.op === 'axis') {
      const { projection: { elements: e }, world: { elements: m } } = this.views[i]!.now;
      if (recipe.op === 'reach') return [recipe.times / e[0]!, recipe.times / e[5]!];
      if (recipe.op === 'middle') { const { shift: [x, y], sign = 1 } = recipe; return [(e[8]! + x) * sign, (e[9]! + y) * sign]; }
      const at = recipe.column * 4, long = Math.hypot(m[at]!, m[at + 1]!, m[at + 2]!) * recipe.sign;
      return [m[at]! / long, m[at + 1]! / long, m[at + 2]! / long];
    }
    const m = this.forEye(recipe, i).elements;
    return place ? [m[12]!, m[13]!, m[14]!] : m;
  }

  /** Puts such numbers into a matrix or a place; the returned function takes them back. */
  lend(t: Target, value: readonly number[]): () => void {
    const own = read(t);
    write(t, value);
    return () => write(t, own);
  }

  /** Everything the page has made of its camera's matrices is about eye `i`, until the returned function is called. */
  toEye(i: number, scene: Scene | null): () => void {
    const { watching } = this;
    this.watches(false);
    if (watching && !this.lent) {
      const { projectionMatrix: { elements: p }, matrixWorld: { elements: m }, fov, aspect } = this.camera, up = Math.tan((fov * Math.PI) / 360);
      this.stands = { axes: AXES.map((k) => m[k]!), lens: [p[0]!, p[5]!, p[8]!, p[9]!], angle: [up * aspect, up], at: [m[12]!, m[13]!, m[14]!] };
    }
    if (scene) this.findObjects(scene);
    const mine = this.mine ??= [...this.notes].filter(([t]) => this.ofObjects.get(t) === false);
    const made: Array<[Target, Made & { value: readonly number[]; eyes?: Note['eyes'] }]> = [];
    for (const n of mine) if (same(n[0], n[1].value)) made.push(n);
    for (const t of this.middles) if (Math.abs(t.x) < SMALL && Math.abs(t.y) < SMALL) made.push([t, { recipe: { op: 'middle', shift: [t.x, t.y] }, place: false, value: [t.x, t.y] }]);
    // A shift alone may also be what the page takes away again to compare two pictures. With a reach it is where the lens looks.
    const reaches = [...this.sights.values()].includes('reach');
    for (const [t, kind] of this.sights) {
      const recipe = kind === 'shift' && !reaches ? null : this.sightOf(t, kind);
      if (recipe) made.push([t, { recipe, place: false, value: read(t) }]);
    }
    for (const t of this.spots.places()) {
      const spot = this.lent?.some(([held]) => held === t) ? null : this.spots.spotOf(t);
      if (spot) made.push([t, { recipe: spot, place: false, value: read(t) }]);
    }
    const sight = this.sight * 2 + Number(this.blurs);
    const values = made.map(([, n]) => {
      const known = n.eyes?.[i];
      if (known?.sight === sight) return known.value;
      const value = this.valueFor(n, i);
      if (n.eyes) n.eyes[i] = { sight, value };
      return value;
    }); // all of them first: they are made of each other
    made.forEach(([t], k) => write(t, values[k]!));
    const { lent } = this;
    this.lent = made;
    return () => {
      for (const [t, n] of made) write(t, n.value);
      this.lent = lent;
      this.watches(watching);
    };
  }

  dispose(): void {
    this.watches(false);
    for (const f of this.restore.splice(0)) f();
    this.notes.clear();
    this.middles.clear();
    this.sights.clear();
    this.spots.clear();
  }

  private note(target: Target, recipe: Recipe | null, place = false): void {
    if (!recipe || !this.watching || sizeOf(recipe) > LONGEST || this.owns(target)) return;
    const known = this.notes.get(target);
    if (known && !this.ofObjects.has(target)) this.unsorted = true;
    this.mine = null;
    this.notes.set(target, { recipe, place, value: read(target), seen: this.frame, lasting: !!known, passing: known ? known.passing && known.seen === this.frame : true, eyes: [] });
  }

  private sources(): readonly unknown[] { return [this.camera, ...this.sides].flatMap((c) => SOURCES.map((k) => c[k])); }

  private findObjects(scene: Scene): void {
    if (this.searched || !this.unsorted) return; // a walk through a large scene takes a while, and there are many draws in a frame
    // Something new every frame is a passing calculation, not worth a walk through the scene.
    const unknown = new Set<unknown>();
    let passing = true;
    for (const [t, n] of this.notes) if (n.lasting && !this.ofObjects.has(t)) { unknown.add(t); passing &&= n.passing; }
    this.unsorted = false;
    if (!unknown.size) return;
    this.mine = null;
    this.searched = true;
    // A page that makes new matrices in every frame would have its whole scene walked through for them in every frame.
    if (passing && this.vain >= TRUST && this.frame - this.walked < WALK) { for (const t of unknown) this.ofObjects.set(t as Target, false); return; }
    this.walked = this.frame;
    const found = new Set<unknown>();
    const look = (t: unknown): void => { if (unknown.has(t)) found.add(t); }; // to collect all that a large scene has takes many times as long
    scene.traverse((o) => { look(o.matrix); look(o.matrixWorld); look(o.modelViewMatrix); look(o.position); });
    for (const t of unknown) this.ofObjects.set(t as Target, found.has(t));
    if (passing) this.vain = found.size ? 0 : this.vain + 1;
  }
}
