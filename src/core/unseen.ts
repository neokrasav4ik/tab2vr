// The ball that three.js keeps around a body is that of its first pose, so a body that walks out of it would vanish at the edge of the screen.
// Pages switch the check off instead (`frustumCulled = false`), and then everybody in the street is drawn, also those behind the player: for
// each eye, and into each picture of the shadows. Here the ball is made anew from the bones of this moment, so three.js can check again
// what is outside of the picture that it draws, be it an eye's or a light's. Who is behind the player still throws a shadow into view.
import type { Material, Mesh, Object3D, WebGLRenderer } from './three';
import type { BufferAttribute, Matrix4, SkinnedMesh } from 'three';

interface Ball { center: { x: number; y: number; z: number }; radius: number }
type Body = SkinnedMesh & { boundingSphere?: Ball | null; customDepthMaterial?: Material; customDistanceMaterial?: Material; onBeforeShadow?: unknown };
interface Checked { body: Body; ball: Ball; own: Ball }
/** The bones of one person, which the parts of his body share: skin, clothes and hair. What they move at each bone is one ball for all the parts,
 *  as the bone sees it: middle and size, four numbers a bone. `at`: the same in the world, made once a look, however many parts there are. */
interface Frame { bones: Object3D[]; numbers: Map<Object3D, number>; balls: number[]; at: number[]; look: number }
/** For each bone that moves something of a body: its number in the body's skeleton and in the frame. */
interface Reach { boxes: object; inverses: Matrix4[]; first: Matrix4 | undefined; last: Matrix4 | undefined; bind: number[]; frame: Frame; parts: number[]; left: number }

const SPARE = 1.02; // rounding
const LASTS = 240; // draws: the bones' first places may also be changed by hand
const WHOLE = 0.01; // the weights of a point make one, or it is moved further than its bones are

/** Boxes around the points that each bone moves, six numbers a bone. Null: not to be told. */
export function boxesOf(geometry: Mesh['geometry']): Map<number, number[]> | null {
  const { position, skinIndex, skinWeight } = geometry.attributes as Record<string, BufferAttribute | undefined>;
  if (!position || !skinIndex || !skinWeight || skinIndex.itemSize !== 4 || skinWeight.itemSize !== 4) return null;
  if (geometry.morphAttributes?.position?.length) return null;
  const boxes = new Map<number, number[]>();
  for (let i = 0; i < position.count; i++) {
    const p = [position.getX(i), position.getY(i), position.getZ(i)];
    const bones = [skinIndex.getX(i), skinIndex.getY(i), skinIndex.getZ(i), skinIndex.getW(i)];
    const weights = [skinWeight.getX(i), skinWeight.getY(i), skinWeight.getZ(i), skinWeight.getW(i)];
    if (weights.some((w) => !(w >= 0)) || Math.abs(weights[0]! + weights[1]! + weights[2]! + weights[3]! - 1) > WHOLE) return null;
    for (let k = 0; k < 4; k++) {
      if (!weights[k]) continue;
      let b = boxes.get(bones[k]!);
      if (!b) boxes.set(bones[k]!, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
      for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a]!, p[a]!); b[a + 3] = Math.max(b[a + 3]!, p[a]!); }
    }
  }
  return boxes;
}

/** No direction grows by more than this. */
function growth(e: ArrayLike<number>): number {
  const x = e[0]! ** 2 + e[1]! ** 2 + e[2]! ** 2, y = e[4]! ** 2 + e[5]! ** 2 + e[6]! ** 2, z = e[8]! ** 2 + e[9]! ** 2 + e[10]! ** 2;
  const most = Math.max(x, y, z), skew = Math.max(
    Math.abs(e[0]! * e[4]! + e[1]! * e[5]! + e[2]! * e[6]!), Math.abs(e[0]! * e[8]! + e[1]! * e[9]! + e[2]! * e[10]!), Math.abs(e[4]! * e[8]! + e[5]! * e[9]! + e[6]! * e[10]!));
  return Math.sqrt(skew < most * 1e-3 ? most * 1.003 : x + y + z);
}

/** Makes the ball number `i` hold another one too. */
function widen(balls: number[], i: number, x: number, y: number, z: number, r: number): void {
  const own = balls[i + 3]!, dx = x - balls[i]!, dy = y - balls[i + 1]!, dz = z - balls[i + 2]!, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (d + r <= own) return;
  if (d + own <= r) { balls[i] = x; balls[i + 1] = y; balls[i + 2] = z; balls[i + 3] = r; return; }
  const size = (d + own + r) / 2, k = (size - own) / d;
  balls[i]! += dx * k; balls[i + 1]! += dy * k; balls[i + 2]! += dz * k; balls[i + 3] = size;
}

