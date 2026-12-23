// Pages with far views may ask three.js for a depth buffer the other way round (`reversedDepthBuffer`): 1 is near, 0 is far. The lenses that
// the browser gives for the headset are of the usual kind, and three.js takes them as they are: what is far would cover what is near.
import type { PerspectiveCamera, WebGLRenderer } from './three';

type Lens = { elements: number[] };
type Eye = PerspectiveCamera & { _reversedDepth?: boolean };
type Xr = { getCamera(): { cameras: Eye[] }; updateCamera?(camera: PerspectiveCamera): void };

/** Earlier versions turned the lens round for each draw themselves; their cameras know nothing of it. */
export function isReversed(renderer: WebGLRenderer, camera: PerspectiveCamera): boolean {
  return 'reversedDepth' in camera && !!(renderer.capabilities as { reversedDepthBuffer?: boolean }).reversedDepthBuffer;
}

/** From depths of -1 (near) to 1 (far) to those of 1 to 0. */
export function reverseLens<T extends Lens>(lens: T): T {
  const e = lens.elements;
  for (let i = 2; i < 16; i += 4) e[i] = (e[i + 1]! - e[i]!) / 2;
  return lens;
}

/** For pictures that three.js draws for both eyes at once. It reads the usual lenses each time before it draws, so they are turned right after that. */
export function reverseEyes(renderer: WebGLRenderer, camera: PerspectiveCamera): () => void {
  const xr = renderer.xr as unknown as Xr, { updateCamera } = xr;
  if (!updateCamera || !isReversed(renderer, camera)) return () => {};
  const own = Object.prototype.hasOwnProperty.call(xr, 'updateCamera'), turned = new Map<Eye, { usual: number[]; now: number[] }>();
  const back = () => {
    // Untouched since: a new frame of the headset has its own lenses already.
    for (const [eye, { usual, now }] of turned) if (now.every((n, i) => n === eye.projectionMatrix.elements[i])) eye.projectionMatrix.fromArray(usual);
    turned.clear();
  };
  xr.updateCamera = function (page) {
    back();
    updateCamera.call(xr, page);
    for (const eye of xr.getCamera().cameras) {
      const usual = [...eye.projectionMatrix.elements];
      eye._reversedDepth = true; // or three.js makes a lens of its own
      turned.set(eye, { usual, now: [...reverseLens(eye.projectionMatrix).elements] });
    }
  };
  return () => {
    back();
    for (const eye of xr.getCamera().cameras) eye._reversedDepth = false;
    if (own) xr.updateCamera = updateCamera; else delete xr.updateCamera;
  };
}
