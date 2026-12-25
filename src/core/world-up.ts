// Most worlds of three.js have y up. Some pages have z up, and tell their camera so: it is `camera.up`. The body, the horizon and the
// sticks are worked out as if y was up, and only what goes back to the page is turned to the way it has its world.
import type { Matrix4 } from 'three';
import type { Object3D, PerspectiveCamera } from './three';

export type Vec = [number, number, number];
export interface Place { pos: Vec; dir: Vec; roll: number }

const ACROSS = 0.3; // of the look: so much it has to go to the side
const LEVEL = 0.02; // of the camera's right side

/**
 * Is z up in this world? A camera that looks at a world with y up straight from above is often told that its up is z too, for up can't be where
 * it looks. So the page has to say it of the whole world, or its camera has to look aside and still stand straight: from above it never does.
 */
export class WorldUp {
  z = false;

  see(camera: PerspectiveCamera, world?: Object3D | null): boolean {
    if (!isZ(camera)) return (this.z = false);
    if (this.z || (world && isZ(world))) return (this.z = true);
    const e = worldOf(camera).elements, right = Math.hypot(e[0]!, e[1]!, e[2]!) || 1, long = Math.hypot(e[8]!, e[9]!, e[10]!) || 1;
    return (this.z = Math.abs(e[2]!) / right < LEVEL && Math.abs(e[8]!) / long > ACROSS);
  }
}

const isZ = ({ up }: Object3D): boolean => !!up && up.z > 0.9999 && Math.abs(up.x) < 1e-3 && Math.abs(up.y) < 1e-3;

/** Where the page itself has put its camera now, also when three.js has not worked that out yet. */
function worldOf(c: PerspectiveCamera): Matrix4 {
  const m = c.matrix.clone().compose(c.position, c.quaternion, c.scale);
  return c.parent ? m.premultiply(c.parent.matrixWorld) : m;
}

/** Where the page's camera is and looks. `z`: that is up in the page's world, and is y in what comes back. */
export function placeOf(c: PerspectiveCamera, z = false): Place {
  const e = worldOf(c).elements, long = Math.hypot(e[8]!, e[9]!, e[10]!) || 1;
  const vec = (i: number, k: number): Vec => (z ? [e[i]! * k, e[i + 2]! * k, -e[i + 1]! * k] : [e[i]! * k, e[i + 1]! * k, e[i + 2]! * k]);
  return { pos: vec(12, 1), dir: vec(8, -1 / long), roll: Math.atan2(vec(0, 1)[1], vec(4, 1)[1]) };
}
