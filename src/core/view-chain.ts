// Which of the scenes that a page draws are what the player sees? Size and weight don't tell: the depth map of a headlight may be the
// biggest picture of all. So the picture is followed back from the screen: what the last full-screen step reads, what was drawn into
// that, and so on. A light map is read by the things in the world, not by the steps of the picture, and is never reached.
import type { Camera, Texture } from 'three';
import type { Material, Mesh, Object3D, PerspectiveCamera, Scene, WebGLRenderTarget } from './three';

/** A world with its own camera: the landscape, a cockpit, what the player holds. The finished picture is made of these. */
export interface Seen { scene: Scene; camera: PerspectiveCamera; triangles: number; at: number }
interface Drawn extends Partial<Seen> { reads: readonly Texture[] | null; at: number; /** pictures that the page had drawn by then */ picture: number }

const FRESH = 400; // ms: drawn longer ago, it is no part of the picture any more,
const LATELY = 3; // unless the page has drawn its picture fewer times since: it was busy with something
const EVERY = 15; // draws to the screen between two looks
const SURE = 4; // looks
const OLD = 800; // ms: the page may have begun to draw its picture in another way, in a race and no longer in its menu
const FEW = 4; // meshes: a step of a picture is one, rarely two or three
const LIGHT = 0.1; // of the heaviest one: a sky reaches far, but there is little in it
const LONGEST = 24;
const GONE = 700; // ms: a part of the picture that is missing for a moment is not gone

type Shaded = Material & { uniforms?: Record<string, { value: unknown }>; map?: unknown };
type Buffer = WebGLRenderTarget & { textures?: Texture[] };

const isTexture = (t: unknown): t is Texture => !!(t as Texture | null)?.isTexture;

/** The textures that a full-screen step reads. Null: this is no such step. */
export function readsOf(object: Object3D): Texture[] | null {
  const meshes = ((object as Mesh).isMesh ? [object] : object.children.length <= FEW ? object.children : []) as Mesh[];
  if (!meshes.some((m) => m.isMesh)) return null;
  const found: Texture[] = [];
  for (const { material, visible } of meshes) if (visible && material) for (const m of [material].flat() as Shaded[]) {
    if (isTexture(m.map)) found.push(m.map);
    for (const { value } of Object.values(m.uniforms ?? {})) for (const t of Array.isArray(value) ? value : [value]) if (isTexture(t)) found.push(t);
  }
  return found;
}

const near = (a: number, b: number): boolean => Math.abs(a / b - 1) < 0.03;

/** The one that shows the world: it reaches furthest, if there is something in it. */
export function worldOf(seen: readonly Seen[]): Seen | null {
  const most = Math.max(0, ...seen.map((s) => s.triangles));
  return seen.filter((s) => s.triangles >= most * LIGHT).sort((a, b) => b.camera.far - a.camera.far || b.triangles - a.triangles)[0] ?? null;
}

export class ViewChain {
  /** What the picture is made of. Empty: not known, or the page draws straight to the screen. */
  seen: Seen[] = [];
  world: Seen | null = null;
  private readonly targets = new WeakMap<object, Buffer>();
  private readonly drawn = new WeakMap<object, Map<object, Drawn>>();
  private readonly screen = new Map<object, Drawn>();
  /** One camera may draw several worlds, and one world may be drawn by several cameras. */
  private readonly pairs = new WeakMap<object, WeakMap<object, object>>();
  private readonly found = new WeakMap<object, number>();
  private draws = 0;
  private pictures = 0;
  private lost = Infinity;
  private lookedAt = -Infinity;
  /** How many times another world has looked more like it. */
  private other = 0;

  isPart(scene: object, camera: object): boolean { return this.seen.some((s) => s.scene === scene && s.camera === camera); }

  /** The page draws on its own, not from inside of another draw. `target` null: to the screen. `aspects`: shapes that its picture may have. */
  note(object: Object3D, camera: Camera, target: WebGLRenderTarget | null, triangles: number, now: number, aspects: readonly number[]): void {
    const perspective = (camera as PerspectiveCamera)?.isPerspectiveCamera && (object as Scene)?.isScene && !(object as Scene).overrideMaterial;
    const reads = perspective ? null : readsOf(object);
    if (!perspective && !reads) return;
    if (target) for (const t of [target.texture, target.depthTexture, ...((target as Buffer).textures ?? [])]) if (t) this.targets.set(t, target as Buffer);
    let there = target ? this.drawn.get(target) : this.screen;
    if (!there) this.drawn.set(target!, there = new Map());
    if (!target) { this.pictures++; if (!perspective) this.draws++; }
    const key = perspective ? this.pair(object, camera) : object, before = there.get(key);
    there.set(key, { ...(perspective && { scene: object as Scene, camera: camera as PerspectiveCamera, triangles: triangles || before?.triangles || 0 }), reads, at: now, picture: this.pictures });
    if (there.size > LONGEST) for (const [k, d] of there) if (this.old(d, now)) there.delete(k);
    if (!target && !perspective && (!this.world || this.draws % EVERY === 0)) this.look(now, aspects);
    else if (this.world && now - this.lookedAt > OLD) this.look(now, aspects);
  }

  private pair(scene: object, camera: object): object {
    let of = this.pairs.get(scene);
    if (!of) this.pairs.set(scene, of = new WeakMap());
    let key = of.get(camera);
    if (!key) of.set(camera, key = {});
    return key;
  }

  private old(d: Drawn, now: number): boolean { return now - d.at > FRESH && this.pictures - d.picture > LATELY; }

  private look(now: number, aspects: readonly number[]): void {
    this.lookedAt = now;
    const found = new Map<object, Seen>(), visited = new Set<object>();
    const from = (there: Map<object, Drawn> | undefined, steps: number): void => {
      if (!there || visited.has(there) || steps > LONGEST) return;
      visited.add(there);
      for (const d of there.values()) {
        if (this.old(d, now)) continue;
        if (d.camera) found.set(this.pair(d.scene!, d.camera), d as Seen);
        for (const t of d.reads ?? []) { const target = this.targets.get(t); if (target) from(this.drawn.get(target), steps + 1); }
      }
    };
    from(this.screen, 0);
    if (visited.size < 2) { // nothing goes through a buffer
      this.lost = Math.min(this.lost, now);
      if (now - this.lost >= GONE) { this.seen = []; this.world = null; }
      return;
    }
    this.lost = Infinity;
    const all = [...found.values()], fits = all.filter((s) => aspects.some((a) => near(s.camera.aspect, a)));
    const parts = fits.length ? fits : all; // steps may read the map of a lamp as well, for its rays in the mist
    for (const s of parts) this.found.set(this.pair(s.scene, s.camera), now);
    this.seen = [...parts, ...this.seen.filter((s) => !parts.some((p) => p.scene === s.scene && p.camera === s.camera) && now - (this.found.get(this.pair(s.scene, s.camera)) ?? -Infinity) < GONE)];
    const world = worldOf(parts), stays = this.world && parts.find((s) => s.scene === this.world!.scene && s.camera === this.world!.camera);
    this.other = stays && world!.scene !== stays.scene ? this.other + 1 : 0;
    this.world = stays && this.other < SURE ? stays : world;
  }
}
