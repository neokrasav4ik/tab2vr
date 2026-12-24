// Pages with effects of their own (clouds, rain on the glass) copy the matrices of their camera for their shaders once a frame.
// When the picture is drawn for each eye, such a copy still holds the page's camera, and both eyes get the effect from there.
// Copies are noticed as the page makes them; while an eye is drawn, they hold that eye's numbers.
import type { Matrix4, Vector3 } from 'three';
import type { PerspectiveCamera, Scene } from './three';

const SOURCES = ['matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse'] as const;
type Source = (typeof SOURCES)[number];
type View = Record<Source, Matrix4>;
/** What the page calculated: one of the camera's matrices, a product of two, or the camera's place. */
type Recipe = readonly [Source] | readonly [Source, Source] | 'position';
type Target = Matrix4 | Vector3;
interface Copy { recipe: Recipe; frame: number; value: number[]; lasting: boolean }

const KEEP = 2; // frames: the page makes its copies again and again, anything older was a passing calculation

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
    const { copy, multiplyMatrices } = matrix, { setFromMatrixPosition } = vector;
    matrix.copy = function (this: Matrix4, m) {
      copy.call(this, m);
      if (self.watching) self.copied(this, m);
      return this;
    };
    matrix.multiplyMatrices = function (this: Matrix4, a, b) {
      const from = self.watching ? self.source(a) : null, by = from && self.source(b);
      multiplyMatrices.call(this, a, b);
      if (from && by) self.note(this, [from, by], self.frame);
      return this;
    };
    vector.setFromMatrixPosition = function (this: Vector3, m) {
      setFromMatrixPosition.call(this, m);
      if (self.watching && m === self.camera!.matrixWorld) self.note(this, 'position', self.frame);
      return this;
    };
    this.restore.push(() => { Object.assign(matrix, { copy, multiplyMatrices }); vector.setFromMatrixPosition = setFromMatrixPosition; });
  }

  /** The page starts its frame. */
  watch(camera: PerspectiveCamera): void {
    this.camera = camera;
    this.frame++;
    for (const [t, c] of this.copies) if (this.frame - c.frame > KEEP) this.copies.delete(t);
    this.watching = true;
  }

  pause(): void { this.watching = false; }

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
      const view = c.frame === this.frame ? now : before;
      if (c.recipe === 'position') (t as Vector3).setFromMatrixPosition(view.matrixWorld);
      else if (c.recipe.length === 2) (t as Matrix4).multiplyMatrices(view[c.recipe[0]], view[c.recipe[1]]);
      else (t as Matrix4).copy(view[c.recipe[0]]);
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

  private source(m: Matrix4): Source | null {
    const c = this.camera!;
    return SOURCES.find((k) => c[k] === m) ?? null;
  }

  private copied(target: Matrix4, from: Matrix4): void {
    const source = this.source(from);
    if (source) return this.note(target, [source], this.frame);
    const c = this.copies.get(from);
    if (c && same(from, c.value)) this.note(target, c.recipe, c.frame);
  }

  private note(target: Target, recipe: Recipe, frame: number): void {
    if (isMatrix(target) && this.source(target)) return; // the camera's own
    this.copies.set(target, { recipe, frame, value: read(target), lasting: this.copies.has(target) });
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
