// Pages that show their world at a slant with a camera without perspective, as many games about building, farming and puzzles do. The world itself has
// depth like any other, only that camera has no place to stand in: everything in its picture is equally near. So the player gets one that has. It looks
// the same way at the same middle, from as far as makes what lies there just as large in the picture. The page goes on with its own camera: outside VR
// nothing changes, and what it looks up under the mouse is still what is seen there.
//
// How far off that middle is, the page's picture does not say: it would be the same with everything twice as near. The camera may even stand in the
// midst of its world, and see what is behind it. So rays go down from all over the picture, and tell how high the things lie that it shows. That
// height stays while the page moves its camera about: a player who went up and down with every roof under the middle would get sick.
import type { OrthographicCamera, PerspectiveCamera, Scene } from 'three';
import { meets } from './from-above';
import { baseCtor, type WebGLRenderer } from './three';
import { isZ } from './world-up';

type Numbers = { elements: ArrayLike<number> };
type V3 = [number, number, number];
interface Flat { matrixWorld: Numbers; projectionMatrix: Numbers; near: number; far: number; up?: { x: number; y: number; z: number } }
/** In units of the page. `middle`: what is in the middle of the picture; `away`: how far from it the player's camera is. */
export interface Stand { middle: V3; away: number; width: number; height: number }

const HALF = Math.tan((25 * Math.PI) / 180); // of the lens: about as much as a window on the PC is of what somebody sees
/** The sine of how steeply it looks down. Gauges, menus and games on a plane look straight ahead, a map straight down. */
const LEAST = 0.15, MOST = 0.985;
const GUESS = 2; // heights of the picture: a camera that looks down at no ground
/** Where the rays go down, in halves of the picture. */
const SPOTS = [[0, 0], [-0.5, 0], [0.5, 0], [0, 0.5], [0, -0.5], [-0.4, 0.4], [0.4, -0.4]] as const;
/** Of the way to the player: what stands up from the middle may come so near to him. */
const ROOM = 0.6;
const EVERY = 1000, LEAST_MS = 1, APART = 5; // ms: between two looks, of a frame for a look, between two bites of it
/** Of the way to the middle: so much nearer or further is another place, and not only another roof; and two looks that say the same. */
const ELSEWHERE = 0.5, SAME = 0.15;
/** Looks in a row that all say so. Roofs lie above the ground, and nothing much below it; and when the page's camera has gone up as far as the ground
 * has, both know it. But ground that is only higher than before may be the roofs of a town, until the player should be through. As long as the page
 * stays where it is, a look tells nothing new: it counts for a quarter. */
const SOON = 2, LATE = 8, AGAIN = 0.25;

/** What the rays have found, in units of the page. `level`: how high the ground lies; `top`: how high the thing is that the middle of the picture shows.
 * What stands beside that may be nearer to the player than the middle is: the page sees the middle, so nothing is in the way from there to him. */
export interface Ground { level: number; top: number }
interface Met { height: number; middle?: boolean }
/** Among tall houses most rays may end on a roof: the ground is what lies low, but not a single hole. And it is no higher than it was, as long as a
 * ray still meets it there, give or take `about`: otherwise a player who goes through a town is thrown up and down with every roof. */
export function groundOf(met: readonly Met[], was = Infinity, about = 0): Ground | null {
  if (!met.length) return null;
  const sorted = met.map((m) => m.height).sort((a, b) => a - b), low = sorted[sorted.length >> 2]!;
  const level = low > was && sorted.some((h) => Math.abs(h - was) <= about) ? was : low;
  return { level, top: Math.max(level, met.find((m) => m.middle)?.height ?? level) };
}

/** Which way is up in the world of this camera: 1, y, or 2, z. A camera that is told of z, and stands upright and looks down that way, can't do so with y
 * up: there it would be upside down, or look up. */
export function tallOf({ up, matrixWorld: { elements: e } }: Pick<Flat, 'up' | 'matrixWorld'>): 1 | 2 { return up && isZ({ up }) && e[6]! > 0 && e[10]! > LEAST ? 2 : 1; }

