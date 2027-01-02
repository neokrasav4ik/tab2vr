// Pages that draw less often than the headset: some keep to 60 frames a second or fewer, some draw a menu now and then. Asked for the
// second eye right after the first one, they do nothing, and that eye would stay black. So what the page has drawn last is noted, call
// by call, and drawn again for an eye that got nothing: the same moment of the game, seen from where that eye is now.
import { BufferLocks, type Locks } from './buffer-locks';
import { isOnGlass } from './eye-middle';
import { ClearColor, type Cleared } from './clear-color';
import { ownDepth, turnDepth, type OwnDepth } from './reversed-depth';
import type { InstancedMesh, Matrix4, Texture, Vector2, Vector3, Vector4 } from 'three';
import { type Drawn, giveNumbers, noteNumbers, shared } from './draw-numbers';
import type { HeadBlur, Ways } from './head-blur';
import { type Mirror, Mirrors, switchesIn } from './mirror';
import { MirrorShift } from './mirror-shift';
import { PassNumbers } from './pass-numbers';
import { Poses } from './poses';
import { Stands, Watch, type Stand } from './stands';
import { type Eye, EyePasts, ViewThings } from './view-things';
import type { Material, Mesh, Object3D, PerspectiveCamera, Scene, WebGLRenderer, WebGLRenderTarget } from './three';

type RenderArgs = Parameters<WebGLRenderer['render']>;
interface Color { r: number; g: number; b: number; alpha: number }
interface Uniform { value: unknown }
type WithUniforms = Material & { uniforms?: Record<string, Uniform> };
interface Copyable { clone(): unknown; copy(o: unknown): unknown; equals?(o: unknown): boolean }
type Numbers = Matrix4 | Vector2 | Vector3 | Vector4;
type View = (camera: PerspectiveCamera) => Numbers;
/** `live`: the page has copied it from its camera, so it has to be the eye's. */
/** `old`: it is about the view of the page's last frame. `own`: the page's own object, where `value` is what stood in it. */
interface Kept { uniform: Uniform; value: unknown; own?: unknown; old?: boolean; live: ((camera: PerspectiveCamera, eye: number) => Numbers) | null }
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
  /** … and what the graphics card has cleared with: three.js works that out from the color for the buffer it had when the page named the color. */
  cleared: Cleared | null;
  /** Between two buffers, past three.js: many pages keep the depth of their world like that. */
  blit: Blit | null;
  /** The page copies the screen between two of its draws: the same for the eye whose turn it is. */
  copy: ((into: Texture | null) => void) | null;
  /** … into this one, from one of its own buffers. */
  into: Texture | null;
  state: Record<string, unknown>;
  /** Which part of the depth it may fill: many pages keep the nearest one for the hands and the weapon, so that these are never inside a wall. */
  range: Range;
  /** A mask that it draws, or draws inside of. */
  locks: Locks | null;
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
  /** … and how that draw has found it otherwise */
  stand: Stand | null;
  /** The page has drawn this from another place than what it drew last: by so much. */
  away: Matrix4 | null;
  /** The page has put its one camera into another world for this and what follows: the way there from the player's own. */
  way: Matrix4 | null;
  /** where the first eye was, for a draw with its camera or one that follows it */
  seenFrom: Matrix4 | null;
  /** What each mesh wears: many pages have one full-screen mesh and give it another material for every step. */
  worn: Array<[Mesh, Mesh['material']]>;
  layers: number;
  /** The page has put this camera where its first one is. */
  follows: boolean;
  /** One of the worlds that the picture is made of, with a camera of its own. */
  side: boolean;
  uniforms: Kept[];
  /** One shader for the whole world, with other numbers for each thing in it. */
  drawn: Drawn | null;
  /** Things in front of the player's camera that show a picture of the page's: a wet window with what is behind it. Which picture that was. */
  shows: Array<{ uniform: Uniform; value: unknown; own?: unknown; /** where a point of the water is in that picture */ places?: ReturnType<Mirror['numbersOf']>; pass?: boolean }>;
  /** By how much of a pixel the page has moved its picture, another way in each frame: it finds smooth edges like that. In numbers of its projection. */
  shift: readonly [number, number] | null;
  /** The world from a camera that is not the player's: a reflection, a map, a screen on a wall. */
  apart: boolean;
  /** The page has turned the depth round for this draw. Its later steps read distances from that. */
  depth: OwnDepth | null;
  /** … and that one is a mirror on the ground, seen from where the player's camera is. */
  mirror: Mirror | null;
  /** Things that the page has placed before the eye by itself. */
  views: ViewThings | null;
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
/** The page's own object holds what stood in it then. Not a copy in its place: just before a thing is drawn the page may write into its own one,
 *  like the height of its camera, and that has to be seen. The answer puts back what is in it now. */
function lend(own: Copyable, value: Copyable): () => void {
  const alike = (): boolean => !!own.equals?.(value), now = alike() ? value : own.clone();
  if (now !== value) own.copy(value);
  return () => { if (now !== value || !alike()) own.copy(now); };
}
const close = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-5 * Math.max(1, Math.abs(b));
const near = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => { for (let i = 0; i < a.length; i++) if (!close(a[i]!, b[i]!)) return false; return true; };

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

