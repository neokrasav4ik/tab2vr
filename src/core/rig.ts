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
  /** How much higher than the player the page's camera is now, because of its bobbing. */
  high = 0;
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
  /** Where the body stood when the page drew its world last. */
  private kept: Matrix4 | null = null;

  /** `pitch`: with a level horizon, how much of the page camera's looking up and down to keep, 0..1. */
  constructor(cam: PerspectiveCamera, private readonly pitch = 0) {
    this.body = cloneCamera(cam);
    this.body.matrixAutoUpdate = false;
    this.eye = cloneCamera(cam);
    this.body.add(this.eye);
    const V = cam.position.constructor as new (x?: number, y?: number, z?: number) => Vector3;
    const M = cam.matrix.constructor as new () => Matrix4;
    this.pos = new V(); this.scl = new V(); this.one = new V(1, 1, 1);
    this.center = new V();
    this.quat = new (cam.quaternion.constructor as new () => Quaternion)();
    this.centerQuat = this.quat.clone();
    this.eul = new (cam.rotation.constructor as new () => Euler)();
    this.mat = new M(); this.tmp = new M(); this.recenterInv = new M(); this.head = new M();
  }

  /** Where the body stands in the scene. */
  get world(): Matrix4 { return this.body.matrixWorld; }
  /** What was "straight ahead" when recentering, radians in the headset's space. */
  get centerYaw(): number { return this.eul.setFromQuaternion(this.centerQuat, 'YXZ').y; }

  follow(cam: PerspectiveCamera, s: Settings): void {
    cam.updateWorldMatrix(true, false);
    cam.matrixWorld.decompose(this.pos, this.quat, this.scl);
    this.high = s.steadyWalk ? this.walk.poll(this.pos.x, this.pos.y, this.pos.z, performance.now(), this.meter) : 0;
    this.pos.y -= this.high;
    if (this.heading !== null) this.stand?.(this.pos, this.quat);
    if (this.heading !== null) this.quat.setFromEuler(this.eul.set(0, this.heading, 0, 'YXZ'));
    else if (s.levelHorizon) this.keepYaw(this.pitch);
    this.mat.compose(this.pos, this.quat, this.one);
    const up = s.up + (s.chase ? s.chaseUp : 0);
    const back = (s.chase ? s.chaseBack : 0) - s.forward;
    if (up || back) this.mat.multiply(this.tmp.makeTranslation(0, up, back));
    this.pos.copy(this.center).multiplyScalar(this.meter);
    this.mat.multiply(this.recenterInv.compose(this.pos, this.centerQuat, this.one).invert());
    this.body.matrix.copy(this.mat);
    this.body.matrixWorld.copy(this.mat);
    this.eye.near = cam.near * Math.min(1, this.meter); // in a bigger world the same things come closer to the eyes
    this.eye.far = s.drawDistance ? Math.min(cam.far, s.drawDistance) : cam.far;
    this.eye.layers.mask = cam.layers.mask;
  }

  /** The page draws its world from here. */
  keep(): void { (this.kept ??= this.mat.clone()).copy(this.mat); }

  /** Back to where the page has drawn its world last. False: that is not known, or no longer true. */
  stay(): boolean {
    if (!this.kept) return false;
    for (const m of [this.mat, this.body.matrix, this.body.matrixWorld]) m.copy(this.kept);
    return true;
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

  /** Where the head is in this frame and where it looks, without its tilt to the side. Call after `follow`. */
  headInWorld(position: Vector3, quaternion: Quaternion): void {
    this.tmp.multiplyMatrices(this.body.matrixWorld, this.head).decompose(position, this.quat, this.scl);
    this.eul.setFromQuaternion(this.quat, 'YXZ');
    this.eul.set(this.eul.x, this.eul.y, 0, 'YXZ');
    quaternion.setFromEuler(this.eul);
  }

  /** The current head position and heading become "straight ahead". */
  recenter(): void {
    this.eye.matrix.decompose(this.pos, this.quat, this.scl);
    this.keepYaw();
    this.center.copy(this.pos).divideScalar(this.meter);
    this.centerQuat.copy(this.quat);
    this.kept = null;
  }

  private keepYaw(pitch = 0): void {
    const { x, y, z, w } = this.quat, over = 2 * (x * x + z * z) > 1 && Math.abs(2 * (w * x - y * z)) > OVER;
    this.eul.setFromQuaternion(this.quat, 'YXZ');
    this.eul.set(this.eul.x * pitch, this.eul.y + (over ? Math.PI : 0), 0, 'YXZ');
    this.quat.setFromEuler(this.eul);
  }
}
