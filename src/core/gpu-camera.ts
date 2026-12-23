// Pages that draw with WebGPU themselves: their camera is known only from the numbers they hand to the graphics card.
// It is recognised by its shape (a view-projection matrix), and what the page made out of it by its value. No names, no places.

export type Vec = readonly [number, number, number];
type Numbers = ArrayLike<number>;

/** Where something stands and looks, in the page's world. */
export interface Pose { right: Vec; up: Vec; forward: Vec; at: Vec }
/** clip x = sx * right + ox * forward, the same for y; clip z = a * forward + b; clip w = forward */
export interface Lens { sx: number; ox: number; sy: number; oy: number; a: number; b: number }
export interface PageCamera extends Pose, Lens {}

export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const add = (...v: Vec[]): Vec => v.reduce<Vec>((s, a) => [s[0] + a[0], s[1] + a[1], s[2] + a[2]], [0, 0, 0]);
const length = (a: Vec): number => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec): Vec => scale(a, 1 / (length(a) || 1));

const UNEVEN = 0.6; // how far off the middle a page's own lens may look: more than any trick of anti-aliasing needs

/** The camera of a column-major view-projection matrix at `i`, or null if it is something else (a shadow's, a model's). */
export function readCamera(m: Numbers, i = 0): PageCamera | null {
  const F: Vec = [m[i + 3]!, m[i + 7]!, m[i + 11]!];
  if (!(Math.abs(dot(F, F) - 1) < 4e-3)) return null; // most numbers end here
  for (let k = 0; k < 16; k++) if (!Number.isFinite(m[i + k]!)) return null;
  const row = (r: number): Vec => [m[i + r]!, m[i + 4 + r]!, m[i + 8 + r]!];
  const X = row(0), Y = row(1), Z = row(2);
  const ox = dot(X, F), oy = dot(Y, F), a = dot(Z, F);
  const x = add(X, scale(F, -ox)), y = add(Y, scale(F, -oy));
  const sx = length(x), sy = length(y);
  if (sx < 0.1 || sy < 0.1 || sx > 60 || sy > 60 || Math.abs(ox) > UNEVEN || Math.abs(oy) > UNEVEN) return null;
  if (Math.abs(dot(x, y)) > 3e-3 * sx * sy || length(add(Z, scale(F, -a))) > 3e-3) return null;
  const right = scale(x, 1 / sx), up = scale(y, 1 / sy), w = m[i + 15]!;
  const px = -(m[i + 12]! - ox * w) / sx, py = -(m[i + 13]! - oy * w) / sy;
  return { right, up, forward: F, at: add(scale(right, px), scale(up, py), scale(F, -w)), sx, sy, ox, oy, a, b: m[i + 14]! - a * w };
}

/** Pages with a handed world of either kind: forward is where the picture goes into the screen. */
export const isRightHanded = (p: Pose): boolean => dot(cross(p.right, p.up), p.forward) < 0;

/** How wide an eye of the headset sees. Near and far stay the page's: its shaders read distances from its depth. */
export function lensOfEye(projection: Numbers, page: Lens): Lens {
  return { sx: projection[0]!, ox: -projection[8]!, sy: projection[5]!, oy: -projection[9]!, a: page.a, b: page.b };
}

const fromRows = (rows: ReadonlyArray<readonly number[]>): Float64Array => {
  const m = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) m[c * 4 + r] = rows[r]![c]!;
  return m;
};
const plane = (v: Vec, at: Vec, k = 1): number[] => [v[0] * k, v[1] * k, v[2] * k, -dot(v, at) * k];

/** A plane that ends the view on one side: in view is where dot(normal, p) + d >= 0. */
export type Side = readonly [x: number, y: number, z: number, d: number];

export function sidesOf(c: PageCamera): Side[] {
  const side = (v: Vec, s: number, o: number): Side => {
    const n = add(scale(c.forward, 1 - o), scale(v, -s));
    return [...n, -dot(n, c.at)];
  };
  return [side(c.right, c.sx, c.ox), side(c.right, -c.sx, -c.ox), side(c.up, c.sy, c.oy), side(c.up, -c.sy, -c.oy)];
}

/** Does a box (its middle and half its size) reach into the view? Now and then it says so for one that just misses a corner. */
export function reaches(sides: readonly Side[], x: number, y: number, z: number, ex: number, ey: number, ez: number): boolean {
  return sides.every(([a, b, c, d]) => a * x + b * y + c * z + d + Math.abs(a) * ex + Math.abs(b) * ey + Math.abs(c) * ez >= 0);
}

