// How everybody in the world stands (three.js: `Skeleton.update`) is worked out on the processor and handed to the graphics card, one picture
// for each of them. It is the same for both eyes, but three.js does it again for every draw of the world, and many versions of it once more
// for the shadows. In a street full of people that is the most expensive thing of the second eye.
import type { Object3D, Skeleton, SkinnedMesh } from 'three';

const LOOK = 60; // frames: so often it is looked for the first one who can move

export class Poses {
  private done = new WeakSet<object>();
  private on = false;
  private left = 0;
  private undo: (() => void) | null = null;

  /** The page starts a draw of its own: it may have moved everybody since the one before. */
  draws(): void { this.done = new WeakSet(); this.on = true; }
  /** Its frame is over, and what was drawn last has been shown to both eyes. */
  rest(): void { this.on = false; }

  /** All of them share one class, that of the page's own three.js. */
  find(world: Object3D): void {
    if (this.undo || this.left-- > 0) return;
    this.left = LOOK;
    const one = firstIn(world);
    if (one) this.watch(Object.getPrototypeOf(one) as Skeleton);
  }

  private watch(all: Skeleton): void {
    const self = this, { update } = all;
    if (typeof update !== 'function' || !Object.hasOwn(all, 'update')) return;
    const mine = function (this: Skeleton): void {
      if (self.on) { if (self.done.has(this)) return; self.done.add(this); }
      update.call(this);
    };
    all.update = mine;
    this.undo = () => { if (all.update === mine) all.update = update; };
  }

  dispose(): void { this.rest(); this.undo?.(); this.undo = null; }
}

function firstIn(object: Object3D): Skeleton | null {
  const { skeleton } = object as SkinnedMesh;
  if (skeleton) return skeleton;
  for (const c of object.children) { const found = firstIn(c); if (found) return found; }
  return null;
}
