// Page camera + head. The rig stands where the page's camera is; the headset pose is applied on top of it.
import type { ArrayCamera, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Settings } from './settings';
import { SteadyWalk } from './steady-walk';
import { cloneCamera, type PerspectiveCamera } from './three';

/** How much of straight up: a camera a little past it hangs upside down and has not turned round, its front is still where it was. */
const OVER = 0.98;

export class Rig {
  /** Camera to render with: three.js replaces it with the stereo pair, relative to its parent (the rig). */
  readonly eye: PerspectiveCamera;
  /** Scene units in a real meter: the headset's positions are multiplied by it. */
  meter = 1;
  /** Where the body faces, radians, when the page's camera turns by itself (it follows the player's hand). */
  heading: number | null = null;
  /** Where the player stands instead of the page's camera, which goes round its hero as the hand aims. */
  stand: ((pos: Vector3, look: Quaternion) => void) | null = null;
  /** A page that looks at its world from above: the player stands where he sees the same before him. `down`: radians, how steeply it looks. */
  above: ((pos: Vector3, down: number, ahead: { x: number; z: number }, meter: number, view: { far: number; layers: number; lens?: number }) => void) | null = null;
  /** The page's world has z up. Everything here is worked out with y up, only the body is put into the page's world as that is. */
  zUp = false;
  /** Asked before each `follow`, whoever calls it: is z up in the world of this camera? */
  up: ((cam: PerspectiveCamera) => boolean) | null = null;
  /** How much higher than the player the page's camera is now, because of its bobbing. */
  high = 0;
  /** How far the player has gone from the page's camera on his own, scene units and radians. */
  private readonly gone: Vector3;
  private goneYaw = 0;
  /** where the body would be without the point of recentering */
  private readonly stood: Vector3;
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
  private kept: Matrix4 | null = null;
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
    this.center = new V(); this.gone = new V(); this.stood = new V();
    this.quat = new (cam.quaternion.constructor as new () => Quaternion)();
    this.centerQuat = this.quat.clone(); this.turned = this.quat.clone(); this.lying = this.quat.clone().set(Math.SQRT1_2, 0, 0, Math.SQRT1_2);
    this.eul = new (cam.rotation.constructor as new () => Euler)();
    this.mat = new M(); this.tmp = new M(); this.recenterInv = new M(); this.head = new M();
  }

  /** Where the body stands in the scene. */
  get world(): Matrix4 { return this.body.matrixWorld; }
  /** What was "straight ahead" when recentering, radians in the headset's space. */
  get centerYaw(): number { return this.eul.setFromQuaternion(this.centerQuat, 'YXZ').y; }

  follow(cam: PerspectiveCamera, s: Settings): void {
    cam.updateWorldMatrix(true, false);
    if (this.up) this.zUp = this.up(cam);
    cam.matrixWorld.decompose(this.pos, this.quat, this.scl);
    if (this.zUp) { this.pos.set(this.pos.x, this.pos.z, -this.pos.y); this.quat.premultiply(this.turned.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)); }
    this.high = s.steadyWalk ? this.walk.poll(this.pos.x, this.pos.y, this.pos.z, performance.now(), this.meter) : 0;
    this.pos.y -= this.high;
    if (this.heading !== null) this.stand?.(this.pos, this.quat);
    if (this.heading !== null) this.quat.setFromEuler(this.eul.set(0, this.heading, 0, 'YXZ'));
    else if (s.levelHorizon) {
      const { x, y, z, w } = this.quat, down = Math.asin(Math.max(-1, Math.min(1, 2 * (w * x - y * z)))) * -1;
      this.keepYaw(this.pitch);
      if (!this.pitch && !s.chase && !this.zUp) this.above?.(this.pos, down, { x: -Math.sin(this.eul.y), z: -Math.cos(this.eul.y) }, this.meter, { far: cam.far, layers: cam.layers.mask, ...(cam.fov > 0 && { lens: Math.tan((cam.fov * Math.PI) / 360) / (cam.zoom || 1) }) });
    }
    if (this.goneYaw) this.quat.premultiply(this.turned.setFromEuler(this.eul.set(0, this.goneYaw, 0, 'YXZ')));
    this.mat.compose(this.stood.copy(this.pos.add(this.gone)), this.quat, this.one);
    const up = s.up + (s.chase ? s.chaseUp : 0);
    const back = (s.chase ? s.chaseBack : 0) - s.forward;
    if (up || back) this.mat.multiply(this.tmp.makeTranslation(0, up, back));
    this.pos.copy(this.center).multiplyScalar(this.meter);
    this.mat.multiply(this.recenterInv.compose(this.pos, this.centerQuat, this.one).invert());
    this.put();
    this.eye.near = cam.near * Math.min(1, this.meter); // in a bigger world the same things come closer to the eyes
    this.eye.far = s.drawDistance ? Math.min(cam.far, s.drawDistance) : cam.far;
    this.eye.layers.mask = cam.layers.mask;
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
  /** Back to the page's camera. */
  goBack(): void { this.gone.set(0, 0, 0); this.goneYaw = 0; }

  /** The page draws its world from here. */
  keep(): void { (this.kept ??= this.mat.clone()).copy(this.mat); }

  /** Back to where the page has drawn its world last. False: that is not known, or no longer true. */
  stay(): boolean {
    if (!this.kept) return false;
    this.mat.copy(this.kept);
    this.put();
    return true;
  }

  private put(): void {
    const { matrix, matrixWorld } = this.body;
    matrix.copy(this.mat);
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
    this.kept = null;
  }

  private keepYaw(pitch = 0): void {
    const { x, y, z, w } = this.quat, over = 2 * (x * x + z * z) > 1 && Math.abs(2 * (w * x - y * z)) > OVER;
    this.eul.setFromQuaternion(this.quat, 'YXZ');
    this.eul.set(this.eul.x * pitch, this.eul.y + (over ? Math.PI : 0), 0, 'YXZ');
    this.quat.setFromEuler(this.eul);
  }
}
