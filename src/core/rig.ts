// Page camera + head. The rig stands where the page's camera is; the headset pose is applied on top of it.
import type { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Settings } from './settings';
import { cloneCamera, type PerspectiveCamera } from './three';

export class Rig {
  /** Camera to render with: three.js replaces it with the stereo pair, relative to its parent (the rig). */
  readonly eye: PerspectiveCamera;
  private readonly body: PerspectiveCamera;
  private readonly pos: Vector3;
  private readonly scl: Vector3;
  private readonly one: Vector3;
  private readonly quat: Quaternion;
  private readonly eul: Euler;
  private readonly mat: Matrix4;
  private readonly tmp: Matrix4;
  private readonly recenterInv: Matrix4;

  constructor(cam: PerspectiveCamera) {
    this.body = cloneCamera(cam);
    this.body.matrixAutoUpdate = false;
    this.eye = cloneCamera(cam);
    this.body.add(this.eye);
    const V = cam.position.constructor as new (x?: number, y?: number, z?: number) => Vector3;
    const M = cam.matrix.constructor as new () => Matrix4;
    this.pos = new V(); this.scl = new V(); this.one = new V(1, 1, 1);
    this.quat = new (cam.quaternion.constructor as new () => Quaternion)();
    this.eul = new (cam.rotation.constructor as new () => Euler)();
    this.mat = new M(); this.tmp = new M(); this.recenterInv = new M();
  }

  follow(cam: PerspectiveCamera, s: Settings): void {
    cam.updateWorldMatrix(true, false);
    cam.matrixWorld.decompose(this.pos, this.quat, this.scl);
    if (s.levelHorizon) this.keepYaw();
    this.mat.compose(this.pos, this.quat, this.one);
    if (s.up || s.forward) this.mat.multiply(this.tmp.makeTranslation(0, s.up, -s.forward));
    this.mat.multiply(this.recenterInv);
    this.body.matrix.copy(this.mat);
    this.body.matrixWorld.copy(this.mat);
    this.eye.near = cam.near;
    this.eye.far = cam.far;
    this.eye.layers.mask = cam.layers.mask;
  }

  /** The current head position and heading become "straight ahead". */
  recenter(): void {
    this.eye.matrix.decompose(this.pos, this.quat, this.scl);
    this.keepYaw();
    this.recenterInv.compose(this.pos, this.quat, this.one).invert();
  }

  private keepYaw(): void {
    this.eul.setFromQuaternion(this.quat, 'YXZ');
    this.eul.set(0, this.eul.y, 0, 'YXZ');
    this.quat.setFromEuler(this.eul);
  }
}
