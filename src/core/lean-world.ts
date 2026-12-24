// In every draw three.js goes through the whole world to find what there is to draw, for the shadows and for each eye again. In a street
// full of people most of what it goes through draws nothing: their bones, and groups of groups. So while it draws, the world is handed to it
// as one plain list of the things that do, in the same order; for the second eye that is the list of the first one.
import type { Material, Mesh, Object3D, PerspectiveCamera, Scene } from './three';
import type { Unseen } from './unseen';
import type { EyeView, UnseenShadows } from './unseen-shadows';

type Kinds = Partial<Record<'isMesh' | 'isLine' | 'isPoints' | 'isSprite' | 'isLight' | 'isImmediateRenderObject' | 'isLOD' | 'isGroup', boolean>>;
type Node = Object3D & Kinds & { material?: Material };
const LARGE = 1000; // objects: smaller worlds are gone through in no time
const LASTS = 30; // draws: a page may also change the lists of children by hand
const AGAIN = 600; // draws: so often it is looked whether a small world has grown
const CALM = 4; // draws that the plan has to be good for, or it is not worth making
const NONE: Object3D[] = [];

const draws = (o: Node): boolean => !!(o.isMesh || o.isLine || o.isPoints || o.isSprite || o.isLight || o.isImmediateRenderObject);
/** three.js picks the level by the camera, and the order of a group is that of all in it: these go into the list as they are. */
const isWhole = (o: Node): boolean => !!o.isLOD || (!!o.isGroup && o.renderOrder !== 0);

/** What is drawn, and which of those have children of their own. */
interface List { all: Object3D[]; shut: Object3D[] }
enum Kind { Thing, Parent, Inner, Whole }

/** Everything in the world that draws or holds something that does, one after another. */
class Plan {
  readonly nodes: Node[] = [];
  private readonly kinds: Kind[] = [];
  /** where to go on if this one is hidden */
  private readonly next: number[] = [];
  private readonly children: Array<Object3D[] | null> = [];
  private readonly counts: number[] = [];
  size = 0;
  used = 0;

  constructor(private readonly world: Object3D) { this.add(world.children as Node[]); this.top = world.children; this.count = world.children.length; }
  private readonly top: Object3D[];
  private readonly count: number;

  private add(list: Node[]): void {
    for (const o of list) {
      this.size++;
      const i = this.nodes.length, whole = isWhole(o), draw = !whole && draws(o), inner = !whole && o.children.length > 0;
      if (!whole && !draw && !inner) continue;
      this.nodes.push(o);
      this.kinds.push(whole ? Kind.Whole : !draw ? Kind.Inner : inner ? Kind.Parent : Kind.Thing);
      this.next.push(0);
      this.children.push(inner ? o.children : null);
      this.counts.push(o.children.length);
      if (inner) this.add(o.children as Node[]);
      if (!draw && !whole && this.nodes.length === i + 1) for (const l of [this.nodes, this.kinds, this.next, this.children, this.counts]) l.pop(); // bones
      else this.next[i] = this.nodes.length;
    }
  }

  /** Null: the page has changed the world. */
  list(): List | null {
    const { nodes, kinds, next, children, counts } = this, all: Object3D[] = [], shut: Object3D[] = [];
    if (this.world.children !== this.top || this.top.length !== this.count) return null;
    for (let i = 0; i < nodes.length;) {
      const o = nodes[i]!, kind = kinds[i]!;
      if (!o.visible) { i = next[i]!; continue; }
      if (kind === Kind.Parent || kind === Kind.Inner) {
        if (o.children !== children[i] || o.children.length !== counts[i] || (o.isGroup && o.renderOrder !== 0)) return null;
        if (kind === Kind.Parent) shut.push(o);
      }
      if (kind !== Kind.Inner) all.push(o);
      i++;
    }
    return { all, shut };
  }
}

/** The same without a plan, for a world that changes all the time. */
function look(list: Node[], into: List): List {
  for (const o of list) {
    if (!o.visible) continue;
    if (isWhole(o)) { into.all.push(o); continue; }
    if (draws(o)) { into.all.push(o); if (o.children.length) into.shut.push(o); }
    if (o.children.length) look(o.children as Node[], into);
  }
  return into;
}

interface World { base: Object3D; plan: Plan | null; small: number; restless: number; changes: number }
const CHANGES = ['add', 'remove', 'attach', 'clear'] as const;

export class LeanWorld {
  private readonly worlds = new WeakMap<Object3D, World>();
  private readonly lists = new WeakMap<object, { list: List; world: World; changes: number; bodies: ReturnType<Unseen['look']> }>();
  private readonly watched = new Set<object>();
  private readonly undo: Array<() => void> = [];
  /** While three.js draws from a list: puts the page's own lists of children back. */
  private back: (() => void) | null = null;

