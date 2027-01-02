// WebGPU: a shader that asks where the camera is (`cameraPosition`: fog, glints, far ground) gets one place for each eye in a headset. Up to the
// versions that fill this list apart from `update`, three.js replaces the step that fills it by the one that works the places out: the shader
// reads zeros, and r185, which calls that step once more while it builds the shader, without a frame, breaks at once: no picture at all.
// So the places are worked out first, when there is a frame to work them out from, and filled in after that.

type Step = (frame?: unknown, self?: unknown) => unknown;
export interface ThreeNode { isArrayBufferNode?: boolean; name?: string; update: Step; updateBuffer?: unknown; onUpdate?(step: Step, type?: unknown): ThreeNode }

/** three.js's own name of the list in its shaders. */
const NAME = 'cameraPositions';
const done = new WeakSet<object>();

/** All nodes of this three.js from now on; any of them will do to get there, such as the one each renderer has. */
export function fillPositions(node: ThreeNode): boolean {
  let proto: ThreeNode | null = null;
  for (let p = Object.getPrototypeOf(node) as ThreeNode | null; p; p = Object.getPrototypeOf(p) as ThreeNode | null) if (Object.hasOwn(p, 'onUpdate')) proto = p; // the last one: all nodes have it
  if (!proto || done.has(proto)) return false;
  done.add(proto);
  const { onUpdate } = proto;
  proto.onUpdate = function (this: ThreeNode, step, type) {
    if (!this.isArrayBufferNode || this.name !== NAME || this.updateBuffer) return onUpdate!.call(this, step, type);
    const fill = (Object.getPrototypeOf(this) as ThreeNode).update;
    return onUpdate!.call(this, function (this: ThreeNode, frame, self) {
      if (frame) step.call(this, frame, self);
      fill.call(this);
    }, type);
  };
  return true;
}
