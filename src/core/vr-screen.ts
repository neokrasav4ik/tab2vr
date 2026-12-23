// The screen with the page's menus on pages with three.js, drawn over the finished VR picture. Built from the page's own three.js classes.
import type { BufferAttribute, Matrix4, Mesh, MeshBasicMaterial, Quaternion, Texture, Vector3 } from 'three';
import { CURSOR, DOT, DOWN, drawArrow, drawDot, drawRay, FlatScreen, rayStrip, tileCanvas, TILES, type Tile } from './flat-screen';
import type { Laser } from './laser';
import type { Rig } from './rig';
import { baseCtor, type Object3D, type Scene, type WebGLRenderer, type WebGLRenderTarget } from './three';
import { asGpu, withPlainOutput } from './webgpu';

const LINEAR_FILTER = 1006, SRGB_ENCODING = 3001, DOUBLE_SIDE = 2;

interface MeshTile extends Tile { mesh: Mesh; texture: Texture }

/** The page's own classes of three.js, and flat pictures made with them. Throws if the page has nothing to take them from yet. */
export function borrow(renderer: WebGLRenderer, pageScene: Scene, target: WebGLRenderTarget | null) {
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

  const quad = (image: HTMLCanvasElement, order: number, corners: number[][]): [Mesh, Texture] => {
    const mesh = new MeshC(); // comes with an empty geometry and a MeshBasicMaterial
    const g = mesh.geometry;
    g.setFromPoints(corners.map(([x, y]) => ({ x, y, z: 0 })) as Vector3[]);
    const Float32Attribute = g.attributes['position']!.constructor as new (a: number[], n: number) => BufferAttribute;
    g.setAttribute('uv', new Float32Attribute([0, 1, 1, 1, 0, 0, 1, 0], 2));
    g.setIndex([0, 2, 1, 2, 3, 1]);
    const texture = new TextureC(image);
    matchOutput(renderer, texture);
    texture.generateMipmaps = false;
    texture.minFilter = LINEAR_FILTER;
    texture.needsUpdate = true;
    Object.assign(mesh.material, { map: texture, transparent: true, depthTest: false, depthWrite: false, side: DOUBLE_SIDE, forceSinglePass: true, toneMapped: false, fog: false });
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return [mesh, texture];
  };

  return { quad, SceneC, GroupC };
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

  /** Throws if the page has nothing to take the classes from yet. */
  constructor(doc: Document, private readonly renderer: WebGLRenderer, pageScene: Scene, target: WebGLRenderTarget | null) {
    super();
    const { quad, SceneC, GroupC } = borrow(renderer, pageScene, target);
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

    const { position: p, quaternion: q, matrix: m } = this.group;
    this.head = { pos: p.clone(), quat: q.clone(), scl: p.clone() };
    this.pos = p.clone();
    this.local = m.clone();
  }

  protected resized(w: number, h: number): void {
    const [l, r, b, a] = [1 / (w + 2), (w + 1) / (w + 2), 1 / (h + 2), (h + 1) / (h + 2)];
    for (const t of this.tiles) {
      const uv = t.mesh.geometry.attributes['uv'] as BufferAttribute;
      [[l, a], [r, a], [l, b], [r, b]].forEach(([x, y], n) => uv.setXY(n, x!, y!));
      uv.needsUpdate = true;
      t.texture.dispose(); // GPU textures can't change their size
      t.mesh.visible = false;
    }
  }

  protected clear(t: MeshTile): void { t.mesh.visible = false; }

  /** `cursor`: mouse position as fractions of the page, or null. Call after the main scene has been drawn. */
  draw(render: WebGLRenderer['render'], rig: Rig, cursor: { x: number; y: number } | null, laser: Laser | null): void {
    const { distance } = this.shape;
    for (const t of this.next()) t.texture.needsUpdate = t.mesh.visible = true;
    this.place(rig);
    this.cursor.visible = !!cursor;
    this.cursor.scale.setScalar(CURSOR * distance);
    if (cursor) this.cursor.position.set(...this.point(cursor.x, cursor.y));
    this.aim(laser);
    this.plane.position.set(0, -DOWN * distance, -distance);
    this.plane.scale.set(this.shape.width, this.shape.height, 1);
    drawOver(this.renderer, render, this.scene, rig);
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
