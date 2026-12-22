// A flat screen in front of the player, drawn over the finished VR picture. Built from the page's own three.js classes.
import type { BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Texture, Vector3 } from 'three';
import type { Laser } from './laser';
import type { Rect } from './page-ui';
import type { Rig } from './rig';
import { baseCtor, type Object3D, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';
import { asGpu, withPlainOutput } from './webgpu';

const SHARPNESS = 1365; // canvas pixels per meter of the screen at a distance of 1 m
const MAX_PIXELS = 2048;
const TILES = 4; // in a row, and as many rows
const UPLOADS = 3; // tiles a frame: handing a whole screen to the graphics card at once costs a third of a frame
const MAX_ASPECT = 0.75; // a taller screen gets narrower instead
const DOWN = 0.075, CURSOR = 0.025, DOT = 0.015; // meters at a distance of 1 m
const RAY_WIDTH = 0.004, RAY_LENGTH = 1.2; // meters
const LINEAR_FILTER = 1006, SRGB_ENCODING = 3001, DOUBLE_SIDE = 2;

type Vec = [number, number, number];
/** A part of the screen's picture, pixels. */
export interface Part { x: number; y: number; w: number; h: number }
interface Tile { ctx: CanvasRenderingContext2D; mesh: Mesh; texture: Texture; part: Part; key: string | null; /** drawn, but not handed over yet: its place in the queue, or 0 */ waiting: number }
/** In the headset's reference space, real meters. */
export interface Ray { origin: Vec; dir: Vec }
/** x, y: fractions of the page; from, to: the visible part of the ray, relative to the screen's group. */
export interface ScreenHit { x: number; y: number; inside: boolean; from: Vec; to: Vec }
/** Size and distance of the screen, meters; view: the part of the page on it, fractions of the page. */
export interface Shape { width: number; height: number; distance: number; view: Rect }
/** Where the screen's group stands: at the head (real meters), turned by yaw, scaled by k. */
export interface Placement { pos: { x: number; y: number; z: number }; yaw: number; k: number; shape: Shape }

/** `view`: px of the page. */
export function shapeOf(size: { width: number; distance: number }, page: { width: number; height: number }, view: Rect): Shape {
  const aspect = view.h / view.w;
  const width = size.width * Math.min(1, MAX_ASPECT / aspect);
  return {
    width, height: width * aspect, distance: size.distance,
    view: { x: view.x / page.width, y: view.y / page.height, w: view.w / page.width, h: view.h / page.height },
  };
}

/** Null when the ray looks away from the screen's plane. */
export function hitScreen({ origin: o, dir }: Ray, { pos, yaw, k, shape: { width, height, distance, view } }: Placement): ScreenHit | null {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const turn = (x: number, y: number, z: number): Vec => [c * x - s * z, y, s * x + c * z];
  const from = turn((o[0] - pos.x) / k, (o[1] - pos.y) / k, (o[2] - pos.z) / k);
  const d = turn(...dir);
  const t = (-distance - from[2]) / d[2];
  if (!(d[2] < 0 && t > 0)) return null;
  const along = (n: number): Vec => [from[0] + d[0] * n, from[1] + d[1] * n, from[2] + d[2] * n];
  const p = along(t);
  const x = p[0] / width + 0.5, y = 0.5 - (p[1] + DOWN * distance) / height;
  const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
  return { x: view.x + x * view.w, y: view.y + y * view.h, inside, from, to: inside ? p : along(Math.min(t, RAY_LENGTH / k)) };
}

/** Turns after the head only when it looks well away, like the menus of the headset itself. */
export class YawFollower {
  yaw = 0;
  private following = false;
  snap(yaw: number): void { this.yaw = yaw; this.following = false; }
  /** `edge`: how far the head may turn before the screen follows. */
  step(head: number, edge = 0.6): number {
    const d = Math.atan2(Math.sin(head - this.yaw), Math.cos(head - this.yaw));
    if (Math.abs(d) > edge) this.following = true;
    if (this.following) this.yaw += d * 0.1;
    if (Math.abs(d) < 0.05) this.following = false;
    return this.yaw;
  }
}

export class VrScreen {
  /** Size of the whole picture, pixels. */
  readonly pixels = { width: 0, height: 0 };
  /** Put the screen where the head looks now, without easing. */
  snap = true;
  private readonly scene: Scene;
  private readonly group: Object3D;
  private readonly plane: Object3D;
  /** The picture in parts: what changes during play is a number here and there, and only its part is drawn and handed over again. */
  private readonly tiles: Tile[] = [];
  private queued = 0;
  private readonly cursor: Mesh;
  private readonly ray: Mesh;
  private readonly dot: Mesh;
  private k = 1;
  private readonly follower = new YawFollower();
  private readonly head: { pos: Vector3; quat: Quaternion; scl: Vector3 };
  /** Real meters: the menu stays where it is when the scale of the world changes. */
  private readonly pos: Vector3;
  private readonly local: Matrix4;
  private shape: Shape = { width: 1, height: 1, distance: 1, view: { x: 0, y: 0, w: 1, h: 1 } };

  /** Throws if the page has nothing to take the classes from yet. */
  constructor(doc: Document, private readonly renderer: WebGLRenderer, pageScene: Scene, target: WebGLRenderTarget | null) {
    const meshes: Mesh[] = [];
    pageScene.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
    const sample = meshes[0];
    const map = target?.texture ?? meshes.map((m) => (m.material as Partial<MeshBasicMaterial>).map).find((t) => t?.isTexture);
    // Mesh → Object3D → EventDispatcher; Texture → EventDispatcher
    const MeshC = sample && (baseCtor(sample, 3) as (new () => Mesh) | null);
    const TextureC = map && (baseCtor(map, 2) as (new (image: HTMLCanvasElement) => Texture) | null);
    const SceneC = baseCtor(pageScene, 3) as (new () => Scene) | null;
    const GroupC = baseCtor(pageScene, 2) as (new () => Object3D) | null;
    if (!MeshC || !TextureC || !SceneC || !GroupC) throw new Error('no mesh or texture on the page to copy the classes from');

    const canvas = () => doc.createElement('canvas');
    const quad = (image: HTMLCanvasElement, order: number, corners: number[][]): [Mesh, Texture] => {
      const mesh = new MeshC(); // comes with an empty geometry and a MeshBasicMaterial
      const g = mesh.geometry;
      g.setFromPoints(corners.map(([x, y]) => ({ x, y, z: 0 })) as Vector3[]);
      const Float32Attribute = g.attributes['position']!.constructor as new (a: number[], n: number) => BufferAttribute;
      g.setAttribute('uv', new Float32Attribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
      g.setIndex([0, 2, 1, 2, 3, 1]);
      const texture = new TextureC(image);
      this.matchOutput(texture);
      texture.generateMipmaps = false;
      texture.minFilter = LINEAR_FILTER;
      texture.needsUpdate = true;
      Object.assign(mesh.material, { map: texture, transparent: true, depthTest: false, depthWrite: false, side: DOUBLE_SIDE, forceSinglePass: true, toneMapped: false, fog: false });
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      return [mesh, texture];
    };

    const unit = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]];
    this.plane = new GroupC();
    for (let i = 0; i < TILES * TILES; i++) {
      const image = canvas();
      // A CPU canvas: uploading it doesn't make WebGL wait for another GPU context.
      const ctx = image.getContext('2d', { willReadFrequently: true })!;
      image.width = image.height = 1;
      const [mesh, texture] = quad(image, 1, unit);
      mesh.position.set(((i % TILES) + 0.5) / TILES - 0.5, 0.5 - (Math.floor(i / TILES) + 0.5) / TILES, 0);
      mesh.scale.set(1 / TILES, 1 / TILES, 1);
      mesh.visible = false;
      this.plane.add(mesh);
      this.tiles.push({ ctx, mesh, texture, part: { x: 0, y: 0, w: 1, h: 1 }, key: null, waiting: 0 });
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

    const { position: p, quaternion: q, matrix: m } = this.group;
    this.head = { pos: p.clone(), quat: q.clone(), scl: p.clone() };
    this.pos = p.clone();
    this.local = m.clone();
  }

  /** The bigger the screen looks, the more pixels it gets, up to a limit. */
  fit(shape: Shape, maxPixels = MAX_PIXELS): void {
    this.shape = shape;
    this.plane.scale.set(shape.width, shape.height, 1);
    const { pixels } = this;
    const w = Math.max(1, Math.round(Math.min(maxPixels, (shape.width / shape.distance) * SHARPNESS) / TILES));
    const h = Math.max(1, Math.round((w * shape.height) / shape.width));
    if (pixels.width === w * TILES && pixels.height === h * TILES) return;
    pixels.width = w * TILES;
    pixels.height = h * TILES;
    this.tiles.forEach((t, i) => {
      // One pixel more on each side, or the neighbours would not blend into each other.
      t.part = { x: (i % TILES) * w - 1, y: Math.floor(i / TILES) * h - 1, w: w + 2, h: h + 2 };
      const { canvas } = t.ctx;
      canvas.width = t.part.w;
      canvas.height = t.part.h;
      const uv = t.mesh.geometry.attributes['uv'] as BufferAttribute;
      const [l, r, b, a] = [1 / (w + 2), (w + 1) / (w + 2), 1 / (h + 2), (h + 1) / (h + 2)];
      [[l, a], [r, a], [l, b], [r, b]].forEach(([x, y], n) => uv.setXY(n, x!, y!));
      uv.needsUpdate = true;
      t.texture.dispose(); // GPU textures can't change their size
      t.key = null;
      t.mesh.visible = false;
      t.waiting = 0;
    });
  }

  /** `key`: what is on this part; '' for nothing, null if that can't be told. `paint`: draws it. */
  show(key: (part: Part) => string | null, paint: (ctx: CanvasRenderingContext2D, part: Part) => void): void {
    for (const t of this.tiles) {
      const k = key(t.part);
      if (k !== null && k === t.key) continue;
      t.key = k;
      if (k === '') { t.mesh.visible = false; t.waiting = 0; continue; }
      paint(t.ctx, t.part);
      t.waiting ||= ++this.queued; // drawn again while it waits, it keeps its place: or on a slow PC the last parts would never have their turn
    }
  }

  /** Where a controller's ray meets the screen, as it stood in the last frame. */
  hit(ray: Ray): ScreenHit | null { return hitScreen(ray, { pos: this.pos, yaw: this.follower.yaw, k: this.k, shape: this.shape }); }

  /** A point of the page → its place on the screen. */
  point(x: number, y: number): Vec {
    const { width, height, distance, view } = this.shape;
    return [((x - view.x) / view.w - 0.5) * width, (0.5 - (y - view.y) / view.h) * height - DOWN * distance, -distance];
  }

  /** `cursor`: mouse position as fractions of the page, or null. Call after the main scene has been drawn. */
  draw(render: WebGLRenderer['render'], rig: Rig, cursor: { x: number; y: number } | null, laser: Laser | null): void {
    const { distance } = this.shape;
    for (const t of this.tiles.filter((x) => x.waiting).sort((a, b) => a.waiting - b.waiting).slice(0, UPLOADS)) {
      t.waiting = 0;
      t.texture.needsUpdate = t.mesh.visible = true;
    }
    this.place(rig);
    this.cursor.visible = !!cursor;
    this.cursor.scale.setScalar(CURSOR * distance);
    if (cursor) this.cursor.position.set(...this.point(cursor.x, cursor.y));
    this.aim(laser);
    this.plane.position.set(0, -DOWN * distance, -distance);
    const r = this.renderer;
    const { autoClear, clippingPlanes } = r;
    r.autoClear = false;
    r.clippingPlanes = [];
    const gpu = asGpu(r);
    const { layers } = rig.eye, { mask } = layers;
    layers.enable(0); // the page's camera may look only at layers of its own
    const draw = () => { render.call(r, this.scene, rig.eye); };
    try { if (gpu) withPlainOutput(gpu, draw); else draw(); } finally {
      layers.mask = mask;
      r.autoClear = autoClear;
      r.clippingPlanes = clippingPlanes;
    }
  }

  private aim(laser: Laser | null): void {
    this.ray.visible = !!laser;
    this.dot.visible = !!laser?.hit.inside;
    if (!laser) return;
    const { from: a, to: b } = laser.hit;
    this.dot.position.set(...b);
    this.dot.scale.setScalar(DOT * this.shape.distance * (laser.pressed ? 0.65 : 1));
    // A flat strip along the ray, turned to face the eyes (which are at the group's origin).
    const mid: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const d: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    let w = cross(d, mid);
    if (Math.hypot(...w) < 1e-6) w = cross(d, [1, 0, 0]);
    const n = RAY_WIDTH / (Math.hypot(...w) || 1);
    this.ray.matrix.set(d[0], w[0] * n, 0, mid[0], d[1], w[1] * n, 0, mid[1], d[2], w[2] * n, 1, mid[2], 0, 0, 0, 1);
    this.ray.matrixWorldNeedsUpdate = true;
  }

  private place(rig: Rig): void {
    const { width, distance } = this.shape;
    const { pos, quat, scl } = this.head;
    rig.eye.matrix.decompose(pos, quat, scl);
    pos.divideScalar(rig.meter);
    const heading = Math.atan2(2 * (quat.w * quat.y + quat.x * quat.z), 1 - 2 * (quat.x * quat.x + quat.y * quat.y));
    if (this.snap) { this.follower.snap(heading); this.pos.copy(pos); this.snap = false; }
    this.pos.lerp(pos, 0.2);
    const yaw = this.follower.step(heading, Math.max(0.6, Math.atan(width / 2 / distance))); // a wide screen can be looked over
    quat.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
    // A scene with a distant near plane would cut the screen off: move it away, keeping its apparent size.
    this.k = Math.max(1, (rig.eye.near * 1.2) / (distance * rig.meter));
    // Everything here is in real meters; only the matrix is in scene units.
    const k = this.k * rig.meter;
    this.local.compose(pos.copy(this.pos).multiplyScalar(rig.meter), quat, scl.set(k, k, k));
    this.group.matrix.multiplyMatrices(rig.world, this.local);
    this.group.matrixWorldNeedsUpdate = true;
  }

  /** Colours must come out as on the page, whatever output colour space it uses. */
  private matchOutput(t: Texture): void {
    const r = this.renderer as unknown as { outputColorSpace?: string; outputEncoding?: number };
    if (asGpu(this.renderer)) (t as { colorSpace: string }).colorSpace = ''; // drawn with plain output
    else if ('colorSpace' in t) t.colorSpace = r.outputColorSpace === 'srgb-linear' ? 'srgb-linear' : 'srgb';
    else (t as { encoding: number }).encoding = r.outputEncoding ?? SRGB_ENCODING; // before r152
  }
}

const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Fades out towards the hand. */
function drawRay(c: HTMLCanvasElement): HTMLCanvasElement {
  c.width = 64; c.height = 4;
  const g = c.getContext('2d')!;
  const fill = g.createLinearGradient(0, 0, 64, 0);
  fill.addColorStop(0, 'rgba(120,170,255,0.1)');
  fill.addColorStop(1, 'rgba(225,235,255,0.9)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 4);
  return c;
}

function drawDot(c: HTMLCanvasElement): HTMLCanvasElement {
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2);
  g.fillStyle = '#fff'; g.fill();
  g.lineWidth = 7; g.strokeStyle = '#2a6df4'; g.stroke();
  return c;
}

function drawArrow(c: HTMLCanvasElement): HTMLCanvasElement {
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.beginPath();
  for (const [x, y] of [[4, 4], [4, 54], [18, 41], [28, 62], [37, 58], [27, 37], [46, 37]] as const) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = '#fff'; g.fill();
  g.lineWidth = 4; g.strokeStyle = '#000'; g.stroke();
  return c;
}
