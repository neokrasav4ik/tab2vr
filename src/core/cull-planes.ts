// WebGPU: three.js asks an object whether it is in the picture. Pages that answer in their own way (own `intersectsFrustum`) read the six planes
// of the picture. For a camera with two eyes three.js r187 and newer pass a pair of pictures, which has no planes: the page breaks in the first VR frame.
// We add what older versions gave: the planes of one picture that holds both eyes.
import type { ArrayCamera, Frustum, Matrix4, Plane } from 'three';
import { baseCtor, type Mesh, type Scene } from './three';

interface Pair { setFromArrayCamera?(camera: ArrayCamera): Pair; getFrustum?(i: number): Frustum | undefined; planes?: Plane[] }

const done = new WeakSet<object>();
/** A picture of the page's own three.js, to make others like it. */
let like: Frustum | null = null;

/** Every pair of this three.js has planes from now on. */
export function givePlanes(pair: Pair): boolean {
  const proto = Object.getPrototypeOf(pair) as Pair, own = proto.setFromArrayCamera;
  if (done.has(proto) || pair.planes || !own || !pair.getFrustum) return false;
  done.add(proto);
  const wide = new WeakMap<Pair, { frustum: Frustum; view: Matrix4 }>();
  // three.js itself makes the camera of a headset wide enough for both eyes.
  const fill = (to: Pair, camera: ArrayCamera) => {
    let w = wide.get(to);
    if (!w) {
      // three.js draws a mirror with a copy of the headset's camera, and the copy has no eyes: its pair is empty, but the page asks it as well.
      const eye = to.getFrustum!(0) ?? like;
      if (!eye) return;
      like ??= eye.clone();
      wide.set(to, w = { frustum: eye.clone(), view: camera.projectionMatrix.clone() });
      to.planes = w.frustum.planes;
    }
    w.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    w.frustum.setFromProjectionMatrix(w.view, camera.coordinateSystem, (camera as { reversedDepth?: boolean }).reversedDepth);
  };
  proto.setFromArrayCamera = function (this: Pair, camera) {
    const result = own.call(this, camera);
    fill(this, camera);
    return result;
  };
  return true;
}

/** Finds out in the first VR frame what three.js passes: an object that is asked before all others and is never drawn. */
export class CullPlanes {
  private asked = false;

  draw(scene: Scene, camera: () => ArrayCamera, layers: number, draw: () => void): void {
    // The headset has not said yet where it is: there are no eyes, so no planes either, and nothing would be drawn. Nobody is asked.
    if (!camera().cameras.length) {
      const { visible } = scene;
      scene.visible = false;
      try { draw(); } finally { scene.visible = visible; }
      return;
    }
    const probe = this.asked ? null : this.probe(scene, camera);
    if (!probe) return draw();
    probe.layers.mask = layers;
    scene.children.unshift(probe); // not add(): the page must not notice
    try { draw(); } finally {
      const i = scene.children.indexOf(probe);
      if (i >= 0) scene.children.splice(i, 1);
      probe.geometry.dispose();
      (probe.material as { dispose(): void }).dispose();
    }
  }

  private probe(scene: Scene, camera: () => ArrayCamera): Mesh | null {
    let sample: Mesh | undefined;
    scene.traverse((o) => { if (!sample && (o as Mesh).isMesh) sample = o as Mesh; });
    // Mesh → Object3D → EventDispatcher → Object
    const MeshC = sample && (baseCtor(sample, 3) as (new () => Mesh) | null);
    if (!MeshC) return null;
    const probe = new MeshC() as Mesh & { intersectsFrustum(f: unknown): boolean };
    probe.intersectsFrustum = (f) => {
      this.asked = true;
      // This pair is already filled for the frame: once more, now with planes.
      if (givePlanes(f as Pair)) (f as Pair).setFromArrayCamera!(camera());
      return false;
    };
    return probe;
  }
}
