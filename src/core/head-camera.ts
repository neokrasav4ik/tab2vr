// The page's own camera looks where the head looks, while the page prepares its frame.
// For pages that draw only what their camera sees (trees, grass, reflections): turning the head would show holes.
// The page finds its camera as it left it: the head is added when it updates the camera's matrix, and taken away after the frame.
import type { Matrix4 } from 'three';
import type { LensReaders } from './lens-readers';
import type { Rig } from './rig';
import type { Settings } from './settings';
import type { PerspectiveCamera } from './three';

const KEPT = 12; // places of the head: a page may move its camera in several short steps a frame
const TURN = 1e-5; // the head is not where the page's camera is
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
  /**
   * The page notes where its camera is after it has updated its matrix, and puts it there again later: that was the head, which would be added to itself and be
   * taken for the page's own view. From then on only the camera's matrices have the head, and the page finds its own place in the camera at any time.
   */
  apart = false;
  /** Who of the page reads the wide lens and needs its own. */
  readers: LensReaders | null = null;
  /** So many times longer is the page's own lens than the one it had in its last frame. */
  widened = 1;
  /** The last places of the head, each with the page's own. */
  private readonly heads: number[][] = [];

  constructor(readonly camera: PerspectiveCamera, private readonly rig: Rig, private readonly settings: Settings, private readonly projections: () => readonly Matrix4[]) {
    this.viewProjection = camera.matrixWorld.clone();
    this.local = camera.matrixWorld.clone();
    this.saved = { pos: camera.position.clone(), quat: camera.quaternion.clone(), scale: camera.scale.clone(), zoom: camera.zoom };
    this.placed = { pos: camera.position.clone(), quat: camera.quaternion.clone() };
    this.own = Object.hasOwn(camera, 'updateMatrixWorld');
    this.update = camera.updateMatrixWorld;
    const self = this;
    camera.updateMatrixWorld = function (this: PerspectiveCamera, force?: boolean) {
      if (self.armed && (self.apart || !self.applied || self.setAnew())) self.apply();
      if (self.armed && self.apart) return; // it is done, and the page has its own place again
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
    this.readers?.end();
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
    this.readers?.dispose();
    this.readers = null;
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
    if (!this.apart) this.takeBack();
    saved.pos.copy(c.position);
    saved.quat.copy(c.quaternion);
    if (!this.applied) saved.zoom = c.zoom;
    this.readers?.end();
    rig.follow(c, this.settings);
    this.applied = true;
    rig.headInPage(c.position, c.quaternion);
    if (c.parent) {
      this.local.compose(c.position, c.quaternion, c.scale).premultiply(this.viewProjection.copy(c.parent.matrixWorld).invert());
      this.local.decompose(c.position, c.quaternion, saved.scale);
    }
    this.placed.pos.copy(c.position);
    this.placed.quat.copy(c.quaternion);
    if (!this.apart && c.quaternion.angleTo(saved.quat) > TURN) {
      this.heads.push([...c.position.toArray(), ...c.quaternion.toArray(), ...saved.pos.toArray(), ...saved.quat.toArray()] as number[]);
      if (this.heads.length > KEPT) this.heads.shift();
    }
    const { x, y } = coverage(this.projections());
    const tan = Math.max(y, x / c.aspect) * MARGIN;
    if (tan > 0 && Number.isFinite(tan)) c.zoom = Math.tan((c.fov * Math.PI) / 360) / tan;
    c.updateProjectionMatrix();
    this.update.call(c, true);
    this.viewProjection.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.widened = saved.zoom / c.zoom;
    this.readers?.begin(this.widened);
    if (!this.apart) return;
    c.position.copy(saved.pos);
    c.quaternion.copy(saved.quat);
  }

  /** Has the page set its camera to where the head was? Then that is undone. */
  private takeBack(): void {
    const { position: p, quaternion: q } = this.camera;
    const was = this.heads.find((h) => h[0] === p.x && h[1] === p.y && h[2] === p.z && h[3] === q.x && h[4] === q.y && h[5] === q.z && h[6] === q.w);
    if (!was) return;
    p.fromArray(was, 7);
    q.fromArray(was, 10);
    this.apart = true;
    this.heads.length = 0;
  }
}
