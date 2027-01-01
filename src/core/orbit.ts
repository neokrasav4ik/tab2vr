// Third-person pages: the crosshair is the middle of their camera's picture, and that camera goes round the hero as it turns. The hand aims with
// it, but the player must not swing about with the hand. So it is learnt how the camera hangs on the hero, and the player stands where it
// would be if it looked straight ahead of the body. In the first person it hangs on nothing, and all of this comes to nothing.
import type { Angles } from './mouse-look';

export type V3 = [number, number, number];

const FORGET = 4; // seconds
const LOOSE = 0.002; // how much of a turn it takes to change what is known
const SURE = 0.004;
const ODD = 0.1; // a step that far from what was expected counts for half
const REAL = 0.45; // scene units: closer than that it is a head that turns on its neck
const FOLLOW = 0.15, PACE = 0.1; // seconds
const LEAP = 2.5; // scene units: the page has put the hero somewhere else
const NEAREST = 1.5; // times as far as the camera is from the hero: whatever is closer to the player would make it swing about
const ROUNDS = 8;
const WIDE = 0.45; // of the radius: so far to each side the hero may reach
const LOWEST = -0.21, HIGHEST = 0.1; // radians: how high the page's camera may stand over the hero while it looks ahead

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const long = (a: V3): number => Math.hypot(a[0], a[1], a[2]);

/** Columns: right, up and back of something that looks there, level. */
export function axesOf({ yaw, pitch }: Angles): [V3, V3, V3] {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return [[cy, 0, -sy], [sy * sp, cp, cy * sp], [sy * cp, -sp, cy * cp]];
}
const turned = (m: [V3, V3, V3], o: V3): V3 => add(add(add([0, 0, 0], m[0], o[0]), m[1], o[1]), m[2], o[2]);

function solve3(a: number[][], b: V3): V3 {
  const det = (m: number[][]) => m[0]![0]! * (m[1]![1]! * m[2]![2]! - m[1]![2]! * m[2]![1]!) - m[0]![1]! * (m[1]![0]! * m[2]![2]! - m[1]![2]! * m[2]![0]!) + m[0]![2]! * (m[1]![0]! * m[2]![1]! - m[1]![1]! * m[2]![0]!);
  const d = det(a);
  return [0, 1, 2].map((c) => det(a.map((row, i) => row.map((v, j) => (j === c ? b[i]! : v)))) / d) as V3;
}

/** One way of holding the camera: pages bring it closer while the player takes aim. */
class Arm {
  /** From the hero to the camera, along the camera's own axes. */
  offset: V3 = [0, 0, 0];
  private m: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  private b: V3 = [0, 0, 0];

  get sure(): boolean { return this.m[0]![0]! + this.m[1]![1]! + this.m[2]![2]! > SURE; }

  /** The hero stands; the camera went by `way` while its axes changed by `by`. */
  learn(by: [V3, V3, V3], way: V3, dt: number): void {
    const size = Math.hypot(...by.flat());
    if (size > 1e-5) {
      const off = long(add(way, turned(by, this.offset), -1)), weight = this.sure ? 1 / (1 + (off / ODD) ** 2) : 1;
      for (const i of [0, 1, 2]) {
        for (const j of [0, 1, 2]) this.m[i]![j]! += weight * (by[i]![0] * by[j]![0] + by[i]![1] * by[j]![1] + by[i]![2] * by[j]![2]);
        this.b[i]! += weight * (by[i]![0] * way[0] + by[i]![1] * way[1] + by[i]![2] * way[2]);
      }
      const { offset } = this;
      this.offset = solve3(this.m.map((row, i) => row.map((v, j) => v + (i === j ? LOOSE : 0))), this.b.map((v, i) => v + LOOSE * offset[i]!) as V3);
    }
    const k = Math.exp(-dt / FORGET * Math.min(1, size * 50)); // only new turns push out the old ones
    this.m = this.m.map((row) => row.map((v) => v * k));
    this.b = this.b.map((v) => v * k) as V3;
  }

  from(other: Arm): void { this.offset = [...other.offset]; }
}

export class Orbit {
  private readonly arms = [new Arm(), new Arm()] as const;
  private arm: Arm = this.arms[0];
  private closer = false;
  private triedCloser = false;
  private settled = 0;
  private last: { pos: V3; axes: [V3, V3, V3]; at: number } | null = null;
  /** Steps are too small one by one: they are taken from here. */
  private base: { pos: V3; axes: [V3, V3, V3]; at: number } | null = null;
  private pace: V3 = [0, 0, 0];
  private out: V3 | null = null;
  /** how far up the page's camera has looked from behind its hero */
  private highest = -Infinity;

  /** It is known that the page shows no hero: a scene that it plays with another camera must not teach us one. */
  off = false;

  /** How far the camera is from what it goes round; 0 in the first person. */
  get radius(): number { if (this.off) return 0; const r = long(this.arm.offset); return r > REAL ? r : 0; }