/** Null: this camera shows no world at a slant, or not one for a picture of these `shapes`, as a lamp's view of its shadows. `closer`: see `Known`. */
export function standOf(camera: Flat, shapes: readonly number[], ground: Ground = { level: 0, top: 0 }, closer = 1): Stand | null {
  const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, tall = tallOf(camera), down = e[8 + tall]!;
  if (p[15] !== 1 || !(down > LEAST && down < MOST) || e[4 + tall]! <= 0) return null;
  const width = 2 / p[0]!, height = 2 / p[5]!;
  if (!(width > 0 && height > 0) || !shapes.some((s) => Math.abs(width / height / s - 1) <= 0.02)) return null;
  const from = placeIn(camera, 0, 0), way = (from[tall] - ground.level) / down;
  const far = way > camera.near && way < camera.far ? way : Math.max(camera.near, 0) + height * GUESS;
  return { middle: from.map((v, k) => v - e[8 + k]! * far) as V3, away: Math.max((height * closer) / 2 / HALF, (ground.top - ground.level) / down / ROOM), width, height };
}

/** Where the camera's plane is that a spot of its picture, -1..1, looks from. */
function placeIn(camera: Flat, x: number, y: number): V3 {
  const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, right = (x - p[12]!) / p[0]!, up = (y - p[13]!) / p[5]!;
  return [0, 1, 2].map((k) => e[12 + k]! + e[k]! * right + e[4 + k]! * up) as V3;
}

interface Known {
  /** What the camera showed the last time; and, while the picture is narrower than it was, what it showed right before that: a page that wants as much
   * beside the middle as on a wide window shows more above and below it instead. To the player, who can look around, all would only be further away than
   * on the flat screen, so he stands `closer` by as much. */
  saw: { shape: number; height: number } | null; wide: { shape: number; height: number } | null; closer: number;
  own: PerspectiveCamera; stand: Stand | null; scene: Scene | null; ground: Ground | null; next: Ground | null;
  /** Which way the last looks say that all has gone, and how many of them; how high the page's camera was when the ground was found, and where at the last look. */
  way: number; looks: number; high: number; last: V3 | null;
  job: Generator<void, Met[]> | null; seen: number; at: number; bite: number }

export class SlantWorlds {
  private readonly made = new WeakMap<OrthographicCamera, Known>();
  private readonly ours = new WeakMap<object, OrthographicCamera>();
  private Camera: (new () => PerspectiveCamera) | null | undefined;
  constructor(private readonly renderer: WebGLRenderer, private readonly now: () => number = () => performance.now()) {}

  /** Is it one of these cameras? */
  has(camera: object | null): boolean { return !!camera && this.ours.has(camera); }

  /** The page looks up what is under its mouse with its own camera, and there a place of the picture is a line along the look, and no way that
   * leads off from the player. `hand`, `dir`: what he points with, in the world. Gives the way through his camera's picture to the place where the
   * page has what he points at. */
  wayTo(camera: object, hand: Readonly<V3>, dir: Readonly<V3>): V3 | null {
    const at = this.stood(camera);
    if (!at) return null;
    const { e, tall, away, middle, level } = at, fall = (level - hand[tall]) / dir[tall], far = fall > 0 && fall < away * 6 ? fall : away * 6;
    const off = hand.map((v, i) => v + dir[i]! * far - middle[i]!), back = off[0]! * e[8]! + off[1]! * e[9]! + off[2]! * e[10]!;
    return off.map((v, i) => v - e[8 + i]! * (back + away)) as V3;
  }

