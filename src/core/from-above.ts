// Pages that show their board or their hero from above. On the screen that is the middle of the picture; in the headset the horizon is level, and
// it would lie at the player's feet, with nothing before his eyes. The horizon stays level: it is the player who stands lower and further back,
// just as far from what the page looks at, where he sees it a little below straight ahead.
import type { Mesh, Object3D, Vector3 } from './three';

type V3 = [number, number, number];
const RAD = Math.PI / 180;
/** How far below the horizon it may be, best first. The next one is for when something stands in the way. */
export const STEPS = [30, 40, 45, 51].map((a) => a * RAD);
/** From lower down the pieces in front hide those behind them: a page that looks steeply at its board means them all to be seen. So does
 * somebody who sits at a real one: that is about 40 degrees. */
const LOWER = 20 * RAD;
const firstStep = (down: number): number => Math.min(STEPS[1]!, Math.max(STEPS[0]!, down - LOWER));
/** The page's picture is as high as the window, and that is about so much of what the player sees. With a narrow lens the page stands far
 * off and still fills the window; in the headset the same would be a toy in the distance: he stands closer. */
const LENS = Math.tan(25 * RAD), CLOSEST = 0.4;
export const reachOf = (lens: number): number => Math.max(CLOSEST, Math.min(1, lens / LENS));
/** Meters: what is nearer is not a view from above, somebody looks at the floor. Unless nobody walks there: that is a table on show. */
const NEAR = 4, TABLE = 1;
const CALM = 400; // ms
const TURN = 0.5 * RAD, HEIGHT = 0.02;
/** How much of the way to the middle has to be clear: the pieces on a board stand in front of it themselves. */
const CLEAR = 0.8;
const BUDGET = 1; // ms in a frame
const GLIDE = 1200; // ms: from where he stood to where he is to stand
const MANY = 20000, HEAVY = 6e6; // copies of a mesh, corners

interface Hit { distance: number; point: Vector3; object: Object3D }
type Shape = Mesh & { isInstancedMesh?: boolean; isSkinnedMesh?: boolean };

/** What a ray meets first. One mesh at a time: the page has many. What has a skeleton is left out: it goes about, so it is neither the ground nor
 * in the way for long, and three.js works out where every corner of it is anew for a ray. `solid`: only what hides the things behind it. */
export function* meets(scene: Object3D, from: V3, dir: V3, far: number, solid: boolean, layers: number, V: new (x: number, y: number, z: number) => Vector3): Generator<void, V3 | null> {
  const origin = new V(...from), direction = new V(...dir), todo: Object3D[] = [scene];
  // Only what three's own meshes ask of a Raycaster.
  const intersectsSphere = (s: { center: Vector3; radius: number }) => { const to = s.center.clone().sub(origin); return to.addScaledVector(direction, -Math.max(0, to.dot(direction))).length() <= s.radius; };
  const caster = { ray: { origin, direction, intersectsSphere }, near: 0, far, camera: null, params: { Mesh: {}, Line: { threshold: 0 }, LOD: {}, Points: { threshold: 0 }, Sprite: {} } };
  let best: Hit | null = null;
  for (let o = todo.pop(); o; o = todo.pop()) {
    if (!o.visible) continue;
    todo.push(...o.children);
    const mesh = o as Shape, count = (mesh as { count?: number }).count ?? 1;
    if (!mesh.isMesh || mesh.isSkinnedMesh || !(o.layers.mask & layers) || !mesh.geometry?.attributes?.position) continue;
    if (count > MANY || count * (mesh.geometry.index ?? mesh.geometry.attributes.position).count > HEAVY && !mesh.isInstancedMesh) continue;
    const looks = ([] as Mesh['material'][]).concat(mesh.material).flat();
    if (!looks.some((m) => m?.visible && (!solid || (m.depthWrite && !(m.transparent && m.opacity < 0.9))))) continue;
    const hits: Hit[] = [];
    try { mesh.raycast(caster as never, hits as never); } catch { /* a mesh of its own kind */ }
    for (const h of hits) if (h.distance < (best?.distance ?? far)) best = h;
    yield;
  }
  return best && [best.point.x, best.point.y, best.point.z];
}

export class FromAbove {
  /** What the page looks at: how far away it is, scene units, and how steeply the player sees it, radians. */
  found: { far: number; angle: number; /** how far the player stands from it */ reach: number } | null = null;
  private job: Generator<void, void> | null = null;
  private pitch = 0;
  private height = 0;
  private since = 0;
  /** This view has been looked into. */
  private done = false;
  /** What the page looks at, scene units, while the player sees it from elsewhere than the page. */
  middle: V3 | null = null;
  /** How far the page's camera is from that. */
  get far(): number { return this.found?.far ?? 0; }
  /** How far he stands from the page's camera; on his way to another place, where he has set out from and when. */
  private off: V3 = [0, 0, 0];
  private set: { from: V3; at: number } | null = null;
  private goal: FromAbove['found'] = null;

  constructor(private readonly scene: () => Object3D | null, private readonly may: () => boolean,
    /** The page has no hero who walks. */ private readonly still: () => boolean = () => false) {}