/** Everything pages make out of a camera. `z`: 1 or -1, which way the page's camera space goes. */
export const MATRICES = ['viewProjection', 'viewProjectionInverse', 'view', 'viewInverse', 'projection', 'projectionInverse', 'turnedView', 'turnedViewInverse', 'turnedProjection', 'turnedProjectionInverse'] as const;
export type MatrixKind = (typeof MATRICES)[number];
export const VECTORS = ['at', 'right', 'up', 'forward', 'back'] as const;
export type VectorKind = (typeof VECTORS)[number];
export type Matrices = Record<MatrixKind, Float64Array>;

export function matricesOf(c: PageCamera): Matrices {
  const { right, up, forward, at, sx, sy, ox, oy, a, b } = c;
  const x = plane(right, at), y = plane(up, at), w = plane(forward, at), one = [0, 0, 0, 1];
  const mix = (p: number[], k: number, q: number[], n: number) => p.map((v, i) => v * k + q[i]! * n);
  const viewProjection = fromRows([mix(x, sx, w, ox), mix(y, sy, w, oy), w.map((v, i) => v * a + (i === 3 ? b : 0)), w]);
  const side = (s: 1 | -1) => {
    const view = fromRows([x, y, w.map((v) => v * s), one]);
    const projection = fromRows([[sx, 0, ox * s, 0], [0, sy, oy * s, 0], [0, 0, a * s, b], [0, 0, s, 0]]);
    return { view, projection, viewInverse: invert(view), projectionInverse: invert(projection) };
  };
  const usual = side(-1), turned = side(1);
  return {
    viewProjection, viewProjectionInverse: invert(viewProjection), ...usual,
    turnedView: turned.view, turnedViewInverse: turned.viewInverse, turnedProjection: turned.projection, turnedProjectionInverse: turned.projectionInverse,
  };
}

export function vectorOf(c: Pose, kind: VectorKind): Vec { return kind === 'back' ? scale(c.forward, -1) : c[kind]; }

/** NaN everywhere if there is no inverse. */
export function invert(m: Numbers): Float64Array {
  const a = Array.from({ length: 4 }, (_, r) => Array.from({ length: 8 }, (_, c) => (c < 4 ? m[c * 4 + r]! : c - 4 === r ? 1 : 0)));
  for (let i = 0; i < 4; i++) {
    let p = i;
    for (let r = i + 1; r < 4; r++) if (Math.abs(a[r]![i]!) > Math.abs(a[p]![i]!)) p = r;
    [a[i], a[p]] = [a[p]!, a[i]!];
    const d = a[i]![i]!;
    for (let c = 0; c < 8; c++) a[i]![c]! /= d || NaN;
    for (let r = 0; r < 4; r++) if (r !== i) { const k = a[r]![i]!; for (let c = 0; c < 8; c++) a[r]![c]! -= k * a[i]![c]!; }
  }
  return fromRows(a.map((r) => r.slice(4)));
}

/** Are these 16 numbers that matrix? The page keeps them with less precision than we calculate. */
export function isMatrix(m: Numbers, i: number, want: Numbers): boolean {
  for (let c = 0; c < 4; c++) {
    let size = 0;
    for (let r = 0; r < 4; r++) size = Math.max(size, Math.abs(want[c * 4 + r]!));
    // A column at a time: in an inverse the last one is far bigger than the others.
    for (let r = 0; r < 4; r++) if (!(Math.abs(m[i + c * 4 + r]! - want[c * 4 + r]!) <= 2e-3 * Math.max(size, 1e-3))) return false;
  }
  return true;
}

export function isVector(m: Numbers, i: number, v: Vec, tolerance: number): boolean {
  return Math.abs(m[i]! - v[0]) <= tolerance && Math.abs(m[i + 1]! - v[1]) <= tolerance && Math.abs(m[i + 2]! - v[2]) <= tolerance;
}

/** Where a direction goes in the picture: x and y, each before the division by the last one. */
export const rowsOf = (viewProjection: Numbers): Vec[] => [0, 1, 3].map((r) => [viewProjection[r]!, viewProjection[4 + r]!, viewProjection[8 + r]!]);
const isRows = (m: Numbers, i: number, viewProjection: Numbers): boolean => rowsOf(viewProjection).every((v, k) => isVector(m, i + k * 4, v, 1e-3 * (1 + length(v))));

/** What shaders build rays from: ahead + x * right + y * up, with x and y from -1 to 1 across the picture. */
export const raysOf = (c: PageCamera): Vec[] => [scale(c.right, 1 / c.sx), scale(c.up, 1 / c.sy), middleOf(c)];
const isRays = (m: Numbers, i: number, c: PageCamera): boolean => [scale(c.right, 1 / c.sx), scale(c.up, 1 / c.sy), c.forward].every((v, k) => isVector(m, i + k * 4, v, 1e-4 * (1 + length(v))));

