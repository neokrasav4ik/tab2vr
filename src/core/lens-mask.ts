// A headset's lenses don't show the corners of the picture. A headset may say which part it shows, and what lies outside need not be drawn.
// Here it is only noted for the diagnostics whether it does say so, and how much there would be to gain.
interface MaskEvent extends Event { eye: XREye; index: number; /** x, y at a distance of 1 */ vertices: Float32Array; indices: Uint32Array }
type Point = [x: number, y: number];
type Win = { XRSession?: { prototype: object } };

/** The part of a triangle that is inside of the picture, in shares of the picture. */
function inside(points: Point[]): number {
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1]] as const) {
    const out: Point[] = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]!, a = 1 - sign * p[axis], b = 1 - sign * q[axis];
      if (a >= 0) out.push(p);
      if (a * b < 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    });
    points = out;
  }
  let twice = 0;
  points.forEach((p, i) => { const q = points[(i + 1) % points.length]!; twice += p[0] * q[1] - q[0] * p[1]; });
  return Math.abs(twice) / 2 / 4; // the picture reaches from -1 to 1
}

/** How much of an eye's picture is seen, 0 to 1. `projection`: column by column. Nothing given: all of it. */
export function seenShare(vertices: ArrayLike<number>, indices: ArrayLike<number>, projection: ArrayLike<number>): number {
  if (!vertices.length || !indices.length) return 1;
  const at = (i: number): Point => [projection[0]! * vertices[2 * i]! - projection[8]!, projection[5]! * vertices[2 * i + 1]! - projection[9]!];
  let sum = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) sum += inside([at(indices[i]!), at(indices[i + 1]!), at(indices[i + 2]!)]);
  return sum;
}

export class LensMask {
  private readonly masks = new Map<string, MaskEvent>();
  private readonly lenses = new Map<string, Float32Array>();
  private asked = false;

  constructor(private readonly win: object) {}

  /** Right when the session is there: the headset says it once, and does not wait. */
  listen(session: XRSession): void {
    this.masks.clear();
    this.lenses.clear();
    this.asked = true;
    session.addEventListener('visibilitymaskchange' as 'visibilitychange', (e) => { const m = e as unknown as MaskEvent; this.masks.set(m.eye + ' ' + (m.index ?? 0), m); });
  }

  look(views: readonly XRView[]): void {
    for (const { eye, projectionMatrix } of views) if (!this.lenses.has(eye)) this.lenses.set(eye, projectionMatrix.slice());
  }

  get report(): object | string | null {
    if (!('onvisibilitymaskchange' in ((this.win as Win).XRSession?.prototype ?? {})) && !this.masks.size) return 'this browser has no such thing';
    if (!this.asked) return null;
    if (!this.masks.size) return 'the headset has not said anything';
    return [...this.masks].map(([view, { eye, vertices, indices }]) => {
      const lens = this.lenses.get(eye);
      return { view, corners: vertices.length / 2, triangles: indices.length / 3, seenPercent: lens ? +(100 * seenShare(vertices, indices, lens)).toFixed(1) : null };
    });
  }
}
