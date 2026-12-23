// Pages that finish their picture themselves work with their camera's matrices: they keep them, multiply and invert them,
// and compare this frame's view with the last one's. When their picture is drawn for each eye, all of that has to be about the eye.
// How the page got such a matrix is noted while it calculates, and calculated again for each eye.
import type { Matrix4, Vector2, Vector3 } from 'three';
import type { PerspectiveCamera, Scene } from './three';

export const SOURCES = ['matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse'] as const;
type Source = (typeof SOURCES)[number];
/** One of the camera's matrices in some frame (with the page's shift by a part of a pixel, for smoother edges), or something made of those. */
export type Recipe =
  | { op: 'camera'; key: Source; frame: number; shift: readonly [number, number] }
  | { op: 'product'; a: Recipe; b: Recipe; size: number }
  | { op: 'inverse'; a: Recipe; size: number };
/** How far the middle of the lens is off the middle of the picture, as two numbers of the projection. */
interface Middle { op: 'middle'; shift: readonly [number, number] }
/** What an eye sees. */
export interface EyeView { world: Matrix4; projection: Matrix4 }
export type Target = Matrix4 | Vector3 | Vector2;
/** How the page made a matrix. `place`: only where that matrix puts things. */
export interface Made { recipe: Recipe | Middle; place: boolean }
interface Note extends Made { recipe: Recipe; value: number[]; seen: number; lasting: boolean; /** what it is for each eye, and which `sight` that is about */ eyes: Array<{ sight: number; value: readonly number[] }> }

const KEEP = 2; // frames that the page has not calculated it again: it was a passing calculation
const LONGEST = 12; // steps of a recipe: a page that adds to the same matrix for ever is doing something else
const MARK = [1.0372941e-10, -1.0619473e-10] as const; // too little to move anything, but no other number of the page is the same
const SMALL = 0.03; // more than this is not a part of a pixel, but how the page's lens is

