// A picture that is bent like by the lens of a camera has no true depth away from its middle: what is near lies in another place for each eye,
// and there the bend is another one. So the picture is made straight again, at no cost: the last step of a page is a rectangle over the whole
// picture, and in its place goes a net whose corners stand where a straight picture has them. Each pixel is still drawn once, by the page's
// own shader, and is as sharp as it was.
import { covers, type FlatCamera } from './overlays';
import type { Mesh, Object3D } from './three';

/** What is seen `p` from the middle was `p * (a + x * p.x² + y * p.y²)` from it before the page's steps. -1..1 is the whole picture. */
export interface Bend { a: number; x: number; y: number }
type Geometry = Mesh['geometry'];
type Attribute = Geometry['attributes'][string];

const CELLS = 48; // along each side: between the corners it is less than a tenth of a pixel off
const LEAST = 0.01; // of the way to the edge

/** Where a place of the bent picture belongs. `k`: how strong the lens is that the page draws its world with. */
export function straight({ a, x, y }: Bend, k: number, px: number, py: number): [number, number] {
  const s = (a + x * px * px + y * py * py) / k;
  return [px * s, py * s];
}

/** A picture that is bent the other way would leave the edges of the view empty. */
export const worthIt = ({ a, x, y }: Bend, k: number): boolean => Math.max(x, y) > LEAST && Math.min(x, y) >= 0 && a + Math.min(x, y) >= k;

/** The one thing that a step of the page draws, if that is a plain rectangle over the whole picture, or a triangle around it. */
export function stepOf(object: Object3D, camera: FlatCamera): Mesh | null {
  const meshes: Mesh[] = [];
  object.traverseVisible((o) => { if ((o as Mesh).geometry) meshes.push(o as Mesh); });
  const mesh = meshes[0], position = mesh?.geometry.attributes['position'];
  return meshes.length === 1 && mesh!.isMesh && !Array.isArray(mesh!.material) && position && (position.count === 3 || position.count === 4) && covers(mesh!, camera) ? mesh! : null;
}

/** The same rectangle as a net. Null: it isn't one that can be told from its first corners. */
export function netOf(flat: Geometry, bend: Bend, k: number, cells = CELLS): Geometry | null {
  const all = Object.entries(flat.attributes) as Array<[string, Attribute]>, at = flat.attributes['position'] as Attribute;
  if (all.some(([, t]) => (t as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute || (t as { isInstancedBufferAttribute?: boolean }).isInstancedBufferAttribute)) return null;
  const [[ax, ay], [bx, by], [cx, cy]] = [0, 1, 2].map((i) => [at.getX(i), at.getY(i)]) as [[number, number], [number, number], [number, number]];
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay), half = -Math.min(ax, bx, cx), high = -Math.min(ay, by, cy);
  if (Math.abs(area) < 1e-6 || half <= 0 || high <= 0) return null;
  const corners: Array<[number, number]> = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) for (const [m, n] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) corners.push([((i + m) / cells) * 2 - 1, ((j + n) / cells) * 2 - 1]);
  const net = flat.clone() as Geometry;
  for (const [name, old] of all) {
    const n = old.itemSize, values = new Float32Array(corners.length * n), one = (i: number, c: number) => (old.array as ArrayLike<number>)[i * n + c]!;
    corners.forEach(([px, py], i) => {
      const [x, y] = [px * half, py * high], u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area;
      for (let c = 0; c < n; c++) values[i * n + c] = one(0, c) + (one(1, c) - one(0, c)) * u + (one(2, c) - one(0, c)) * v;
      if (old === at) { const [qx, qy] = straight(bend, k, px, py); values[i * n] = qx * half; values[i * n + 1] = qy * high; }
    });
    net.setAttribute(name, new (old.constructor as new (a: Float32Array, n: number) => Attribute)(values, n));
  }
  net.setIndex(null);
  net.clearGroups();
  net.setDrawRange(0, Infinity);
  return net;
}

export class LensGrid {
  private nets = new Map<Geometry, Geometry | null>();
  private bend: Bend | null = null;
  private k = 1;

  set(bend: Bend | null, k: number): void {
    this.dispose();
    this.bend = bend && k && worthIt(bend, k) ? bend : null;
    this.k = k;
  }

  get wanted(): boolean { return !!this.bend; }

  /** `draw` finds the net in the place of the rectangle. */
  draw(mesh: Mesh, draw: () => void): void {
    const { geometry } = mesh;
    let net = this.nets.get(geometry);
    if (net === undefined) this.nets.set(geometry, (net = this.bend && netOf(geometry, this.bend, this.k)));
    if (!net) return draw();
    mesh.geometry = net;
    try { draw(); } finally { mesh.geometry = geometry; }
  }

  dispose(): void {
    for (const net of this.nets.values()) net?.dispose();
    this.nets = new Map();
  }
}
