// Page camera + head. The rig stands where the page's camera is; the headset pose is applied on top of it.
import type { ArrayCamera, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Along } from './from-below';
import { RoundWorld } from './round-world';
import type { Settings } from './settings';
import { SteadyWalk } from './steady-walk';
import { cloneCamera, type PerspectiveCamera } from './three';
import type { Place } from './world-up';

type Vec = [number, number, number];

/** How much of straight up: a camera a little past it hangs upside down and has not turned round, its front is still where it was. */
const OVER = 0.98, NEAR = 0.9;
/** How long the way back to the page's camera takes at least, ms, and how fast he turns on it at most on average, radians a second. */
const BACK = 1200, BACK_TURN = 0.9;
const EASE_MS = 1500; // from a level horizon to one that goes along: over the top of a loop that is most of half a turn
const EASE_STEP = 50; // so much of it at most in one frame: after a hitch the view goes on from where it was
/** Meters: what a page of another size may cut off before the eyes. Its own camera has no second eye, and no head that leans. */
const CUTS_OFF = 0.1;

export type Horizon = 'level' | 'tilts' | 'along';

export class Rig {
  /** Camera to render with: three.js replaces it with the stereo pair, relative to its parent (the rig). */
  readonly eye: PerspectiveCamera;
  /** Scene units in a real meter: the headset's positions are multiplied by it. */
  meter = 1;
  /** How many the page itself has in a meter: the rest of `meter` is the player's wish. */
  own = 1;
  /** Where the body faces, radians, when the page's camera turns by itself (it follows the player's hand). */
  heading: number | null = null;
  /** How far he is turned to the left of the page's camera, radians, so that its world is beside the page's menu as on the flat screen. */
  aside = 0;
  /** Where the player stands instead of the page's camera, which goes round its hero as the hand aims. */
  stand: ((pos: Vector3, look: Quaternion) => void) | null = null;
  /** A page that looks at its world from above: the player stands where he sees the same before him. `down`: radians, how steeply it looks. */
  above: ((pos: Vector3, down: number, ahead: { x: number; z: number }, meter: number, view: { far: number; layers: number; lens?: number }) => void) | null = null;
  /** A page that looks up at a thing, with nothing else in its world: the player looks along with its camera. Null: he does not. */
  below: ((cam: PerspectiveCamera) => Along | null) | null = null;
  /** A page that goes along beside somebody who runs: how much nearer than its camera the player stands, scene units. */
  beside: ((cam: PerspectiveCamera, meter: number) => number) | null = null;
  /** The page's world has z up. Everything here is worked out with y up, only the body is put into the page's world as that is. */
  zUp = false;
  /** The page's world is a small planet: everything here is worked out as if it was flat, and only the body is put on it as it is. */
  readonly round = new RoundWorld();
  /**
   * With a level horizon, for as long as the page shows a ship: 'tilts' and he looks up and down with the page's camera, but does not lean to a
   * side; 'along' and he goes with it in every way, as it has turned over.
   */
  ship: Horizon = 'level';
  /** The page turns the whole view over just now: the player goes along until it is upright again. */
  over = false;
  /** Asked before each `follow`, whoever calls it: is z up in the world of this camera? */
  up: ((cam: PerspectiveCamera) => boolean) | null = null;
  /** How much higher than the player the page's camera is now, because of its bobbing. */
  high = 0;
  /** How far the player has gone from the page's camera on his own, scene units and radians. */
  private readonly gone: Vector3;
  private goneYaw = 0;
  /** What is left of his own way while he is taken back, and since when. */
  private left: { by: Vector3; yaw: number; at: number; ms: number } | null = null;
  /** Where the page's camera looked last: a menu may leave it with numbers that are none, and one such would stay in the rig for good. */
  private readonly looked: Quaternion;
  private readonly was: Vector3;
  /** where the body would be without the point of recentering */
  private readonly stood: Vector3;
  private readonly gap: Vector3;
  private readonly walk = new SteadyWalk();
  private readonly body: PerspectiveCamera;
  private readonly pos: Vector3;
  private readonly scl: Vector3;
  private readonly one: Vector3;
  private readonly quat: Quaternion;
  private readonly eul: Euler;
  private readonly mat: Matrix4;
  private readonly tmp: Matrix4;
  private readonly recenterInv: Matrix4;
  private readonly head: Matrix4;
  /** Recentering point, real meters. */
  private readonly center: Vector3;
  private readonly centerQuat: Quaternion;
  private readonly turned: Quaternion;
  /** Where the body stood when the page drew its world last. */
  private kept: { at: Matrix4; on: Matrix4 } | null = null;
  /** From the flat world onto the planet. */
  private readonly planet: Matrix4;
  /** The horizon has just begun to go along with the page's camera, or no longer does: how the player still stands to where he will. */
  private easing: { from: Quaternion; at: number; done: number } | null = null;
  private level: Horizon | null = null;
  private readonly faced: Quaternion;
  /** From a world with y up to one with z up. */
  private readonly lying: Quaternion;

