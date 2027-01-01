// Pages that show somebody who runs along the picture: the camera looks at him from the side, nearly level, and goes along with him. With a narrow lens
// it does so from far off and still fills the window with him. In the headset the same is a toy in the distance, and the world ends before the player's
// feet: the page has built only what its narrow lens sees. So the player stands closer, as with a view from above, on the way from the camera to the runner.
//
// Who runs is who stays in his place of the picture while the camera goes along. He has to have run a while before it is known.
import { meets, reachOf } from './from-above';
import { pageAspect } from './flat-aspect';
import { roomOf } from './shape-size';
import type { Mesh, Object3D, PerspectiveCamera, Vector3 } from './three';

type V3 = [number, number, number];
type Numbers = ArrayLike<number>;

const RAD = Math.PI / 180;
/** The tangent of half the height of the picture: wider lenses stand close enough. */
const NARROW = Math.tan(17.5 * RAD);
/** A page may widen its lens with the speed: who has come closer stays there until it is a good deal wider. */
const STILL_NARROW = Math.tan(21 * RAD);
/** Steeper is a view from above or from below. */
const LEVEL = Math.sin(25 * RAD);
const TURN = Math.cos(3 * RAD);
const EVERY = 200; // ms between two looks
/** Of its way the camera goes sideways at least so much. */
const SIDEWAYS = 0.9;
/** So far it has to go, by how far away the runner is, and of that way he may have moved in the picture. He jumps: up and down do not count. */
const TRAVEL = 0.5, STAYS = 0.1;
/** Of the height of the picture. Less is a leaf, more is a backdrop. */
const SMALL = 0.06, LARGE = 0.9;
/** Meters: who is nearer is before the player already. */
const NEAR = 4;
const MANY = 3000; // things looked through
const AGAIN = 0.15; // of the way: the camera stands elsewhere now
const GLIDE = 1200; // ms
const BUDGET = 1; // ms of a frame
const SMOOTH = 300; // ms: how far he is, without his every step

interface Seen { x: number; far: number }
interface Trail { at: V3; look: V3; seen: Map<Mesh, Seen> }

