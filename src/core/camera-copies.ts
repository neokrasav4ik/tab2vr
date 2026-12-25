// Pages with effects of their own (clouds, rain on the glass) copy the matrices of their camera for their shaders once a frame.
// When the picture is drawn for each eye, such a copy still holds the page's camera, and both eyes get the effect from there.
// Copies are noticed as the page makes them; while an eye is drawn, they hold that eye's numbers.
import type { Matrix4, Vector2, Vector3 } from 'three';
import type { PerspectiveCamera, Scene } from './three';

const SOURCES = ['matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse'] as const;
type Source = (typeof SOURCES)[number];
type View = Record<Source, Matrix4>;
/** What the page calculated: one of the camera's matrices in some frame, or something made of those. */
type Recipe = { key: Source; frame: number } | { a: Recipe; b: Recipe; size: number } | { inverse: Recipe; size: number }
  /** another view of the page's that looks the same way from beside its camera: `by` is what lies between the two in the world */
  | { beside: Matrix4 }
  /** a move by the camera's place: the page counts its world from there */
  | { from: 'camera' };
/** Where a point of the world is on the page's picture, 0..1. `down`: counted from the top. */
interface Spot { point: number[]; down: boolean; value: readonly [number, number]; frame: number }
type Target = Matrix4 | Vector3;
/** `place`: only where the matrix puts things. */
interface Copy { recipe: Recipe; place: boolean; frame: number; value: number[]; lasting: boolean }

const KEEP = 2; // frames: the page makes its copies again and again, anything older was a passing calculation
const LONGEST = 12; // steps of a recipe: a page that adds to the same matrix for ever is doing something else
const MOST = 64; // points of the world that a page turns into places on its picture: with more it is naming its things
const NEAR = 1e-9;
const sizeOf = (r: Recipe): number => ('size' in r ? r.size : 1);

const isMatrix = (t: Target): t is Matrix4 => 'elements' in t;
const read = (t: Target): number[] => (isMatrix(t) ? [...t.elements] : [t.x, t.y, t.z]);
const write = (t: Target, v: number[]): void => { if (isMatrix(t)) t.fromArray(v); else t.set(v[0]!, v[1]!, v[2]!); };
const same = (t: Target, v: number[]): boolean => {
  if (!isMatrix(t)) return t.x === v[0] && t.y === v[1] && t.z === v[2];
  return v.every((n, i) => t.elements[i] === n);
};

export class CameraCopies {
  private camera: PerspectiveCamera | null = null;
  private readonly copies = new Map<Target, Copy>();
  /** Matrices and places of objects follow the camera, not the eyes: a cockpit drawn "at each eye" would be flat. */
  private readonly ofObjects = new WeakMap<Target, boolean>();
  private readonly spots = new Map<Vector2, Spot>();
  private points: Array<{ point: number[]; x: number; y: number }> = [];
  private stopPairs: (() => void) | null = null;
  private pairsAsked = 0;
  private frame = 0;
  private watching = false;
  /** The view drawn last for each eye: that is the picture which effects with a memory have. */
  private readonly last: View[] = [];
  private readonly restore: Array<() => void> = [];

  /** The hooks stay in place for the whole session: changing three.js's classes every frame would slow the page down. */
  constructor(camera: PerspectiveCamera) {
    const self = this;
    const matrix = Object.getPrototypeOf(camera.matrixWorld) as Matrix4, vector = Object.getPrototypeOf(camera.position) as Vector3;
    const { copy, multiplyMatrices, invert, makeTranslation } = matrix, { setFromMatrixPosition, project } = vector;
    matrix.copy = function (this: Matrix4, m) {
      const from = self.watching ? self.recipeOf(m) : null;
      copy.call(this, m);
      if (from) self.note(this, from);
      return this;
    };
    matrix.multiplyMatrices = function (this: Matrix4, a, b) {
      const from = self.watching ? self.recipeOf(a) : null, by = from && (self.recipeOf(b) ?? self.beside(from, b));
      multiplyMatrices.call(this, a, b);
      if (from && by) self.note(this, { a: from, b: by, size: sizeOf(from) + sizeOf(by) });
      return this;
    };
    matrix.invert = function (this: Matrix4) {
      const from = self.watching ? self.recipeOf(this) : null;
      invert.call(this);
      if (from) self.note(this, { inverse: from, size: sizeOf(from) + 1 });
      return this;
    };
    matrix.makeTranslation = function (this: Matrix4, ...to: never[]) {
      (makeTranslation as (...a: never[]) => Matrix4).apply(this, to);
      if (self.watching && self.isCamerasPlace(this)) self.note(this, { from: 'camera' });
      return this;
    };
    vector.project = function (this: Vector3, c) {
      const point = self.watching && c === self.camera && self.points.length < MOST ? [this.x, this.y, this.z] : null;
      project.call(this, c);
      if (point) self.points.push({ point, x: this.x, y: this.y });
      return this;
    };
    vector.setFromMatrixPosition = function (this: Vector3, m) {
      setFromMatrixPosition.call(this, m);
      if (self.watching && m === self.camera!.matrixWorld) self.note(this, { key: 'matrixWorld', frame: self.frame }, true);
      return this;
    };
    this.restore.push(() => { Object.assign(matrix, { copy, multiplyMatrices, invert, makeTranslation }); Object.assign(vector, { setFromMatrixPosition, project }); });
  }

