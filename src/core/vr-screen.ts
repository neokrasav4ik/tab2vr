// The screen with the page's menus on pages with three.js, drawn over the finished VR picture. Built from the page's own three.js classes.
import type { Hung } from './flat-world';
import type { BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Texture, Vector3 } from 'three';
import { meshesOf } from './any-mesh';
import { CURSOR, DOT, DOWN, drawArrow, drawDot, drawRay, FlatScreen, onCpu, rayStrip, tileCanvas, TILES, type Tile } from './flat-screen';
import { FarGlass, type Glass, type Pane } from './far-glass';
import { placeFar, placeName, type FarMark, type Flat, type Sight } from './far-marks';
import type { CardPicture } from './hand-cards';
import type { Laser } from './laser';
import { domeOf, type Backdrop } from './page-behind';
import { paintMark } from './page-drawings';
import { plainTexture } from './old-three';
import { ownNodes, ownShader } from './own-shader';
import type { Rig } from './rig';
import { baseCtor, type Object3D, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';
import { asGpu, withPlainOutput } from './webgpu';

const LINEAR_FILTER = 1006, SRGB_ENCODING = 3001, DOUBLE_SIDE = 2;

const FAR = 30; // meters: marks of the world are at least this far for the eyes, as most of what they are on
const OUT = 300; // meters: marks on a canvas, whose things may be anywhere; beyond that both eyes see the same
const POINT = 0.024; // meters at a distance of 1 m
const BEAM = 5, BEAM_WIDTH = 0.006; // meters
const PAST_NEAR = 1.5; // from the eyes: the near plane is flat, and to the sides it is further away
type Vec = [number, number, number];
const SHARP = 2.5, LARGEST = 1024; // pixels for a px of the page, and of one piece

interface Sprite { mesh: Mesh; texture: Texture; ctx: CanvasRenderingContext2D; key: string; /** whose picture it has */ of?: Element }
const ORDER = -100; // the first of them, under all of ours
const PAINTING = 2; // ms of a frame: two dozen screens of a cockpit change at once, and all of them in one frame would make it late
/** What is shown out in the world. `marks`: at `places`, `far` away (0: nobody knows), seen through `sight`; `point`: where the page's cursor is, px of the window, seen through the page's own lens. */
export interface World { marks: readonly FarMark[]; places: readonly Flat[]; far: readonly number[]; sight: Sight; point: WorldPoint | null; page: Sight; glass?: Glass | null }
/** `takes`: a click does something there; `hand`: where the hand is that points at it, in the world. */
export interface WorldPoint { x: number; y: number; far?: number | null; takes?: boolean; pressed?: boolean; hand?: [number, number, number] | null }

/** How high letters are on what the page has stretched over a thing, for they do not know the lens of an eye, whose px are not as wide as they are high: over a screen in a cockpit they would be tall and narrow. */
const letters = (lens: ArrayLike<number>, { w, h }: { w: number; h: number }): number => (h * lens[5]!) / (w * lens[0]!);

interface MeshTile extends Tile { mesh: Mesh; texture: Texture }

/** The page's own classes of three.js, and flat pictures made with them. Throws if the page has nothing to take them from yet. */
export function borrow(renderer: WebGLRenderer, render: WebGLRenderer['render'], pageScene: Scene, target: WebGLRenderTarget | null) {
  const meshes = meshesOf(renderer, render, pageScene, target);
  const sample = meshes[0];
  const map = target?.texture ?? meshes.map((m) => (m.material as Partial<MeshBasicMaterial>).map).find((t) => t?.isTexture);
  // Mesh → Object3D → EventDispatcher; Texture → EventDispatcher
  const MeshC = sample && (baseCtor(sample, 3) as (new () => Mesh) | null);
  const TextureC = (map && (baseCtor(map, 2) as (new (image: HTMLCanvasElement) => Texture) | null)) || (sample && !asGpu(renderer) ? plainTexture(sample) : null);
  const SceneC = baseCtor(pageScene, 3) as (new () => Scene) | null;
  const GroupC = baseCtor(pageScene, 2) as (new () => Object3D) | null;
  if (!MeshC || !TextureC || !SceneC || !GroupC) throw new Error('no mesh or texture on the page to copy the classes from');

  const quad = (image: HTMLCanvasElement, order: number, corners: number[][], uv = [0, 1, 1, 1, 0, 0, 1, 0], index = [0, 2, 1, 2, 3, 1]): [Mesh, Texture] => {
    const mesh = new MeshC(); // comes with an empty geometry and a MeshBasicMaterial
    const g = mesh.geometry;
    g.setFromPoints(corners.map(([x, y, z = 0]) => ({ x, y, z })) as Vector3[]);
    const Float32Attribute = g.attributes['position']!.constructor as new (a: number[], n: number) => BufferAttribute;
    g.setAttribute('uv', new Float32Attribute(uv, 2));
    g.setIndex(index);
    const texture = new TextureC(image);
    matchOutput(renderer, texture);
    texture.generateMipmaps = false;
    texture.minFilter = LINEAR_FILTER;
    texture.needsUpdate = true;
    Object.assign(mesh.material, { map: texture, transparent: true, depthTest: false, depthWrite: false, side: DOUBLE_SIDE, forceSinglePass: true, toneMapped: false, fog: false });
    (asGpu(renderer) ? ownNodes : ownShader)(mesh.material as MeshBasicMaterial);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return [mesh, texture];
  };

  return { quad, SceneC, GroupC };
}

/** The ray from the hand towards `to`, as far as it can still be seen; `head`: the eyes' place, a matrix; `near`: nothing nearer to them is drawn, so it begins past that and is not cut off there. */
export function beamTo(hand: Vec, to: Vec, head: ArrayLike<number>, meter: number, near = 0): number[] {
  const from = hand.map((v, i) => v - head[12 + i]!) as Vec, way = to.map((v, i) => v - hand[i]!), long = Math.hypot(...way) || 1;
  const along = from.reduce((n, v, i) => n + (v * way[i]!) / long, 0), short = (near * PAST_NEAR) ** 2 - from.reduce((n, v) => n + v * v, 0);
  const a = short > 0 ? Math.min(Math.sqrt(along * along + short) - along, long * 0.9) : 0, b = Math.min(long, a + BEAM * meter);
  const at = (d: number) => from.map((v, i) => v + (way[i]! * d) / long) as Vec, m = rayStrip({ from: at(a), to: at(b) }, BEAM_WIDTH * meter);
  for (let i = 0; i < 3; i++) m[12 + i]! += head[12 + i]!;
  return m;
}

/** Draws a scene of ours over the finished picture, for both eyes. */
export function drawOver(r: WebGLRenderer, render: WebGLRenderer['render'], scene: Scene, rig: Rig): void {
  const { autoClear, clippingPlanes } = r;
  r.autoClear = false;
  r.clippingPlanes = [];
  const gpu = asGpu(r);
  const { layers } = rig.eye, { mask } = layers;
  layers.enable(0); // the page's camera may look only at layers of its own
  const draw = () => { render.call(r, scene, rig.eye); };
  try { if (gpu) withPlainOutput(gpu, draw); else draw(); } finally {
    layers.mask = mask;
    r.autoClear = autoClear;
    r.clippingPlanes = clippingPlanes;
  }
}

/**
 * What the page has behind its canvas, under the finished picture: only where that lets it through, just as the browser puts the two together.
 * So it comes last, and whatever the page has drawn, in however many steps, stays as it is.
 */
export type Fit = readonly [wide: number, high: number, aside: number, above: number];
const AS_SEEN: Fit = [1, 1, 0, 0];
export class UnderPicture {
  private readonly scene: Scene;
  private readonly quad: ReturnType<typeof borrow>['quad'];
  private now: { mesh: Mesh; texture: Texture; of: HTMLCanvasElement; lens: readonly [number, number] } | null = null;
  constructor(readonly renderer: WebGLRenderer, render: WebGLRenderer['render'], from: Scene, target: WebGLRenderTarget | null) {
    const { quad, SceneC } = borrow(renderer, render, from, target);
    this.scene = new SceneC();
    this.quad = quad;
  }

  /** `lens`: half of what the page's window sees, a meter away; `up`: how far its middle is above what is straight ahead, radians. `fit`: how many times as wide and high it stands there, and where its middle is, a meter away. */
  draw(render: WebGLRenderer['render'], rig: Rig, { canvas, soft }: Backdrop, lens: readonly [number, number], up: number, [wide, high, aside, above]: Fit = AS_SEEN): void {
    const { now } = this;
    if (!now || now.of !== canvas || lens.some((n, i) => Math.abs(n / now.lens[i]! - 1) > 0.02)) {
      this.drop();
      const { points, uv, index } = domeOf(lens, soft), [mesh, texture] = this.quad(canvas, 0, points, uv, index);
      // New colours count for what the picture has let through: one minus its alpha, and one.
      Object.assign(mesh.material, { blending: 5, blendEquation: 100, blendSrc: 207, blendDst: 201, premultipliedAlpha: false });
      mesh.matrixAutoUpdate = false;
      this.scene.add(mesh);
      this.now = { mesh, texture, of: canvas, lens };
    }
    const { mesh } = this.now!, { eye } = rig, b = rig.world.elements, far = Math.min(eye.far / 2, eye.near * 1e5), [c, s] = [Math.cos(up), Math.sin(up)], m = mesh.matrix.elements as number[];
    const axis = (i: number) => { const v = [b[i * 4]!, b[i * 4 + 1]!, b[i * 4 + 2]!], long = Math.hypot(...v) || 1; return v.map((n) => (n / long) * far); }, [x, y, z] = [axis(0), axis(1), axis(2)];
    for (let i = 0; i < 3; i++) {
      const tall = y[i]! * c + z[i]! * s;
      m[i] = x[i]! * wide; m[4 + i] = tall * high; m[8 + i] = z[i]! * c - y[i]! * s - x[i]! * aside - tall * above; m[12 + i] = eye.matrixWorld.elements[12 + i]!;
    }
    mesh.matrixWorldNeedsUpdate = true;
    drawOver(this.renderer, render, this.scene, rig);
  }

  private drop(): void {
    if (!this.now) return;
    const { mesh, texture } = this.now;
    this.scene.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as MeshBasicMaterial).dispose();
    texture.dispose();
    this.now = null;
  }

  dispose(): void { this.drop(); }
}