  /** `pitch`: with a level horizon, how much of the page camera's looking up and down to keep, 0..1. */
  constructor(cam: PerspectiveCamera, private readonly pitch = 0) {
    this.body = cloneCamera(cam);
    this.body.matrixAutoUpdate = false;
    this.eye = cloneCamera(cam);
    this.body.add(this.eye);
    const V = cam.position.constructor as new (x?: number, y?: number, z?: number) => Vector3;
    const M = cam.matrix.constructor as new () => Matrix4;
    this.pos = new V(); this.scl = new V(); this.one = new V(1, 1, 1);
    this.center = new V(); this.gone = new V(); this.stood = new V(); this.gap = new V();
    this.quat = new (cam.quaternion.constructor as new () => Quaternion)();
    this.centerQuat = this.quat.clone(); this.turned = this.quat.clone(); this.faced = this.quat.clone(); this.looked = this.quat.clone(); this.was = new V(); this.lying = this.quat.clone().set(Math.SQRT1_2, 0, 0, Math.SQRT1_2);
    this.eul = new (cam.rotation.constructor as new () => Euler)();
    this.mat = new M(); this.tmp = new M(); this.recenterInv = new M(); this.head = new M(); this.planet = new M();
  }

  /** Where the body stands in the scene. */
  get world(): Matrix4 { return this.body.matrixWorld; }
  /** What was "straight ahead" when recentering, radians in the headset's space. */
  get centerYaw(): number { return this.eul.setFromQuaternion(this.centerQuat, 'YXZ').y; }

