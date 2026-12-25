// Pages with far views may ask three.js for a depth buffer the other way round (`reversedDepthBuffer`): 1 is near, 0 is far. The lenses that
// the browser gives for the headset are of the usual kind, and three.js takes them as they are: what is far would cover what is near.
import type { PerspectiveCamera, WebGLRenderer } from './three';

type Lens = { elements: number[] };
type Eye = PerspectiveCamera & { _reversedDepth?: boolean };
type Xr = { getCamera(): { cameras: Eye[] }; updateCamera?(camera: PerspectiveCamera): void };

type DepthState = { getReversed?(): boolean; setReversed?(on: boolean): void };
const depthOf = (renderer: WebGLRenderer) => (renderer as { state?: { buffers?: { depth?: DepthState } } }).state?.buffers?.depth;

/** Earlier versions turned the lens round for each draw themselves; their cameras know nothing of it. */
function isReversed(renderer: WebGLRenderer, camera: PerspectiveCamera): boolean {
  const { capabilities, reversedDepthBuffer } = renderer as unknown as { capabilities?: { reversedDepthBuffer?: boolean }; /** WebGPU */ reversedDepthBuffer?: boolean };
  return 'reversedDepth' in camera && !!(reversedDepthBuffer ?? capabilities?.reversedDepthBuffer);
}

/** From depths of -1 (near) to 1 (far) to those of 1 to 0. `near`: what the lens has for the near, 0 in WebGPU. */
export function reverseLens<T extends Lens>(lens: T, near: -1 | 0 = -1): T {
  const e = lens.elements;
  for (let i = 2; i < 16; i += 4) e[i] = (e[i + 1]! - e[i]!) / (1 - near);
  return lens;
}

/** For pictures that three.js draws for both eyes at once. It reads the usual lenses each time before it draws, so they are turned right after that. */
export function reverseEyes(renderer: WebGLRenderer, camera: PerspectiveCamera): () => void {
  const xr = renderer.xr as unknown as Xr, { updateCamera } = xr;
  if (!updateCamera || !('reversedDepth' in camera)) return () => {};
  const always = isReversed(renderer, camera), depth = depthOf(renderer);
  const near = (renderer as { isWebGPURenderer?: boolean }).isWebGPURenderer ? 0 : -1;
  const own = Object.prototype.hasOwnProperty.call(xr, 'updateCamera'), turned = new Map<Eye, { usual: number[]; now: number[] }>();
  const back = () => {
    // Untouched since: a new frame of the headset has its own lenses already.
    for (const [eye, { usual, now }] of turned) if (now.every((n, i) => n === eye.projectionMatrix.elements[i])) { eye.projectionMatrix.fromArray(usual); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(); }
    turned.clear();
  };
  xr.updateCamera = function (page) {
    back();
    updateCamera.call(xr, page);
    const now = always || !!depth?.getReversed?.(); // a page may also turn it round for some of its draws only
    for (const eye of xr.getCamera().cameras) {
      if (!now) { eye._reversedDepth = false; continue; }
      const usual = [...eye.projectionMatrix.elements];
      eye._reversedDepth = true; // or three.js makes a lens of its own
      turned.set(eye, { usual, now: [...reverseLens(eye.projectionMatrix, near).elements] });
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(); // shaders find places in the world from the depth with it
    }
  };
  return () => {
    back();
    for (const eye of xr.getCamera().cameras) eye._reversedDepth = false;
    if (own) xr.updateCamera = updateCamera; else delete xr.updateCamera;
  };
}

/** How a page has the depth for this draw only, though the renderer was made with the usual one. `lens`: its camera's lens is turned too. */
export interface OwnDepth { lens: boolean }
export function ownDepth(renderer: WebGLRenderer, camera?: PerspectiveCamera): OwnDepth | null {
  const { capabilities } = renderer as unknown as { capabilities?: { reversedDepthBuffer?: boolean } };
  return !capabilities?.reversedDepthBuffer && depthOf(renderer)?.getReversed?.() ? { lens: !!(camera as Eye | undefined)?._reversedDepth } : null;
}

/** The same for a draw that is repeated without the page. Until the returned function is called. */
export function turnDepth(renderer: WebGLRenderer, { lens }: OwnDepth, camera?: PerspectiveCamera): () => void {
  const depth = depthOf(renderer)!, eye = lens ? (camera as Eye) : null, { projectionMatrix: p, projectionMatrixInverse: inverse } = eye ?? {};
  const own = p && [p.clone(), inverse!.clone()] as const, was = !!eye?._reversedDepth;
  if (eye && !was) { reverseLens(p!); inverse!.copy(p!).invert(); eye._reversedDepth = true; }
  depth.setReversed!(true);
  return () => {
    depth.setReversed!(false);
    if (own) { p!.copy(own[0]); inverse!.copy(own[1]); eye!._reversedDepth = was; }
  };
}