/** Pictures over the finished picture that are where they are put: the cards at the controllers. */
export class OverPictures {
  private readonly scene: Scene;
  private readonly quad: ReturnType<typeof borrow>['quad'];
  private rig: Rig | null = null;
  constructor(readonly renderer: WebGLRenderer, render: WebGLRenderer['render'], from: Scene, target: WebGLRenderTarget | null) {
    const { quad, SceneC } = borrow(renderer, render, from, target);
    this.scene = new SceneC();
    this.quad = quad;
  }
  readonly make = (canvas: HTMLCanvasElement): CardPicture => {
    const [mesh, texture] = this.quad(canvas, 5, [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]]), over = this;
    mesh.matrixAutoUpdate = mesh.visible = false;
    this.scene.add(mesh);
    return {
      canvas,
      get visible() { return mesh.visible; },
      set visible(v) { mesh.visible = v; },
      changed: () => { texture.needsUpdate = true; },
      put: (m) => { mesh.matrix.fromArray(m); mesh.matrix.premultiply(over.rig!.world); mesh.matrixWorldNeedsUpdate = true; },
    };
  };
  /** Before anything is put anywhere. */
  begin(rig: Rig): void { this.rig = rig; }
  draw(render: WebGLRenderer['render']): void { drawOver(this.renderer, render, this.scene, this.rig!); }
}

