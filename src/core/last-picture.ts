// Pages that draw less often than the headset: some keep to 60 frames a second or fewer, some draw a menu now and then. Asked for the
// second eye right after the first one, they do nothing, and that eye would stay black. So what the page has drawn last is noted, call
// by call, and drawn again for an eye that got nothing: the same moment of the game, seen from where that eye is now.
import { ownDepth, turnDepth, type OwnDepth } from './reversed-depth';
import type { Matrix4, Texture, Vector3 } from 'three';
import type { HeadBlur, Ways } from './head-blur';
import { Poses } from './poses';
import type { Material, Mesh, Object3D, PerspectiveCamera, Scene, WebGLRenderer, WebGLRenderTarget } from './three';

type RenderArgs = Parameters<WebGLRenderer['render']>;
interface Color { r: number; g: number; b: number; alpha: number }
interface Uniform { value: unknown }
type WithUniforms = Material & { uniforms?: Record<string, Uniform> };
interface Copyable { clone(): unknown; copy(o: unknown): unknown }
type View = (camera: PerspectiveCamera) => Matrix4 | Vector3;
/** `live`: the page has copied it from its camera, so it has to be the eye's. */
/** `old`: it is about the view of the page's last frame. */
interface Kept { uniform: Uniform; value: unknown; old?: boolean; live: ((camera: PerspectiveCamera, eye: number) => Matrix4 | Vector3) | null }
/** The numbers of a fog: pages also keep one and give it other numbers. */
interface Air { fog: Fog; color: [number, number, number]; near?: number; far?: number; density?: number }
type Fog = { color: { r: number; g: number; b: number } } & Pick<Air, 'near' | 'far' | 'density'>;
interface Four { x: number; y: number; z: number; w: number }
/** Which part of a buffer a step draws to: pages put several maps of shadows side by side into one. `view`, `cut`: as the renderer had them,
 * `own`: as the buffer did. */
interface Part { width: number; height: number; view: Four; cut: Four; test: boolean; own: { view: Four; cut: Four; test: boolean } }
interface Blit { from: WebGLFramebuffer; args: Parameters<WebGL2RenderingContext['blitFramebuffer']> }
type Range = readonly [near: number, far: number];
interface Call {
  args: RenderArgs | null;
  /** of `renderer.clear`, when it is that */
  clear: Parameters<WebGLRenderer['clear']>;
  /** Between two buffers, past three.js: many pages keep the depth of their world like that. */
  blit: Blit | null;
  /** The page copies the screen between two of its draws: the same for the eye whose turn it is. */
  copy: (() => void) | null;
  state: Record<string, unknown>;
  /** Which part of the depth it may fill: many pages keep the nearest one for the hands and the weapon, so that these are never inside a wall. */
  range: Range;
  target: WebGLRenderTarget | null;
  /** Null: the headset's own buffer, where each eye has its place. */
  part: Part | null;
  face: number;
  level: number;
  color: Color;
  scene: Record<string, unknown> | null;
  air: Air | null;
  /** what the page has hidden for this draw, if it draws the scene, or a part of the same world, more than once in a frame */
  hidden: Object3D[] | null;
  /** What each mesh wears: many pages have one full-screen mesh and give it another material for every step. */
  worn: Array<[Mesh, Mesh['material']]>;
  layers: number;
  /** The page has put this camera where its first one is. */
  follows: boolean;
  /** One of the worlds that the picture is made of, with a camera of its own. */
  side: boolean;
  uniforms: Kept[];
  /** Things in front of the player's camera that show a picture of the page's: a wet window with what is behind it. Which picture that was. */
  shows: Array<{ uniform: Uniform; value: unknown }>;
  /** By how much of a pixel the page has moved its picture, another way in each frame: it finds smooth edges like that. In numbers of its projection. */
  shift: readonly [number, number] | null;
  /** The world from a camera that is not the player's: a reflection, a map, a screen on a wall. */
  apart: boolean;
  /** The page has turned the depth round for this draw. Its later steps read distances from that. */
  depth: OwnDepth | null;
}

/** What pages give their world for one draw only: other air under the water, another sky in a reflection. */
const WORLD = ['overrideMaterial', 'background', 'backgroundBlurriness', 'backgroundIntensity', 'environment', 'environmentIntensity', 'fog'] as const;
const STATE = ['autoClear', 'autoClearColor', 'autoClearDepth', 'autoClearStencil', 'toneMapping', 'toneMappingExposure', 'outputColorSpace', 'outputEncoding', 'sortObjects', 'clippingPlanes', 'localClippingEnabled'] as const; // planes: reflections leave out what is under the water
/** Three r152–r161 still answers to the old name, with a console warning on every read and write: thousands a second. */
const NEW_STATE = STATE.filter((k) => k !== 'outputEncoding');
/** What pages hand to the shaders of their full-screen steps. */
const VIEWS: readonly View[] = [
  (c) => c.projectionMatrixInverse, (c) => c.matrixWorld, (c) => c.projectionMatrix, (c) => c.matrixWorldInverse,
  (c) => c.projectionMatrix.clone().multiply(c.matrixWorldInverse), (c) => c.projectionMatrix.clone().multiply(c.matrixWorldInverse).invert(),
];
const place: View = (c) => c.position.clone().setFromMatrixPosition(c.matrixWorld);

const isMatrix = (v: unknown): v is Matrix4 => !!(v as { isMatrix4?: boolean } | null)?.isMatrix4;
const isPlace = (v: unknown): v is Vector3 => !!(v as Vector3 | null)?.isVector3;
const isCopyable = (v: unknown): v is Copyable => typeof v === 'object' && !!v && !(v as { isTexture?: boolean }).isTexture && typeof (v as Copyable).clone === 'function' && typeof (v as Copyable).copy === 'function';
const near = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 1e-5 * Math.max(1, Math.abs(b[i]!))) return false; return true; };

const LOOK = 60; // frames: so often it is looked for things in the world that show a picture of the page's
const LASTING = 5000; // ms: a page that has skipped a frame is likely to do it again

const some = (o: object, keys: readonly string[]): Record<string, unknown> => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, (o as Record<string, unknown>)[k]]));

