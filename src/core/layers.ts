// Layers of the page's camera, in VR.
// three.js gives layers 1 and 2 to the left and the right eye. A page that keeps something of its own there
// would show it to one eye only, and things it hides from its camera would appear.
import type { ArrayCamera } from 'three';
import type { Scene } from './three';

/** While `draw` runs, both eyes see exactly the layers in `mask`. */
export function withEyeLayers(scene: Scene, mask: number, draw: () => void): void {
  const own = Object.hasOwn(scene, 'onBeforeRender');
  const before = scene.onBeforeRender;
  // Called after three.js has set up the eyes and before it looks for what they see.
  scene.onBeforeRender = function (this: Scene, ...args: Parameters<Scene['onBeforeRender']>) {
    const camera = args[2] as unknown as ArrayCamera;
    if (camera.isArrayCamera) for (const c of [camera, ...camera.cameras]) c.layers.mask = mask;
    before.apply(this, args);
  };
  try { draw(); } finally {
    if (own) scene.onBeforeRender = before;
    else delete (scene as Partial<Scene>).onBeforeRender;
  }
}

/**
 * Some pages draw the world in parts, by layers: first most of it, then a few things over the finished picture.
 * The headset gets all the parts in one go, in the first draw of the frame.
 */
export class LayerParts {
  private known = 0; // all the parts of the last frame
  private seen = 0;
  private first: number | null = null;

  /** The page draws the world with these layers. Returns the layers to draw now, or null: they are in the picture, or will be in the next frame. */
  next(mask: number): number | null {
    this.seen |= mask;
    if (this.first !== null && this.first !== mask) return null;
    this.first = mask;
    return this.all(mask);
  }
  all(mask: number): number { return mask | this.known; }
  endFrame(): void {
    if (this.first !== null) this.known = this.seen;
    this.first = null;
    this.seen = 0;
  }
  reset(): void { this.known = this.seen = 0; this.first = null; }
}