/** 90 degrees both ways: the rows are the camera's own directions then, and so are the rays, which say where it looks now. */
const isSquare = (c: Lens): boolean => Math.abs(c.sx - 1) < 2e-3 && Math.abs(c.sy - 1) < 2e-3;

/** Zeros, and directions along an axis, are everywhere: that they are equal says nothing. */
export function isTelling(v: Vec): boolean { return v.filter((n) => Math.abs(n) > 1e-2).length >= 2; }

const toleranceOf = (kind: VectorKind, v: Vec): number => (kind === 'at' ? 1e-4 * (1 + length(v)) : 1e-4);

interface Place { kind: VectorKind; /** values of the camera's vector that it has followed */ seen: Vec[]; wrong: boolean }

/** Something the page made out of its camera: `at` counts numbers from the start of the data. `before`: the camera of its last frame. */
export interface Spot {
  /** `rows`: three vectors, 4 numbers apart, that turn a direction into a place in the picture: what a page looks up an older picture with.
   * `rays`: the way back, right and up as long as half the picture at a distance of 1, and forward. */
  at: number; kind: MatrixKind | VectorKind | 'rows' | 'rays'; before: boolean;
  /** the number after the vector is half the width (`right`) or height (`up`) of the view at a distance of 1 */
  wide?: boolean;
}

/** Shaders that build rays from forward + right * x + up * y, with x and y from -1 to 1, need a forward through the middle of
 * the picture. An eye of the headset doesn't look there. */
export function middleOf(c: PageCamera): Vec { return add(c.forward, scale(c.right, -c.ox / c.sx), scale(c.up, -c.oy / c.sy)); }

/** Data of a profile, for pages where the usual guess is wrong. Places are numbers (4 bytes) from the start of the buffer. */
export interface CameraPlaces {
  /** size of the buffer with the camera, bytes */
  size: number;
  /** where its view-projection matrix is */
  matrix?: number;
  /** where the camera's position is; nowhere else then */
  eye?: number[];
}

const sameVector = (a: Vec, b: Vec): boolean => length(add(a, scale(b, -1))) < 1e-2;

/**
 * Knows where in the page's buffers its camera is. A vector that once was equal to the camera's by chance does not follow it
 * when it moves, and is left alone from then on.
 */
export class CameraFinder {
  /** size of the buffer + place → what is there */
  private readonly places = new Map<string, Place>();
  /** the same for the main matrix */
  private readonly mains = new Map<string, number>();

  constructor(private readonly known?: CameraPlaces) {}

  /** Sizes of buffers that have held a camera. */
  readonly sizes = new Set<number>();
  /** For the report: what has been found. */
  get found(): string[] {
    return [
      ...[...this.mains.keys()].map((k) => k + ' matrix'),
      ...[...this.places].filter(([, p]) => !p.wrong && p.seen.length > 1).map(([k, p]) => k + ' ' + p.kind),
    ];
  }

  /** The page's camera in this data, if its picture has this shape. `from`: where the data starts in its buffer, numbers. */
  camera(data: Numbers, from: number, size: number, aspect: number): { camera: PageCamera; key: string } | null {
    const { known } = this;
    if (known && known.matrix !== undefined && known.size !== size) return null;
    for (let i = (4 - (from % 4)) % 4; i + 16 <= data.length; i += 4) {
      if (known?.matrix !== undefined && from + i !== known.matrix) continue;
      const camera = readCamera(data, i);
      if (!camera || !(Math.abs(camera.sy / camera.sx / aspect - 1) < 0.02)) continue;
      return { camera, key: size + 'b@' + (from + i) };
    }
    return null;
  }

  /** This one was the player's view. */
  confirm(key: string): void {
    this.mains.set(key, (this.mains.get(key) ?? 0) + 1);
    this.sizes.add(parseInt(key, 10));
  }
  /** How often that place has held the player's view. */
  trust(key: string): number { return this.mains.get(key) ?? 0; }

