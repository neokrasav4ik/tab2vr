// A page blurs what is far or near by so many points of its picture. How wide that looks depends on how large a point is: the eye of a headset
// sees four times as much of the world as the narrow lens of some pages, with fewer points, and the picture gets smaller still when the graphics
// card can't keep up. The world then drowns in a blur that is mild on the flat screen. So the steps of the blur are made shorter, until it is as
// wide against the things in the world as the page has it.
import type { Vector2 } from 'three';

/** three.js's own blur for WebGPU pages names its materials so. */
const BLUR = /gaussian.?blur/i;
interface Lens { elements: ArrayLike<number> }
const FINEST = 0.1; // of a point: less is no blur at all

/** The length of a step in the eye, as a part of the page's. `lens`: the fifth number of the projection. */
export function blurStep(eye: { height: number; lens: number }, page: { height: number; lens: number }): number {
  const k = (eye.height * eye.lens) / (page.height * page.lens);
  return k > 0 && k < 1 ? Math.max(k, FINEST) : 1; // longer steps would leave gaps
}

/** One point of a picture, as parts of its width and height. */
function isPoint(v: unknown): v is Vector2 {
  const { x, y, isVector2 } = (v ?? {}) as Vector2;
  return !!isVector2 && [x, y].every((n) => n > 0 && n <= 1 && Math.abs(1 / n - Math.round(1 / n)) < 1e-3);
}

/** What three.js draws with, and what it has bound for a draw. */
interface Drawn { material?: { name?: string }; getBindings(): ReadonlyArray<{ bindings: ReadonlyArray<{ uniforms?: Array<{ nodeUniform?: { node?: { value: unknown } } }> }> }> }
export interface Drawing { draw(object: Drawn, info: unknown): void }

export class BlurWidth {
  private readonly points = new WeakMap<object, Set<Vector2>>();
  private readonly seen = new WeakSet<object>();
  private step = 1;
  /** `height`: of the page's picture on the flat screen, in points. */
  constructor(private readonly height: number) {}

  /** What the eye looks through in this frame, and the fifth number of the page's own projection. */
  look(height: number, eye: Lens, page: number): void { this.step = blurStep({ height, lens: eye.elements[5]! }, { height: this.height, lens: page }); }

  /** Draws one step of the page's picture. The page's numbers are its own again afterwards. */
  during(object: unknown, draw: () => void): void {
    const material = (object as { material?: object } | null)?.material, { step } = this;
    const all = step !== 1 && material ? [...(this.points.get(material) ?? [])].map((v) => [v, v.x, v.y] as const) : [];
    for (const [v, x, y] of all) v.set(x * step, y * step);
    try { draw(); } finally { for (const [v, x, y] of all) v.set(x, y); }
  }

  /** Everything that is drawn passes here. A blur is known from its second frame on. Returns the way back. */
  listen(backend: Drawing): () => void {
    const { draw } = backend, self = this;
    let over = false;
    const mine: Drawing['draw'] = function (this: Drawing, object, info) {
      if (!over) self.note(object);
      draw.call(this, object, info);
    };
    backend.draw = mine;
    return () => { over = true; if (backend.draw === mine) backend.draw = draw; };
  }

  private note(object: Drawn): void {
    const { material } = object;
    if (this.seen.has(object)) return;
    this.seen.add(object);
    if (!material || !BLUR.test(material.name ?? '')) return;
    const all = this.points.get(material) ?? new Set<Vector2>();
    this.points.set(material, all);
    for (const { bindings } of object.getBindings()) for (const { uniforms } of bindings) for (const { nodeUniform } of uniforms ?? []) if (isPoint(nodeUniform?.node?.value)) all.add(nodeUniform.node.value);
  }
}
