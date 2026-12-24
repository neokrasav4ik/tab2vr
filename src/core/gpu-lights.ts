// Pages with many lights let three.js sort them into the parts of the picture that they reach (`ClusteredLighting`). It believes that a lens looks
// straight ahead. Those of a headset look outwards and down: the light of a fire then ends at a straight edge, somewhere else in each eye.
// The parts stay where they are, and the lights are shifted for the sorting as the lens shifts them.
import type { PerspectiveCamera } from 'three';
import type { GpuRenderer } from './webgpu';

interface Frame { camera: PerspectiveCamera; renderer: { compute(...what: unknown[]): unknown } }
interface LightsNode { isClusteredLightsNode?: boolean; updateBefore(frame: Frame): unknown }
interface Lighting { getNode?(scene: object, ...rest: unknown[]): LightsNode }

type Lens = Pick<PerspectiveCamera, 'near' | 'far' | 'matrixWorldInverse' | 'projectionMatrix'>;

/** A lens that looks straight ahead, and a view that leans as much instead. Null: it does look straight ahead. */
export function straighten({ near, far, matrixWorldInverse, projectionMatrix }: Lens): Lens | null {
  const view = matrixWorldInverse.clone(), projection = projectionMatrix.clone(), p = projection.elements, v = view.elements;
  const x = p[8]! / p[0]!, y = p[9]! / p[5]!, lean = Math.hypot(x, y);
  if (!lean || p[15] !== 0) return null;
  // A leaning ball of light reaches further than an upright one, at most so much. In a world as much smaller the upright one covers it.
  const wider = lean / 2 + Math.sqrt(1 + (lean * lean) / 4);
  for (let c = 0; c < 16; c += 4) {
    v[c] = (v[c]! + x * v[c + 2]!) / wider;
    v[c + 1] = (v[c + 1]! + y * v[c + 2]!) / wider;
    v[c + 2]! /= wider;
  }
  p[8] = p[9] = 0;
  return { near: near / wider, far: far / wider, matrixWorldInverse: view, projectionMatrix: projection };
}

export function lightsForLenses(gpu: GpuRenderer): () => void {
  const lighting = (gpu as unknown as { lighting?: Lighting }).lighting, getNode = lighting?.getNode;
  if (!lighting || !getNode) return () => {};
  const own = Object.prototype.hasOwnProperty.call(lighting, 'getNode'), nodes = new Map<LightsNode, () => void>();
  const watch = (node: LightsNode) => {
    const { updateBefore } = node, had = Object.prototype.hasOwnProperty.call(node, 'updateBefore');
    const mine = node.updateBefore = function (this: LightsNode, frame) {
      const { camera, renderer: r } = frame, lens = straighten(camera), seen = (by: object) => Object.create(frame, { camera: { value: by } }) as Frame;
      if (!lens) return updateBefore.call(this, frame);
      const eye = Object.create(camera, Object.fromEntries(Object.entries(lens).map(([k, value]) => [k, { value }]))) as object;
      updateBefore.call(this, seen(eye));
      // The shaders of the page find the lights with the same numbers: they get those of the eye, and nothing is sorted again. By now the frame has forgotten its camera.
      const compute = Object.getOwnPropertyDescriptor(r, 'compute');
      r.compute = () => undefined;
      try { return updateBefore.call(this, seen(camera)); } finally { if (compute) Object.defineProperty(r, 'compute', compute); else delete (r as Partial<typeof r>).compute; }
    };
    nodes.set(node, () => { if (node.updateBefore === mine) { if (had) node.updateBefore = updateBefore; else delete (node as Partial<LightsNode>).updateBefore; } });
  };
  const mine = lighting.getNode = function (scene, ...rest) {
    const node = getNode.call(this, scene, ...rest);
    if (node?.isClusteredLightsNode && !nodes.has(node)) watch(node);
    return node;
  };
  return () => {
    for (const f of nodes.values()) f();
    nodes.clear();
    if (lighting.getNode !== mine) return;
    if (own) lighting.getNode = getNode; else delete lighting.getNode;
  };
}
