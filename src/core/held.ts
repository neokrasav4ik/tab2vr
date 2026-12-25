// Many games hang what the player holds on their camera. For an eye that camera is the eye, and what hangs on it would be at the same
// place before both: flat, as if it were endlessly far away, and turned with the head instead of the hand that aims.
import type { Matrix4 } from 'three';
import type { Mesh, Object3D, PerspectiveCamera } from './three';
import { BEHIND, SIDE, WIDE } from './side-views';

const REACH = 2.5; // meters: what is further away than this is not in anybody's hands
const COVERS = 0.95; // of the page's view: a picture this large is a flash or a shade over everything the player sees

/** Something that hangs on the camera, by itself or with others. `around`: the player sits in it. */
export interface Held { object: Object3D; around: boolean }

interface Size { reach: number; covers: boolean; left: number; right: number; behind: number }

/** How far everything visible in `object` reaches, as the camera sees it, and whether something in it covers the page's whole view. */
function sizeOf(object: Object3D, back: Matrix4, wide: number, high: number): Size | null {
  let reach = 0, any = false, covers = false, left = 0, right = 0, behind = 0;
  object.traverseVisible((o) => {
    const { geometry, isMesh, skeleton } = o as Mesh & { skeleton?: { bones: Object3D[] } };
    if (!isMesh || !geometry?.attributes['position']) return;
    if (skeleton) { // its own shape is that of a model at rest, which may be anywhere
      const at = o.position.clone();
      for (const b of skeleton.bones) if (b) reach = Math.max(reach, at.setFromMatrixPosition(b.matrixWorld).applyMatrix4(back).length());
      any = true;
      return;
    }
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!.clone().applyMatrix4(back.clone().multiply(o.matrixWorld)), far = -min.z;
    if (!Number.isFinite(min.x + max.x + min.y + max.y + min.z + max.z)) return;
    any = true;
    reach = Math.max(reach, -min.x, max.x, -min.y, max.y, far, max.z);
    left = Math.min(left, min.x);
    right = Math.max(right, max.x);
    behind = Math.max(behind, max.z);
    if (far > 0 && Math.min(-min.x, max.x) >= far * wide * COVERS && Math.min(-min.y, max.y) >= far * high * COVERS) covers = true;
  });
  return any ? { reach, covers, left, right, behind } : null;
}

/**
 * What the player holds, of all that hangs on `camera`. `fov`, `aspect`: the page's own. Matrices have to be up to date.
 * `apart`: where the page has a camera that is there for just that, and nothing it draws is too far away.
 */
export function heldBy(camera: PerspectiveCamera, fov: number, aspect: number, meter = 1, apart: Matrix4 | null = null): Held[] {
  const found: Held[] = [];
  if (!camera.children.length) return found;
  const back = (apart ?? camera.matrixWorld).clone().invert(), far = apart ? Infinity : REACH * meter, high = Math.tan((fov * Math.PI) / 360), wide = high * aspect;
  const look = (list: readonly Object3D[]): void => {
    for (const object of list) {
      const size = object.visible ? sizeOf(object, back, wide, high) : null;
      if (!size) continue;
      const around = size.reach <= far && -size.left > SIDE * meter && size.right > SIDE * meter && size.right - size.left > WIDE * meter && size.behind > BEHIND * meter;
      if (around || (size.reach <= far && !size.covers)) found.push({ object, around });
      else if (!(object as Mesh).isMesh) look(object.children); // a group of all that hangs there
    }
  };
  look(camera.children);
  return found;
}

/** Moves them by `move`, in the world. Again and again is the same as once: each starts from what it hangs on. */
export function moveHeld({ object }: Held, move: Matrix4): void {
  const { parent } = object;
  if (!parent) return; // the page has taken it off
  const own = parent.matrixWorld.clone();
  parent.matrixWorld.premultiply(move);
  try { object.updateMatrixWorld(true); } finally { parent.matrixWorld.copy(own); }
}