// What three.js itself does with a point of a body. Whatever else moves it may move it out of the ball.
const MOVES = /\b(transformed|skinVertex|skinned|mvPosition|gl_Position|boneMat[XYZW])\b([.\w[\]]*)\s*([-+*/]?=)(?!=)\s*([^;]*);/g;
const OWN = [
  /^transformed=vec3\(position\)$/, /^transformed=\(bindMatrixInverse\*skinned\)\.xyz$/, /^transformed[-+*]=.*morph/i, /^transformed\+=normalize\(objectNormal\)\*\(?texture2D\(displacementMap,/,
  /^skinVertex=bindMatrix\*vec4\(transformed,1\.0\)$/, /^skinned=vec4\(0\.0\)$/, /^skinned\+=boneMat[XYZW]\*skinVertex\*skinWeight\.[xyzw]$/, /^boneMat([XYZW])=getBoneMatrix\(skinIndex\.[xyzw]\)$/,
  /^mvPosition=vec4\(transformed,1\.0\)$/, /^mvPosition=(modelViewMatrix|instanceMatrix|batchingMatrix)\*mvPosition$/, /^mvPosition=modelViewMatrix\*vec4\(transformed,1\.0\)$/,
  /^gl_Position=projectionMatrix\*mvPosition$/, /^gl_Position\.z[-+*]?=/,
];
export function movesByBones(shader: string): boolean {
  const text = shader.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ');
  if (!/\bskinned\b/.test(text) || /#define\s+(position|transformed|skinIndex|skinWeight)\b/.test(text)) return false;
  // handed to a function that may write into it
  for (const [, name] of text.matchAll(/\b(\w+)\s*\(\s*(?:[^();]*,\s*)?(?:transformed|mvPosition|gl_Position)\s*[,)]/g)) if (!/^vec[34]$/.test(name!)) return false;
  let ends = false;
  for (const [, name, part, sign, value] of text.matchAll(MOVES)) {
    const line = `${name}${part}${sign}${value}`.replace(/\s+/g, '');
    if (!OWN.some((r) => r.test(line))) return false;
    if (name === 'gl_Position' && !part) ends = true;
  }
  return ends;
}

export class Unseen {
  private readonly boxes = new WeakMap<object, { boxes: Map<number, number[]> | null; position: unknown; skinIndex: unknown; skinWeight: unknown; versions: number }>();
  private readonly reaches = new WeakMap<object, Reach>();
  private readonly frames = new WeakMap<object, Frame>();
  private readonly programs = new WeakMap<object, boolean>();
  private looks = 0;

  constructor(private readonly renderer: WebGLRenderer) {}

  /** Those of the world that the page has taken out of the check, with the balls of this moment: all the matrices are up to date. */
  look(all: Object3D[]): Checked[] {
    const found: Checked[] = [];
    this.looks++;
    for (const o of all) {
      const body = o as Body;
      if (!body.isSkinnedMesh || body.frustumCulled || !body.boundingSphere || !this.isPlain(body)) continue;
      const radius = this.radius(body, body.boundingSphere);
      // three.js also sorts by the middle of the ball: it stays, or the order would change
      if (radius !== null) found.push({ body, ball: { center: body.boundingSphere.center, radius }, own: body.boundingSphere });
    }
    return found;
  }

  /** Until the returned function is called, three.js checks them. */
  check(found: Checked[]): () => void {
    for (const { body, ball } of found) { body.frustumCulled = true; body.boundingSphere = ball as never; }
    return () => { for (const { body, ball, own } of found) if ((body.boundingSphere as unknown) === ball) { body.frustumCulled = false; body.boundingSphere = own as never; } };
  }

  private isPlain(body: Body): boolean {
    const { material } = body, base = Object.getPrototypeOf(body) as Body;
    if (Array.isArray(material) || !material || (material as { displacementMap?: unknown }).displacementMap) return false;
    if (body.bindMode !== 'attached' || !body.skeleton || body.customDepthMaterial || body.customDistanceMaterial) return false;
    if (body.onBeforeRender !== base.onBeforeRender || body.onBeforeShadow !== base.onBeforeShadow) return false; // the page wants to know of the draw
    const { properties } = this.renderer as unknown as { properties?: { get(m: object): { currentProgram?: { vertexShader?: WebGLShader } } } };
    const program = properties?.get(material).currentProgram;
    if (!program?.vertexShader) return false; // not drawn yet
    let plain = this.programs.get(program);
    if (plain === undefined) this.programs.set(program, plain = movesByBones(this.renderer.getContext().getShaderSource(program.vertexShader) ?? ''));
    return plain;
  }

  private boxesFor(geometry: Mesh['geometry']): Map<number, number[]> | null {
    const { position, skinIndex, skinWeight } = geometry.attributes as Record<string, (BufferAttribute & { version?: number }) | undefined>, known = this.boxes.get(geometry);
    const versions = (position?.version ?? 0) + (skinIndex?.version ?? 0) + (skinWeight?.version ?? 0);
    if (known && known.versions === versions && known.position === position && known.skinIndex === skinIndex && known.skinWeight === skinWeight) return known.boxes;
    const boxes = boxesOf(geometry);
    this.boxes.set(geometry, { boxes, position, skinIndex, skinWeight, versions });
    return boxes;
  }

  private reach(body: Body): Reach | null {
    const { skeleton, geometry, bindMatrix } = body, inverses = skeleton.boneInverses, e = bindMatrix.elements;
    const boxes = this.boxesFor(geometry), known = this.reaches.get(body);
    if (!boxes) return null;
    if (known && known.left-- > 0 && known.boxes === boxes && known.inverses === inverses && known.first === inverses[0] && known.last === inverses[inverses.length - 1]) {
      let i = 0;
      while (i < 16 && known.bind[i] === e[i]) i++;
      if (i === 16) return known;
    }
    const root = skeleton.bones[0] as unknown as Object3D | undefined;
    if (!root) return null;
    let frame = this.frames.get(root);
    if (!frame) this.frames.set(root, frame = { bones: [], numbers: new Map(), balls: [], at: [], look: 0 });
    const parts: number[] = [], m = bindMatrix.clone();
    for (const [number, [x0, y0, z0, x1, y1, z1]] of boxes as Map<number, [number, number, number, number, number, number]>) {
      const bone = skeleton.bones[number] as unknown as Object3D | undefined;
      if (!bone || !inverses[number]) return null;
      const t = m.multiplyMatrices(inverses[number], bindMatrix).elements, x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2;
      const px = t[0]! * x + t[4]! * y + t[8]! * z + t[12]!, py = t[1]! * x + t[5]! * y + t[9]! * z + t[13]!, pz = t[2]! * x + t[6]! * y + t[10]! * z + t[14]!;
      const size = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 * growth(t);
      if (!Number.isFinite(px + py + pz + size)) return null;
      let i = frame.numbers.get(bone);
      if (i === undefined) { frame.numbers.set(bone, i = frame.bones.push(bone) - 1); frame.balls.push(px, py, pz, size); } else widen(frame.balls, i * 4, px, py, pz, size);
      parts.push(number, i);
    }
    frame.look = 0; // its balls may be larger now
    const made: Reach = { boxes, inverses, first: inverses[0], last: inverses[inverses.length - 1], bind: [...e], frame, parts, left: LASTS + Math.floor(Math.random() * LASTS) };
    this.reaches.set(body, made);
    return made;
  }

  /** The balls of a person's bones where they are in this look. */
  private place(frame: Frame): number[] {
    const { bones, balls, at } = frame;
    if (frame.look === this.looks) return at;
    frame.look = this.looks;
    for (let n = 0, i = 0; n < bones.length; n++, i += 4) {
      const e = bones[n]!.matrixWorld.elements, x = balls[i]!, y = balls[i + 1]!, z = balls[i + 2]!;
      at[i] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      at[i + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      at[i + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      at[i + 3] = balls[i + 3]! * growth(e);
    }
    return at;
  }

  /** How far from the middle of its own ball the body reaches now, in its own measure. */
  private radius(body: Body, { center }: Ball): number | null {
    const reach = this.reach(body);
    if (!reach?.parts.length) return null;
    const { parts, frame } = reach, { bones } = body.skeleton, w = body.matrixWorld.elements, b = body.bindMatrixInverse.elements;
    // its place and the way back from it cancel out, as they do in the shader
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) {
      const one = w[r]! * b[c * 4]! + w[r + 4]! * b[c * 4 + 1]! + w[r + 8]! * b[c * 4 + 2]!;
      if (!(Math.abs(one - (r === c ? 1 : 0)) < 1e-3)) return null;
    }
    const x = w[0]! * center.x + w[4]! * center.y + w[8]! * center.z + w[12]!, y = w[1]! * center.x + w[5]! * center.y + w[9]! * center.z + w[13]!, z = w[2]! * center.x + w[6]! * center.y + w[10]! * center.z + w[14]!;
    const at = this.place(frame);
    let far = 0;
    for (let i = 0; i < parts.length; i += 2) {
      const n = parts[i + 1]!, j = n * 4;
      if ((bones[parts[i]!] as unknown) !== frame.bones[n]) { this.reaches.delete(body); return null; } // another bone in its place: made anew at the next look
      const dx = at[j]! - x, dy = at[j + 1]! - y, dz = at[j + 2]! - z, r = at[j + 3]!, dd = dx * dx + dy * dy + dz * dz, room = far - r;
      if (room > 0 && dd <= room * room) continue;
      const d = Math.sqrt(dd) + r;
      if (!Number.isFinite(d)) return null;
      if (d > far) far = d;
    }
    // three.js makes the ball larger by the longest of these
    const scale = Math.sqrt(Math.max(w[0]! ** 2 + w[1]! ** 2 + w[2]! ** 2, w[4]! ** 2 + w[5]! ** 2 + w[6]! ** 2, w[8]! ** 2 + w[9]! ** 2 + w[10]! ** 2));
    const radius = far / scale * SPARE;
    return Number.isFinite(radius) ? radius : null;
  }
}
