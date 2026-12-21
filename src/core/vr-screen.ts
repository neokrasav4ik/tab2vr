// A flat screen in front of the player, drawn over the finished VR picture. Built from the page's own three.js classes.
import type { BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Texture, Vector3 } from 'three';
import type { Laser } from './laser';
import type { Rig } from './rig';
import { baseCtor, type Object3D, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';

const CANVAS_WIDTH = 1280;
const WIDTH = 1.5, DISTANCE = 1.6, DOWN = 0.12, CURSOR = 0.04; // meters
const RAY_WIDTH = 0.004, RAY_LENGTH = 1.2, DOT = 0.024; // meters
const LINEAR_FILTER = 1006, SRGB_ENCODING = 3001, DOUBLE_SIDE = 2;

type Vec = [number, number, number];
/** In the headset's reference space. */
export interface Ray { origin: Vec; dir: Vec }
/** x, y: fractions of the page; from, to: the visible part of the ray, relative to the screen's group. */
export interface ScreenHit { x: number; y: number; inside: boolean; from: Vec; to: Vec }
/** Where the screen's group stands: at the head, turned by yaw, scaled by k. */
export interface Placement { pos: { x: number; y: number; z: number }; yaw: number; k: number; aspect: number }

/** Null when the ray looks away from the screen's plane. */
export function hitScreen({ origin: o, dir }: Ray, { pos, yaw, k, aspect }: Placement): ScreenHit | null {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const turn = (x: number, y: number, z: number): Vec => [c * x - s * z, y, s * x + c * z];
  const from = turn((o[0] - pos.x) / k, (o[1] - pos.y) / k, (o[2] - pos.z) / k);
  const d = turn(...dir);
  const t = (-DISTANCE - from[2]) / d[2];
  if (!(d[2] < 0 && t > 0)) return null;
  const along = (n: number): Vec => [from[0] + d[0] * n, from[1] + d[1] * n, from[2] + d[2] * n];
  const p = along(t);
  const x = p[0] / WIDTH + 0.5, y = 0.5 - (p[1] + DOWN) / (WIDTH * aspect);
  const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
  return { x, y, inside, from, to: inside ? p : along(Math.min(t, RAY_LENGTH / k)) };
}

/** Turns after the head only when it looks well away, like the menus of the headset itself. */
export class YawFollower {
  yaw = 0;
  private following = false;
  snap(yaw: number): void { this.yaw = yaw; this.following = false; }
  step(head: number): number {
    const d = Math.atan2(Math.sin(head - this.yaw), Math.cos(head - this.yaw));
    if (Math.abs(d) > 0.6) this.following = true;
    if (this.following) this.yaw += d * 0.1;
    if (Math.abs(d) < 0.05) this.following = false;
    return this.yaw;
  }
}

export class VrScreen {
  readonly ctx: CanvasRenderingContext2D;
  /** Put the screen where the head looks now, without easing. */
  snap = true;
  private readonly scene: Scene;
  private readonly group: Object3D;
  private readonly plane: Mesh;
  private readonly cursor: Mesh;
  private readonly texture: Texture;
  private readonly ray: Mesh;
  private readonly dot: Mesh;
  private k = 1;
  private readonly follower = new YawFollower();
  private readonly head: { pos: Vector3; quat: Quaternion; scl: Vector3 };
  private readonly pos: Vector3;
  private readonly local: Matrix4;
  private aspect = 0;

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
      Object.assign(mesh.material, { map: texture, transparent: true, depthTest: false, depthWrite: false, side: DOUBLE_SIDE, toneMapped: false, fog: false });
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      return [mesh, texture];
    };

    const main = canvas();
    // A CPU canvas: uploading it doesn't make WebGL wait for another GPU context.
    this.ctx = main.getContext('2d', { willReadFrequently: true })!;
    main.width = CANVAS_WIDTH;
    main.height = 1;
    const unit = [[-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]];
    [this.plane, this.texture] = quad(main, 1, unit);
    [this.cursor] = quad(drawArrow(canvas()), 2, [[0, 0], [CURSOR, 0], [0, -CURSOR], [CURSOR, -CURSOR]]);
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

  /** Match the canvas to the page's proportions. */
  fit(aspect: number): void {
    if (Math.abs(aspect - this.aspect) < 0.001) return;
    this.aspect = aspect;
    this.ctx.canvas.height = Math.round(CANVAS_WIDTH * aspect);
    this.plane.scale.set(WIDTH, WIDTH * aspect, 1);
    this.texture.dispose(); // GPU textures can't change their size
  }

  changed(): void { this.texture.needsUpdate = true; }

  /** Where a controller's ray meets the screen, as it stood in the last frame. */
  hit(ray: Ray): ScreenHit | null { return hitScreen(ray, { pos: this.pos, yaw: this.follower.yaw, k: this.k, aspect: this.aspect || 1 }); }

  /** A point of the page → its place on the screen. */
  point(x: number, y: number): Vec { return [(x - 0.5) * WIDTH, (0.5 - y) * WIDTH * this.aspect - DOWN, -DISTANCE]; }

  /** `cursor`: mouse position as fractions of the page, or null. Call after the main scene has been drawn. */
  draw(render: WebGLRenderer['render'], rig: Rig, cursor: { x: number; y: number } | null, laser: Laser | null): void {
    this.place(rig);
    this.cursor.visible = !!cursor;
    if (cursor) this.cursor.position.set(...this.point(cursor.x, cursor.y));
    this.aim(laser);
    this.plane.position.set(0, -DOWN, -DISTANCE);
    const r = this.renderer;
    const { autoClear, clippingPlanes } = r;
    r.autoClear = false;
    r.clippingPlanes = [];
    try { render.call(r, this.scene, rig.eye); } finally {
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
    this.dot.scale.setScalar(laser.pressed ? DOT * 0.65 : DOT);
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
    const { pos, quat, scl } = this.head;
    rig.eye.matrix.decompose(pos, quat, scl);
    const heading = Math.atan2(2 * (quat.w * quat.y + quat.x * quat.z), 1 - 2 * (quat.x * quat.x + quat.y * quat.y));
    if (this.snap) { this.follower.snap(heading); this.pos.copy(pos); this.snap = false; }
    this.pos.lerp(pos, 0.2);
    const yaw = this.follower.step(heading);
    quat.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
    // A scene with a distant near plane would cut the screen off: move it away, keeping its apparent size.
    const k = this.k = Math.max(1, (rig.eye.near * 1.2) / DISTANCE);
    this.local.compose(this.pos, quat, scl.set(k, k, k));
    this.group.matrix.multiplyMatrices(rig.world, this.local);
    this.group.matrixWorldNeedsUpdate = true;
  }

  /** Colours must come out as on the page, whatever output colour space it uses. */
  private matchOutput(t: Texture): void {
    const r = this.renderer as unknown as { outputColorSpace?: string; outputEncoding?: number };
    if ('colorSpace' in t) t.colorSpace = r.outputColorSpace === 'srgb-linear' ? 'srgb-linear' : 'srgb';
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