  /** Moves `pos` from the page's camera to where the player should be. `ahead`: its heading with a level horizon. */
  place(pos: Vector3, down: number, ahead: { x: number; z: number }, meter: number, view: { far: number; layers: number; /** the tangent of half the height of its picture */ lens?: number }, now: number): void {
    if (!this.may()) { this.job = null; this.done = false; this.found = null; }
    else this.watch(pos, down, ahead, meter, view, now);
    const { x, y, z } = pos, { found } = this, to = found && found.angle < down ? standing([x, y, z], down, ahead, found.far, found.angle, found.reach) : null, c = Math.cos(down);
    this.middle = to && [x + ahead.x * c * found!.far, y - Math.sin(down) * found!.far, z + ahead.z * c * found!.far];
    const goal = to && found; // null also when the page's camera itself has come down lower than that
    if (goal !== this.goal) { this.goal = goal; this.set = { from: this.off, at: now }; } // the world does not jump about him
    const k = this.set ? Math.min(1, (now - this.set.at) / GLIDE) : 1, s = k * k * (3 - 2 * k), from = this.set?.from;
    if (k === 1) this.set = null;
    this.off = [x, y, z].map((v, i) => { const all = to ? to[i]! - v : 0; return from ? from[i]! + (all - from[i]!) * s : all; }) as V3;
    pos.set(x + this.off[0], y + this.off[1], z + this.off[2]);
  }

  /** Looks into a view once it has come to rest. */
  private watch(pos: Vector3, down: number, ahead: { x: number; z: number }, meter: number, view: { far: number; layers: number; /** the tangent of half the height of its picture */ lens?: number }, now: number): void {
    if (Math.abs(down - this.pitch) > TURN || Math.abs(pos.y - this.height) > HEIGHT * (this.found?.far ?? Math.abs(pos.y))) {
      this.pitch = down; this.height = pos.y; this.since = now; this.job = null; this.done = false;
    }
    if (down <= STEPS[0]!) return;
    if (!this.done && now - this.since > CALM) {
      this.job ??= this.look([pos.x, pos.y, pos.z], down, ahead, meter, view, pos.constructor as never);
      for (const t = performance.now(); performance.now() - t < BUDGET;) if (this.job.next().done) { this.job = null; this.done = true; break; }
    }
  }

  /** How far in front of the page's camera the ground is that it shows at a place of its picture, -1..1. Null: the player sees the world from where the page does. */
  depth(x: number, y: number, lens: ArrayLike<number>, world: ArrayLike<number>): number | null {
    if (!this.found || this.found.angle >= this.pitch) return null;
    const { far } = this.found, fall = world[9]! - (world[1]! * (x + lens[8]!)) / lens[0]! - (world[5]! * (y + lens[9]!)) / lens[5]!; // for a unit of the way ahead
    return Math.min(far * 2.5, Math.max(far * 0.3, fall > 0 ? (far * Math.sin(this.pitch)) / fall : Infinity));
  }

  private *look(pos: V3, down: number, ahead: { x: number; z: number }, meter: number, view: { far: number; layers: number; /** the tangent of half the height of its picture */ lens?: number }, V: new (x: number, y: number, z: number) => Vector3): Generator<void, void> {
    const scene = this.scene();
    if (!scene) return;
    const c = Math.cos(down), ray = (from: V3, dir: V3, far: number, solid = true) => meets(scene, from, dir, far, solid, view.layers, V);
    const middle = yield* ray(pos, [ahead.x * c, -Math.sin(down), ahead.z * c], view.far, false);
    const far = middle && Math.hypot(middle[0] - pos[0], middle[1] - pos[1], middle[2] - pos[2]);
    if (!far || far < (this.still() ? TABLE : NEAR) * meter) { this.found = null; return; }
    const reach = far * reachOf(view.lens ?? Infinity), first = firstStep(down), room = far < NEAR * meter ? reach / 4 : meter;
    for (const angle of [first, ...STEPS.filter((s) => s > first)]) {
      if (angle >= down) break;
      const at = standing(pos, down, ahead, far, angle, reach);
      const above = yield* ray([at[0], pos[1], at[2]], [0, -1, 0], pos[1] - at[1] + room); // not in the ground, nor in a tree
      let clear = !above;
      for (const side of [0, -0.15, 0.15]) {
        if (!clear) break;
        const d: V3 = [middle[0] - ahead.z * side * far - at[0], middle[1] - at[1], middle[2] + ahead.x * side * far - at[2]], l = Math.hypot(...d);
        clear = !(yield* ray(at, [d[0] / l, d[1] / l, d[2] / l], l * CLEAR));
      }
      if (clear) { this.found = { far, angle, reach }; return; }
    }
    this.found = null;
  }
}

/** From where the middle of the page's picture, `far` from its camera, is `reach` away and seen at `angle` below the horizon. */
export function standing(pos: V3, down: number, ahead: { x: number; z: number }, far: number, angle: number, reach = far): V3 {
  const back = far * Math.cos(down) - reach * Math.cos(angle);
  return [pos[0] + ahead.x * back, pos[1] - far * Math.sin(down) + reach * Math.sin(angle), pos[2] + ahead.z * back];
}