  /** `vectors`: whether they can be told from this data: it is of the same moment as the camera. */
  spots(data: Numbers, from: number, size: number, now: PageCamera, before: PageCamera | null, vectors = true): Spot[] {
    const out: Spot[] = [];
    const cameras = [{ c: now, m: this.matrices(now), before: false }];
    // Another view in the same place: the page draws a mirror or a map with the same shaders. Its vectors are of that view.
    const main = [...this.mains.keys()].filter((k) => parseInt(k, 10) === size).map((k) => +k.slice(k.indexOf('@') + 1) - from).find((i) => i >= 0 && i + 16 <= data.length);
    if (main !== undefined && !isMatrix(data, main, cameras[0]!.m.viewProjection)) vectors = false;
    if (before && !samePose(before, now)) cameras.push({ c: before, m: this.matrices(before), before: true });
    for (let i = (4 - (from % 4)) % 4; i + 3 <= data.length; i += 4) {
      let found: Spot | null = null;
      if (i + 16 <= data.length) for (const o of cameras) {
        const kind = MATRICES.find((k) => isMatrix(data, i, o.m[k]));
        if (kind) { found = { at: i, kind, before: o.before }; break; }
      }
      if (found) { out.push(found); i += 12; continue; }
      if (i + 11 <= data.length && cameras.some((o) => !isSquare(o.c) && isRows(data, i, o.m.viewProjection))) { out.push({ at: i, kind: 'rows', before: true }); i += 8; continue; }
      if (i + 11 <= data.length && !isSquare(now) && isRays(data, i, now)) { out.push({ at: i, kind: 'rays', before: false }); i += 8; continue; }
      const kind = vectors && this.vector(data, i, from + i, size, now);
      if (!kind) continue;
      const half = kind === 'right' ? 1 / now.sx : kind === 'up' ? 1 / now.sy : 0;
      out.push({ at: i, kind, before: false, ...(half && i + 3 < data.length && Math.abs(data[i + 3]! / half - 1) < 1e-4 && { wide: true }) });
    }
    return out;
  }

  private last: Array<{ c: PageCamera; m: Matrices }> = [];
  private matrices(c: PageCamera): Matrices {
    let known = this.last.find((o) => o.c === c);
    if (!known) { known = { c, m: matricesOf(c) }; this.last = [known, ...this.last.slice(0, 1)]; }
    return known.m;
  }

  private vector(data: Numbers, i: number, place: number, size: number, now: PageCamera): VectorKind | null {
    const { eye } = this.known ?? {};
    if (eye && this.known!.size === size) { if (eye.includes(place)) return 'at'; }
    const key = size + 'b@' + place;
    const known = this.places.get(key);
    if (known?.wrong) return null;
    if (known) {
      const v = vectorOf(now, known.kind);
      if (!isVector(data, i, v, toleranceOf(known.kind, v))) { known.wrong = true; return null; }
      if (known.seen.length < 2 && !known.seen.some((s) => sameVector(s, v))) known.seen.push(v);
      return known.kind;
    }
    for (const kind of VECTORS) {
      if (kind === 'at' && eye) continue;
      const v = vectorOf(now, kind);
      if (!isTelling(v) || !isVector(data, i, v, toleranceOf(kind, v))) continue;
      this.places.set(key, { kind, seen: [v], wrong: false });
      return kind;
    }
    return null;
  }
}

function samePose(a: PageCamera, b: PageCamera): boolean {
  return (['right', 'up', 'forward', 'at'] as const).every((k) => a[k].every((n, i) => n === b[k][i])) && a.sx === b.sx && a.sy === b.sy && a.ox === b.ox && a.oy === b.oy;
}

/** Where it stands and looks in a world like that of three.js: up is y, and the hands are the usual ones. */
export function usualPlace(p: Pose, up: Vec): { pos: Vec; dir: Vec; roll: number } {
  const s = up[1] + up[2] < 0 ? -1 : 1, isZ = up[2] !== 0, side = isRightHanded(p) ? 1 : -1;
  const turned = ([x, y, z]: Vec): Vec => (isZ ? [x * side, z * s, -y * s] : [x * side, y * s, z * s]);
  return { pos: turned(p.at), dir: turned(p.forward), roll: Math.atan2(turned(p.right)[1], turned(p.up)[1]) };
}

/** Which way is up in the page's world: some have y there, some z. A camera hardly ever leans to the side. */
export class UpAxis {
  private n = 0;
  private readonly lean = [0, 0];
  private readonly rise = [0, 0];
  private readonly sign = [0, 0];

  add({ right, up }: Pose): void {
    this.n++;
    [1, 2].forEach((axis, k) => {
      this.lean[k]! += Math.abs(right[axis]!);
      this.rise[k]! += Math.abs(up[axis]!);
      this.sign[k]! += up[axis]!;
    });
  }
  get axis(): Vec {
    const [y, z] = this.lean.map((s) => s / (this.n || 1)) as [number, number];
    const isZ = Math.abs(y - z) > 0.03 ? z < y : this.rise[1]! > this.rise[0]!;
    const s = this.sign[isZ ? 1 : 0]! < 0 ? -1 : 1;
    return isZ ? [0, 0, s] : [0, s, 0];
  }
}