  /** The next place is taken at once. */
  snap(): void { this.out = null; }
  forget(): void { this.last = this.base = this.out = null; this.pace = [0, 0, 0]; }

  /** The player takes aim, or has stopped. */
  takeAim(on: boolean, now: number): void {
    if (on === this.closer) return;
    this.closer = on;
    this.settled = now + 400;
    if (on && !this.triedCloser) { this.arms[1].from(this.arms[0]); this.triedCloser = true; }
    this.arm = this.arms[on ? 1 : 0];
    this.base = null;
  }

  /**
   * Once per frame, when the page has placed its camera at `pos`, looking to `view`. `heading`: the body, `level`: how high the page
   * looks without the hand; `still`: the player has not walked for a while. Returns where the player stands.
   */
  place(pos: V3, view: Angles, heading: number, level: number, still: boolean, now: number): V3 {
    if (this.off) { this.forget(); return pos; }
    const axes = axesOf(view), { last } = this, dt = last ? Math.min(0.1, (now - last.at) / 1000) : 0;
    if (last && dt <= 0 && this.out) return this.out;
    if (last && long(add(pos, last.pos, -1)) > LEAP + 2 * this.radius) this.forget();
    if (!still || now < this.settled) this.base = null;
    else if (!this.base) this.base = { pos, axes, at: now };
    else {
      const by = axes.map((a, i) => add(a, this.base!.axes[i]!, -1)) as [V3, V3, V3], wide = Math.hypot(...by.flat());
      if (wide > 0.03 || now - this.base.at > 300) {
        if (wide < 1.2) this.arm.learn(by, add(pos, this.base.pos, -1), (now - this.base.at) / 1000);
        this.base = { pos, axes, at: now };
      }
    }
    const { offset } = this.arm, { radius } = this;
    if (!radius) { this.last = { pos, axes, at: now }; this.out = null; return pos; }
    this.highest = Math.max(this.highest, view.pitch);
    const ahead = this.ahead(heading, level);
    const to = add(add(pos, turned(ahead, offset)), turned(axes, offset), -1);
    if (last && dt > 0) {
      // The hero's own pace: what the hand does to the camera is taken out.
      const hero = add(pos, turned(axes, offset), -1), before = add(last.pos, turned(last.axes, offset), -1), k = 1 - Math.exp(-dt / PACE);
      this.pace = add(this.pace, add(add(hero, before, -1).map((v) => v / dt) as V3, this.pace, -1), k);
    }
    this.last = { pos, axes, at: now };
    if (!this.out || long(add(to, this.out, -1)) > LEAP) return this.out = to;
    const next = add(this.out, this.pace, dt);
    return this.out = add(next, add(to, next, -1), 1 - Math.exp(-dt / FOLLOW));
  }

  /** From the hero to where the player stands, and which way he points. */
  private stand(heading: number, level: number): V3 { return turned(this.ahead(heading, level), this.arm.offset); }

  /** Who looks up from behind a hero stands lower. A page keeps its camera over the ground, and we don't know where that is: no lower than it has been itself. */
  private ahead(heading: number, level: number): [V3, V3, V3] { return axesOf({ yaw: heading, pitch: Math.max(LOWEST, Math.min(HIGHEST, level, this.highest)) }); }

  /** How far the player's hand points past the hero: whatever is nearer than that on its line may be the hero himself. */
  past(hand: Angles, heading: number, level: number): number {
    const { radius } = this, u = axesOf(hand)[2], s = this.stand(heading, level), along = u[0] * s[0] + u[2] * s[2], flat = Math.hypot(u[0], u[2]);
    const aside = Math.abs(u[0] * s[2] - u[2] * s[0]) / (flat || 1);
    return along > 0 && aside < radius * WIDE ? radius + 0.5 : Math.min(radius, 0.4);
  }

  /** So far from the page's camera is what the player points at; null: that has not been measured along his own hand. */
  reach: number | null = null;

  /**
   * Which way the page's camera has to look, for its middle to be where the hand points: both see that point from different places.
   * `distance`: to what is aimed at, from the player (`own`), or else from that camera. The two differ, the more so the further he points
   * to the side. What the camera sees changes as it turns, and at an edge the two would chase each other: the player's own is better.
   */
  through(hand: Angles, heading: number, level: number, distance: number, own = false): Angles {
    this.reach = null;
    if (!this.radius) return hand;
    const { offset } = this.arm, u = axesOf(hand)[2], stand = this.stand(heading, level);
    const least = this.radius * NEAREST;
    let to = hand, far = Math.max(distance, least);
    for (let i = 0; i < ROUNDS; i++) {
      const d = add(add(stand, u, -far), turned(axesOf(to), offset), -1); // from the camera to that point; both are counted from the hero
      to = { yaw: Math.atan2(-d[0], -d[2]), pitch: Math.atan2(d[1], Math.hypot(d[0], d[2])) };
      if (own) this.reach = long(d);
      else far = Math.max(least, far + distance - long(d));
    }
    return to;
  }
}
