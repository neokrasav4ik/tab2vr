// The sun's shadow map covers the ground all around the player, and three.js draws into it everything that stands there, also that whose
// shadow falls behind him. Seen along the light, what an eye can see is a wedge: something next to that wedge throws its shadow next to it,
// too, however long it is. So while the map is drawn, what is outside of the wedges of both eyes is left out of it.
import type { Light, Object3D, PerspectiveCamera, Scene, WebGLRenderer } from './three';
import type { Frustum, Matrix4, OrthographicCamera, Sphere } from 'three';

type Point = readonly [number, number];
/** a line of the wedge's border in the world: what is further along the first three numbers than the last is outside */
type Side = readonly [number, number, number, number];
export interface EyeView { matrixWorld: Matrix4; projectionMatrix: Matrix4 }
interface Shadow { autoUpdate?: boolean; camera: OrthographicCamera; mapSize: { x: number; y: number }; radius?: number; normalBias?: number; getFrustum?: () => Frustum }

const WIDER = 0.05; // radians: when the page skips a frame, the map is seen again after the head has turned a little further
const TURNS = 3; // frames of the head's turn, for the same reason
const WIDEST = 1.48;
const SOFT = 0.03; // of half the map: soft edges look around themselves

/** The border of the points, counterclockwise. */
export function hull(points: Point[]): Point[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point[]): Point[] => {
    const h: Point[] = [];
    for (const q of list) {
      for (let a, b; h.length > 1 && (a = h[h.length - 2]!, b = h[h.length - 1]!, (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) <= 0);) h.pop();
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(p), ...half(p.reverse())];
}

/** The wedges that the eyes see, as the light sees them: their border, in the world. Null: not to be told. */
export function sidesOf(shadow: Shadow, eyes: EyeView[], wider = WIDER): Side[] | null {
  const { camera, mapSize } = shadow, m = camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse), e = m.elements, back = m.clone().invert();
  const more = (t: number): number => Math.sign(t) * Math.tan(Math.min(WIDEST, Math.atan(Math.abs(t)) + wider));
  const v = camera.position.clone(), points: Point[] = [], corners = [];
  for (let i = 0; i < 8; i++) corners.push(v.clone().set(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1).applyMatrix4(back));
  for (const { matrixWorld, projectionMatrix } of eyes) {
    const w = matrixWorld.elements, from = v.clone().setFromMatrixPosition(matrixWorld), ahead = v.clone().set(-w[8]!, -w[9]!, -w[10]!).normalize();
    // the lens itself, whichever way its depth goes: x and y of the picture to a direction
    const l = projectionMatrix.elements;
    if (l[11] !== -1 || l[15] !== 0) return null; // no perspective
    const far = Math.max(...corners.map((c) => c.distanceTo(from)));
    points.push(flat(e, from.x, from.y, from.z));
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
      const to = v.clone().set(more((x + l[8]!) / l[0]!), more((y + l[9]!) / l[5]!), -1).applyMatrix4(matrixWorld).sub(from), deep = to.dot(ahead);
      if (!(deep > 0)) return null;
      to.multiplyScalar(far / deep).add(from);
      points.push(flat(e, to.x, to.y, to.z));
    }
  }
  if (!points.every(([x, y]) => Number.isFinite(x + y))) return null;
  const border = hull(points);
  if (border.length < 3) return null;
  const { radius = 1, normalBias = 0 } = shadow, texel = 2 / Math.min(mapSize.x, mapSize.y);
  const across = Math.hypot(e[0]!, e[4]!, e[8]!), up = Math.hypot(e[1]!, e[5]!, e[9]!);
  const soft = SOFT + (4 * Math.abs(radius) + 4) * texel + 4 * Math.abs(normalBias) * Math.max(across, up);
  return border.map((a, i) => {
    const b = border[(i + 1) % border.length]!, x = b[1] - a[1], y = a[0] - b[0], long = Math.hypot(x, y);
    const px = x * e[0]! + y * e[1]!, py = x * e[4]! + y * e[5]!, pz = x * e[8]! + y * e[9]!, size = Math.hypot(px, py, pz);
    return [px / size, py / size, pz / size, (x * a[0] + y * a[1] - x * e[12]! - y * e[13]! + soft * long) / size] as const;
  });
}
const flat = (e: ArrayLike<number>, x: number, y: number, z: number): Point => [e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!];