const axis = (m: Numbers, i: number): V3 => { const l = Math.hypot(m[i]!, m[i + 1]!, m[i + 2]!) || 1; return [m[i]! / l, m[i + 1]! / l, m[i + 2]! / l]; };
const dot = (a: Readonly<V3>, b: Readonly<V3>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const less = (a: Readonly<V3>, b: Readonly<V3>): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** The tangent of half the height of the page's own picture. Where the page finishes its picture itself, the matrix of its camera is that of an eye. */
const lensOf = (c: PerspectiveCamera): number => (c.fov > 0 ? Math.tan((c.fov * RAD) / 2) / (c.zoom || 1) : Math.abs(1 / c.projectionMatrix.elements[5]!));

/** What is drawn by itself and stands in the picture as a whole, neither a speck nor a backdrop: where it is across, and how far away. */
export function inPicture(scene: Object3D, layers: number, m: Numbers, tan: number, aspect: number): Map<Mesh, Seen> {
  const at: V3 = [m[12]!, m[13]!, m[14]!], right = axis(m, 0), up = axis(m, 4), back = axis(m, 8), todo: Object3D[] = [scene], seen = new Map<Mesh, Seen>();
  let left = MANY;
  for (let o = todo.pop(); o && left > 0; o = todo.pop(), left--) {
    if (!o.visible) continue;
    todo.push(...o.children);
    const mesh = o as Mesh & { isInstancedMesh?: boolean };
    if (!mesh.isMesh || mesh.isInstancedMesh || !(o.layers.mask & layers) || (mesh.geometry as { isInstancedBufferGeometry?: boolean })?.isInstancedBufferGeometry || !mesh.geometry?.attributes?.position) continue;
    const room = roomOf(mesh.geometry);
    if (!room || !(room.min.x <= room.max.x)) continue;
    const { min, max } = room, e = mesh.matrixWorld.elements, c = [(min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2] as const;
    const d = less([0, 1, 2].map((i) => e[i]! * c[0] + e[4 + i]! * c[1] + e[8 + i]! * c[2] + e[12 + i]!) as V3, at), far = -dot(d, back);
    if (!(far > 0)) continue;
    const half = far * tan, x = dot(d, right), size = Math.hypot(...[0, 4, 8].map((i, k) => Math.hypot(e[i]!, e[i + 1]!, e[i + 2]!) * ([max.x - min.x, max.y - min.y, max.z - min.z][k]!)));
    if (Math.abs(x) > half * aspect || Math.abs(dot(d, up)) > half || size < SMALL * 2 * half || size > LARGE * 2 * half) continue;
    seen.set(mesh, { x, far });
  }
  return seen;
}

/** How far along the look of a camera the middle of this mesh is. */
function farOf(mesh: Mesh, m: Numbers): number | null {
  const room = roomOf(mesh.geometry), e = mesh.matrixWorld.elements;
  if (!room) return null;
  const c = [(room.min.x + room.max.x) / 2, (room.min.y + room.max.y) / 2, (room.min.z + room.max.z) / 2] as const;
  return -dot(less([0, 1, 2].map((i) => e[i]! * c[0] + e[4 + i]! * c[1] + e[8 + i]! * c[2] + e[12 + i]!) as V3, [m[12]!, m[13]!, m[14]!]), axis(m, 8));
}

/** Who of them has stayed in his place while the camera went `way` sideways: the nearest one. */
export function runner(was: Map<Mesh, Seen>, now: Map<Mesh, Seen>, way: number): { mesh: Mesh; far: number } | null {
  let best: { mesh: Mesh; far: number } | null = null;
  for (const [mesh, { x, far }] of now) {
    const before = was.get(mesh);
    if (!before || way < far * TRAVEL || Math.hypot(x - before.x, far - before.far) > way * STAYS || (best && best.far <= far)) continue;
    best = { mesh, far };
  }
  return best;
}

export class FromBeside {
  /** The runner: how far from the page's camera, and from the player, scene units. */
  found: { far: number; reach: number } | null = null;
  private trail: Trail | null = null;
  private next = 0;
  private job: Generator<void, V3 | null> | null = null;
  private asked: Mesh | null = null;
  private who: Mesh | null = null;
  /** How far he was last, and how much of the way to him holds now, 0..1. */
  private far = 0;
  private share = 0;
  private set: { from: number; to: number; at: number } | null = null;
  private last = 0;

  constructor(private readonly scene: () => Object3D | null, private readonly may: () => boolean, private readonly V: new (x: number, y: number, z: number) => Vector3,
    private readonly clock: () => number = () => performance.now()) {}

  /** How much nearer than the page's camera the player stands, scene units along its look. */
  poll(cam: PerspectiveCamera, meter: number, now: number): number {
    const m = cam.matrixWorld.elements, tan = lensOf(cam), look = axis(m, 8).map((v) => -v) as V3;
    if (!this.may() || !(tan < (this.found ? STILL_NARROW : NARROW)) || Math.abs(look[1]) > LEVEL) { this.found = this.trail = this.job = this.asked = this.who = null; } else this.watch(cam, look, tan, meter, now);
    const { found } = this, to = found ? 1 : 0, passed = now - this.last;
    this.last = now;
    if (found) {
      // The camera comes nearer and goes away again: he keeps his share of that, or he would stand in the middle of a fight.
      const far = this.who && this.who.visible ? farOf(this.who, m) : null;
      if (far && far > 0) this.far += (far - this.far) * (1 - Math.exp(-Math.max(0, passed) / SMOOTH));
      found.far = this.far; found.reach = this.far * this.near;
    }
    if (to !== (this.set?.to ?? this.share)) this.set = { from: this.share, to, at: now }; // the world does not jump about him
    if (this.set) {
      const { from, at } = this.set, k = Math.min(1, (now - at) / GLIDE);
      this.share = from + (to - from) * k * k * (3 - 2 * k);
      if (k === 1) this.set = null;
    }
    return this.share * this.far * (1 - this.near);
  }
  private near = 1;

  private watch(cam: PerspectiveCamera, look: V3, tan: number, meter: number, now: number): void {
    if (this.job) {
      for (const t = this.clock(); this.clock() - t < BUDGET;) {
        const step = this.job.next();
        if (!step.done) continue;
        this.job = null;
        if (step.value || !this.asked) return;
        const far = farOf(this.asked, cam.matrixWorld.elements); // nothing in the way
        if (!far || !(far > 0)) return;
        if (!this.found && !this.share) this.far = far;
        if (!this.found) this.near = reachOf(tan); // and it stays: a lens that breathes does not rock him
        this.who = this.asked;
        this.found = { far, reach: far * this.near };
        return;
      }
      return;
    }
    if (now < this.next) return;
    this.next = now + EVERY;
    const scene = this.scene(), m = cam.matrixWorld.elements, at: V3 = [m[12]!, m[13]!, m[14]!];
    if (!scene) return;
    const { trail } = this, by = trail && less(at, trail.at), gone = by ? Math.hypot(...by) : 0;
    const anew = !trail || dot(look, trail.look) < TURN || (gone > 0 && Math.abs(dot(by!, axis(m, 0))) < SIDEWAYS * gone);
    if (!anew && !gone) return;
    const seen = inPicture(scene, cam.layers.mask, m, tan, pageAspect(cam));
    if (anew) { this.trail = { at, look, seen }; return; }
    const who = runner(trail!.seen, seen, gone);
    if (!who) { if (gone > cam.far) this.trail = { at, look, seen }; return; }
    this.trail = { at, look, seen };
    if (who.far < NEAR * meter || (this.found && Math.abs(who.far / this.found.far - 1) < AGAIN)) return;
    const reach = who.far * (this.found ? this.near : reachOf(tan));
    this.asked = who.mesh;
    this.job = meets(scene, at, look, who.far - reach + meter / 2, true, cam.layers.mask, this.V, true);
  }
}