function airOf(fog: Fog | null | undefined): Air | null {
  if (!fog?.color) return null;
  const { color: { r, g, b }, near, far, density } = fog;
  return { fog, color: [r, g, b], near, far, density };
}

function setAir({ fog, color: [r, g, b], ...rest }: Air): void {
  Object.assign(fog.color, { r, g, b });
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) (fog as unknown as Record<string, unknown>)[k] = v;
}

/** The pictures of a material without a shader of the page's own, as if they were its uniforms. */
function picturesOf(m: Material): Uniform[] {
  const own = m as unknown as Record<string, unknown>;
  return Object.keys(own).filter((k) => (own[k] as Texture | null)?.isTexture).map((k) => ({ get value() { return own[k]; }, set value(v) { own[k] = v; } }));
}

/** What a material hands to its shader. Pages add their own to the materials of three.js while those are compiled, and only three.js knows them then. */
function givenTo(m: WithUniforms, renderer: WebGLRenderer): Uniform[] {
  if (m.uniforms) return Object.values(m.uniforms);
  const { properties } = renderer as unknown as { properties?: { get(o: object): { uniforms?: Record<string, Uniform> } } };
  const all = Object.hasOwn(m, 'onBeforeCompile') ? properties?.get(m).uniforms : undefined;
  return all ? [...picturesOf(m), ...Object.values(all).filter((u) => (u?.value as Texture | null)?.isTexture)] : picturesOf(m);
}

/**
 * The names of what the shader of a material really has. Pages hand all that they have to every material, also a picture that this very step draws,
 * and most shaders ask for a part of it. Null: it has not been drawn yet as it is now.
 */
function askedBy(m: Material, renderer: WebGLRenderer): Set<string> | null {
  const { properties } = renderer as unknown as { properties?: { get(o: object): { uniformsList?: Array<{ id?: unknown }> | null; __version?: number } } }, { uniformsList: list, __version: version } = properties?.get(m) ?? {};
  return Array.isArray(list) && version === m.version ? new Set(list.map(({ id }) => String(id))) : null;
}

/** The numbers and switches of a material. three.js gives each material its own ones: those that several have in common are the page's. */
function plainOf(m: WithUniforms, renderer: WebGLRenderer): Uniform[] {
  const { properties } = renderer as unknown as { properties?: { get(o: object): { uniforms?: Record<string, Uniform> } } };
  const all = m.uniforms ?? (Object.hasOwn(m, 'onBeforeCompile') ? properties?.get(m).uniforms : undefined);
  return Object.values(all ?? {}).filter((u) => typeof u?.value === 'number' || typeof u?.value === 'boolean');
}

/** A page may give three.js a uniform that only works its value out, anew each time it is read: there is nothing to put back. */
function settable(uniform: Uniform): boolean {
  for (let o: object | null = uniform; o; o = Object.getPrototypeOf(o) as object | null) {
    const own = Object.getOwnPropertyDescriptor(o, 'value');
    if (own) return own.writable ?? !!own.set;
  }
  return true;
}

const PART = 0.03; // more is not a part of a pixel, but another lens
function shiftFrom(middle: readonly [number, number] | null, { projectionMatrix: { elements: e } }: PerspectiveCamera): readonly [number, number] | null {
  if (!middle) return null;
  const x = e[8]! - middle[0], y = e[9]! - middle[1], most = Math.max(Math.abs(x), Math.abs(y));
  return most > 1e-6 && most < PART ? [x, y] : null;
}

/** Until the returned function is called. */
function shifted({ projectionMatrix: p, projectionMatrixInverse: inverse }: PerspectiveCamera, [x, y]: readonly [number, number]): () => void {
  const own = [p.clone(), inverse.clone()] as const;
  p.elements[8]! += x;
  p.elements[9]! += y;
  inverse.copy(p).invert();
  return () => { p.copy(own[0]); inverse.copy(own[1]); };
}

/** One texture, or several that are drawn at once: older versions of three.js have a list there. */
function texturesOf({ texture, textures }: WebGLRenderTarget): Texture[] { return textures ?? [texture].flat(); }
const isFlat = (t: WebGLRenderTarget): boolean => !(t as { isWebGLCubeRenderTarget?: boolean }).isWebGLCubeRenderTarget && !(t.depth > 1);

function rootOf(object: Object3D): Object3D { let o = object; while (o.parent) o = o.parent; return o; }

function hiddenIn(object: Object3D, found: Object3D[] = []): Object3D[] {
  if (!object.visible) found.push(object);
  else for (const c of object.children) hiddenIn(c, found);
  return found;
}

function wornIn(object: Object3D): Call['worn'] {
  const worn: Call['worn'] = [];
  object.traverseVisible((o) => { const { material } = o as Mesh; if (material) worn.push([o as Mesh, material]); });
  return worn;
}

const four = ({ x, y, z, w }: Four): Four => ({ x, y, z, w });
const turn = (to: WebGLRenderTarget, { view, cut, test }: Part['own']): void => { Object.assign(to.viewport, view); Object.assign(to.scissor, cut); to.scissorTest = test; };
const isSame = (a: Four, b: Four): boolean => a.x === b.x && a.y === b.y && a.z === b.z && a.w === b.w;

const LITTLE = 3; // things in a scene: a page's world has more
/** A step of the picture: one full-screen mesh, not a world. Its vertices ask for no camera, so some pages hand in the one they have, their player's. */
function isStep(object: Object3D, camera: PerspectiveCamera): boolean {
  if (!camera.isPerspectiveCamera) return true;
  let n = 0;
  const few = (o: Object3D): boolean => !o.visible || ((!(o as Mesh).material || ++n < LITTLE) && o.children.every(few));
  return few(object) && n > 0;
}

type Step = Pick<Call, 'target' | 'apart' | 'args'> & Partial<Pick<Call, 'blit' | 'copy'>>;
/**
 * These need not be drawn again: they don't depend on the eye, and what they have drawn is still there.
 * `alike`: nothing that this draw is given hangs on the eye. `told`: hears of each buffer in turn, the ones drawn first come first.
 */
