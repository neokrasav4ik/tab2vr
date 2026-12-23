// Pictures of the world that a page draws from a camera without perspective: its own shadow maps, and maps seen from above.
// They hardly depend on the eye, but a page whose whole frame runs once for each eye draws them for both. Here the second run finds
// the camera of such a picture where the first one left it, so that all that the page works out from it fits the picture it has.
// A page that renews a far shadow map only in every other frame of its own keeps to that in frames of the headset.
import type { Matrix4, Vector4 } from 'three';
import type { WebGLRenderer, WebGLRenderTarget } from './three';

/** What we use of an OrthographicCamera. */
export interface MapCamera {
  matrixWorld: Matrix4;
  matrixWorldInverse: Matrix4;
  projectionMatrix: Matrix4;
  projectionMatrixInverse: Matrix4;
  updateMatrixWorld(force?: boolean): void;
  updateProjectionMatrix(): void;
}

/** How far the edge of a picture may be from where the page wants it, as a part of half its width. More than that, and it is drawn anew. */
const NEAR = 0.02;
/** A page that renews a picture in every second, third or fourth run does so steadily; after this many equal pauses we believe it. */
const STEADY = 4, LONGEST = 4;
const KEYS = ['matrixWorld', 'matrixWorldInverse', 'projectionMatrix', 'projectionMatrixInverse'] as const;
type Place = Record<(typeof KEYS)[number], Matrix4>;
const CORNERS = [[-1, -1, -1], [1, -1, -1], [-1, 1, 1], [1, 1, 1]] as const;

const placeOf = (c: Place): Place => ({
  matrixWorld: c.matrixWorld.clone(), matrixWorldInverse: c.matrixWorldInverse.clone(),
  projectionMatrix: c.projectionMatrix.clone(), projectionMatrixInverse: c.projectionMatrixInverse.clone(),
});
const put = (to: Place, from: Place, keys: readonly (typeof KEYS)[number][] = KEYS): void => { for (const k of keys) to[k].copy(from[k]); };

/** How far apart the corners of two boxes without perspective are, in halves of the first one. */
export function apart(a: Place, b: Place): number {
  const e = a.projectionMatrix.clone().multiply(a.matrixWorldInverse).multiply(b.matrixWorld).multiply(b.projectionMatrixInverse).elements;
  let far = 0;
  for (const [x, y, z] of CORNERS) {
    for (const i of [0, 1, 2]) far = Math.max(far, Math.abs(e[i]! * x + e[i + 4]! * y + e[i + 8]! * z + e[i + 12]! - [x, y, z][i]!));
  }
  return Number.isFinite(far) ? far : Infinity;
}

class WorldMap {
  /** the picture as it is now: where its camera was, and in which frame of the headset that was */
  drawn: Place | null = null;
  frame = -Infinity;
  /** the part of the target it takes */
  rect: Vector4;
  /** the run of the page that drew it, or left it out */
  run = -1;
  held = false;
  private wanted: Place;
  /** the last run in which the page has moved the camera, how many runs after the one before that was, and how often in a row */
  private asked = -1;
  private pause = 0;
  private steady = 0;
  private readonly own: Array<[string, PropertyDescriptor | undefined]>;

  constructor(readonly camera: MapCamera, readonly target: WebGLRenderTarget, private readonly now: { frame: number; run: number }) {
    this.rect = target.viewport.clone();
    this.wanted = placeOf(camera);
    this.own = ['updateMatrixWorld', 'updateProjectionMatrix'].map((k) => [k, Object.getOwnPropertyDescriptor(camera, k)]);
    const self = this, { updateMatrixWorld, updateProjectionMatrix } = camera;
    camera.updateMatrixWorld = function (force) {
      if (self.held) put(camera, self.wanted); // what the page has left there
      updateMatrixWorld.call(this, force);
      self.moved(['matrixWorld', 'matrixWorldInverse']);
    };
    camera.updateProjectionMatrix = function () {
      updateProjectionMatrix.call(this);
      self.moved(['projectionMatrix', 'projectionMatrixInverse']);
    };
  }

  private moved(keys: readonly (typeof KEYS)[number][]): void {
    const { camera, now, drawn } = this;
    put(this.wanted, camera, keys);
    if (this.asked !== now.run) {
      const pause = now.run - this.asked;
      this.steady = pause === this.pause ? this.steady + 1 : 1;
      this.pause = pause;
      this.asked = now.run;
    }
    const every = this.steady >= STEADY && this.pause <= LONGEST ? this.pause : 1; // frames of the headset
    this.held = !!drawn && now.frame - this.frame < every && apart(drawn, this.wanted) < NEAR;
    put(camera, this.held ? drawn! : this.wanted);
  }

  /** Is this the picture that the page would draw now? */
  get same(): boolean {
    const { camera, drawn, now } = this;
    return !!drawn && this.rect.equals(this.target.viewport)
      && ((this.held && this.asked === now.run) || (this.frame === now.frame && KEYS.every((k) => camera[k].equals(drawn[k]))));
  }

  took(): void {
    this.drawn = placeOf(this.camera);
    this.frame = this.now.frame;
    this.rect.copy(this.target.viewport);
  }

  dispose(): void {
    if (this.held) put(this.camera, this.wanted);
    for (const [k, d] of this.own) {
      if (d) Object.defineProperty(this.camera, k, d);
      else delete (this.camera as unknown as Record<string, unknown>)[k];
    }
  }
}

export class WorldMaps {
  private readonly now = { frame: 0, run: 0 };
  private readonly maps = new Map<object, WorldMap>();
  /** cameras and targets that the page uses in some other way */
  private readonly left = new WeakSet<object>();
  private drawing = false;
  private readonly clear: WebGLRenderer['clear'];
  /** pictures that were not drawn again */
  spared = 0;

  constructor(private readonly renderer: Pick<WebGLRenderer, 'clear' | 'getRenderTarget'>) {
    const self = this, clear = this.clear = renderer.clear;
    renderer.clear = function (...what) {
      if (!self.drawing) self.touched(renderer.getRenderTarget()); // three.js itself does it, too, as it begins to draw
      clear.apply(this, what);
    };
  }

  /** The page's frame begins, for the first time in this frame of the headset or once more. */
  begin(first: boolean): void {
    if (first) this.now.frame++;
    this.now.run++;
  }

  draw(camera: MapCamera, target: WebGLRenderTarget, render: () => void): void {
    if (this.left.has(camera) || this.left.has(target)) return render();
    let map = this.maps.get(camera);
    if (map && (map.run === this.now.run || map.target !== target)) { // one camera for several pictures
      this.leave(camera);
      return render();
    }
    if (!map) this.maps.set(camera, map = new WorldMap(camera, target, this.now));
    map.run = this.now.run;
    if (map.same) { this.spared++; return; }
    this.drawing = true;
    try { render(); } finally { this.drawing = false; }
    map.took();
  }

  /** The page draws something else there, or wipes it: what we have left out would be missing. */
  touched(target: object | null): void {
    if (!target || this.left.has(target)) return;
    const there = [...this.maps.values()].filter((m) => m.target === target);
    if (!there.length) return;
    this.left.add(target);
    for (const m of there) this.leave(m.camera);
  }

  dispose(): void {
    this.renderer.clear = this.clear;
    for (const m of this.maps.values()) m.dispose();
    this.maps.clear();
  }

  private leave(camera: MapCamera): void {
    this.maps.get(camera)?.dispose();
    this.maps.delete(camera);
    this.left.add(camera);
  }
}
