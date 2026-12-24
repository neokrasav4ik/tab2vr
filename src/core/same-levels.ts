// Pages draw a thing with fewer triangles the further away it is (THREE.LOD). three.js measures that from the camera, and each eye is one:
// at the edge between two levels the eyes would see two different shapes.
import type { Matrix4, Vector3 } from 'three';
import type { Object3D } from './three';

interface Lod extends Object3D { isLOD?: boolean; update?(camera: Object3D): void }

const LOOK = 60; // draws: a page adds things while it runs, and a walk through a large scene in every draw would cost too much

export class SameLevels {
  private readonly undo: Array<() => void> = [];
  private readonly known = new WeakSet<object>();
  /** Where the first eye was in this frame. */
  private readonly first: Vector3;
  private readonly own: Vector3;
  private measured = false;
  private draws = 0;

  /** `eye`: which one looks through `camera` now, null when it is the page's own view. */
  constructor(private readonly camera: Object3D, private readonly eye: () => number | null) {
    this.first = camera.position.clone();
    this.own = camera.position.clone();
  }

  /** A new frame of the headset. */
  begin(): void { this.measured = false; }

  /** The world is about to be drawn. */
  look(scene: Object3D): void {
    if (this.draws++ % LOOK) return;
    scene.traverse((o: Lod) => { if (o.isLOD && typeof o.update === 'function') this.watch(o); });
  }

  /** All things of its class at once, for they share the method. */
  private watch(lod: Lod): void {
    let owner: object = lod;
    while (!Object.prototype.hasOwnProperty.call(owner, 'update')) owner = Object.getPrototypeOf(owner) as object;
    if (this.known.has(owner)) return;
    this.known.add(owner);
    const was = Object.getOwnPropertyDescriptor(owner, 'update')!, update = lod.update!, self = this;
    const ours = function (this: Lod, camera: Object3D): void { self.asFirst(camera, () => update.call(this, camera)); };
    Object.defineProperty(owner, 'update', { configurable: true, enumerable: was.enumerable ?? false, writable: true, value: ours });
    this.undo.push(() => { if ((owner as Lod).update === ours) Object.defineProperty(owner, 'update', was); });
  }

  private asFirst(camera: Object3D, choose: () => void): void {
    const eye = camera === this.camera ? this.eye() : null;
    if (eye === null) return choose();
    const { matrixWorld } = camera;
    if (!eye || !this.measured) {
      this.first.setFromMatrixPosition(matrixWorld);
      this.measured = true;
      return choose();
    }
    this.own.setFromMatrixPosition(matrixWorld);
    at(matrixWorld, this.first);
    try { choose(); } finally { at(matrixWorld, this.own); }
  }

  dispose(): void { for (const f of this.undo.splice(0)) f(); }
}

/** Not with `setPosition`: matrices of the page's camera are watched, and this is nothing a page should hear of. */
function at({ elements: e }: Matrix4, { x, y, z }: Vector3): void { e[12] = x; e[13] = y; e[14] = z; }