export function lasting<T extends Step>(calls: readonly T[], alike: (c: T) => boolean = () => false, told: (target: WebGLRenderTarget, lasts: boolean, first: number) => boolean = (_, lasts) => lasts): Set<T> {
  const found = new Set<T>();
  for (const target of new Set(calls.map((c) => c.target))) {
    const first = calls.findIndex((c) => c.target === target), there = calls.filter((c) => c.target === target);
    // One after another, and nothing else goes to the same place: later steps read it as it is now.
    if (!target) continue;
    const row = there.every((c, i) => calls[first + i] === c), views = there.some((c) => c.apart);
    const lasts = row && ((views && there.every((c) => c.apart || !c.args)) || (there.some((c) => c.args) && there.every((c) => c.apart || (c.args ? alike(c) : !c.blit && !c.copy))));
    if (told(target, lasts, first)) for (const c of there) found.add(c);
  }
  return found;
}

const HOOKS = ['onBeforeCompile', 'onBeforeRender'];
type Same = Pick<Call, 'target' | 'args' | 'state' | 'uniforms' | 'shows' | 'worn' | 'scene' | 'follows' | 'side' | 'shift'>;
/**
 * Steps that add to a picture which is the same for both eyes: prints in the snow, frost wiped off a glass. Once more would be too much, and a buffer
 * of its own for the second eye would miss all that was there before. The page's own serves both.
 * `of`: the buffer that a texture belongs to. `apart`: does it hold what one eye sees, if nothing has been drawn there in this frame?
 * `screen`: the headset's buffer, never one of these: each eye has its place there.
 */
export function alike<T extends Same>(calls: readonly T[], of: (texture: unknown) => WebGLRenderTarget | undefined, apart: (texture: unknown) => boolean, screen: WebGLRenderTarget | null = null): Set<T> {
  const last = new Map<WebGLRenderTarget, number>(), shared = new Set<WebGLRenderTarget>(), reads = calls.map((c) => [...c.uniforms, ...c.shows].flatMap(({ value }) => value));
  calls.forEach(({ target, args, state }, i) => {
    if (!target) return;
    if (args && target !== screen && !last.has(target) && state.autoClear === false) shared.add(target); // not wiped first
    last.set(target, i);
  });
  const drops = (c: T, i: number): boolean => {
    const { target, args, uniforms, worn, scene } = c;
    if (!target || !shared.has(target)) { // drawn again: a picture that is not has to be finished by then
      for (const v of reads[i]!) { const t = of(v); if (t && shared.has(t) && last.get(t)! >= i) return shared.delete(t); }
      return false;
    }
    if (!args) return false;
    const world = [scene?.background, scene?.environment, scene?.overrideMaterial].some(Boolean);
    const eyes = world || c.follows || c.side || !!c.shift || !!(args[1] as PerspectiveCamera).isPerspectiveCamera || uniforms.some((u) => !!u.live)
      || worn.some(([mesh, m]) => [mesh, ...[m].flat()].some((o) => HOOKS.some((k) => Object.hasOwn(o, k)))) // these may read anything
      || reads[i]!.some((v) => { const t = of(v); return t && last.has(t) ? !shared.has(t) : apart(v); });
    return eyes && shared.delete(target);
  };
  while (calls.some(drops));
  return new Set(calls.filter(({ target }) => !!target && shared.has(target)));
}

type Reads = Pick<Call, 'target' | 'uniforms' | 'shows'>;
const FEW = 16; // pixels: that only says how bright the whole view is, and has to be the same for both eyes
/**
 * What the page smooths its picture with, or what a shiny floor in its world reflects: it reads these before it has drawn them in this frame,
 * so they hold the picture of the frame before.
 * `of`: the buffer that a texture belongs to.
 */
export function memories<T extends Reads>(calls: readonly T[], of: (texture: unknown) => WebGLRenderTarget | undefined): Set<WebGLRenderTarget> {
  const found = new Set<WebGLRenderTarget>(), drawn = new Set<unknown>();
  for (const { target, uniforms, shows } of calls) {
    for (const { value } of [...uniforms, ...shows]) { const t = of(value); if (t && !drawn.has(t) && t.width * t.height > FEW) found.add(t); }
    drawn.add(target);
  }
  return found;
}

/**
 * Steps that know the last view and have nothing to do with the last picture: they blur what moves. The others find the place of a point in
 * that picture, or tell it to a later step that does.
 * `moves`: this may be a picture of how things have moved. `tells`: so may this be, which such a step has made and a later one reads: a
 * picture that is blurred before its edges are smoothed tells nothing.
 */
export function blurring<T extends Reads>(calls: readonly T[], of: (texture: unknown) => WebGLRenderTarget | undefined, moves: (texture: unknown, by: object) => boolean = () => false, tells: (texture: unknown, by: object) => boolean = () => true): Set<T> {
  const found = new Set<T>(), drawn = new Set<unknown>(), slot = (u: object): object => (u as Partial<Kept>).uniform ?? u;
  for (const c of calls) {
    const all = [...c.uniforms, ...c.shows], read = new Set(all.map(({ value }) => of(value)).filter((t) => !!t));
    if ([...read].some((t) => !drawn.has(t) && t.width * t.height > FEW)) for (const b of found) { if (all.some((u) => of(u.value) === b.target && !!b.target && tells(u.value, slot(u)))) found.delete(b); }
    else if (c.uniforms.some((u) => (u as Partial<Kept>).old || moves(u.value, slot(u)))) found.add(c);
    drawn.add(c.target);
  }
  return found;
}

/** One shader may serve several steps, one that makes the ways smaller and others that only copy: what it does is told by where it draws to. */
export class Marks {
  private readonly all = new WeakMap<Material, { to: WeakMap<object, boolean>; any: boolean }>();
  set(material: Material, target: object | null, blurs: boolean): void {
    let known = this.all.get(material);
    if (!known) this.all.set(material, (known = { to: new WeakMap(), any: false }));
    known.to.set(target ?? this, blurs);
    known.any = blurs;
  }
  /** A buffer that is new: as the last time. */
  has(material: Material, target: object | null): boolean {
    const known = this.all.get(material);
    return !!known && (known.to.get(target ?? this) ?? known.any);
  }
}