export class VrScreen extends FlatScreen<MeshTile> {
  private readonly scene: Scene;
  private readonly group: Object3D;
  private readonly plane: Object3D;
  private readonly cursor: Mesh;
  private readonly ray: Mesh;
  private readonly dot: Mesh;
  private readonly head: { pos: Vector3; quat: Quaternion; scl: Vector3 };
  protected readonly pos: Vector3;
  private readonly local: Matrix4;
  private readonly sprites: Sprite[] = [];
  private readonly aimed: Mesh;
  /** … where a click does something, and the ray that goes there from the hand */
  private readonly takes: Mesh;
  private readonly beam: Mesh;
  private readonly sprite: (n: number) => Sprite;
  /** Made when a page needs it: as large as its window. */
  private glass: FarGlass | null = null;
  private readonly newGlass: () => Pane;

  /** Throws if the page has nothing to take the classes from yet. */
  constructor(private readonly win: Window & typeof globalThis, private readonly renderer: WebGLRenderer, render: WebGLRenderer['render'], pageScene: Scene, target: WebGLRenderTarget | null) {
    super();
    const doc = win.document;
    const { quad, SceneC, GroupC } = borrow(renderer, render, pageScene, target);
    const canvas = () => doc.createElement('canvas');
    const unit = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]];
    this.plane = new GroupC();
    for (let i = 0; i < TILES * TILES; i++) {
      const ctx = tileCanvas(doc);
      const [mesh, texture] = quad(ctx.canvas, 1, unit);
      mesh.position.set(((i % TILES) + 0.5) / TILES - 0.5, 0.5 - (Math.floor(i / TILES) + 0.5) / TILES, 0);
      mesh.scale.set(1 / TILES, 1 / TILES, 1);
      mesh.visible = false;
      this.plane.add(mesh);
      this.tiles.push({ ctx, mesh, texture, part: { x: 0, y: 0, w: 1, h: 1 }, key: null, waiting: false });
    }
    [this.cursor] = quad(drawArrow(canvas()), 2, [[0, 0], [1, 0], [0, -1], [1, -1]]);
    [this.ray] = quad(drawRay(canvas()), 3, unit);
    this.ray.matrixAutoUpdate = false;
    [this.dot] = quad(drawDot(canvas()), 4, unit);
    this.scene = new SceneC();
    this.group = new GroupC();
    this.group.matrixAutoUpdate = false;
    this.group.add(this.plane, this.cursor, this.ray, this.dot);
    this.scene.add(this.group);
    // From (0, 0) to (1, 1), down: `placeFar` says where that is.
    const square = [[0, 0], [1, 0], [0, 1], [1, 1]];
    const inWorld = (mesh: Mesh) => { mesh.matrixAutoUpdate = false; this.scene.add(mesh); return mesh; };
    this.sprite = (n) => {
      const image = canvas(), [mesh, texture] = quad(image, ORDER + n, square);
      return { mesh: inWorld(mesh), texture, ctx: onCpu(image), key: '' };
    };
    this.newGlass = () => { const image = canvas(), [mesh, texture] = quad(image, ORDER - 1, square); return { mesh: inWorld(mesh), texture, ctx: image.getContext('2d')! }; };
    [this.aimed] = quad(drawDot(canvas()), 0, square);
    [this.takes] = quad(drawDot(canvas(), true), 0, square);
    [this.beam] = quad(drawRay(canvas(), true), -1, unit);
    for (const mesh of [this.aimed, this.takes, this.beam]) inWorld(mesh);

    const { position: p, quaternion: q, matrix: m } = this.group;
    this.head = { pos: p.clone(), quat: q.clone(), scl: p.clone() };
    this.pos = p.clone();
    this.local = m.clone();
  }

  protected resized(w: number, h: number): void {
    this.tiles.forEach((t, i) => {
      // At the edges of the whole picture the empty pixel around it is shown as well.
      const col = i % TILES, row = Math.floor(i / TILES), left = col ? 0 : 1, right = col < TILES - 1 ? 0 : 1, top = row ? 0 : 1, bottom = row < TILES - 1 ? 0 : 1;
      const uv = t.mesh.geometry.attributes['uv'] as BufferAttribute, at = t.mesh.geometry.attributes['position'] as BufferAttribute;
      [[-left, -top], [w + right, -top], [-left, h + bottom], [w + right, h + bottom]].forEach(([x, y], n) => {
        uv.setXY(n, (x! + 1) / (w + 2), 1 - (y! + 1) / (h + 2));
        at.setXY(n, x! / w - 0.5, 0.5 - y! / h);
      });
      uv.needsUpdate = at.needsUpdate = true;
      t.texture.dispose(); // GPU textures can't change their size
      t.mesh.visible = false;
    });
  }

  protected clear(t: MeshTile): void { t.mesh.visible = false; }

  /** `cursor`: mouse position as fractions of the page, or null. Call after the main scene has been drawn. */
  draw(render: WebGLRenderer['render'], rig: Rig, cursor: { x: number; y: number } | null, laser: Laser | null, world: World | null = null, shown = true): void {
    const { distance } = this.shape;
    for (const t of this.next()) t.texture.needsUpdate = t.mesh.visible = true;
    if (!this.placed) this.place(rig);
    this.placed = false;
    this.cursor.visible = !!cursor;
    this.cursor.scale.setScalar(CURSOR * distance);
    if (cursor) this.cursor.position.set(...this.point(cursor.x, cursor.y));
    this.aim(laser);
    this.drawWorld(world, rig);
    this.plane.visible = shown;
    this.plane.position.set(0, -DOWN * distance, -distance);
    this.plane.scale.set(this.shape.width, this.shape.height, 1);
    drawOver(this.renderer, render, this.scene, rig);
  }

  /**
   * Draws everything as large as nothing, in the first frame in VR: the graphics card makes the shader of these pictures now, while
   * nothing moves yet, and not in the middle of the game when a menu first opens. All of ours have the same one, the cards as well.
   */
  prepare(render: WebGLRenderer['render'], rig: Rig): void {
    const { cursor, ray, dot, group } = this;
    this.aimed.visible = this.takes.visible = this.beam.visible = this.plane.visible = false;
    cursor.visible = ray.visible = dot.visible = true;
    group.matrix.makeScale(0, 0, 0);
    group.matrixWorldNeedsUpdate = true;
    drawOver(this.renderer, render, this.scene, rig);
  }

  private drawWorld(world: World | null, rig: Rig): void {
    const { eye, meter } = rig, inside = (d: number) => Math.min(Math.max(d, eye.near * 1.2), eye.far * 0.9), distance = inside(FAR * meter), { win } = this;
    const size = { w: win.innerWidth, h: win.innerHeight }, marks = world?.marks ?? [];
    if (world?.glass) this.glass ??= new FarGlass(this.newGlass);
    this.glass?.draw(world?.glass ?? null, inside(OUT * meter), (mesh, to) => this.put(mesh, to));
    let spent = 0;
    marks.forEach((mark, i) => {
      // One that comes or goes before it is no reason to paint it again.
      const { sprites } = this, had = sprites[i]?.of === mark.el ? i : sprites.findIndex((s, j) => j > i && s.of === mark.el);
      if (had > i) {
        [sprites[i], sprites[had]] = [sprites[had]!, sprites[i]!];
        for (const j of [i, had]) sprites[j]!.mesh.renderOrder = ORDER + j;
      }
      const s = (sprites[i] ??= this.sprite(i)), at = world!.places[i]!, { box, mid: [mx, my] = [0, 0] } = mark;
      const { style } = mark.el;
      s.mesh.visible = mark.el.isConnected && style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0' && at.every(Number.isFinite) && Math.abs(at[4]) < size.w * 4 && Math.abs(at[5]) < size.h * 4; // -9999px: it is behind the player
      if (!s.mesh.visible) return;
      const part = { ...box, x: box.x - mx, y: box.y - my }, far = inside(world!.far[i] || distance), up = rig.world.elements;
      this.put(s.mesh, mark.fit || 'getScreenCTM' in mark.el ? placeFar(at, part, size, world!.sight, far, !!mark.fit) : placeName(at, part, size, world!.sight, far, [up[4]!, up[5]!, up[6]!]));
      if (s.key === mark.key || (mark.fit && s.of === mark.el && spent > PAINTING)) return; // the next frame paints it
      const began = win.performance.now();
      s.key = mark.key;
      s.of = mark.el;
      const { own, lens } = world!.sight, wide = mark.fit ? Math.max(1, own[5]! / lens[5]!) : 1; // a px of the eye's lens is more than one of the page's
      const scale = Math.min(SHARP * wide * Math.max(0.2, Math.hypot(at[0], at[1])), LARGEST / box.w, LARGEST / box.h), { canvas } = s.ctx;
      const [w, h] = [Math.max(1, Math.ceil(box.w * scale)), Math.max(1, Math.ceil(box.h * scale))];
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; s.texture.dispose(); } else s.ctx.clearRect(0, 0, w, h);
      paintMark(s.ctx, mark, scale, mark.fit ? letters(world!.sight.lens, size) : 1);
      s.texture.needsUpdate = true;
      spent += win.performance.now() - began;
    });
    this.sprites.forEach((s, i) => { if (i >= marks.length) s.mesh.visible = false; });
    const point = world?.point;
    this.aimed.visible = !!point && !point.takes;
    this.takes.visible = !!point?.takes;
    this.beam.visible = !!point?.hand;
    if (!point) return;
    const r = (POINT * world.page.lens[5]! * size.h * (point.takes ? 1.35 : 1) * (point.pressed ? 0.65 : 1)) / 4; // half of it, px
    const at = placeFar([1, 0, 0, 1, point.x, point.y], { x: -r, y: -r, w: 2 * r, h: 2 * r }, size, world.page, point.far ? inside(point.far) : distance);
    this.put(point.takes ? this.takes : this.aimed, at);
    if (point.hand) this.put(this.beam, beamTo(point.hand, [0, 1, 2].map((i) => at[12 + i]! + (at[i]! + at[4 + i]!) / 2) as Vec, world.page.world, meter, eye.near));
  }

  private put(mesh: Mesh, to: number[]): void {
    mesh.matrix.fromArray(to);
    mesh.matrixWorldNeedsUpdate = true;
  }

  private aim(laser: Laser | null): void {
    this.ray.visible = !!laser;
    this.dot.visible = !!laser?.hit.inside;
    if (!laser) return;
    this.dot.position.set(...laser.hit.to);
    this.dot.scale.setScalar(DOT * this.shape.distance * (laser.pressed ? 0.65 : 1));
    this.ray.matrix.fromArray(rayStrip(laser.hit));
    this.ray.matrixWorldNeedsUpdate = true;
  }

  private placed = false;

  /** Where a picture hangs that lies under everything on this screen, `width` x `height` meters at `distance`. Call before `draw`. */
  under(rig: Rig, width: number, height: number, distance: number): Matrix4 {
    this.place(rig);
    this.placed = true;
    const { pos, quat, scl } = this.head;
    return this.local.compose(pos.set(0, -DOWN * distance, -distance), quat.set(0, 0, 0, 1), scl.set(width, height, 1)).premultiply(this.group.matrix);
  }

  /** Where all of the page's window hangs in this frame, whatever part of it is shown now. Call before `draw`. */
  hung(rig: Rig): Hung {
    this.place(rig);
    this.placed = true;
    const { width, height, distance, view } = this.shape;
    // All of the page, and our row of buttons above it; not one of our own windows.
    if (!this.whole || (view.w > 0.999 && view.h > 0.999)) this.whole = { width: width / view.w, height: height / view.h, distance, down: DOWN * distance - (0.5 - (0.5 - view.y) / view.h) * height };
    return { ...this.whole, frame: this.group.matrix.clone() };
  }
  private whole?: Omit<Hung, 'frame'>;

  private place(rig: Rig): void {
    const { distance } = this.shape;
    const { pos, quat, scl } = this.head;
    rig.eye.matrix.decompose(pos, quat, scl);
    pos.divideScalar(rig.meter);
    const heading = Math.atan2(2 * (quat.w * quat.y + quat.x * quat.z), 1 - 2 * (quat.x * quat.x + quat.y * quat.y));
    if (this.snap) { this.follower.snap(heading); this.pos.copy(pos); this.snap = false; }
    this.pos.lerp(pos, 0.2);
    const yaw = this.follow(heading);
    quat.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
    // A scene with a distant near plane would cut the screen off: move it away, keeping its apparent size.
    this.k = Math.max(1, (rig.eye.near * 1.2) / (distance * rig.meter));
    // Everything here is in real meters; only the matrix is in scene units.
    const k = this.k * rig.meter;
    this.local.compose(pos.copy(this.pos).multiplyScalar(rig.meter), quat, scl.set(k, k, k));
    this.group.matrix.multiplyMatrices(rig.world, this.local);
    this.group.matrixWorldNeedsUpdate = true;
  }
}

/** Colours must come out as on the page, whatever output colour space it uses. */
function matchOutput(renderer: WebGLRenderer, t: Texture): void {
  const r = renderer as unknown as { outputColorSpace?: string; outputEncoding?: number };
  if (asGpu(renderer)) (t as { colorSpace: string }).colorSpace = ''; // drawn with plain output
  else if ('colorSpace' in t) t.colorSpace = r.outputColorSpace === 'srgb-linear' ? 'srgb-linear' : 'srgb';
  else (t as { encoding: number }).encoding = r.outputEncoding ?? SRGB_ENCODING; // before r152
}
