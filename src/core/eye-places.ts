// three.js writes where the eyes are straight into the world matrices of its two cameras. Their own place stays the one in the room, and they have no
// parent. A page that gets such a camera before a draw and asks it where it looks (`getWorldDirection`) makes three.js work the world matrix out
// anew, without the place of the player: that eye then sees the world from its zero point. And `camera.position` leads the page astray, too.
// So each eye gets its place in the world as its own, and three.js gets the one in the room back before it places the eyes again.
import type { Matrix4 } from 'three';
import type { PerspectiveCamera, WebGLRenderer } from './three';

type Eye = PerspectiveCamera;
type Xr = { getCamera(): Eye & { cameras: Eye[] }; updateCamera?(camera: PerspectiveCamera): void };

export function placeEyesInWorld(renderer: WebGLRenderer): () => void {
  const xr = renderer.xr as unknown as Xr, { updateCamera } = xr;
  if (!updateCamera || xr.getCamera.length) return () => {}; // before r137 three.js places the eyes whenever it asks for them (old-three.ts)
  const own = Object.prototype.hasOwnProperty.call(xr, 'updateCamera'), placed = new Map<Eye, { room: Matrix4; world: Matrix4 }>();
  const all = () => { const eyes = xr.getCamera(); return [eyes, ...eyes.cameras]; };
  const put = (eye: Eye, m: Matrix4) => { eye.matrix.copy(m); m.decompose(eye.position, eye.quaternion, eye.scale); };
  const back = () => {
    // Another matrix by now: a new frame of the headset has put the eye somewhere else in the room.
    for (const [eye, { room, world }] of placed) if (eye.matrix.equals(world)) put(eye, room);
    placed.clear();
  };
  const mine = xr.updateCamera = function (page) {
    back();
    updateCamera.call(xr, page);
    for (const eye of all()) {
      const room = eye.matrix.clone();
      put(eye, eye.matrixWorld);
      eye.updateMatrix(); // as three.js works it out for the page, to the last digit: else `back` would not know it again
      placed.set(eye, { room, world: eye.matrix.clone() });
    }
  };
  return () => {
    back();
    if (xr.updateCamera !== mine) return;
    if (own) xr.updateCamera = updateCamera; else delete xr.updateCamera;
  };
}