/** Which of the camera's numbers this is. `made`: those already calculated, to be handed in again while the camera stays as it is. */
export function viewIn(value: unknown, camera: PerspectiveCamera, made = new Map<View, ReturnType<View>>()): View | null {
  const of = (v: View): ReturnType<View> => { let m = made.get(v); if (!m) made.set(v, (m = v(camera))); return m; };
  if (isMatrix(value)) return VIEWS.find((v) => near(value.elements, (of(v) as Matrix4).elements)) ?? null;
  return isPlace(value) && near(value.toArray(), (of(place) as Vector3).toArray()) ? place : null;
}

export class LastPicture {
  private calls: Call[] = [];
  private noted: Call[] | null = null;
  private playing = false;
  private eye = 0;
  /** Stands for the draw that is going on, the page's own and the same once more for the other eye. */
  now: object | null = null;
  /** Runs calculations of our own, with the page's classes, that are not the page's. */
  aside: (f: () => void) => void = (f) => f();
  /** What a value would be for each eye, if it can be told how the page has made it. */
  live: ((value: unknown) => ((eye: number) => Matrix4 | Vector3) | null) | null = null;
  /** The headset's own buffer. */
  screen: (() => WebGLRenderTarget | null) | null = null;
  /** The middle of the lens that the page's camera has got for this eye. */
  middle: (() => readonly [number, number] | null) | null = null;
  /** Noting takes time in every frame, and most pages never skip one: until when it is worth it. Null: before the first frame. */
  private until: number | null = null;
  private always = false;
  private readonly known = new WeakSet<object>();
  /** Worlds that the page has drawn more than once in one of its frames. Not in each of them: a reflection may be new only now and then. */
  private readonly shared = new WeakSet<object>();
  /** Which buffer of the page a texture belongs to. */
  private readonly owners = new WeakMap<object, WebGLRenderTarget>();
  /** Buffers with the picture of the frame before, and one like that for the second eye: smoothed with what the other eye has seen, edges would tear. */
  private readonly twins = new Map<WebGLRenderTarget, { twin: WebGLRenderTarget; drawn: boolean } | null>();
  /** Buffers whose picture is the same for both eyes, also while nothing new is drawn there: a map of the ground from above, what steps have made of it, prints in the snow. */
  private readonly common = new WeakSet<WebGLRenderTarget>();
  /** Does something of ours give each eye its own value of this? */
  hangs: ((value: unknown) => boolean) | null = null;
  private apart = false;
  /** Materials of steps that compare two views only for the blur of what moves. */
  private readonly blurs = new Marks();
  /** Where the step that is played draws to, by the page. */
  private to: WebGLRenderTarget | null = null;
  /** Is this made of what the page's camera was in the last frame? */
  old: ((value: unknown) => boolean) | null = null;
  /** Such a step comes next, or another one. */
  blurring: ((on: boolean) => void) | null = null;
  /** How the page has left the buffers that are drawn to again. */
  private readonly turned = new Map<WebGLRenderTarget, Part['own']>();
  private readonly poses = new Poses();
  private readonly windows = new WeakMap<object, { left: number; uniforms: Uniform[]; common: Uniform[] }>();
  private range: Range = [0, 1];
  private setRange: ((...range: Range) => void) | null = null;
  private readonly restore: () => void;

  /** `drawing`: the renderer is in the middle of a draw, and clears for itself. */
  constructor(private readonly renderer: WebGLRenderer, private readonly camera: PerspectiveCamera, private readonly drawing: () => boolean) {
    const own = Object.getOwnPropertyDescriptor(renderer, 'clear'), { clear } = renderer, self = this;
    const mine: WebGLRenderer['clear'] = function (this: WebGLRenderer, ...args) {
      if (self.noted && !self.playing && !drawing() && renderer.getRenderTarget()) self.noted.push(self.call(null, args, false));
      clear.apply(this, args);
    };
    renderer.clear = mine;
    const unblit = this.watchBlits(drawing), unrange = this.watchRange();
    this.restore = () => {
      unblit();
      unrange();
      if (renderer.clear !== mine) return;
      if (own) Object.defineProperty(renderer, 'clear', own); else delete (renderer as Partial<WebGLRenderer>).clear;
    };
  }

  /** Takes the turn of the head out of such pictures. */
  heads: { blur: HeadBlur; ways: (eye: number) => Ways | null } | null = null;
  /** Pictures that may say how things have moved: the page's world is drawn to them, or a step as large as that. */
  private moves = new Set<Texture>();
  /** What a step that knows how things have moved has made for one that smooths: that again, or a picture? They are looked at. */
  private readonly told = new Set<Texture>();

  /** What a step that blurs gets instead of the page's picture of how things have moved. */
  private steady(uniforms: Iterable<Pick<Kept, 'uniform' | 'value'>>, eye: number): Array<readonly [Uniform, Texture]> {
    const { heads } = this, found: Array<readonly [Uniform, Texture]> = [];
    if (heads && this.moves.size) for (const { uniform, value } of uniforms) if (this.moves.has(value as Texture)) {
      const own = heads.blur.without(value as Texture, this.owners.get(value as object)!, heads.ways(eye), this.asSeen(value) as Texture);
      if (own) found.push([uniform, own]);
    }
    return found;
  }

  /** The page draws such a step itself. */
  steadily(object: Object3D, eye: number, draw: () => void): void {
    const all: Array<Pick<Kept, 'uniform' | 'value'>> = [];
    if (this.moves.size) object.traverseVisible((o) => { for (const m of [(o as Mesh).material ?? []].flat() as WithUniforms[]) for (const uniform of Object.values(m.uniforms ?? {})) if (this.moves.has(uniform.value as Texture) && settable(uniform)) all.push({ uniform, value: uniform.value }); });
    const own = this.steady(all, eye);
    for (const [uniform, texture] of own) uniform.value = texture;
    try { draw(); } finally { if (own.length) for (const { uniform, value } of all) uniform.value = value; }
  }

  /** Does the page only blur what moves with this? */
  isBlur(object: Object3D): boolean {
    let found = false;
    const to = this.playing ? this.to : this.renderer.getRenderTarget() as WebGLRenderTarget | null;
    object.traverse((o) => { const { material } = o as Mesh; if (material) found ||= [material].flat().some((m) => this.blurs.has(m, to)); });
    return found;
  }

