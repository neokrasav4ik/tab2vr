// Flat things that a page draws over its finished picture: gauges, a map, a sight. Their places are those of one flat screen. The lenses of
// the two eyes look apart, so in the headset the same place on both would be two places, and nobody could look at them. Effects that go over
// the whole picture (drops, darkened edges, a fade) are no such thing.
import type { Box3, OrthographicCamera } from 'three';
import type { Material, Mesh, Object3D, PerspectiveCamera } from './three';

const ENOUGH = 0.95; // of the way from the middle to each edge
const MANY = 4; // meshes: a step of a picture is one, rarely two or three

type Shaded = Material & { isShaderMaterial?: boolean; vertexShader?: string };

/** Does what this camera draws cover the whole picture? */
export function coversPicture(object: Object3D, camera: PerspectiveCamera | OrthographicCamera): boolean {
  const meshes: Mesh[] = [];
  object.traverseVisible((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
  return meshes.length <= MANY && meshes.some((m) => covers(m, camera));
}

export type FlatCamera = PerspectiveCamera | OrthographicCamera;

export function covers(mesh: Mesh, camera: FlatCamera): boolean {
  const { geometry } = mesh, material = [mesh.material].flat()[0] as Shaded | undefined;
  if (!geometry?.attributes['position']) return true; // corners made by the shader itself
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = (geometry.boundingBox as Box3).clone();
  // Shaders of full-screen steps often take the corners as places on the screen.
  if (!material?.isShaderMaterial || /projectionMatrix/.test(material.vertexShader ?? '')) {
    mesh.updateWorldMatrix(true, false);
    camera.updateMatrixWorld();
    box.applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  }
  return box.min.x <= -ENOUGH && box.min.y <= -ENOUGH && box.max.x >= ENOUGH && box.max.y >= ENOUGH;
}
