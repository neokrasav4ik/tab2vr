// A page that draws rays or a glare over its finished picture first works out where on the screen the sun is, and hands that place to its shader.
// It does so once in a frame, for one camera; each eye of a headset has the sun at another place of its picture. Some pages also count from the
// middle of the picture by the angle of the lens, and the lenses of a headset don't look straight ahead. What the page has asked its camera
// about is noted, the same two numbers are looked for in what its full-screen steps are given, and there each eye gets its own.
import type { Matrix4, PerspectiveCamera, Vector2, Vector3 } from 'three';

type Three = readonly [number, number, number];
type Place = Vector2 | Vector3;
/** The camera that the page has asked: how far its lens looks from the middle to the sides, and how far that middle is off. */
interface From { world: readonly number[]; reach: readonly [number, number]; off: readonly [number, number] }
/** Something in the world and where it is on the page's screen, -1..1. `far`: `at` is only the way there. */
interface Asked { at: Three; far: boolean; x: number; y: number; from: From }
/** How the page counts: from the middle (-1..1) or from an edge (0..1), and which way up. */
interface Form { edge: boolean; up: 1 | -1 }
/** Such a place in one frame of the page. `ask`: null when the page has changed the numbers since, by holding them close to the picture. */
export interface Spot { op: 'spot'; form: Form; ask: Asked | null; from: From; x: number; y: number; rest: number }

const MOST = 64; // a page with labels asks for hundreds of places
const EXACT = 1e-6;
const LOOKS = 60, AGAIN = 60; // frames: a step that is never given such a place is asked so many times, and after that two times in so many
const SOON = 10; // frames: and so long once something has come into the picture, or one place was right; then as long a rest
const FORMS: readonly Form[] = [{ edge: true, up: 1 }, { edge: true, up: -1 }, { edge: false, up: 1 }, { edge: false, up: -1 }];

const into = (n: number, edge: boolean, up = 1): number => (edge ? 0.5 + 0.5 * n * up : n * up);
const outOf = (n: number, edge: boolean, up = 1): number => (edge ? (n - 0.5) * 2 : n) * up;
const fits = (v: Place, a: Asked, { edge, up }: Form): boolean => Math.abs(v.x - into(a.x, edge)) < EXACT && Math.abs(v.y - into(a.y, edge, up)) < EXACT;
const holds = (v: readonly number[], e: ArrayLike<number>): boolean => { for (let i = 0; i < 16; i++) if (v[i] !== e[i]) return false; return true; };

export class ScreenSpots {
  /** What the page has asked in this frame. */
  private asked: Asked[] = [];
  private next = 0;
  /** Seen once: the same numbers may be there by chance, until both have changed together. */
  private readonly maybe = new WeakMap<Place, { form: Form; x: number; y: number }>();
  private readonly known = new Map<Place, Form>();
  private readonly steps = new WeakMap<object, number>();
  private frame = 0;
  private from: From | null = null;
  /** How much of what the page asked about was in its picture. */
  private inside = 0;
  /** Until this frame each step is looked through. */
  private until = 0;

  get any(): boolean { return this.asked.length > 0; }
  /** The page starts another frame. */
  begin(): void {
    this.frame++;
    let inside = 0;
    for (const { x, y } of this.asked) if (Math.abs(x) < 1 && Math.abs(y) < 1) inside++;
    // The sun has just come up from behind the camera, say: until its place is known, both eyes have it where the first one does.
    if (inside > this.inside && this.frame >= this.until + SOON) this.until = this.frame + SOON;
    this.inside = inside;
    if (this.asked.length) { this.asked = []; this.next = 0; }
  }
  clear(): void { this.begin(); this.known.clear(); }
  has(v: unknown): v is Place { return this.known.size > 0 && this.known.has(v as Place); }
  places(): Iterable<Place> { return this.known.keys(); }

  /** three.js has worked out for the page where `at` is on the screen of its camera: `x`, `y`. */
  project(camera: PerspectiveCamera, at: Three, x: number, y: number): void {
    const { projectionMatrix: { elements: e } } = camera;
    this.note({ at, far: false, x, y, from: this.standsAt(camera, 1 / e[0]!, 1 / e[5]!, e[8]! / e[0]!, e[9]! / e[5]!) });
  }

