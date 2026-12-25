// Pages with effects of their own (clouds, rain on the glass) copy the matrices of their camera for their shaders once a frame.
// When the picture is drawn for each eye, such a copy still holds the page's camera, and both eyes get the effect from there.
// Copies are noticed as the page makes them; while an eye is drawn, they hold that eye's numbers.
import type { Matrix4, Vector3 } from 'three';
import type { PerspectiveCamera, Scene } from './three';

const SOURCES = ['matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse'] as const;
type Source = (typeof SOURCES)[number];
type View = Record<Source, Matrix4>;
/** What the page calculated: one of the camera's matrices in some frame, or something made of those. */
type Recipe = { key: Source; frame: number } | { a: Recipe; b: Recipe; size: number } | { inverse: Recipe; size: number };
type Target = Matrix4 | Vector3;
/** `place`: only where the matrix puts things. */
interface Copy { recipe: Recipe; place: boolean; frame: number; value: number[]; lasting: boolean }

const KEEP = 2; // frames: the page makes its copies again and again, anything older was a passing calculation
const LONGEST = 12; // steps of a recipe: a page that adds to the same matrix for ever is doing something else
const sizeOf = (r: Recipe): number => ('key' in r ? 1 : r.size);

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
  private frame = 0;
  private watching = false;
  /** The view drawn last for each eye: that is the picture which effects with a memory have. */
  private readonly last: View[] = [];
  private readonly restore: Array<() => void> = [];

  /** The hooks stay in place for the whole session: changing three.js's classes every frame would slow the page down. */
  constructor(camera: PerspectiveCamera) {
    const self = this;
    const matrix = Object.getPrototypeOf(camera.matrixWorld) as Matrix4, vector = Object.getPrototypeOf(camera.position) as Vector3;
    const { copy, multiplyMatrices, invert } = matrix, { setFromMatrixPosition } = vector;
    matrix.copy = function (this: Matrix4, m) {
      const from = self.watching ? self.recipeOf(m) : null;
      copy.call(this, m);
      if (from) self.note(this, from);
      return this;
    };
    matrix.multiplyMatrices = function (this: Matrix4, a, b) {
      const from = self.watching ? self.recipeOf(a) : null, by = from && self.recipeOf(b);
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
    vector.setFromMatrixPosition = function (this: Vector3, m) {
      setFromMatrixPosition.call(this, m);
      if (self.watching && m === self.camera!.matrixWorld) self.note(this, { key: 'matrixWorld', frame: self.frame }, true);
      return this;
    };
    this.restore.push(() => { Object.assign(matrix, { copy, multiplyMatrices, invert }); vector.setFromMatrixPosition = setFromMatrixPosition; });
  }

  /** The page starts its frame. */
  watch(camera: PerspectiveCamera): void {
    this.camera = camera;
    this.frame++;
    for (const [t, c] of this.copies) if (this.frame - c.frame > KEEP) this.copies.delete(t);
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
    if (scene) this.findObjects(scene);
    const changed: Array<[Target, number[]]> = [];
    // The page may have gone on calculating with its copy: then it is something else by now.
    for (const [t, c] of this.copies) {
      if (this.ofObjects.get(t) !== false || !same(t, c.value)) continue;
      changed.push([t, c.value]);
      const m = this.made(c.recipe, now, before);
      if (c.place) (t as Vector3).setFromMatrixPosition(m); else (t as Matrix4).copy(m);
    }
    return () => {
      for (const [t, v] of changed) write(t, v);
      this.last[eye] = now;
      this.watching = watching; // some pages save their matrices after the picture
    };
  }

  dispose(): void {
    this.watching = false;
    for (const f of this.restore.splice(0)) f();
    this.copies.clear();
  }

  /** The same of what an eye sees now and what it saw before. */
  private made(r: Recipe, now: View, before: View): Matrix4 {
    if ('key' in r) return (r.frame >= this.frame ? now : before)[r.key].clone();
    if ('inverse' in r) return this.made(r.inverse, now, before).invert();
    const a = this.made(r.a, now, before);
    return a.multiplyMatrices(a, this.made(r.b, now, before));
  }

  private source(m: Matrix4): Source | null {
    const c = this.camera!;
    return SOURCES.find((k) => c[k] === m) ?? null;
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