  /** The page starts its frame. */
  watch(camera: PerspectiveCamera): void {
    this.camera = camera;
    this.frame++;
    for (const [t, c] of this.copies) if (this.frame - c.frame > KEEP) this.copies.delete(t);
    for (const [t, s] of this.spots) if (this.frame - s.frame > KEEP) this.spots.delete(t);
    this.points = [];
    this.watching = true;
  }

  pause(): void { this.watching = false; }

  /** The page has not drawn in this frame, its last picture is drawn once more: what it calculated for that is still what is now. */
  skipped(): void { this.frame--; }

  /**
   * The camera already looks through an eye. A copy made in an earlier frame is the page's previous view, for effects that
   * reuse their last picture; each eye has a memory of its own, so that is what this eye saw last.
   * The returned function gives the page its own numbers back.
   */
  toEye(camera: PerspectiveCamera, scene: Scene | null, eye: number): () => void {
    const { watching } = this;
    this.watching = false;
    const now = Object.fromEntries(SOURCES.map((k) => [k, camera[k].clone()])) as View;
    const before = this.last[eye] ?? now;
    if (scene) { this.findObjects(scene); this.hearPairs(scene); }
    const changed: Array<[Target, number[]]> = [];
    // The page may have gone on calculating with its copy: then it is something else by now.
    for (const [t, c] of this.copies) {
      if (this.ofObjects.get(t) !== false || !same(t, c.value)) continue;
      changed.push([t, c.value]);
      const m = this.made(c.recipe, now, before);
      if (c.place) (t as Vector3).setFromMatrixPosition(m); else (t as Matrix4).copy(m);
    }
    const spots: Array<[Vector2, readonly [number, number]]> = [];
    for (const [t, { point: [x, y, z], down, value }] of this.spots) {
      if (t.x !== value[0] || t.y !== value[1]) continue;
      const e = now.projectionMatrix.clone().multiply(now.matrixWorldInverse).elements;
      const at = (i: number): number => e[i]! * x! + e[i + 4]! * y! + e[i + 8]! * z! + e[i + 12]!, w = at(3) || 1, up = at(1) / w / 2;
      spots.push([t, value]);
      t.x = at(0) / w / 2 + 0.5; t.y = down ? 0.5 - up : 0.5 + up;
    }
    return () => {
      for (const [t, v] of changed) write(t, v);
      for (const [t, v] of spots) { t.x = v[0]; t.y = v[1]; }
      this.last[eye] = now;
      this.watching = watching; // some pages save their matrices after the picture
    };
  }

  dispose(): void {
    this.watching = false;
    for (const f of this.restore.splice(0)) f();
    this.stopPairs?.();
    this.copies.clear();
    this.spots.clear();
  }

  /** The same of what an eye sees now and what it saw before. */
  private made(r: Recipe, now: View, before: View): Matrix4 {
    if ('key' in r) return (r.frame >= this.frame ? now : before)[r.key].clone();
    if ('beside' in r) return now.matrixWorldInverse.clone().multiply(r.beside);
    if ('from' in r) { const { elements: e } = now.matrixWorld; return now.matrixWorld.clone().identity().setPosition(e[12]!, e[13]!, e[14]!); }
    if ('inverse' in r) return this.made(r.inverse, now, before).invert();
    const a = this.made(r.a, now, before);
    return a.multiplyMatrices(a, this.made(r.b, now, before));
  }