  /** The page has asked which way that is from its camera, `seen`. By the angle of the lens it can work out the rest itself. */
  direct(camera: PerspectiveCamera, at: Three, seen: Three): void {
    const up = Math.tan((camera.fov * Math.PI) / 360), across = up * camera.aspect, ahead = -seen[2];
    // Behind the camera there is no place, but the page may still hold one at the edge.
    this.note({ at, far: true, x: ahead > 0 ? seen[0] / ahead / across : NaN, y: ahead > 0 ? seen[1] / ahead / up : NaN, from: this.standsAt(camera, across, up, 0, 0) });
  }

  /** Labels are asked for by the hundred, all from the same place. */
  private standsAt({ matrixWorld: { elements } }: PerspectiveCamera, w: number, h: number, x: number, y: number): From {
    const { from } = this;
    if (from && from.reach[0] === w && from.reach[1] === h && from.off[0] === x && from.off[1] === y && holds(from.world, elements)) return from;
    return this.from = { world: [...elements], reach: [w, h], off: [x, y] };
  }

  /** Is it worth looking through what this step is given? */
  asks(step: object): boolean {
    const n = this.steps.get(step) ?? 0;
    if (n < LOOKS) this.steps.set(step, n + 1);
    return n < LOOKS || this.frame < this.until || this.frame % AGAIN < 2;
  }

  private note(a: Asked): void {
    this.asked[this.next] = a;
    this.next = (this.next + 1) % MOST;
  }

  /** A full-screen step of the page is given this. */
  look(v: Place): void {
    if (this.known.has(v)) return;
    const was = this.maybe.get(v);
    if (was && was.x === v.x && was.y === v.y) return;
    for (const a of this.asked) for (const form of was ? [was.form] : FORMS) if (fits(v, a, form)) {
      if (was && was.x !== v.x && was.y !== v.y) this.known.set(v, form); else { this.maybe.set(v, { form, x: v.x, y: v.y }); this.until = Math.max(this.until, this.frame + SOON); }
      return;
    }
    if (was) this.maybe.delete(v);
  }

  /** What is in there now. Null: the page has asked nothing in this frame, and nobody knows what the numbers are about. */
  spotOf(v: Place): Spot | null {
    const form = this.known.get(v), { asked } = this;
    if (!form || !asked.length) return null;
    const ask = asked.find((a) => fits(v, a, form)) ?? null, from = ask?.from ?? asked[(this.next || asked.length) - 1]!.from;
    return { op: 'spot', form, ask, from, x: v.x, y: v.y, rest: (v as Vector3).z ?? 0 };
  }
}

/** The numbers of the page for an eye that stands at `world` and sees through `projection`. */
export function spotFor({ form: { edge, up }, ask, from, x, y, rest }: Spot, world: Matrix4, projection: Matrix4): readonly number[] {
  const { elements: m } = world, { elements: e } = projection, own = [x, y, rest] as const;
  const turned = (w: ArrayLike<number>, v: Three): Three => [0, 1, 2].map((k) => w[k]! * v[0] + w[4 + k]! * v[1] + w[8 + k]! * v[2]) as unknown as Three;
  const way: Three = !ask ? turned(from.world, [outOf(x, edge) * from.reach[0] + from.off[0], outOf(y, edge, up) * from.reach[1] + from.off[1], -1])
    : ask.far ? ask.at : [ask.at[0] - m[12]!, ask.at[1] - m[13]!, ask.at[2] - m[14]!];
  const [a, b, c] = [0, 4, 8].map((k) => (m[k]! * way[0] + m[k + 1]! * way[1] + m[k + 2]! * way[2]) / Math.hypot(m[k]!, m[k + 1]!, m[k + 2]!)) as [number, number, number];
  if (!c || (ask && !ask.far ? false : c > 0)) return own;
  const sx = (e[0]! * a + e[8]! * c) / -c, sy = (e[5]! * b + e[9]! * c) / -c;
  return [into(sx, edge), into(sy, edge, up), rest];
}