  follow(cam: PerspectiveCamera, s: Settings): void {
    let near = 1, along = 0;
    cam.updateWorldMatrix(true, false);
    if (this.up) this.zUp = this.up(cam);
    cam.matrixWorld.decompose(this.pos, this.quat, this.scl);
    if (Number.isFinite(this.pos.x + this.pos.y + this.pos.z)) this.was.copy(this.pos); else this.pos.copy(this.was);
    if (Number.isFinite(this.quat.x + this.quat.y + this.quat.z + this.quat.w)) this.looked.copy(this.quat); else this.quat.copy(this.looked);
    if (this.zUp) { this.pos.set(this.pos.x, this.pos.z, -this.pos.y); this.quat.premultiply(this.turned.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)); }
    const level = s.levelHorizon && !this.over;
    if (s.levelHorizon) this.flatten();
    else if (!this.round.plain) { this.round.forget(); this.planet.identity(); }
    this.high = s.steadyWalk ? this.walk.poll(this.pos.x, this.pos.y, this.pos.z, performance.now(), this.meter) : 0;
    this.pos.y -= this.high;
    if (this.heading !== null) this.stand?.(this.pos, this.quat);
    if (this.heading !== null) this.quat.setFromEuler(this.eul.set(0, this.heading, 0, 'YXZ'));
    else if (level && this.ship !== 'along') {
      const { x, y, z, w } = this.quat, down = Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))) * -1;
      const below = !this.pitch && this.ship === 'level' && !s.chase && this.round.plain ? this.below?.(cam) ?? null : null;
      if (below) { this.pos.add(this.gap.set(...below.by).applyQuaternion(this.quat).multiplyScalar(below.share)); near = below.near; along = below.share; }
      this.keepYaw(this.ship === 'tilts' ? 1 : below?.share ?? this.pitch);
      if (!below && !this.pitch && this.ship === 'level' && !s.chase && !this.zUp) this.above?.(this.pos, down, { x: -Math.sin(this.eul.y), z: -Math.cos(this.eul.y) }, this.meter, { far: cam.far, layers: cam.layers.mask, ...(cam.fov > 0 && { lens: Math.tan((cam.fov * Math.PI) / 360) / (cam.zoom || 1) }) });
      const nearer = !below && !this.pitch && this.ship === 'level' && !s.chase && !this.zUp && this.round.plain ? this.beside?.(cam, this.meter) ?? 0 : 0;
      if (nearer) this.pos.add(this.gap.set(0, 0, -nearer).applyQuaternion(this.looked));
    }
    this.ease(level ? this.ship : 'along', performance.now());
    const rest = this.rest(), yaw = this.goneYaw + (this.left?.yaw ?? 0) * rest + this.aside * (1 - along); // who looks along has the thing at its place on the page already
    if (yaw) this.quat.premultiply(this.turned.setFromEuler(this.eul.set(0, yaw, 0, 'YXZ')));
    if (this.left) this.pos.addScaledVector(this.left.by, rest);
    this.mat.compose(this.stood.copy(this.pos.add(this.gone)), this.quat, this.one);
    const up = s.up + (s.chase ? s.chaseUp : 0);
    const back = (s.chase ? s.chaseBack : 0) - s.forward;
    if (up || back) this.mat.multiply(this.tmp.makeTranslation(0, up, back));
    this.pos.copy(this.center).multiplyScalar(this.meter);
    this.mat.multiply(this.recenterInv.compose(this.pos, this.centerQuat, this.one).invert());
    this.put();
    this.eye.near = cam.near * near * Math.min(1, this.meter / this.own); // in a bigger world the same things come closer to the eyes
    if (this.own !== 1) this.eye.near = Math.min(this.eye.near, CUTS_OFF * this.own);
    this.eye.far = s.drawDistance ? Math.min(cam.far, s.drawDistance) : cam.far;
    this.eye.layers.mask = cam.layers.mask;
  }

  /** The view must not turn over from one frame to the next. It goes along with the page's camera at once, and only the difference is taken away bit by bit. */
  private ease(level: Horizon, now: number): void {
    const { quat, turned } = this;
    if (this.heading !== null) { this.level = this.easing = null; return; }
    if (this.level !== null && level !== this.level) this.easing = { from: quat.clone().invert().multiply(this.faced), at: now, done: 0 };
    this.level = level;
    if (this.easing) {
      const e = this.easing, k = (e.done += Math.min(EASE_STEP, now - e.at)) / EASE_MS;
      e.at = now;
      if (k >= 1) this.easing = null;
      else quat.multiply(turned.identity().slerp(e.from, 1 - k * k * (3 - 2 * k)));
    }
    this.faced.copy(quat);
  }

  /** The player goes his own way from the page's camera: `move` in meters, along the axes of the world; he turns where he stands, not round that camera, or round `about`. */
  go(move: readonly [number, number, number], turn: number, about: readonly [number, number, number] | null = null): void {
    if (turn) {
      const { stood } = this;
      this.tmp.multiplyMatrices(this.mat, this.head).decompose(this.pos, this.quat, this.scl); // the head, which is not where the body is
      if (about) this.pos.set(...(about as [number, number, number]));
      const x = stood.x - this.pos.x, z = stood.z - this.pos.z, [c, s] = [Math.cos(turn), Math.sin(turn)];
      this.gone.x += x * c + z * s - x;
      this.gone.z += z * c - x * s - z;
      this.goneYaw += turn;
    }
    this.gone.x += move[0] * this.meter; this.gone.y += move[1] * this.meter; this.gone.z += move[2] * this.meter;
  }
  /** Back to the page's camera at once: he has asked for it. */
  goBack(): void { this.gone.set(0, 0, 0); this.goneYaw = 0; this.left = null; }
  /** The same when he has not asked: the world does not jump about him. The more he has turned, the longer it takes. */
  glideBack(): void {
    if (!this.goneYaw && !this.gone.lengthSq()) return;
    const rest = this.rest(), by = this.gone.clone(), turn = this.goneYaw + (this.left?.yaw ?? 0) * rest, yaw = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (this.left) by.addScaledVector(this.left.by, rest);
    this.goBack();
    this.left = { by, yaw, at: performance.now(), ms: Math.max(BACK, (Math.abs(yaw) / BACK_TURN) * 1000) };
  }
  /** How much of the way back is still before him, 1..0. */
  private rest(): number {
    if (!this.left) return 0;
    const k = Math.min(1, (performance.now() - this.left.at) / this.left.ms);
    if (k === 1) this.left = null;
    return 1 - k * k * (3 - 2 * k);
  }

  /** The page draws its world from here. */
  keep(): void { this.kept ??= { at: this.mat.clone(), on: this.mat.clone() }; this.kept.at.copy(this.mat); this.kept.on.copy(this.planet); }

  /** Back to where the page has drawn its world last. False: that is not known, or no longer true. */
  stay(): boolean {
    if (!this.kept) return false;
    this.mat.copy(this.kept.at);
    this.planet.copy(this.kept.on);
    this.put();
    return true;
  }

  /** `pos` and `quat` of the page's camera, from the planet to where it is flat. */
  private flatten(): void {
    const { round, pos, quat } = this, { x, y, z, w } = quat;
    const at: Vec = [pos.x, pos.y, pos.z];
    round.follow(at, [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], performance.now());
    if (round.plain) return;
    this.planet.compose(pos.set(...round.shift), this.turned.set(...round.turn), this.one);
    pos.set(...round.inner(at));
    quat.premultiply(this.turned.invert());
  }

  /** Where something in the page's world is in the flat one that all this is worked out in. It is given as the page has it, with y up. */
  within(at: Matrix4): Matrix4 { return this.round.plain ? at : at.clone().premultiply(this.planet.clone().invert()); }
  placeWithin(at: Place): Place {
    const { round } = this;
    if (round.plain) return at;
    const dir = round.inward(at.dir), up = round.inward(at.up), right = dir[2] * up[0] - dir[0] * up[2];
    return { pos: round.inner(at.pos), dir, up, roll: Math.atan2(right, up[1]) };
  }
  /** Which way is down where the player is, in the page's world. */
  get down(): Vec {
    const [x, y, z] = this.round.outward([0, -1, 0]);
    return this.zUp ? [x, -z, y] : [x, y, z];
  }

  private put(): void {
    const { matrix, matrixWorld } = this.body;
    matrix.copy(this.mat);
    if (!this.round.plain) matrix.premultiply(this.planet);
    if (this.zUp) matrix.premultiply(this.tmp.makeRotationFromQuaternion(this.lying));
    matrixWorld.copy(matrix);
  }

  /**
   * Scales positions of the eyes, not the whole view: fog, lights and draw distance stay as the page made them.
   * three.js has just filled the eye cameras for this frame and will put them on the rig when it draws.
   */
  scaleEyes(eyes: ArrayCamera, views: readonly XRView[]): void {
    const set = (m: Matrix4, view: XRView | undefined) => {
      if (!view) return;
      const { x, y, z } = view.transform.position;
      m.setPosition(x * this.meter, y * this.meter, z * this.meter);
    };
    set(eyes.matrix, views[0]);
    eyes.cameras.forEach((c, i) => set(c.matrix, views[i]));
    this.head.copy(eyes.matrix);
  }

  /** Where the head is in this frame and where it looks, with y up and without its tilt to the side. Call after `follow`. */
  headInWorld(position: Vector3, quaternion: Quaternion): void {
    this.tmp.multiplyMatrices(this.mat, this.head).decompose(position, this.quat, this.scl);
    this.eul.setFromQuaternion(this.quat, 'YXZ');
    this.eul.set(this.eul.x, this.eul.y, 0, 'YXZ');
    quaternion.setFromEuler(this.eul);
  }

  /** The same for the page's own camera: in the page's world, as that is. */
  headInPage(position: Vector3, quaternion: Quaternion): void {
    this.headInWorld(position, quaternion);
    if (!this.round.plain) { position.applyMatrix4(this.planet); quaternion.premultiply(this.turned.set(...this.round.turn)); }
    if (this.zUp) { position.set(position.x, -position.z, position.y); quaternion.premultiply(this.lying); }
  }

  /** From where the head is to where the hand points: a camera there sees in its middle what the player sees in that direction. `ray`: in the headset's space. */
  pointing(ray: { dir: readonly [number, number, number] }, to: Matrix4): Matrix4 {
    const [x, y, z] = ray.dir;
    this.tmp.multiplyMatrices(this.body.matrixWorld, this.head).decompose(this.pos, this.quat, this.scl);
    to.makeRotationFromEuler(this.eul.set(Math.atan2(y, Math.hypot(x, z)), Math.atan2(-x, -z), 0, 'YXZ')).premultiply(this.body.matrixWorld);
    return to.setPosition(this.pos);
  }

  /** The current head position and heading become "straight ahead". */
  recenter(): void {
    this.eye.matrix.decompose(this.pos, this.quat, this.scl);
    this.keepYaw();
    this.center.copy(this.pos).divideScalar(this.meter);
    this.centerQuat.copy(this.quat);
    this.goBack();
    this.kept = this.easing = null;
  }

  private keepYaw(pitch = 0): void {
    const { x, y, z, w } = this.quat, up = 2 * (w * x - y * z), near = Math.max(0, Math.min(1, (Math.abs(up) - NEAR) / (OVER - NEAR)));
    this.eul.setFromQuaternion(this.quat, 'YXZ');
    let yaw = this.eul.y;
    if (near) { // where it looks says little about the front there, and nothing at the very top; the way its own top leans does
      const lean = near * near * (3 - 2 * near) * up;
      yaw = Math.atan2(2 * (x * z + w * y) + lean * 2 * (x * y - w * z), 1 - 2 * (x * x + y * y) + lean * 2 * (y * z + w * x));
    }
    this.eul.set(this.eul.x * pitch, yaw, 0, 'YXZ');
    this.quat.setFromEuler(this.eul);
  }
}
