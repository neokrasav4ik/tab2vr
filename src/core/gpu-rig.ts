// Rig for pages without three.js: the head on top of the page's camera, in whatever world the page has.
import { add, cross, dot, isRightHanded, normalize, scale, type Pose, type Vec } from './gpu-camera';
import type { Settings } from './settings';
import { SteadyWalk } from './steady-walk';

interface Place { position: { x: number; y: number; z: number }; orientation: { x: number; y: number; z: number; w: number } }

const turn = (q: Place['orientation'], v: Vec): Vec => {
  const u: Vec = [q.x, q.y, q.z], t = scale(cross(u, v), 2);
  return add(v, scale(t, q.w), cross(u, t));
};

/** The way the player's body stands: `forward` without looking up or down, except for `pitch` (0..1) of it. */
export function levelled(page: Pose, up: Vec, pitch = 0): Pose {
  const flat = (v: Vec): Vec => add(v, scale(up, -dot(v, up)));
  let f = flat(page.forward);
  // Straight down or up: the top of the picture is ahead.
  if (dot(f, f) < 1e-4) f = scale(flat(page.up), dot(page.forward, up) < 0 ? 1 : -1);
  f = normalize(f);
  const right = normalize(isRightHanded(page) ? cross(f, up) : cross(up, f));
  const angle = Math.asin(Math.max(-1, Math.min(1, dot(page.forward, up)))) * pitch;
  const c = Math.cos(angle), s = Math.sin(angle);
  return { right, up: add(scale(up, c), scale(f, -s)), forward: add(scale(f, c), scale(up, s)), at: page.at };
}

export class GpuRig {
  /** Units of the page's world in a real meter. */
  meter = 1;
  private readonly walk = new SteadyWalk();
  private body: Pose | null = null;
  /** Recentering: where the head was, meters, and which way it looked, radians. */
  private center: Vec = [0, 0, 0];
  private yaw = 0;

  private readonly across: readonly [Vec, Vec];

  constructor(private readonly up: Vec, private readonly pitch = 0) {
    const e = normalize(cross(up, Math.abs(up[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
    this.across = [e, cross(up, e)];
  }

  /** Does it know the page's camera yet? */
  get standing(): boolean { return !!this.body; }

  follow(page: Pose, s: Settings): void {
    const { at } = page, tall = dot(at, this.up), flat = add(at, scale(this.up, -tall)), [e, n] = this.across;
    const high = s.steadyWalk ? this.walk.poll(dot(flat, e), tall, dot(flat, n), performance.now(), this.meter) : 0;
    const b = s.levelHorizon ? levelled(page, this.up, this.pitch) : page;
    const up = s.up + (s.chase ? s.chaseUp : 0), forward = s.forward - (s.chase ? s.chaseBack : 0);
    this.body = { ...b, at: add(b.at, scale(b.up, up), scale(b.forward, forward), scale(this.up, -high)) };
  }

  /** An eye or a hand of the headset in the page's world. */
  place({ position: p, orientation: q }: Place): Pose {
    const { body } = this;
    if (!body) throw new Error('no camera to stand at');
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    // Real right, up and back → the page's.
    const world = ([x, y, z]: Vec): Vec => add(scale(body.right, c * x - s * z), scale(body.up, y), scale(body.forward, -(s * x + c * z)));
    const { center } = this;
    return {
      right: world(turn(q, [1, 0, 0])), up: world(turn(q, [0, 1, 0])), forward: world(turn(q, [0, 0, -1])),
      at: add(body.at, scale(world([p.x - center[0], p.y - center[1], p.z - center[2]]), this.meter)),
    };
  }

  recenter({ position: p, orientation: q }: Place): void {
    this.center = [p.x, p.y, p.z];
    const f = turn(q, [0, 0, -1]);
    this.yaw = Math.atan2(-f[0], -f[2]);
  }
}