const isMatrix = (t: Target): t is Matrix4 => 'elements' in t;
const isPair = (t: unknown): t is Vector2 => !!(t as Vector2 | null)?.isVector2;
const read = (t: Target): number[] => (isMatrix(t) ? [...t.elements] : isPair(t) ? [t.x, t.y] : [t.x, t.y, t.z]);
const write = (t: Target, v: readonly number[]): void => { if (isMatrix(t)) t.fromArray(v as number[]); else t.set(v[0]!, v[1]!, v[2]!); };
const same = (t: Target, v: readonly number[]): boolean => {
  if (!isMatrix(t)) return t.x === v[0] && t.y === v[1] && (isPair(t) || t.z === v[2]);
  const e = t.elements;
  for (let i = 0; i < 16; i++) if (e[i] !== v[i]) return false;
  return true;
};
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
  private lent: Map<unknown, Made> | null = null;
  private frame = 0;
  /** The page's last frame that has drawn something: what it has calculated since is about now. */
  private from = 0;
  private lastFrom = 0;
  /** The marked middle of the page's own lens, and pairs of numbers that have been seen to hold it. */
  private middle: readonly [number, number] = [0, 0];
  private readonly middles = new Set<Vector2>();
  private watching = false;
  /** the camera's own matrices, in the order of SOURCES */
  private own: readonly unknown[];
  private searched = false;
  /** The count has moved on with this frame. */
  private counted = false;
  private readonly restore: Array<() => void> = [];
  /** For each eye: what it saw when it was last drawn, and before that. */
  private readonly views: Array<{ now: EyeView; before: EyeView }> = [];
  /** Another number when an eye sees something else: a page may draw fifty times in a frame, and nearly always for the same view. */
  private sight = 0;
  private depth: readonly [number, number] = [0, 0];

  /**
   * The hooks stay for the whole session: changing three.js's classes every frame would slow the page down.
   * `eyesOwn`: the camera itself has the lens of the eye while the page runs, so the page's own shift can't be told from that.
   */
  constructor(private readonly camera: PerspectiveCamera, private readonly eyesOwn = false) {
    this.own = this.sources();
    const self = this;
    const matrix = Object.getPrototypeOf(camera.matrixWorld) as Matrix4, vector = Object.getPrototypeOf(camera.position) as Vector3;
    const { clone, copy, multiplyMatrices, invert } = matrix, { setFromMatrixPosition } = vector;
    matrix.copy = function (this: Matrix4, m) {
      const recipe = self.watching ? self.recipeOf(m) : null;
      copy.call(this, m);
      self.note(this, recipe);
      return this;
    };
    matrix.clone = function (this: Matrix4) {
      const recipe = self.watching ? self.recipeOf(this) : null, m = clone.call(this) as typeof this;
      self.note(m, recipe);
      return m;
    };
    matrix.multiplyMatrices = function (this: Matrix4, a, b) {
      const x = self.watching ? self.recipeOf(a) : null;
      if (!x) return multiplyMatrices.call(this, a, b) as typeof this; // so it is for nearly all of them, and a large scene has thousands
      const y = self.recipeOf(b);
      multiplyMatrices.call(this, a, b);
      self.note(this, y && { op: 'product', a: x, b: y, size: sizeOf(x) + sizeOf(y) });
      return this;
    };
    matrix.invert = function (this: Matrix4) {
      const a = self.watching ? self.recipeOf(this) : null;
      invert.call(this);
      self.note(this, a && { op: 'inverse', a, size: sizeOf(a) + 1 });
      return this;
    };
    vector.setFromMatrixPosition = function (this: Vector3, m) {
      setFromMatrixPosition.call(this, m);
      if (self.watching) self.note(this, self.recipeOf(m), true);
      return this;
    };
    this.restore.push(() => { Object.assign(matrix, { clone, copy, multiplyMatrices, invert }); vector.setFromMatrixPosition = setFromMatrixPosition; });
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
    this.restore.push(() => {
      if (camera.updateProjectionMatrix !== marked) return;
      if (own) Object.defineProperty(camera, 'updateProjectionMatrix', own); else delete (camera as Partial<PerspectiveCamera>).updateProjectionMatrix;
    });
  }

  /** The page starts its frame. `drew`: it has drawn its picture in the last one. */
  watch(drew: boolean): void {
    this.sight++;
    this.own = this.sources();
    this.searched = false;
    this.counted = drew;
    if (drew) {
      this.frame++;
      this.lastFrom = this.from;
      this.from = this.frame;
      for (const v of this.views) v.before = v.now;
      for (const [t, n] of this.notes) if (this.frame - n.seen > KEEP) this.notes.delete(t);
    }
    this.watching = true;
  }

  pause(): void { this.watching = false; }

  /** The same frame of the page once more, from another place. */
  again(): void { this.sight++; for (const v of this.views) v.before = v.now; }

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
  look(i: number, world: Matrix4, projection: Matrix4): void {
    const e = this.camera.projectionMatrix.elements, known = this.views[i]?.now;
    if (e[10] !== this.depth[0] || e[14] !== this.depth[1]) { this.depth = [e[10]!, e[14]!]; this.sight++; }
    if (known && same(world, known.world.elements) && same(projection, known.projection.elements)) return;
    this.sight++;
    const now = { world: world.clone(), projection: projection.clone() };
    if (this.views[i]) this.views[i]!.now = now; else this.views[i] = { now, before: now };
  }

  /** The camera's own matrix: it holds the eye's numbers while the eye is drawn. */
  owns(value: unknown): boolean { return SOURCES.some((k) => this.camera[k] === value); }

  /** How the page made what is in there now. Null: without its camera. */
  recipeOf(t: unknown): Recipe | null {
    // Asked for every matrix of every object in the scene, and hardly any of them is one of these.
    const { own } = this;
    if (t === own[0] || t === own[1] || t === own[2] || t === own[3]) {
      const key = SOURCES[own.indexOf(t)]!;
      return { op: 'camera', key, frame: this.frame, shift: key.startsWith('projection') && !this.eyesOwn ? shiftOf(this.camera.projectionMatrix) : [0, 0] };
    }
    if (!this.notes.size) return null;
    const n = this.notes.get(t as Target);
    return n && !n.place && same(t as Target, n.value) ? n.recipe : null;
  }

  /** The same for eye `i`. */
  forEye(r: Recipe, i: number): Matrix4 {
    if (r.op === 'inverse') return this.forEye(r.a, i).invert();
    if (r.op === 'product') { const a = this.forEye(r.a, i); return a.multiplyMatrices(a, this.forEye(r.b, i)); }
    const { now, before } = this.views[i]!, v = r.frame >= this.from ? now : before;
    if (r.key === 'matrixWorld') return v.world.clone();
    if (r.key === 'matrixWorldInverse') return v.world.clone().invert();
    const lens = eyeLens(v.projection.clone(), v.projection, this.camera.projectionMatrix, r.shift);
    return r.key === 'projectionMatrix' ? lens : lens.invert();
  }

  /** What this would be for an eye, if the page has made it of its camera's matrices. */
  liveOf(t: unknown): ((i: number) => Matrix4 | Vector3) | null {
    const recipe = this.recipeOf(t);
    if (recipe) return (i) => this.forEye(recipe, i);
    const n = this.notes.get(t as Target);
    if (!n?.place || !same(t as Target, n.value)) return null;
    return (i) => (t as Vector3).clone().fromArray(this.valueFor(n, i) as number[]);
  }

  /** The page draws with this camera: its matrices are where that one stands, not numbers for a shader. */
  leave(camera: PerspectiveCamera): void { for (const k of SOURCES) if (camera[k]) this.ofObjects.set(camera[k], true); }

  /** While an eye is drawn: how the page made what this held before. */
  madeOf(t: unknown): Made | null { return this.lent?.get(t) ?? null; }

  /** The page's shader reads this in one of the page's draws. */
  seen(value: unknown): void {
    if (isPair(value) && value.x === this.middle[0] && value.y === this.middle[1]) this.middles.add(value);
  }

  valueFor({ recipe, place }: Made, i: number): readonly number[] {
    if (recipe.op === 'middle') { const e = this.views[i]!.now.projection.elements; return [e[8]! + recipe.shift[0], e[9]! + recipe.shift[1]]; }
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
    this.watching = false;
    if (scene) this.findObjects(scene);
    const made: Array<[Target, Made & { value: readonly number[]; eyes?: Note['eyes'] }]> = [];
    for (const n of this.notes) if (this.ofObjects.get(n[0]) === false && same(n[0], n[1].value)) made.push(n);
    for (const t of this.middles) if (Math.abs(t.x) < SMALL && Math.abs(t.y) < SMALL) made.push([t, { recipe: { op: 'middle', shift: [t.x, t.y] }, place: false, value: [t.x, t.y] }]);
    const values = made.map(([, n]) => {
      const known = n.eyes?.[i];
      if (known?.sight === this.sight) return known.value;
      const value = this.valueFor(n, i);
      if (n.eyes) n.eyes[i] = { sight: this.sight, value };
      return value;
    }); // all of them first: they are made of each other
    made.forEach(([t], k) => write(t, values[k]!));
    const { lent } = this;
    this.lent = new Map(made);
    return () => {
      for (const [t, n] of made) write(t, n.value);
      this.lent = lent;
      this.watching = watching;
    };
  }

  dispose(): void {
    this.watching = false;
    for (const f of this.restore.splice(0)) f();
    this.notes.clear();
    this.middles.clear();
  }

  private note(target: Target, recipe: Recipe | null, place = false): void {
    if (!this.watching) return;
    if (!recipe || sizeOf(recipe) > LONGEST || this.owns(target)) return;
    this.notes.set(target, { recipe, place, value: read(target), seen: this.frame, lasting: this.notes.has(target), eyes: [] });
  }

  private sources(): readonly unknown[] { return SOURCES.map((k) => this.camera[k]); }

  private findObjects(scene: Scene): void {
    if (this.searched) return; // a walk through a large scene takes a while, and there are many draws in a frame
    // Something new every frame is a passing calculation, not worth a walk through the scene.
    const unknown = new Set<unknown>();
    for (const [t, n] of this.notes) if (n.lasting && !this.ofObjects.has(t)) unknown.add(t);
    if (!unknown.size) return;
    this.searched = true;
    const found = new Set<unknown>();
    const look = (t: unknown): void => { if (unknown.has(t)) found.add(t); }; // to collect all that a large scene has takes many times as long
    scene.traverse((o) => { look(o.matrix); look(o.matrixWorld); look(o.modelViewMatrix); look(o.position); });
    for (const t of unknown) this.ofObjects.set(t as Target, found.has(t));
  }
}