  /** The other way round: where the player sees what the page has at a place of its picture, -1..1, and how far ahead that is. */
  seenAt(camera: object, x: number, y: number): { x: number; y: number; far: number } | null {
    const at = this.stood(camera);
    if (!at) return null;
    const { e, tall, away, level, page, own } = at, from = placeIn(page, x, y), lens = own.projectionMatrix.elements, way = (from[tall] - level) / e[8 + tall]!;
    const off = from.map((v, i) => v - e[8 + i]! * way - own.matrixWorld.elements[12 + i]!), along = (k: number) => off[0]! * e[k]! + off[1]! * e[k + 1]! + off[2]! * e[k + 2]!;
    const far = -along(8);
    return far > away * 0.05 ? { x: (lens[0]! * along(0)) / far, y: (lens[5]! * along(4)) / far, far } : null;
  }

  private stood(camera: object) {
    const page = this.ours.get(camera), known = page && this.made.get(page), stand = known?.stand;
    if (!stand) return null;
    const tall = tallOf(page!);
    return { page: page!, own: known!.own, e: page!.matrixWorld.elements, tall, ...stand, level: stand.middle[tall] };
  }

  /** The player's camera for this view of the world, where it is now. `shapes`: of the picture that the page draws. In VR that is told to be the one of
   * an eye, and the page gives its camera that shape, sooner or later: a camera that has shown the world does not stop because of it. */
  of(scene: Scene, camera: OrthographicCamera, shapes: readonly number[]): PerspectiveCamera | null {
    if (!scene?.isScene || !camera?.isOrthographicCamera || scene.children.length <= 2) return null;
    if (!camera.parent && camera.matrixWorldAutoUpdate !== false) camera.updateMatrixWorld();
    if (!standOf(camera, shapes)) return null;
    let known = this.made.get(camera);
    if (!known) {
      const C = this.Camera ??= this.find(camera);
      if (!C) return null;
      known = { saw: null, wide: null, closer: 1, own: new C(), stand: null, scene: null, ground: null, next: null, way: 0, looks: 0, high: 0, last: null, job: null, seen: 0, at: -Infinity, bite: -Infinity };
      this.made.set(camera, known);
      this.ours.set(known.own, camera);
    }
    if (known.scene !== scene) Object.assign(known, { scene, ground: null, next: null, job: null, seen: 0, at: -Infinity });
    this.look(known, scene, camera);
    reshaped(known, camera);
    const { own } = known, stand = standOf(camera, shapes, known.ground ?? undefined, known.closer)!;
    known.stand = stand;
    const { middle, away, width, height } = stand, e = camera.matrixWorld.elements;
    camera.matrixWorld.decompose(own.position, own.quaternion, own.scale);
    own.scale.set(1, 1, 1);
    own.up.set(0, 0, 0).setComponent(tallOf(camera), 1);
    own.position.set(middle[0] + e[8]! * away, middle[1] + e[9]! * away, middle[2] + e[10]! * away);
    own.layers.mask = camera.layers.mask;
    const lens = [(Math.atan(HALF) * 360) / Math.PI, width / height, away * 0.01, away + Math.max(camera.far, away * 4)] as const;
    if (own.fov !== lens[0] || own.aspect !== lens[1] || own.near !== lens[2] || own.far !== lens[3]) {
      [own.fov, own.aspect, own.near, own.far] = lens;
      own.updateProjectionMatrix();
    }
    own.updateMatrixWorld();
    return own;
  }

  /** Looks a little further into how high the things lie that the page shows. */
  private look(known: Known, scene: Scene, camera: OrthographicCamera): void {
    const now = this.now();
    if (known.seen++ < 2 || now - known.bite < APART) return; // before its first picture the things of a page are not yet in their places
    known.bite = now;
    if (!known.job) {
      if (now - known.at < EVERY) return;
      known.job = heights(scene, camera);
    }
    for (;;) {
      const step = known.job.next();
      if (step.done) { known.job = null; known.at = now; this.found(known, step.value, camera); return; }
      if (this.now() - now >= LEAST_MS) return;
    }
  }