/** Is the page's camera where the first eye is? Only then the picture is what the eyes see. */
const standsAt = (camera: PerspectiveCamera, eye: EyeView): boolean => {
  const a = camera.matrixWorld.elements, b = eye.matrixWorld.elements, size = Math.hypot(b[0]!, b[1]!, b[2]!);
  for (let i = 0; i < 15; i++) if (!(Math.abs(a[i]! - b[i]!) <= (i < 12 ? 1e-3 * size : 1e-2 * size))) return false;
  return true;
};

export class UnseenShadows {
  /** Worlds whose maps the page also uses for a picture of its own without drawing them anew: all has to be in them. */
  private readonly reused = new WeakSet<Scene>();
  /** which way the head looked, and its height axis: in this frame and in the one before */
  private was: number[] | null = null;

  constructor(private readonly renderer: WebGLRenderer) {}

  /** The page draws this world without its shadows being made anew. */
  noteReuse(scene: Scene): void { if (this.renderer.shadowMap.enabled && !this.renderer.shadowMap.autoUpdate) this.reused.add(scene); }

  /** Until the returned function is called, the maps of the suns in the list hold only what the eyes can see the shadow of. */
  narrow(scene: Scene, list: Object3D[], camera: PerspectiveCamera, eyes: readonly EyeView[]): (() => void) | null {
    const { shadowMap } = this.renderer, undo: Array<() => void> = [];
    if (!shadowMap.enabled || !shadowMap.autoUpdate || !eyes.length || this.reused.has(scene)) return null;
    const e = eyes[0]!.matrixWorld.elements, size = Math.hypot(e[8]!, e[9]!, e[10]!), now = [4, 5, 6, 8, 9, 10].map((i) => e[i]! / size), { was } = this;
    const turned = was ? Math.max(Math.hypot(now[0]! - was[0]!, now[1]! - was[1]!, now[2]! - was[2]!), Math.hypot(now[3]! - was[3]!, now[4]! - was[4]!, now[5]! - was[5]!)) : 1;
    this.was = now;
    for (const o of list) {
      const light = o as Light, shadow = light.shadow as unknown as Shadow | undefined;
      if (!light.isLight || !light.castShadow || !shadow?.camera?.isOrthographicCamera || shadow.autoUpdate === false || !shadow.getFrustum) continue;
      const own = Object.getOwnPropertyDescriptor(shadow, 'getFrustum'), get = shadow.getFrustum;
      shadow.getFrustum = () => {
        const frustum = get.call(shadow); // by now the light and the camera are where they are drawn from
        try { return standsAt(camera, eyes[0]!) ? within(frustum, sidesOf(shadow, [camera, ...eyes.slice(1)], WIDER + TURNS * turned)) : frustum; } catch { return frustum; }
      };
      undo.push(() => { if (own) Object.defineProperty(shadow, 'getFrustum', own); else delete shadow.getFrustum; });
    }
    return undo.length ? () => { for (const f of undo) f(); } : null;
  }
}

function within(frustum: Frustum, sides: Side[] | null): Frustum {
  if (!sides) return frustum;
  const narrow = Object.create(frustum) as Frustum;
  narrow.intersectsSphere = (sphere: Sphere) => {
    const { center: { x, y, z }, radius } = sphere;
    for (const s of sides) if (s[0] * x + s[1] * y + s[2] * z - s[3] > radius) return false;
    return frustum.intersectsSphere(sphere);
  };
  return narrow;
}
