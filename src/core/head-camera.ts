// The page's own camera looks where the head looks, while the page prepares its frame.
// For pages that draw only what their camera sees (trees, grass, reflections): turning the head would show holes.
// The page finds its camera as it left it: the head is added when it updates the camera's matrix, and taken away after the frame.
import type { Matrix4 } from 'three';
import type { Rig } from './rig';
import type { Settings } from './settings';
import type { PerspectiveCamera } from './three';

const MARGIN = 1.15; // for tilting the head and moving it between frames

/** tan of the half-angles that hold everything these projections show. */
export function coverage(projections: readonly { elements: ArrayLike<number> }[]): { x: number; y: number } {
  let x = 0, y = 0;
  for (const { elements: e } of projections) {
    x = Math.max(x, (1 + Math.abs(e[8]!)) / e[0]!);
    y = Math.max(y, (1 + Math.abs(e[9]!)) / e[5]!);
  }
  return { x, y };
}

export class HeadCamera {
  /** The camera now stands at the head, and the rig has already been placed. */
  applied = false;
  /** World → the picture of the page's camera, for shaders of the page. */
  readonly viewProjection: Matrix4;
  private armed = false;
  /** The head in the space of the camera's parent (a car, a boat). */
  private readonly local: Matrix4;
  private readonly own: boolean;
  private readonly update: PerspectiveCamera['updateMatrixWorld'];
  private readonly saved;
  /** Where the head has been put. */
  private readonly placed;

  constructor(readonly camera: PerspectiveCamera, private readonly rig: Rig, private readonly settings: Settings, private readonly projections: () => readonly Matrix4[]) {
    this.viewProjection = camera.matrixWorld.clone();
    this.local = camera.matrixWorld.clone();
    this.saved = { pos: camera.position.clone(), quat: camera.quaternion.clone(), scale: camera.scale.clone(), zoom: camera.zoom };
    this.placed = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
    this.own = Object.hasOwn(camera, 'updateMatrixWorld');
    this.update = camera.updateMatrixWorld;
    const self = this;
    camera.updateMatrixWorld = function (this: PerspectiveCamera, force?: boolean) {
      if (self.armed && (!self.applied || self.setAnew())) self.apply();
      self.update.call(this, force);
    };
  }

  /** The page's own lens, the fifth number of its projection: while the head looks through its camera, that is as wide as the headset. */
  ownLens(camera: PerspectiveCamera): number {
    return camera.projectionMatrix.elements[5]! * (this.applied && camera === this.camera ? this.saved.zoom / camera.zoom : 1);
  }

  beginFrame(): void { this.armed = true; }

  endFrame(): void {
    this.armed = false;
    if (!this.applied) return;
    this.applied = false;
    const { camera: c, saved } = this;
    c.position.copy(saved.pos);
    c.quaternion.copy(saved.quat);
    c.zoom = saved.zoom;
    c.updateProjectionMatrix();
    this.update.call(c, true);
  }

  dispose(): void {
    this.endFrame();
    if (this.own) this.camera.updateMatrixWorld = this.update;
    else delete (this.camera as Partial<PerspectiveCamera>).updateMatrixWorld;
  }

  /**
   * The page has asked for its camera's place early in the frame, and moves the camera only now: the head has to go along, or it
   * is a frame behind everything that the page moves with the camera. Who only shifts or only turns it does so from where the head is.
   */
  private setAnew(): boolean {
    const { camera: c, placed } = this;
    return !c.position.equals(placed.pos) && !c.quaternion.equals(placed.quat);
  }

  private apply(): void {
    const { camera: c, saved, rig } = this;
    saved.pos.copy(c.position);
    saved.quat.copy(c.quaternion);
    if (!this.applied) saved.zoom = c.zoom;
    rig.follow(c, this.settings);
    this.applied = true;
    rig.headInWorld(c.position, c.quaternion);
    if (c.parent) {
      this.local.compose(c.position, c.quaternion, c.scale).premultiply(this.viewProjection.copy(c.parent.matrixWorld).invert());
      this.local.decompose(c.position, c.quaternion, saved.scale);
    }
    this.placed.pos.copy(c.position);
    this.placed.quat.copy(c.quaternion);
    const { x, y } = coverage(this.projections());
    const tan = Math.max(y, x / c.aspect) * MARGIN;
    if (tan > 0 && Number.isFinite(tan)) c.zoom = Math.tan((c.fov * Math.PI) / 360) / tan;
    c.updateProjectionMatrix();
    this.update.call(c, true);
    this.viewProjection.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }
}