  /** The first look counts at once. Later the player stays where he is, unless several looks in a row say that all lies elsewhere now. */
  private found(known: Known, met: readonly Met[], camera: OrthographicCamera): void {
    const { ground: was, next, last } = known, e = camera.matrixWorld.elements, tall = tallOf(camera), unit = e[8 + tall]! / camera.projectionMatrix.elements[5]! / HALF; // heights are told in it
    const ground = groundOf(met, was?.level, SAME * unit), at: V3 = [e[12]!, e[13]!, e[14]!];
    if (!ground) return;
    const stays = !!last && Math.hypot(...at.map((v, k) => v - last[k]!)) < SAME * unit;
    if (!stays) known.last = at;
    const take = () => { Object.assign(known, { ground, next: null, high: at[tall]! }); };
    if (!was) { take(); return; }
    const up = (ground.level - was.level) / unit, taller = (ground.top - ground.level - was.top + was.level) / unit;
    const elsewhere = Math.abs(up) > ELSEWHERE, way = elsewhere ? Math.sign(up) : Math.abs(taller) > ELSEWHERE ? 2 * Math.sign(taller) : 0;
    if (!way) { known.next = null; return; }
    const sure = elsewhere && (up < 0 || Math.abs(at[tall]! - known.high - up * unit) < SAME * unit) && !!next && Math.abs(next.level - ground.level) < SAME * unit;
    known.looks = next && way === known.way ? known.looks + (stays && !sure ? AGAIN : 1) : 1;
    if (known.looks >= (sure ? SOON : LATE)) take();
    else Object.assign(known, { next: ground, way });
  }

  /** A page like this may have no such camera, but three.js itself has: those of its headset. */
  private find(camera: OrthographicCamera): (new () => PerspectiveCamera) | null {
    try {
      // An older three.js moves the camera it is asked with to where the headset is, and tells the session how near and far it sees: one that is not
      // there yet. So it is asked with one that nobody draws with, and that sees as near and far as was told last: nothing.
      const { position, quaternion, scale, matrix, matrixWorld, projectionMatrix, projectionMatrixInverse } = (camera.clone as (deep?: boolean) => OrthographicCamera).call(camera, false);
      const nobody = { position, quaternion, scale, matrix, matrixWorld, projectionMatrix, projectionMatrixInverse, near: null, far: null, parent: null, children: [] };
      const { xr } = this.renderer, eyes = (xr.getCamera as (c?: unknown) => object).call(xr, nobody);
      const C = baseCtor(eyes, 4) as (new () => PerspectiveCamera) | null; // ArrayCamera → PerspectiveCamera → Camera → Object3D → EventDispatcher
      return C && new C().isPerspectiveCamera ? C : null;
    } catch { return null; }
  }
}

/** Only what changes together with the shape of the picture is due to it: later the player may go nearer and further as he likes. */
export function reshaped(known: Pick<Known, 'saw' | 'wide' | 'closer'>, camera: Pick<Flat, 'projectionMatrix'>): void {
  const p = camera.projectionMatrix.elements, { saw } = known, now = known.saw = { shape: p[5]! / p[0]!, height: 2 / p[5]! };
  if (!saw || Math.abs(now.shape / saw.shape - 1) < 0.01) return;
  if (now.shape < saw.shape) known.wide ??= saw;
  const { wide } = known;
  if (!wide) return;
  if (now.shape > wide.shape * 0.99) { known.wide = null; known.closer = 1; return; }
  known.closer = Math.min(1, known.closer * (saw.height / now.height));
}

function* heights(scene: Scene, camera: OrthographicCamera): Generator<void, Met[]> {
  const tall = tallOf(camera), e = [...camera.matrixWorld.elements], dir: V3 = [-e[8]!, -e[9]!, -e[10]!], { near, far } = camera, found: Met[] = [];
  // All from one moment: the page's camera moves on.
  const starts = SPOTS.map(([x, y]) => ({ from: placeIn(camera, x, y).map((v, k) => v + dir[k]! * near) as V3, middle: !x && !y }));
  for (const { from, middle } of starts) {
    const met = yield* meets(scene, from, dir, far - near, true, camera.layers.mask, camera.position.constructor as never);
    if (met) found.push({ height: met[tall], middle });
  }
  return found;
}