  constructor(private readonly unseen: Unseen | null = null, private readonly shadows: UnseenShadows | null = null) {}

  /** `once`: stands for this draw of the page; when it is repeated for the other eye, the list is still good. `seen`: by whom, if this is what the eyes see. */
  draw(scene: Scene, once: object | null, render: () => void, seen: { camera: PerspectiveCamera; eyes: readonly EyeView[] } | null = null): void {
    if (this.back) return this.asIs(render); // from inside of another draw: a mirror
    if (!scene.isScene) return render();
    const world = this.worldOf(scene), kept = once && this.lists.get(once);
    // The page may show and hide things as late as in a call of its own.
    if (!world || scene.onBeforeRender !== world.base.onBeforeRender) return render();
    if (world.small > 0) { world.small--; return render(); }
    const old = scene as unknown as Record<string, unknown>, asks = ['matrixWorldAutoUpdate', 'autoUpdate'].filter((k) => old[k] === true); // the second name is of older versions
    if (asks.length) scene.updateMatrixWorld(); // all of it, and not only what is in the list
    const same = kept && kept.world === world && kept.changes === world.changes ? kept : null;
    const list = same ? same.list : this.tryList(scene, world), bodies = same ? same.bodies : list ? this.bodiesOf(list) : [];
    if (once && list) this.lists.set(once, { list, world, changes: world.changes, bodies });
    const { children } = scene, theirs = list?.shut.map((o) => o.children);
    let uncheck: (() => void) | null = null, widen: (() => void) | null = null;
    const back = this.back = () => {
      if (this.back !== back) return;
      this.back = null;
      uncheck?.();
      widen?.();
      for (const k of asks) old[k] = true;
      if (!list) return;
      scene.children = children;
      list.shut.forEach((o, i) => { o.children = theirs![i]!; });
      NONE.length = 0;
    };
    for (const k of asks) old[k] = false;
    if (list) {
      for (const o of list.shut) o.children = NONE;
      scene.children = list.all;
      if (bodies.length) uncheck = this.unseen!.check(bodies);
      if (seen) widen = this.shadows?.narrow(scene, list.all, seen.camera, seen.eyes) ?? null;
    }
    try { render(); } finally { back(); }
  }

  private asIs(render: () => void): void {
    this.back!();
    render(); // what is left of the draw around it goes through the world as it is: the same picture
  }

  /** The page's frame must not end here, whatever it has put into its world. */
  private tryList(scene: Scene, world: World): List | null {
    try { return this.listOf(scene, world); } catch { world.plan = null; world.small = Infinity; return null; }
  }

  private bodiesOf(list: List): ReturnType<Unseen['look']> {
    try { return this.unseen?.look(list.all) ?? []; } catch { return []; }
  }

  private listOf(scene: Scene, world: World): List | null {
    let { plan } = world;
    if (plan && plan.used++ < LASTS) { const list = plan.list(); if (list) return list; }
    this.forget(world);
    if (world.restless > 2 && world.restless < LASTS) { world.restless++; return look(scene.children as Node[], { all: [], shut: [] }); }
    if (world.restless >= LASTS) world.restless = 0;
    plan = new Plan(scene);
    if (plan.size < LARGE) { world.small = AGAIN; return null; }
    world.plan = plan;
    return plan.list();
  }

  private forget(world: World): void {
    if (world.plan) world.restless = world.plan.used < CALM ? world.restless + 1 : 0;
    world.plan = null;
  }

  private worldOf(scene: Scene): World | null {
    const known = this.worlds.get(scene);
    if (known) return known;
    let all: object | null = scene;
    while (all && !Object.hasOwn(all, 'add')) all = Object.getPrototypeOf(all) as object | null;
    if (!all) return null;
    if (!this.watched.has(all)) { this.watched.add(all); this.watch(all as Object3D); }
    const world: World = { base: all as Object3D, plan: null, small: 0, restless: 0, changes: 0 };
    this.worlds.set(scene, world);
    return world;
  }

  /** The page's own three.js: everything in its worlds is made of this. */
  private watch(all: Object3D): void {
    const self = this, own = all as unknown as Record<string, ((...a: unknown[]) => unknown) | undefined>;
    for (const k of CHANGES) {
      const was = own[k];
      if (typeof was !== 'function' || !Object.hasOwn(all, k)) continue;
      const mine = function (this: Object3D, ...args: unknown[]): unknown {
        self.back?.();
        let root = this;
        while (root.parent) root = root.parent;
        const world = self.worlds.get(root);
        if (world) { world.changes++; self.forget(world); }
        return was.apply(this, args);
      };
      own[k] = mine;
      this.undo.push(() => { if (own[k] === mine) own[k] = was; });
    }
  }

  dispose(): void { this.back?.(); for (const f of this.undo.splice(0)) f(); this.watched.clear(); }
}