  private source(m: Matrix4): Source | null {
    const c = this.camera!;
    return SOURCES.find((k) => c[k] === m) ?? null;
  }

  /** The camera where the page has put it: its matrix may still be the last frame's. */
  private placed(): Matrix4 {
    const c = this.camera!, m = c.matrixWorld.clone();
    return c.parent || !c.matrixAutoUpdate ? m : m.compose(c.position, c.quaternion, c.scale);
  }

  private isCamerasPlace(m: Matrix4): boolean {
    const c = this.camera!, e = m.elements, w = c.matrixWorld.elements, own = !c.parent && c.matrixAutoUpdate;
    return e[12] === (own ? c.position.x : w[12]) && e[13] === (own ? c.position.y : w[13]) && e[14] === (own ? c.position.z : w[14]) && !!(e[12] || e[13] || e[14]);
  }

  /**
   * The page multiplies its lens with a view that is not its camera's, but looks the same way: where the camera was a moment ago,
   * worked out from its speed, for a blur of motion. Null: it looks elsewhere (a mirror, a light).
   */
  private beside(lens: Recipe, view: Matrix4): Recipe | null {
    if (!('key' in lens) || lens.key !== 'projectionMatrix' || !isMatrix(view)) return null;
    const by = this.placed().multiply(view), e = by.elements;
    for (let i = 0; i < 12; i++) if (!(Math.abs(e[i]! - (i % 5 ? 0 : 1)) < 0.05)) return null;
    return { beside: by };
  }

  /** Pairs of numbers have a class of their own; the camera has none, but lamps and surfaces do. */
  private hearPairs(scene: Scene): void {
    if (this.stopPairs || this.pairsAsked++ % 60) return;
    scene.traverse((o) => {
      const { shadow, material } = o as unknown as { shadow?: { mapSize?: Vector2 }; material?: { normalScale?: Vector2 } };
      this.hear(shadow?.mapSize ?? material?.normalScale);
    });
  }

  /** Any pair of numbers of the page's three.js: with it we notice where the page writes down a place on its picture. */
  hear(pair?: Vector2): void {
    if (this.stopPairs || !pair?.isVector2) return;
    const self = this, proto = Object.getPrototypeOf(pair) as Vector2, { set } = proto;
    proto.set = function (this: Vector2, x, y) {
      set.call(this, x, y);
      if (self.watching && self.points.length) self.noteSpot(this);
      return this;
    };
    this.stopPairs = () => { proto.set = set; };
  }

  private noteSpot(t: Vector2): void {
    const { x, y } = t, p = this.points.find((q) => Math.abs(q.x / 2 + 0.5 - x) < NEAR && Math.abs(Math.abs(y - 0.5) - Math.abs(q.y / 2)) < NEAR);
    if (p) this.spots.set(t, { point: p.point, down: (y - 0.5) * p.y <= 0, value: [x, y], frame: this.frame });
  }

  /** How the page made what is in there now. Null: without its camera. */
  private recipeOf(m: Matrix4): Recipe | null {
    const key = this.source(m);
    if (key) return { key, frame: this.frame };
    const c = this.copies.get(m);
    return c && !c.place && same(m, c.value) ? c.recipe : null;
  }

  private note(target: Target, recipe: Recipe, place = false): void {
    if (sizeOf(recipe) > LONGEST || (isMatrix(target) && this.source(target))) return; // or the camera's own
    this.copies.set(target, { recipe, place, frame: this.frame, value: read(target), lasting: this.copies.has(target) });
  }

  private findObjects(scene: Scene): void {
    // Something new every frame is a passing calculation, not worth a walk through the scene.
    const unknown = [...this.copies].filter(([t, c]) => c.lasting && !this.ofObjects.has(t)).map(([t]) => t);
    if (!unknown.length) return;
    const found = new Set<unknown>();
    scene.traverse((o) => { found.add(o.matrix).add(o.matrixWorld).add(o.modelViewMatrix).add(o.position); });
    for (const t of unknown) this.ofObjects.set(t, found.has(t));
  }
}
