// WebGPU: three.js multiplies the finished picture by its transparency, and the headset has nothing behind it: such places turn black.
// Pages use transparency for marks of their own (fire that must not be smoothed), and their pipeline puts it right at the end.
// When VR draws the bare scene, the last thing in it makes the whole picture solid and leaves the colours alone.
import type { Material, Matrix4 } from 'three';
import { ownNodes } from './own-shader';
import { baseCtor, type Mesh, type PerspectiveCamera, type Scene } from './three';

// three.js constants
const CUSTOM_BLENDING = 5, ADD = 100, ZERO = 200, ONE = 201, DOUBLE_SIDE = 2;
const LAST = 1e9;

export class SolidPicture {
  private readonly cover: Mesh;

  private constructor(cover: Mesh) { this.cover = cover; }

  /** Null: the page has nothing to take the classes from yet. */
  static for(scene: Scene): SolidPicture | null {
    let sample: Mesh | undefined;
    scene.traverse((o) => { if (!sample && (o as Mesh).isMesh) sample = o as Mesh; });
    // Mesh → Object3D → EventDispatcher → Object
    const MeshC = sample && (baseCtor(sample, 3) as (new () => Mesh) | null);
    if (!MeshC) return null;
    const cover = new MeshC(); // comes with an empty geometry and a MeshBasicMaterial
    cover.geometry.setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x, y, z: 0 })) as never);
    Object.assign(cover.material, {
      transparent: true, depthTest: false, depthWrite: false, side: DOUBLE_SIDE, toneMapped: false, fog: false,
      blending: CUSTOM_BLENDING, blendEquation: ADD, blendSrc: ZERO, blendDst: ONE, blendEquationAlpha: ADD, blendSrcAlpha: ONE, blendDstAlpha: ZERO,
    });
    ownNodes(cover.material as Material); // WebGL takes no notice of it
    Object.assign(cover, { frustumCulled: false, renderOrder: LAST, matrixAutoUpdate: false });
    return new SolidPicture(cover);
  }

  /** `meter`: scene units in a real meter. */
  draw(scene: Scene, eye: PerspectiveCamera, layers: number, meter: number, draw: () => void): void {
    const { cover } = this;
    // Close to the eyes, and wide enough for both of them and for a quick turn of the head.
    const distance = eye.near * 2 + 0.2 * meter, size = distance * 20;
    for (const m of [cover.matrix, cover.matrixWorld] as Matrix4[]) {
      m.makeScale(size, size, 1).setPosition(0, 0, -distance).premultiply(eye.matrixWorld);
    }
    cover.layers.mask = layers;
    scene.children.push(cover); // not add(): the page must not notice
    try { draw(); } finally {
      const i = scene.children.lastIndexOf(cover);
      if (i >= 0) scene.children.splice(i, 1);
    }
  }

  dispose(): void {
    this.cover.geometry.dispose();
    (this.cover.material as { dispose(): void }).dispose();
  }
}