  get ready(): boolean { return this.calls.length > 0; }
  /** One of the page's own buffers for its picture. */
  someTarget(): WebGLRenderTarget | null { return this.calls.find((c) => c.args && c.target && !(c.target as { isWebGLCubeRenderTarget?: boolean }).isWebGLCubeRenderTarget)?.target ?? null; }
  get isPlaying(): boolean { return this.playing; }
  /** The page draws its world into a buffer, and steps bring that to the screen. */
  hasSteps(screen: WebGLRenderTarget): boolean { return this.calls.some((c) => c.args?.[1] === this.camera && !!c.target && c.target !== screen); }
  /** What the page hands to the shaders of its steps. */
  *numbers(): Iterable<{ value: unknown }> { for (const c of this.calls) for (const { uniform } of c.uniforms) yield uniform; }

  /** The page's frame starts. `now`: ms; `always`: its picture will be needed for the other eye in any case. */
  begin(now: number, always = false): void {
    this.until ??= now + LASTING;
    const wanted = always || now < this.until;
    this.always = always;
    this.poses.rest();
    this.noted = wanted ? [] : null;
    if (!wanted && this.calls.length) this.calls = []; // it gets older from here on
  }

  /** The page has drawn nothing for an eye. */
  missed(now: number): void { this.until = now + LASTING; }

  /** The page draws something, on its own and not from inside of another draw. `follows`: with a camera that stands where its first one does. */
  note(args: RenderArgs, follows: boolean, side = false): void {
    if (!this.playing) this.now = null;
    if (this.playing || !this.noted) return;
    if (this.always && (args[0] as Scene).isScene) { this.poses.find(args[0]); this.poses.draws(); }
    this.noted.push(this.now = this.call(args, [], follows, side));
  }

  /** The page copies the screen into a picture of its own. In the middle of a draw that is part of it, and comes again with it. */
  copies(again: () => void): void {
    if (this.noted && !this.playing && !this.drawing()) this.noted.push({ ...this.call(null, [], false), copy: again });
  }

  /** The page's frame is over. `drawn`: with a picture. */
  end(drawn: boolean): void {
    if (drawn && this.noted) this.calls = this.noted;
    const roots = new Set<Object3D>();
    for (const { scene, args } of this.noted ?? []) if (scene) {
      const root = rootOf(args![0]);
      if (roots.has(root)) this.shared.add(root); else roots.add(root);
    }
    this.noted = this.now = null;
  }

  /** Who draws a step of the page. */
  steps: ((scene: Object3D, camera: PerspectiveCamera, target: WebGLRenderTarget | null, draw: () => void) => void) | null = null;

  /** The same picture from where the page's camera is now. `stand`: draws with a camera put where that one is. `eye`: which one that is.
   * `apart`: this eye is always drawn like this, and the page itself draws the other one. */
  play(stand: (camera: PerspectiveCamera, draw: () => void) => void, eye = 0, apart = false): void {
    this.eye = eye;
    const r = this.renderer, now = this.call(null, [], false);
    if (!apart) this.poses.rest();
    this.playing = true;
    try {
      const done = this.finished();
      if (apart) {
        const of = (v: unknown): WebGLRenderTarget | undefined => this.owners.get(v as object);
        for (const t of memories(this.calls, of)) if (!this.twins.has(t) && !this.common.has(t)) this.twins.set(t, null);
        this.moves = new Set();
        if (this.heads) {
          let size = 0;
          for (const { args, target, apart } of this.calls) if (args && target && !apart && this.owners.has(texturesOf(target)[0]!)) {
            if ((args[1] as PerspectiveCamera).isPerspectiveCamera) size = target.width * 1e5 + target.height;
            if (size === target.width * 1e5 + target.height) for (const t of texturesOf(target)) if (this.heads.blur.mayBe(t)) this.moves.add(t);
          }
        }
        this.told.clear();
        this.heads?.blur.meetAll(this.calls.flatMap(({ target }) => (target ? texturesOf(target) : [])));
        const only = blurring(this.calls, of, (t, by) => this.moves.has(t as Texture) && (this.heads?.blur.meet(t as Texture, by), true), (t, by) => {
          if (!this.heads) return true;
          this.heads.blur.meet(t as Texture, by);
          const tells = this.heads.blur.tells(t as Texture);
          if (tells) this.told.add(t as Texture);
          return tells;
        });
        this.heads?.blur.among([...this.moves, ...this.told]);
        for (const c of this.calls) for (const [, m] of c.worn) for (const one of [m].flat()) if (c.args && !(c.args[1] as PerspectiveCamera).isPerspectiveCamera) this.blurs.set(one, c.target, only.has(c));
      }
      this.apart = apart && this.twins.size > 0;
      for (const c of this.calls) {
        if (done.has(c)) continue;
        this.to = c.target;
        this.set(c);
        this.now = apart ? c : null; // else the page has gone on since
        const again = () => this.redo(c), draw = c.args && this.steps ? () => { this.steps!(c.args![0], c.args![1] as PerspectiveCamera, c.target, again); } : again;
        if (c.follows) stand(c.args![1] as PerspectiveCamera, draw); else draw();
      }
    } finally {
      this.playing = this.apart = false;
      this.now = null;
      this.poses.rest();
      this.turnBack();
      this.set(now);
      this.turned.clear();
    }
  }

  /**
   * What the page draws of its world from above, for a map or a shadow on the ground, and the steps that only read such maps: for the other eye
   * there would be the same once more. Or less than that: the page may have taken its things out of that scene again by then.
   */
  private lasting(): Set<Call> {
    const { calls, common } = this;
    return lasting(calls, (c) => this.isAlike(c), (target, lasts, first) => {
      // Read before it was drawn, it was the picture of an earlier frame, and that one is gone.
      if (lasts) for (let i = 0; i < first && lasts; i++) { const { uniforms, shows } = calls[i]!; lasts = ![...uniforms, ...shows].some(({ value }) => this.owners.get(value as object) === target); }
      if (!lasts) common.delete(target);
      else if (!common.has(target)) { common.add(target); if (this.twins.get(target)) this.forget(target); }
      return lasts;
    });
  }