/** The matrices of its shader, also those that a page has put into one of three.js' own: the material itself does not show them. */
function matricesOf(m: WithUniforms, renderer: WebGLRenderer): Uniform[] {
  const { properties } = renderer as unknown as { properties?: { get(o: object): { uniforms?: Record<string, Uniform> } } };
  const all = m.uniforms ?? (Object.hasOwn(m, 'onBeforeCompile') ? properties?.get(m).uniforms : undefined);
  return Object.values(all ?? {}).filter((u) => (u?.value as { isMatrix4?: boolean } | null)?.isMatrix4);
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

function clearWith(r: WebGLRenderer, color: Cleared | null): void { if (color) r.state.buffers.color.setClear(...color, false); }

/** How far the page has taken its camera away from there. Null: not at all. */
function wayBetween(eye: Matrix4, camera: Matrix4): Matrix4 | null {
  const [from, to] = [eye, camera].map((m) => { // the eye may be of another size
    const out = m.clone(), { elements: e } = out;
    for (const i of [0, 4, 8]) { const size = Math.hypot(e[i]!, e[i + 1]!, e[i + 2]!) || 1; for (let k = i; k < i + 3; k++) e[k]! /= size; }
    return out;
  }) as [Matrix4, Matrix4];
  const [a, b] = [from.elements, to.elements];
  if (a.every((n, i) => Math.abs(n - b[i]!) < 1e-4)) return null;
  return to.multiply(from.invert());
}

function rootOf(object: Object3D): Object3D { let o = object; while (o.parent) o = o.parent; return o; }

/** `copied`: gets what is shown in many copies. */
function hiddenIn(object: Object3D, copied: InstancedMesh[], found: Object3D[] = []): Object3D[] {
  if (!object.visible) found.push(object);
  else {
    if ((object as InstancedMesh).isInstancedMesh) copied.push(object as InstancedMesh);
    for (const c of object.children) hiddenIn(c, copied, found);
  }
  return found;
}

/** Shows what is hidden now and was not then, also inside of something else that is hidden now. Gives back what that was. */
function reveal(object: Object3D, then: ReadonlySet<Object3D>, found: Object3D[] = []): Object3D[] {
  if (then.has(object)) return found;
  if (!object.visible) { object.visible = true; found.push(object); }
  for (const c of object.children) reveal(c, then, found);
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

const SETTLED = 30; // frames
const MANY = 4000; // numbers that are looked at before each draw of a world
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
    const lasts = row && ((views && there.every((c) => c.apart || !c.args)) || (there.some((c) => c.args) && there.every((c) => c.apart || (c.args ? alike(c) : !c.blit))));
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

const isLens = (v: unknown): v is Vector2 | Vector4 => !!(v as Vector4 | null)?.isVector4 || !!(v as Vector2 | null)?.isVector2;
type OfLens = readonly [make: (scale: number, off: number) => number, back: (scale: number, n: number) => number];
const WIDE: ReadonlyArray<(scale: number) => number> = [(s) => 1 / s, (s) => 2 / s, (s) => s];
/** Where the middle is, or an edge; `back`: the matrix's own number, out of that. */
const OFF: readonly OfLens[] = [[(_, o) => o, (_, n) => n], [(s, o) => o / s, (s, n) => n * s], [(s, o) => (o - 1) / s, (s, n) => n * s + 1], [(s, o) => (o + 1) / s, (s, n) => n * s - 1]];
/**
 * Some pages hand over the lens alone, without a matrix: how wide it sees and where its middle is, as four numbers, or only its middle as two.
 * A lens with its middle in the middle of the picture tells nothing: it is the same for both eyes. The page may move its picture by a part of a
 * pixel in each frame, and tell these steps so: told by how wide the lens is, and that part stays.
 */
function lensIn(value: Vector2 | Vector4, { projectionMatrix: { elements: e } }: PerspectiveCamera): View | null {
  const far = Math.max(Math.abs(e[8]!), Math.abs(e[9]!));
  if (far < 1e-3) return null;
  const all = value.toArray(), last = all.length - 2, made: Array<(scale: number, off: number) => number> = [];
  for (let i = 0; i < last; i++) {
    const n = all[i]!, scale = e[i * 5]!, f = WIDE.find((one) => close(Math.abs(n), one(scale))), sign = Math.sign(n);
    if (!f) return null;
    made.push((s) => sign * f(s));
  }
  const most = last ? Math.min(PART, far / 4) : 1e-5;
  for (let i = 0; i < 2; i++) {
    const n = all[last + i]!, scale = e[i * 5]!, off = e[8 + i]!;
    let best: (typeof made)[number] | null = null, least = most;
    for (const [make, back] of OFF) for (const sign of [1, -1]) {
      const by = back(scale, sign * n) - off;
      if (Math.abs(by) < least) { least = Math.abs(by); best = (s, o) => sign * make(s, o + by); }
    }
    if (!best) return null;
    made.push(best);
  }
  return ({ projectionMatrix: { elements: now } }) => (value.clone() as Vector4).fromArray(made.map((f, i) => f(now[(i % 2) * 5]!, now[8 + (i % 2)]!)));
}

/** Which of the camera's numbers this is. `made`: those already calculated, to be handed in again while the camera stays as it is. */
export function viewIn(value: unknown, camera: PerspectiveCamera, made = new Map<View, ReturnType<View>>()): View | null {
  const of = (v: View): ReturnType<View> => { let m = made.get(v); if (!m) made.set(v, (m = v(camera))); return m; };
  if (isMatrix(value)) return VIEWS.find((v) => near(value.elements, (of(v) as Matrix4).elements)) ?? null;
  if (isLens(value)) return lensIn(value, camera);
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
  private twins = new Map<WebGLRenderTarget, { twin: WebGLRenderTarget; drawn: boolean } | null>();
  /** Buffers that had one until the page gave them another size: they need it from their first picture on. Later, the first eye would find the other's there. */
  private readonly resized = new WeakSet<WebGLRenderTarget>();
  /** Buffers that had one until their picture was the same for both eyes: they need it at once when it no longer is. */
  private readonly idle = new WeakSet<WebGLRenderTarget>();
  /** Buffers whose picture is the same for both eyes, also while nothing new is drawn there: a map of the ground from above, what steps have made of it, prints in the snow. */
  private readonly common = new WeakSet<WebGLRenderTarget>();
  /** Buffers that steps have filled with nothing of the eye, when they were drawn last, except for what they have read from earlier frames: from which
   * buffers that was. The sky of some pages is a map of all directions, made better a little in each frame out of the one before. */
  private readonly leans = new WeakMap<WebGLRenderTarget, Set<WebGLRenderTarget>>();
  /** Pictures that the page has changed since, but not by drawing to a flat buffer: it has copied something there, or drawn into a cube or a volume. */
  private readonly changed = new WeakSet<object>();
  /** How many frames the page has drawn since. */
  private frames = 0;
  /** Does something of ours give each eye its own value of this? */
  hangs: ((value: unknown) => boolean) | null = null;
  private apart = false;
  /** Materials of steps that compare two views only for the blur of what moves. */
  private readonly blurs = new Marks();
  /** Where the step that is played draws to, by the page. */
  private to: WebGLRenderTarget | null = null;
  /** Is this made of what the page's camera was in the last frame? */
  old: ((value: unknown) => boolean) | null = null;
  /** Is this about the first eye's view and something else, so that the other eye can't have its own? */
  mixed: ((value: unknown) => boolean) | null = null;
  /** What this would be for an eye, asked while the first one's numbers are in it. */
  made: ((value: unknown) => ((eye: number) => unknown) | null) | null = null;
  /** Such a step comes next, or another one. */
  blurring: ((on: boolean) => void) | null = null;
  /** How the page has left the buffers that are drawn to again. */
  private readonly turned = new Map<WebGLRenderTarget, Part['own']>();
  private readonly poses = new Poses();
  private readonly passes = new PassNumbers((v) => typeof v === 'object' && !!v && (!!this.hangs?.(v) || !!this.live?.(v)));
  private readonly windows = new WeakMap<object, { left: number; uniforms: Array<{ uniform: Uniform; material: Material; mesh: Mesh }>; common: Uniform[] }>();
  private range: Range = [0, 1];
  private setRange: ((...range: Range) => void) | null = null;
  private readonly mirrors = new Mirrors();
  private readonly shift: MirrorShift;
  private readonly locks: BufferLocks;
  private readonly clearColor: ClearColor;
  /** Where the page has its camera, when that is somewhere else than what it draws for. */
  pagePlace: (() => Matrix4 | null) | null = null;
  /** Buffers with what the water shows, and those of them that something in the world shows in a way that is understood: the second eye gets its own. */
  private readonly waters = new Map<WebGLRenderTarget, Mirror>();
  private readonly wet = new Set<WebGLRenderTarget>();
  private readonly switches = new WeakMap<object, { left: number; uniforms: Uniform[] }>();
  private readonly restore: () => void;

  /** `drawing`: the renderer is in the middle of a draw, and clears for itself. */
  constructor(private readonly renderer: WebGLRenderer, private readonly camera: PerspectiveCamera, private readonly drawing: () => boolean) {
    this.shift = new MirrorShift(renderer);
    this.locks = new BufferLocks(renderer);
    this.clearColor = new ClearColor(renderer.getContext?.() as WebGL2RenderingContext | undefined);
    const own = Object.getOwnPropertyDescriptor(renderer, 'clear'), { clear } = renderer, self = this;
    const mine: WebGLRenderer['clear'] = function (this: WebGLRenderer, ...args) {
      if (self.noted && !self.playing && !drawing() && renderer.getRenderTarget()) self.noted.push({ ...self.call(null, args, false), cleared: self.clearColor.now() });
      clear.apply(this, args);
    };
    renderer.clear = mine;
    const unblit = this.watchBlits(drawing), unrange = this.watchRange(), uncopy = this.watchCopies();
    this.restore = () => {
      unblit();
      unrange();
      uncopy();
      this.locks.dispose();
      this.clearColor.dispose();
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
  /** The worlds that the page has drawn with this camera of its own. */
  scenesWith(camera: PerspectiveCamera): Scene[] { return this.calls.flatMap(({ args }) => (args?.[1] === camera && (args[0] as Scene).isScene ? [args[0] as Scene] : [])); }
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
    this.passes.begin();
    this.watch.begin();
    this.pasts.frame++;
    if (!wanted && this.calls.length) this.calls = []; // it gets older from here on
  }

  /** The page has drawn nothing for an eye. */
  missed(now: number): void { this.until = now + LASTING; }

  /** The page draws something, on its own and not from inside of another draw. `follows`: with a camera that stands where its first one does. */
  note(args: RenderArgs, follows: boolean, side = false): void {
    if (!this.playing) this.now = null;
    if (this.playing || !this.noted) return;
    if (this.always && (args[0] as Scene).isScene) { this.poses.find(args[0]); this.poses.draws(); }
    const call = this.call(args, [], follows, side);
    if (!(args[1] as PerspectiveCamera).isPerspectiveCamera) this.aside(() => { this.pasts.see(0, this.eyeNow()); call.views = ViewThings.in(args[0], this.camera, this.pasts.was(0)); });
    this.noted.push(this.now = call);
    if (this.always && call.apart && call.target && isFlat(call.target)) this.aside(() => this.noteMirror(call, call.target!));
  }

  /**
   * Only now the page's camera is where the draw that was noted last wants it. Until then the way was still the one of the world drawn before, and a
   * sky painted over the picture of this one from the camera's matrices hung upside down for the second eye.
   */
  placed(): void {
    const call = this.now as Call | null;
    if (call && !this.playing && this.worlds) call.way = this.worlds.now();
  }

  private noteMirror(call: Call, target: WebGLRenderTarget): void {
    const [world, camera] = call.args as unknown as [Scene, PerspectiveCamera];
    if (!camera.parent && camera.matrixWorldAutoUpdate !== false) camera.updateMatrixWorld(); // three.js is about to do it
    if (!(call.mirror = this.mirrors.of(camera, this.camera, this.pagePlace?.() ?? null))) return;
    this.waters.set(target, call.mirror);
    let known = this.switches.get(world);
    if (!known || !known.left--) this.switches.set(world, (known = { left: LOOK, uniforms: switchesIn(world).filter(settable) }));
    call.uniforms = known.uniforms.map((uniform) => ({ uniform, value: uniform.value, live: null }));
  }

  /** How many pictures the first eye was last given that are not the page's own: the second eye does not see those. */
  swapped = 0;
  /** The matrices of the water that are made for each eye. */
  turns: Uniform[] = [];

  /** `draw`: what was noted just now, by the page itself, for the first eye. What the water shows is drawn from that eye too, not from between the two. */
  first(draw: () => void): void {
    const call = this.now as Call | null;
    this.turns = [];
    if (!call || this.playing || !this.noted || !this.always) return draw();
    if (call.mirror) { if (this.wet.has(call.target!)) call.mirror.during(this.camera, () => this.shift.keep(call.target!, draw), true); else draw(); return; }
    const own: Array<[Uniform, unknown]> = [];
    for (const { places } of call.shows) for (const { uniform, first } of places ?? []) { const to = first(); if (to) { own.push([uniform, uniform.value]); uniform.value = to; } }
    this.swapped = own.length;
    this.turns = call.shows.flatMap(({ places }) => places?.map(({ uniform }) => uniform) ?? []);
    const one = shared((call.args?.[0] as Scene | undefined)?.overrideMaterial), all = one ? () => { call.drawn = noteNumbers(one, this.made, draw); } : draw;
    try { all(); } finally { for (const [uniform, value] of own.reverse()) uniform.value = value; }
    if (call.follows || call.args?.[1] === this.camera) call.seenFrom = this.camera.matrixWorld.clone();
  }

  /**
   * The page copies the screen into a picture of its own. In the middle of a draw that is part of it, and comes again with it.
   * `into`: it copies one of its own buffers. Read earlier in the frame than that, it is the picture of the last frame, and each eye has to keep its own.
   */
  copies(again: (into: Texture | null) => void, into: Texture | null = null): void {
    if (!this.noted || this.playing || this.drawing()) return;
    if (into && !this.behind.has(into) && !this.noted.some((c) => c.into === into) && this.noted.some((c) => c.uniforms.some((u) => u.value === into) || c.shows.some((u) => !u.pass && u.value === into))) this.keepsCopy(into);
    this.noted.push({ ...this.call(null, [], false), copy: again, into });
  }

  /** Copies that the page reads before it makes them anew, and the second eye's own ones. */
  private readonly behind = new Map<Texture, { own: Texture; drawn: boolean }>();
  private keepsCopy(into: Texture): void {
    const own = into.clone(), { width, height } = into.image as { width: number; height: number };
    own.source = new (into.source.constructor as new (data: unknown) => Texture['source'])({ width, height }); // textures with one source are one picture on the graphics card
    own.needsUpdate = true;
    this.behind.set(into, { own, drawn: false });
    into.addEventListener('dispose', () => { own.dispose(); this.behind.delete(into); });
  }

  /** Where the copy goes that is made for the eye whose turn it is. */
  private copyFor(into: Texture | null): Texture | null {
    const kept = this.apart && into ? this.behind.get(into) : undefined;
    if (!kept) return into;
    kept.drawn = true;
    return kept.own;
  }

  /** The page's frame is over. `drawn`: with a picture. */
  /** `eye`: where the one is that the page has just drawn for. */
  end(drawn: boolean, eye: Matrix4 | null = null): void {
    if (this.noted) this.passes.end();
    if (drawn && this.noted) {
      if (eye) for (const c of this.noted) if (c.seenFrom) c.away = wayBetween(c.way ? c.way.clone().multiply(eye) : eye, c.seenFrom);
      const stood = this.noted.flatMap(({ stand }) => stand ?? []);
      this.stood = this.watch.differ(stood) ? stood : null;
    }
    if (drawn && this.noted) { this.calls = this.noted; this.frames++; }
    for (const c of this.noted ?? []) if (c.mirror) c.uniforms = c.uniforms.filter(({ uniform, value }) => uniform.value !== value);
    const roots = new Set<Object3D>();
    for (const { scene, args } of this.noted ?? []) if (scene) {
      const root = rootOf(args![0]);
      if (roots.has(root)) this.shared.add(root); else roots.add(root);
    }
    this.noted = this.now = null;
  }

  /** How the draws of this frame have found the world, if the page has changed it between two of them. */
  private stood: Stand[] | null = null;
  private stands: Stands | null = null;
  private readonly watch = new Watch();
  private readonly pasts = new EyePasts();
  private eyeNow(): Eye {
    const { camera } = this, lens = camera.projectionMatrix.clone(), by = this.middle ? shiftFrom(this.middle(), camera) : null;
    if (by) { lens.elements[8]! -= by[0]; lens.elements[9]! -= by[1]; }
    return { lens, world: camera.matrixWorld.clone() };
  }

  /** Which world the page draws just now, and what draws in one: see `way`. */
  worlds: { now: () => Matrix4 | null; during: (way: Matrix4, draw: () => void) => void } | null = null;

  /** Who draws a step of the page. */
  steps: ((scene: Object3D, camera: PerspectiveCamera, target: WebGLRenderTarget | null, draw: () => void) => void) | null = null;

  /** The same picture from where the page's camera is now. `stand`: draws with a camera put where that one is. `eye`: which one that is.
   * `apart`: this eye is always drawn like this, and the page itself draws the other one. */
  play(stand: (camera: PerspectiveCamera, draw: () => void, away: Matrix4 | null) => void, eye = 0, apart = false): void {
    this.eye = eye;
    const r = this.renderer, now = this.call(null, [], false), cleared = this.clearColor.now();
    if (!apart) this.poses.rest();
    this.playing = true;
    this.stands = this.stood && new Stands(this.stood, () => { this.poses.draws(); });
    try {
      const done = this.finished();
      if (apart) {
        for (const t of this.wet) {
          if (!this.twins.has(t)) this.twins.set(t, null);
          for (const c of this.calls) if (c.target === t) done.delete(c);
        }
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
      this.apart = apart && this.twins.size + this.behind.size > 0;
      for (const c of this.calls) {
        if (done.has(c) && !c.copy) continue; // the page may copy other buffers to the same place
        this.to = c.target;
        this.set(c);
        this.now = apart ? c : null; // else the page has gone on since
        const again = () => this.redo(c), draw = c.args && this.steps ? () => { this.steps!(c.args![0], c.args![1] as PerspectiveCamera, c.target, again); } : again;
        const go = () => { if (c.follows || c.away) stand(c.args![1] as PerspectiveCamera, draw, c.away); else if (apart && c.mirror && this.wet.has(c.target!)) this.mirrored(c, draw); else draw(); };
        if (c.way && this.worlds) this.worlds.during(c.way, go); else go();
      }
    } finally {
      this.stands?.end();
      this.stands = null;
      this.playing = this.apart = false;
      this.now = null;
      this.poses.rest();
      this.turnBack();
      this.set(now);
      clearWith(r, cleared);
      this.turned.clear();
    }
  }

  /**
   * What the page draws of its world from above, for a map or a shadow on the ground, and the steps that only read such maps: for the other eye
   * there would be the same once more. Or less than that: the page may have taken its things out of that scene again by then.
   */
  private lasting(): Set<Call> {
    const { calls, common, leans } = this, drawn = new Set(calls.map((c) => c.target)), judged = new Map<WebGLRenderTarget, boolean>();
    const judge = (target: WebGLRenderTarget): boolean => {
      const past = new Set<WebGLRenderTarget>(), good = calls.every((c) => c.target !== target || !c.args || this.isAlike(c, drawn, past));
      if (good) leans.set(target, past); else leans.delete(target);
      return good && [...past].every((t) => this.isEven(t));
    };
    return lasting(calls, ({ target }) => {
      if (!judged.has(target!)) judged.set(target!, judge(target!));
      return judged.get(target!)!;
    }, (target, lasts, first) => {
      if (!judged.has(target)) leans.delete(target);
      // Read before it was drawn, it was the picture of an earlier frame, and that one is gone.
      if (lasts) for (let i = 0; i < first && lasts; i++) { const { uniforms, shows } = calls[i]!; lasts = ![...uniforms, ...shows].some(({ value }) => this.owners.get(value as object) === target); }
      if (!lasts) { common.delete(target); if (this.idle.delete(target)) this.twins.set(target, null); }
      else if (!common.has(target)) { common.add(target); if (this.twins.has(target)) { this.idle.add(target); this.forget(target); } }
      return lasts;
    });
  }

  /** Has nothing of an eye ever come into this buffer, not by way of the buffers that its steps have read either? */
  private isEven(target: WebGLRenderTarget, seen = new Set<WebGLRenderTarget>()): boolean {
    if (this.common.has(target) || seen.has(target)) return true;
    seen.add(target);
    const from = this.leans.get(target);
    return !!from && [...from].every((t) => this.isEven(t, seen));
  }

  /** Does nothing that this draw is given hang on the eye? In doubt it does. `drawn`: the buffers of this frame. `past`: gets those that it reads from earlier ones. */
  private isAlike({ args, target, follows, side, shift, uniforms, worn, scene }: Call, drawn: Set<WebGLRenderTarget | null>, past: Set<WebGLRenderTarget>): boolean {
    const [object, camera] = args as [Object3D, PerspectiveCamera];
    if (camera.isPerspectiveCamera || follows || side || shift || !worn.length || target === this.screen?.()) return false; // in the headset's buffer each eye has its place
    if (target && !target.depthBuffer && isOnGlass(object)) return false; // drawn where each eye looks
    const views = new Map<View, ReturnType<View>>(), kept = new Map(uniforms.map((u) => [u.uniform, u])), eyes = (v: unknown): boolean => !!this.hangs?.(v) || !!this.live?.(v) || !!viewIn(v, this.camera, views);
    const fine = (v: unknown): boolean => {
      if (typeof v !== 'object' || !v) return true;
      if (Array.isArray(v)) return v.every(fine);
      const t = v as { isTexture?: boolean; isRenderTargetTexture?: boolean; isFramebufferTexture?: boolean; isDepthTexture?: boolean };
      if (!t.isTexture) return !eyes(v);
      const owner = this.owners.get(v);
      // Drawn while the page loaded, such as how thick the air is or a volume of noise: that stays, and is the same for both eyes. After some frames, what is new in each of them is known.
      if (!owner) return !t.isFramebufferTexture && !t.isDepthTexture && (!t.isRenderTargetTexture || (this.frames > SETTLED && !this.changed.has(v)));
      if (this.common.has(owner)) return true;
      if (drawn.has(owner) || this.changed.has(v)) return false;
      past.add(owner);
      return true;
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
    const kept = [...before].filter((t) => calls.every((c) => c.target !== t || (!c.args && !c.blit)));
    for (const t of new Set([...kept, ...[...same].map((c) => c.target!)])) if (!common.has(t)) { common.add(t); this.forget(t); }
    return done;
  }

  /** What the water shows, for the other eye: that of the first one, moved, or all of it once more. */
  private mirrored(c: Call, draw: () => void): void {
    const target = c.target!, all = this.calls.filter((o) => o.target === target && (o.args || o.blit || o.copy)), twin = this.renderer.getRenderTarget() as WebGLRenderTarget;
    const whole = all.every((o) => o.mirror === c.mirror), moved = whole && isFlat(target) && texturesOf(target).length === 1;
    if (moved && c.mirror!.moves(this.camera, (from, to) => this.shift.move(target, twin, from, to))) return;
    c.mirror!.during(this.camera, draw);
  }

  private redo(c: Call): void {
    const back = c.depth && turnDepth(this.renderer, c.depth, c.args?.[1] as PerspectiveCamera | undefined);
    try {
      if (c.args) this.draw(c, c.args);
      else if (c.blit) this.blit(c.blit);
      else if (c.copy) c.copy(this.copyFor(c.into));
      else { clearWith(this.renderer, c.cleared); this.renderer.clear(...c.clear); }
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
  /** What the page copies one picture into is not what it was before. */
  private watchCopies(): () => void {
    const r = this.renderer as unknown as { copyTextureToTexture?: (...args: unknown[]) => unknown }, own = Object.getOwnPropertyDescriptor(r, 'copyTextureToTexture'), copy = r.copyTextureToTexture, { changed } = this;
    if (!copy) return () => {};
    const mine = r.copyTextureToTexture = function (this: unknown, ...args) {
      for (const a of args) if ((a as Texture | null)?.isTexture) changed.add(a as Texture); // where it stands among them hangs on the version
      return copy.apply(this, args);
    };
    return () => {
      if (r.copyTextureToTexture !== mine) return;
      if (own) Object.defineProperty(r, 'copyTextureToTexture', own); else delete r.copyTextureToTexture;
    };
  }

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
    const copy = this.apart && this.behind.size ? this.behind.get(value as Texture) : undefined;
    if (copy) return copy.drawn ? copy.own : value;
    const target = this.apart && value && typeof value === 'object' ? this.owners.get(value) : undefined, own = target && this.twins.get(target);
    if (!own?.drawn) return value;
    return value === target!.depthTexture ? own.twin.depthTexture : texturesOf(own.twin)[texturesOf(target!).indexOf(value as Texture)] ?? value;
  }

  private forget(target: WebGLRenderTarget): void {
    this.wet.delete(target);
    this.shift.drop(target);
    this.waters.delete(target);
    this.twins.get(target)?.twin.dispose();
    this.twins.delete(target);
  }

  /**
   * The page's steps once more, but instead of its world they get what `paint` puts into the page's buffers: shows what the steps do with a place
   * in the picture. Whatever has been drawn into those buffers is drawn anew in the page's next frame, but for those that keep a picture for it:
   * these steps get others to draw into, or the first eye would smooth its next picture with what `paint` has left there.
   */
  through(paint: (world: boolean) => void, screen: WebGLRenderTarget): void {
    const now = this.call(null, [], false), painted = new Set<unknown>(), { twins } = this;
    this.playing = true;
    this.twins = new Map([...twins.keys(), ...memories(this.calls, (v) => this.owners.get(v as object))].map((t) => [t, null]));
    this.apart = this.twins.size + this.behind.size > 0;
    try {
      const done = this.finished();
      for (const c of this.calls) {
        if (done.has(c) && !c.copy) continue; // the page may copy other buffers to the same place
        this.to = c.target;
        this.set(c);
        const camera = c.args?.[1] as PerspectiveCamera | undefined, world = camera === this.camera;
        if (!c.args) this.redo(c);
        else if (!camera!.isPerspectiveCamera) this.draw(c, c.args);
        else if (c.target && c.target !== screen && (world || !painted.has(c.target))) { painted.add(c.target); paint(world); }
      }
    } finally {
      this.playing = this.apart = false;
      this.turnBack();
      this.set(now);
      this.turned.clear();
      for (const t of [...this.twins.keys()]) this.forget(t);
      this.twins = twins;
    }
  }

  dispose(): void {
    this.restore();
    this.shift.dispose();
    this.heads?.blur.dispose();
    this.poses.dispose();
    for (const t of [...this.twins.keys()]) this.forget(t);
    for (const { own } of this.behind.values()) own.dispose();
    this.behind.clear();
    this.calls = [];
    this.noted = null;
  }

  private lends(given: ReadonlyArray<{ value: unknown; own?: unknown }>, back: Array<() => void>): void {
    for (const { own, value } of given) {
      if (isCopyable(own)) back.push(lend(own, value as Copyable));
      else if (Array.isArray(own)) own.forEach((v: unknown, i) => { const then = (value as unknown[])[i]; if (isCopyable(v) && isCopyable(then)) back.push(lend(v, then)); });
    }
  }

  private draw({ scene, air, worn, layers, uniforms, shows, hidden, stand, shift, drawn, views }: Call, args: RenderArgs): void {
    const [object, camera] = args as [Object3D, PerspectiveCamera], own = camera.layers.mask, changed = worn.filter(([m, material]) => m.material !== material).map(([m, material]) => ({ m, material, now: m.material }));
    const was = scene && some(object, WORLD), before = airOf(air?.fog);
    const unstand = stand && this.stands?.set(stand);
    const seen = hidden && reveal(object, new Set(hidden)), hide = hidden?.filter((o) => o.visible);
    for (const o of hide ?? []) o.visible = false;
    if (scene) Object.assign(object, scene);
    if (air) setAir(air);
    const still = object as unknown as Record<string, unknown>, asks = ['matrixWorldAutoUpdate', 'autoUpdate'].filter((k) => scene && still[k] === true); // nothing has moved since; the second name is of older versions
    for (const k of asks) still[k] = false;
    for (const { m, material } of changed) m.material = material;
    camera.layers.mask = layers;
    const values = uniforms.map(({ uniform }) => uniform.value), unshift = shift && shifted(camera, shift);
    const others = shows.map(({ uniform }) => uniform.value), moved: Array<{ uniform: Uniform; own: unknown }> = [];
    const back: Array<() => void> = [];
    this.aside(() => { this.lends(shows, back); this.lends(uniforms as Kept[], back); });
    for (const { uniform, value, own } of shows) uniform.value = own ?? this.asSeen(value);
    const blur = !camera.isPerspectiveCamera && worn.some(([, m]) => [m].flat().some((one) => this.blurs.has(one, this.to)));
    if (blur) this.blurring?.(true);
    for (const { uniform, value, own, live } of uniforms as Kept[]) uniform.value = live ? live(this.camera, this.eye) : own ?? this.asSeen(value);
    if (blur) this.blurring?.(false);
    if (this.told.size && this.heads) for (const { value } of [...uniforms, ...shows]) if (this.told.has(value as Texture)) this.heads.blur.notice(value as Texture, this.heads.ways(this.eye), this.asSeen(value) as Texture);
    if (blur) for (const [uniform, texture] of this.steady(uniforms, this.eye)) uniform.value = texture;
    for (const { uniform, value, places } of shows) {
      if (places === null) uniform.value = value;
      else if (places && uniform.value !== value) for (const { uniform: at, second } of places) { const to = second(); if (to) { moved.push({ uniform: at, own: at.value }); at.value = to; } }
    }
    const one = drawn?.size ? shared((object as Scene).overrideMaterial) : null, once = (): void => { this.renderer.render(...args); }, render = views ? (): void => { this.pasts.see(this.eye, this.eyeNow()); views.during(this.camera, once, this.pasts.was(this.eye)); } : once;
    try { if (one) giveNumbers(one, drawn!, this.eye, render); else render(); } finally {
      for (const { uniform, own } of moved.reverse()) uniform.value = own;
      uniforms.forEach(({ uniform }, i) => { uniform.value = values[i]; });
      if (back.length) this.aside(() => { for (const f of back.reverse()) f(); });
      shows.forEach(({ uniform }, i) => { uniform.value = others[i]; });
      unshift?.();
      for (const o of seen ?? []) o.visible = false;
      for (const o of hide ?? []) o.visible = true;
      unstand?.();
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
      for (const t of [...texturesOf(target), target.depthTexture]) if (t) { if (isFlat(target)) this.owners.set(t, target); else this.changed.add(t); }
      if (this.resized.delete(target)) this.twins.set(target, null);
      target.addEventListener('dispose', () => { if (this.twins.has(target)) this.resized.add(target); this.known.delete(target); this.common.delete(target); this.leans.delete(target); this.forget(target); if (this.calls.some((c) => c.target === target)) this.calls = []; });
    }
    const [object, camera] = (args ?? []) as [Object3D?, PerspectiveCamera?], scene = object as Scene | undefined;
    const often = scene?.isScene && (!this.ready || this.shared.has(rootOf(scene)));
    const step = !!object && isStep(object, camera!), copied: InstancedMesh[] = [];
    const color: Color = { r: 0, g: 0, b: 0, alpha: r.getClearAlpha() };
    r.getClearColor({ copy: ({ r, g, b }: Color) => Object.assign(color, { r, g, b }) } as never);
    return {
      side, way: this.worlds?.now() ?? null, mirror: null, views: null, apart: !!camera?.isPerspectiveCamera && !follows && !side && camera !== this.camera && !!scene?.isScene,
      shift: camera === this.camera && this.middle ? shiftFrom(this.middle(), camera!) : null,
      args, clear, cleared: null, drawn: null, blit: null, copy: null, into: null, depth: ownDepth(r, camera), follows, target, part: target && isFlat(target) && target !== this.screen?.() ? this.partOf(target) : null, face: r.getActiveCubeFace(), level: r.getActiveMipmapLevel(), color,
      state: some(own, 'outputColorSpace' in own ? NEW_STATE : STATE), range: this.range, locks: this.locks.now,
      scene: scene?.isScene ? some(scene, WORLD) : null, air: scene?.isScene ? airOf(scene.fog as Fog | null) : null,
      hidden: often ? hiddenIn(scene, copied) : null, stand: often && this.always && this.ready ? this.watch.stand(scene, copied) : null, away: null, seenFrom: null, worn: object && (often || step) ? wornIn(object) : [], layers: camera?.layers.mask ?? 0,
      uniforms: step ? this.uniformsOf(object!) : [],
      shows: object && camera!.isPerspectiveCamera ? this.shownIn(object, this.always && this.shared.has(rootOf(object))) : [],
    };
  }

  /** What the page gives to the shaders in its world. In a very large one only what several of them have in common. */
  private givenIn(object: Object3D): Uniform[] {
    const all = new Set<Uniform>(), common = new Set<Uniform>(), seen = new Set<Material>();
    object.traverse((o) => {
      const { material } = o as Mesh;
      for (const m of (material ? [material].flat() : []) as WithUniforms[]) if (m.uniforms && !seen.has(m)) {
        seen.add(m);
        for (const u of Object.values(m.uniforms)) if (u) (all.has(u) ? common : all).add(u);
      }
    });
    return [...(all.size > MANY ? common : all)].filter(settable);
  }

  /**
   * The page's own pictures that things in its world show, and the numbers and switches that its materials have in common: a page may say there, for as long
   * as it draws its world into a buffer, that the last step does the colours. Drawn again without that, the world gets them twice and is pale in one eye.
   */
  private shownIn(object: Object3D, often: boolean): Call['shows'] {
    let known = this.windows.get(object);
    if (!known || !known.left--) {
      const uniforms = new Map<Uniform, { uniform: Uniform; material: Material; mesh: Mesh }>(), seen = new Set<Material>(), once = new Set<Uniform>(), common = new Set<Uniform>();
      object.traverse((o) => {
        const { material } = o as Mesh;
        for (const m of (material ? [material].flat() : []) as WithUniforms[]) {
          if (seen.has(m)) continue;
          seen.add(m);
          for (const u of givenTo(m, this.renderer)) if (this.owners.has(u.value as object) && settable(u)) uniforms.set(u, { uniform: u, material: m, mesh: o as Mesh });
          for (const [name, u] of Object.entries(m.uniforms ?? {})) if ((u?.value as { isFramebufferTexture?: boolean } | null)?.isFramebufferTexture && settable(u) && askedBy(m, this.renderer)?.has(name)) uniforms.set(u, { uniform: u, material: m, mesh: o as Mesh });
          for (const u of plainOf(m, this.renderer)) if (once.has(u)) common.add(u); else once.add(u);
        }
      });
      this.windows.set(object, (known = { left: LOOK, uniforms: [...uniforms.values()], common: [...common].filter(settable) }));
    }
    const shows: Call['shows'] = known.common.map((uniform) => ({ uniform, value: uniform.value }));
    if (this.always) for (const { uniform, material, mesh } of known.uniforms) {
      const { value } = uniform, target = this.owners.get(value as object), mirror = target && this.waters.get(target);
      if (!mirror) { shows.push({ uniform, value }); continue; }
      let places: ReturnType<Mirror['numbersOf']> = null; // null: each eye would look for it in the wrong place
      this.aside(() => { places = mirror.numbersOf(matricesOf(material, this.renderer), mesh); });
      if (places) this.wet.add(target!);
      shows.push({ uniform, value, places });
    }
    if (often) this.passes.note(object, shows, () => this.givenIn(object));
    return shows;
  }

  private turnBack(): void { for (const [to, own] of this.turned) turn(to, own); }

  /** A page may also tell the renderer, once it has turned to the buffer: then the buffer itself says nothing of it. */
  private partOf({ width, height, viewport, scissor, scissorTest: test }: WebGLRenderTarget): Part {
    const r = this.renderer, own = { view: four(viewport), cut: four(scissor), test }, view = r.getCurrentViewport?.(viewport.clone());
    if (!view || r.getActiveMipmapLevel() || isSame(view, viewport)) return { width, height, ...own, own };
    const cut = r.getScissor(scissor.clone()).multiplyScalar(r.getPixelRatio()).round();
    return { width, height, view: four(view), cut: four(cut), test: r.getScissorTest(), own };
  }

  private set({ state, range, locks, target, part, face, level, color: { alpha, ...color } }: Call): void {
    Object.assign(this.renderer, state);
    if (range[0] !== this.range[0] || range[1] !== this.range[1]) this.setRange?.(...range);
    this.locks.set(locks);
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
      if (!own || typeof own !== 'object' || !(this.owners.has(own) || (own as { isFramebufferTexture?: boolean }).isFramebufferTexture)) return true;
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
      for (const m of (material ? [material].flat() : []) as WithUniforms[]) {
        if (seen.has(m)) continue;
        seen.add(m);
        const uniforms = (m.uniforms ? this.uniformsIn(m, m.uniforms) : picturesOf(m)).filter(settable);
        // How a car has moved in the picture is told by a way from a pixel to a place on the car, and one back. Those stay the first eye's: with
        // another lens on the way there a car that stands still would seem to fly aside, and smear.
        const first = uniforms.some(({ value }) => !!this.mixed?.(value));
        for (const uniform of uniforms) {
          const { value } = uniform, made = this.live?.(value);
          const live = made ? (_: PerspectiveCamera, eye: number) => made(eye) : first && isLens(value) ? null : viewIn(value, this.camera, views);
          const own = !live && !(first && isLens(value)) && (isCopyable(value) || (Array.isArray(value) && value.some(isCopyable)));
          kept.push({ uniform, live, ...(own && { own: value }), ...(made && this.old?.(value) && { old: true }), value: live ? null : isCopyable(value) ? value.clone() : Array.isArray(value) ? value.map((v: unknown) => (isCopyable(v) ? v.clone() : v)) : value });
        }
      }
    }));
    return kept;
  }
}