  /** Does nothing that this draw is given hang on the eye? In doubt it does. */
  private isAlike({ args, target, follows, side, shift, uniforms, worn, scene }: Call): boolean {
    const [object, camera] = args as [Object3D, PerspectiveCamera];
    if (camera.isPerspectiveCamera || follows || side || shift || !worn.length || target === this.screen?.()) return false; // in the headset's buffer each eye has its place
    const views = new Map<View, ReturnType<View>>(), kept = new Map(uniforms.map((u) => [u.uniform, u])), eyes = (v: unknown): boolean => !!this.hangs?.(v) || !!this.live?.(v) || !!viewIn(v, this.camera, views);
    const fine = (v: unknown): boolean => {
      if (typeof v !== 'object' || !v) return true;
      if (Array.isArray(v)) return v.every(fine);
      const t = v as { isTexture?: boolean; isRenderTargetTexture?: boolean; isFramebufferTexture?: boolean; isDepthTexture?: boolean };
      if (!t.isTexture) return !eyes(v);
      const owner = this.owners.get(v);
      return owner ? this.common.has(owner) : !t.isRenderTargetTexture && !t.isFramebufferTexture && !t.isDepthTexture;
    };
    let good = true;
    this.aside(() => {
      if ([camera.matrixWorld, camera.projectionMatrix, camera.position].some((v) => !fine(v)) || Object.values(scene ?? {}).some((v) => !!(v as Texture | null)?.isTexture && !fine(v))) { good = false; return; }
      const { properties } = this.renderer as unknown as { properties?: { get(o: object): { uniforms?: Record<string, Uniform> } } }, seen = new Set<Material>();
      for (const m of [...worn.flatMap(([, w]) => w), (object as Scene).overrideMaterial, scene?.overrideMaterial as Material | null | undefined] as Array<WithUniforms | null | undefined>) {
        if (!m || seen.has(m)) continue;
        seen.add(m);
        const added = Object.hasOwn(m, 'onBeforeCompile'), all = m.uniforms ?? (added ? properties?.get(m).uniforms : undefined);
        if (added && !all) { good = false; return; }
        const asked = all && askedBy(m, this.renderer);
        if (!picturesOf(m).every((u) => fine(u.value)) || !Object.entries(all ?? {}).every(([name, u]) => {
          if (!u || (asked && !asked.has(name))) return true;
          const k = kept.get(u); // as it was for this step
          return settable(u) && !k?.live && fine(u.value) && (!k || fine(k.value));
        })) { good = false; return; }
      }
    });
    return good;
  }

  /** What need not be drawn again: what lasts, and what the page only adds to. */
  private finished(): Set<Call> {
    const { calls, common } = this, before = new Set(calls.flatMap(({ target }) => (target && common.has(target) ? [target] : [])));
    const done = this.lasting(), of = (v: unknown): WebGLRenderTarget | undefined => (v && typeof v === 'object' ? this.owners.get(v) : undefined);
    const same = alike(calls, of, (v) => {
      const t = v as { isTexture?: boolean; isRenderTargetTexture?: boolean; isFramebufferTexture?: boolean } | null, from = of(v);
      return from ? !common.has(from) : !!t?.isTexture && !!(t.isRenderTargetTexture || t.isFramebufferTexture);
    }, this.screen?.() ?? null);
    for (const c of same) done.add(c);
    // At most wiped in this frame: nothing there hangs on the eye.
    const kept = [...before].filter((t) => calls.every((c) => c.target !== t || (!c.args && !c.blit && !c.copy)));
    for (const t of new Set([...kept, ...[...same].map((c) => c.target!)])) if (!common.has(t)) { common.add(t); this.forget(t); }
    return done;
  }

  private redo(c: Call): void {
    const back = c.depth && turnDepth(this.renderer, c.depth, c.args?.[1] as PerspectiveCamera | undefined);
    try {
      if (c.args) this.draw(c, c.args);
      else if (c.blit) this.blit(c.blit);
      else if (c.copy) c.copy();
      else this.renderer.clear(...c.clear);
    } finally { back?.(); }
  }

  /** Copies into the buffer that the page has just turned to. Those of three.js's own are part of its draws, and ours go elsewhere. */
  private watchBlits(drawing: () => boolean): () => void {
    const { renderer } = this, gl = renderer.getContext?.() as WebGL2RenderingContext | undefined, blit = gl?.blitFramebuffer;
    if (!gl || !blit) return () => {};
    const own = Object.getOwnPropertyDescriptor(gl, 'blitFramebuffer'), self = this;
    const mine: typeof blit = function (this: WebGL2RenderingContext, ...args) {
      if (self.noted && !self.playing && !drawing()) {
        const target = renderer.getRenderTarget() as WebGLRenderTarget | null, to = target && self.bufferOf(target);
        const from = to && gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) === to ? gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null : null;
        if (from) self.noted.push({ ...self.call(null, [], false), blit: { from, args } });
      }
      blit.apply(this, args);
    };
    gl.blitFramebuffer = mine;
    return () => {
      if (gl.blitFramebuffer !== mine) return;
      if (own) Object.defineProperty(gl, 'blitFramebuffer', own); else delete (gl as Partial<WebGL2RenderingContext>).blitFramebuffer;
    };
  }

  /** three.js never sets it, and asking the graphics card each time would take long. */
  private watchRange(): () => void {
    const gl = this.renderer.getContext?.() as WebGL2RenderingContext | undefined, depthRange = gl?.depthRange;
    if (!gl || !depthRange) return () => {};
    const own = Object.getOwnPropertyDescriptor(gl, 'depthRange'), self = this, now = gl.getParameter(gl.DEPTH_RANGE) as ArrayLike<number> | null;
    if (now) this.range = [now[0]!, now[1]!];
    const mine: typeof depthRange = function (this: WebGL2RenderingContext, near, far) {
      self.range = [near, far];
      depthRange.call(this, near, far);
    };
    gl.depthRange = mine;
    this.setRange = (near, far) => { mine.call(gl, near, far); };
    return () => {
      if (gl.depthRange !== mine) return;
      if (own) Object.defineProperty(gl, 'depthRange', own); else delete (gl as Partial<WebGL2RenderingContext>).depthRange;
    };
  }

  /** Into the buffer that has been set. */
  private blit({ from, args }: Blit): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext, to = this.bufferOf(this.renderer.getRenderTarget() as WebGLRenderTarget);
    if (!to) return;
    const twin = this.apart ? [...this.twins].find(([target, t]) => t?.drawn && this.bufferOf(target) === from)?.[1]?.twin : undefined;
    const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, draw = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, (twin && this.bufferOf(twin)) ?? from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(...args);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read); // three.js remembers what it has bound
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, draw);
  }

  private bufferOf(target: WebGLRenderTarget): WebGLFramebuffer | null {
    const { properties } = this.renderer as unknown as { properties?: { get(o: object): { __webglFramebuffer?: WebGLFramebuffer } } };
    return properties?.get(target).__webglFramebuffer ?? null;
  }

  /** The second eye's own buffer instead of one that keeps a picture for the next frame. */
  private twinOf(target: WebGLRenderTarget | null): WebGLRenderTarget | null {
    if (!this.apart || !target || !this.twins.has(target)) return target;
    let own = this.twins.get(target);
    if (!own) this.twins.set(target, (own = { twin: target.clone() as WebGLRenderTarget, drawn: false }));
    own.drawn = true;
    return own.twin;
  }

  /** Until the second eye has drawn there itself, what it needs is still in the page's. */
  private asSeen(value: unknown): unknown {
    const target = this.apart && value && typeof value === 'object' ? this.owners.get(value) : undefined, own = target && this.twins.get(target);
    if (!own?.drawn) return value;
    return value === target!.depthTexture ? own.twin.depthTexture : texturesOf(own.twin)[texturesOf(target!).indexOf(value as Texture)] ?? value;
  }

  private forget(target: WebGLRenderTarget): void {
    this.twins.get(target)?.twin.dispose();
    this.twins.delete(target);
  }

  /**
   * The page's steps once more, but instead of its world they get what `paint` puts into the page's buffers: shows what the steps do with a place
   * in the picture. Whatever has been drawn into those buffers is drawn anew in the page's next frame.
   */
  through(paint: (world: boolean) => void, screen: WebGLRenderTarget): void {
    const now = this.call(null, [], false), painted = new Set<unknown>();
    this.playing = true;
    try {
      const done = this.finished();
      for (const c of this.calls) {
        if (done.has(c)) continue;
        this.to = c.target;
        this.set(c);
        const camera = c.args?.[1] as PerspectiveCamera | undefined, world = camera === this.camera;
        if (!c.args) this.redo(c);
        else if (!camera!.isPerspectiveCamera) this.draw(c, c.args);
        else if (c.target && c.target !== screen && (world || !painted.has(c.target))) { painted.add(c.target); paint(world); }
      }
    } finally {
      this.playing = false;
      this.turnBack();
      this.set(now);
      this.turned.clear();
    }
  }

  dispose(): void {
    this.restore();
    this.heads?.blur.dispose();
    this.poses.dispose();
    for (const t of [...this.twins.keys()]) this.forget(t);
    this.calls = [];
    this.noted = null;
  }

  private draw({ scene, air, worn, layers, uniforms, shows, hidden, shift }: Call, args: RenderArgs): void {
    const [object, camera] = args as [Object3D, PerspectiveCamera], own = camera.layers.mask, changed = worn.filter(([m, material]) => m.material !== material).map(([m, material]) => ({ m, material, now: m.material }));
    const was = scene && some(object, WORLD), before = airOf(air?.fog);
    const seen = hidden && hiddenIn(object).filter((o) => !hidden.includes(o)), hide = hidden?.filter((o) => o.visible);
    for (const o of seen ?? []) o.visible = true;
    for (const o of hide ?? []) o.visible = false;
    if (scene) Object.assign(object, scene);
    if (air) setAir(air);
    const still = object as unknown as Record<string, unknown>, asks = ['matrixWorldAutoUpdate', 'autoUpdate'].filter((k) => scene && still[k] === true); // nothing has moved since; the second name is of older versions
    for (const k of asks) still[k] = false;
    for (const { m, material } of changed) m.material = material;
    camera.layers.mask = layers;
    const values = uniforms.map(({ uniform }) => uniform.value), unshift = shift && shifted(camera, shift);
    const others = shows.map(({ uniform }) => uniform.value);
    for (const { uniform, value } of shows) uniform.value = this.asSeen(value);
    const blur = !camera.isPerspectiveCamera && worn.some(([, m]) => [m].flat().some((one) => this.blurs.has(one, this.to)));
    if (blur) this.blurring?.(true);
    for (const { uniform, value, live } of uniforms) uniform.value = live ? live(this.camera, this.eye) : this.asSeen(value);
    if (blur) this.blurring?.(false);
    if (this.told.size && this.heads) for (const { value } of [...uniforms, ...shows]) if (this.told.has(value as Texture)) this.heads.blur.notice(value as Texture, this.heads.ways(this.eye), this.asSeen(value) as Texture);
    if (blur) for (const [uniform, texture] of this.steady(uniforms, this.eye)) uniform.value = texture;
    try { this.renderer.render(...args); } finally {
      uniforms.forEach(({ uniform }, i) => { uniform.value = values[i]; });
      shows.forEach(({ uniform }, i) => { uniform.value = others[i]; });
      unshift?.();
      for (const o of seen ?? []) o.visible = false;
      for (const o of hide ?? []) o.visible = true;
      camera.layers.mask = own;
      for (const { m, now } of changed) m.material = now;
      for (const k of asks) still[k] = true;
      if (before) setAir(before);
      if (was) Object.assign(object, was);
    }
  }

  private call(args: RenderArgs | null, clear: Call['clear'], follows: boolean, side = false): Call {
    const r = this.renderer, target = r.getRenderTarget() as WebGLRenderTarget | null, own = r as unknown as Record<string, unknown>;
    if (target && !this.known.has(target)) { // the page has thrown this picture away, with all that was made for it
      this.known.add(target);
      if (isFlat(target)) for (const t of [...texturesOf(target), target.depthTexture]) if (t) this.owners.set(t, target);
      target.addEventListener('dispose', () => { this.known.delete(target); this.common.delete(target); this.forget(target); if (this.calls.some((c) => c.target === target)) this.calls = []; });
    }
    const [object, camera] = (args ?? []) as [Object3D?, PerspectiveCamera?], scene = object as Scene | undefined;
    const often = scene?.isScene && (!this.ready || this.shared.has(rootOf(scene)));
    const step = !!object && isStep(object, camera!);
    const color: Color = { r: 0, g: 0, b: 0, alpha: r.getClearAlpha() };
    r.getClearColor({ copy: ({ r, g, b }: Color) => Object.assign(color, { r, g, b }) } as never);
    return {
      side, apart: !!camera?.isPerspectiveCamera && !follows && !side && camera !== this.camera && !!scene?.isScene,
      shift: camera === this.camera && this.middle ? shiftFrom(this.middle(), camera!) : null,
      args, clear, blit: null, copy: null, depth: ownDepth(r, camera), follows, target, part: target && isFlat(target) && target !== this.screen?.() ? this.partOf(target) : null, face: r.getActiveCubeFace(), level: r.getActiveMipmapLevel(), color,
      state: some(own, 'outputColorSpace' in own ? NEW_STATE : STATE), range: this.range,
      scene: scene?.isScene ? some(scene, WORLD) : null, air: scene?.isScene ? airOf(scene.fog as Fog | null) : null,
      hidden: often ? hiddenIn(scene) : null, worn: object && (often || step) ? wornIn(object) : [], layers: camera?.layers.mask ?? 0,
      uniforms: step ? this.uniformsOf(object!) : [],
      shows: object && camera!.isPerspectiveCamera ? this.shownIn(object) : [],
    };
  }

  /**
   * The page's own pictures that things in its world show, and the numbers and switches that its materials have in common: a page may say there, for as long
   * as it draws its world into a buffer, that the last step does the colours. Drawn again without that, the world gets them twice and is pale in one eye.
   */
  private shownIn(object: Object3D): Call['shows'] {
    let known = this.windows.get(object);
    if (!known || !known.left--) {
      const uniforms = new Set<Uniform>(), seen = new Set<Material>(), once = new Set<Uniform>(), common = new Set<Uniform>();
      object.traverse((o) => {
        const { material } = o as Mesh;
        for (const m of (material ? [material].flat() : []) as WithUniforms[]) {
          if (seen.has(m)) continue;
          seen.add(m);
          for (const u of givenTo(m, this.renderer)) if (this.owners.has(u.value as object) && settable(u)) uniforms.add(u);
          for (const u of plainOf(m, this.renderer)) if (once.has(u)) common.add(u); else once.add(u);
        }
      });
      this.windows.set(object, (known = { left: LOOK, uniforms: [...uniforms], common: [...common].filter(settable) }));
    }
    return [...(this.always ? known.uniforms : []), ...known.common].map((uniform) => ({ uniform, value: uniform.value }));
  }

  private turnBack(): void { for (const [to, own] of this.turned) turn(to, own); }

  /** A page may also tell the renderer, once it has turned to the buffer: then the buffer itself says nothing of it. */
  private partOf({ width, height, viewport, scissor, scissorTest: test }: WebGLRenderTarget): Part {
    const r = this.renderer, own = { view: four(viewport), cut: four(scissor), test }, view = r.getCurrentViewport?.(viewport.clone());
    if (!view || r.getActiveMipmapLevel() || isSame(view, viewport)) return { width, height, ...own, own };
    const cut = r.getScissor(scissor.clone()).multiplyScalar(r.getPixelRatio()).round();
    return { width, height, view: four(view), cut: four(cut), test: r.getScissorTest(), own };
  }

  private set({ state, range, target, part, face, level, color: { alpha, ...color } }: Call): void {
    Object.assign(this.renderer, state);
    if (range[0] !== this.range[0] || range[1] !== this.range[1]) this.setRange?.(...range);
    this.renderer.setClearColor({ isColor: true, ...color } as never, alpha);
    const to = this.twinOf(target);
    // The page may have given it another size since.
    if (!to || !part || part.width !== to.width || part.height !== to.height) return this.renderer.setRenderTarget(to, face, level);
    if (!this.turned.has(to)) this.turned.set(to, { view: four(to.viewport), cut: four(to.scissor), test: to.scissorTest });
    turn(to, part);
    this.renderer.setRenderTarget(to, face, level);
    turn(to, part.own); // three.js turns back to it by itself in the middle of a draw
  }

  /** But for the page's own pictures that its shader never reads. */
  private uniformsIn(m: Material, uniforms: Record<string, Uniform>): Uniform[] {
    let asked: Set<string> | null | undefined;
    return Object.entries(uniforms).filter(([name, u]) => {
      const own = u && Object.getOwnPropertyDescriptor(u, 'value')?.value as unknown;
      if (!own || typeof own !== 'object' || !this.owners.has(own)) return true;
      asked ??= askedBy(m, this.renderer) ?? undefined;
      return !asked || asked.has(name);
    }).map(([, u]) => u);
  }

  /** Pages use one shader for several steps, with other numbers for each. */
  private uniformsOf(object: Object3D): Kept[] {
    // The page may draw its whole world this way, for a map or a shadow: thousands of objects with a few materials between them.
    const kept: Kept[] = [], seen = new Set<Material>(), views = new Map<View, ReturnType<View>>();
    this.aside(() => object.traverseVisible((o) => {
      const { material } = o as Mesh;
      for (const m of (material ? [material].flat() : []) as WithUniforms[]) for (const uniform of seen.has(m) ? [] : m.uniforms ? this.uniformsIn(m, m.uniforms) : picturesOf(m)) {
        seen.add(m);
        if (!settable(uniform)) continue;
        const { value } = uniform;
        const made = this.live?.(value), live = made ? (_: PerspectiveCamera, eye: number) => made(eye) : viewIn(value, this.camera, views);
        kept.push({ uniform, live, ...(made && this.old?.(value) && { old: true }), value: live ? null : isCopyable(value) ? value.clone() : Array.isArray(value) ? value.map((v: unknown) => (isCopyable(v) ? v.clone() : v)) : value });
      }
    }));
    return kept;
  }
}
