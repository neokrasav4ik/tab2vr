// Is the depth right? A small bright dot is put into every world of the page, straight into its scene, at a known distance from the
// player's head. Then it is looked for in the finished picture of each eye, after all that the page has done to that picture, and
// compared with where a real thing in that place would be seen. "The eyes see different pictures" is not enough: they may differ wrongly.
import type { Matrix4 } from 'three';
import type { Mesh, Object3D, PerspectiveCamera, Scene, WebGLRenderer, WebGLRenderTarget } from '../../src/core/three';

interface Dot { distance: number; yaw: number; pitch: number; /** degrees: how much further apart (+: too close) the eyes see it than they should */ across: number; /** degrees: one eye sees it higher */ up: number; /** degrees: how far from its place both see it */ off: number; /** 1: as real, 0: flat; null: too far to tell */ depth: number | null }
export interface World { name: string; main: boolean; /** it is all around the player, like a cockpit */ around: boolean; dots: Dot[]; unseen: number; ok: boolean; why: string }
export interface Depth { ok: boolean; eyes: { apart: number; expected: number }; worlds: World[] }
interface Layer { scene: Scene; camera: PerspectiveCamera; main: boolean }
type Eye = { matrixWorld: Matrix4; projectionMatrix: Matrix4; viewport: { x: number; y: number; z: number; w: number } };

const DEG = 180 / Math.PI;
const SIZE = 0.6 / DEG; // half of the dot, as seen
export const LIMIT = { across: 0.2, up: 0.15, off: 1.5 }; // degrees

const baseOf = (o: object, depth: number): new () => never => {
  const chain: object[] = [];
  for (let p = Object.getPrototypeOf(o) as object | null; p && p !== Object.prototype; p = Object.getPrototypeOf(p) as object | null) chain.push(p);
  return chain[chain.length - depth]!.constructor as new () => never;
};

/** The class that all vertex data has in common: newer versions of three.js have another one under it. */
const attributeOf = (o: object): (new (a: Float32Array, n: number) => never) | null => {
  let found: object | null = null;
  for (let p = Object.getPrototypeOf(o) as object | null; p; p = Object.getPrototypeOf(p) as object | null) if (Object.hasOwn(p, 'setUsage')) found = p;
  return found && (found.constructor as new (a: Float32Array, n: number) => never);
};

function makeDot(scene: Scene): Mesh & { paint(green: boolean): void } {
  let like: Mesh | null = null;
  scene.traverse((o) => { const m = o as Mesh; if (!like && m.isMesh && m.geometry?.attributes['position'] && !Array.isArray(m.material)) like = m; });
  if (!like) throw new Error('no mesh to learn from');
  const { geometry: g, material: m } = like as Mesh;
  const geometry = new (baseOf(g, 2))() as Mesh['geometry'], material = new (baseOf(m as object, 2))() as Record<string, unknown>;
  const corners: number[] = [], n = 20, m2 = 10;
  const at = (i: number, j: number) => { const a = (i / n) * 2 * Math.PI, b = (j / m2) * Math.PI; corners.push(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); };
  for (let i = 0; i < n; i++) for (let j = 0; j < m2; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) at(i + a, j + b);
  const own = g.attributes['position'] as unknown as { isInterleavedBufferAttribute?: boolean };
  let Attribute = own.isInterleavedBufferAttribute ? null : attributeOf(own);
  if (!Attribute) scene.traverse((o) => { for (const x of Object.values((o as Mesh).geometry?.attributes ?? {})) if (!Attribute && !(x as typeof own).isInterleavedBufferAttribute) Attribute = attributeOf(x); });
  geometry.setAttribute('position', new Attribute!(new Float32Array(corners), 3));
  geometry.computeBoundingBox(); // a page may look through its scene for what is in the way, and take the box of everything for granted
  const color = { value: [0, 1, 0] };
  Object.assign(material, {
    isShaderMaterial: true, type: 'ShaderMaterial', defines: {}, uniforms: { dotColor: color }, uniformsGroups: [], extensions: { clipCullDistance: false, multiDraw: false },
    defaultAttributeValues: {}, glslVersion: null, uniformsNeedUpdate: false, lights: false, clipping: false, fog: false, side: 2, depthTest: false, depthWrite: false, transparent: true,
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 dotColor;void main(){gl_FragColor=vec4(dotColor,1.);}',
  });
  const dot = new (baseOf(like, (like as object as { isSkinnedMesh?: boolean }).isSkinnedMesh ? 3 : 3))() as Mesh;
  Object.assign(dot, { geometry, material, frustumCulled: false, renderOrder: 1e6, matrixAutoUpdate: false, name: 'depth probe' });
  dot.layers.mask = -1;
  dot.raycast = () => {};
  return Object.assign(dot, { paint: (green: boolean) => { color.value = green ? [0, 1, 0] : [1, 0, 1]; } });
}

/** Is something of this scene on both sides of the camera? */
function isAround(scene: Object3D, camera: PerspectiveCamera): boolean {
  const back = camera.matrixWorld.clone().invert();
  let left = false, right = false;
  scene.traverseVisible((o) => {
    const { geometry, isMesh } = o as Mesh;
    if (!isMesh || !geometry?.attributes['position'] || o.name === 'depth probe') return;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const box = geometry.boundingBox!.clone().applyMatrix4(o.matrixWorld).applyMatrix4(back);
    if (box.min.x < -0.4) left = true;
    if (box.max.x > 0.4) right = true;
  });
  return left && right;
}

export async function measure(options: { distances?: number[]; places?: Array<[number, number]> } = {}): Promise<Depth> {
  const t = (window as never as { __tab2vr: Record<string, never> }).__tab2vr as never as {
    active: { renderer: WebGLRenderer; camera: PerspectiveCamera; selector: { main: Scene } }; frameStats: object; eyeFrames?: { pageWorld: Matrix4 } | null; rig: { meter: number };
  };
  const device = (window as never as { __xrDevice: { ipd: number } }).__xrDevice;
  const { renderer } = t.active, gl = renderer.getContext() as WebGL2RenderingContext;
  const eyes = () => renderer.xr.getCamera().cameras as never as Eye[];
  /** Runs at the end of the next frame of the headset, while its picture is still there. */
  const atEnd = <T>(f: () => T): Promise<T> => new Promise((done, fail) => {
    const stats = Object.getPrototypeOf(t.frameStats) as { end(...a: unknown[]): unknown }, { end } = stats;
    const late = setTimeout(() => { stats.end = end; fail(new Error('no frames')); }, 20_000);
    stats.end = function (...a) { const r = end.apply(this, a); stats.end = end; clearTimeout(late); try { done(f()); } catch (e) { fail(e as Error); } return r; };
  });
  const shot = () => atEnd(() => {
    const layer = (renderer.xr as never as { getBaseLayer(): XRWebGLLayer }).getBaseLayer();
    const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, layer.framebuffer ?? null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const pictures = eyes().map(({ viewport: v }) => { const px = new Uint8Array(v.z * v.w * 4); gl.readPixels(v.x, v.y, v.z, v.w, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; });
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    return pictures;
  });
  const pageWorld = () => t.eyeFrames?.pageWorld ?? t.active.camera.matrixWorld;
  /** Where eye `i` stands in the scene of this layer: as it stands to the page's camera in the world. */
  const eyeIn = (l: Layer, i: number): Matrix4 => {
    const e = eyes()[i]!.matrixWorld.clone();
    return l.main ? e : e.premultiply(pageWorld().clone().invert()).premultiply(l.camera.matrixWorld);
  };

  // What does the page draw, and with which cameras?
  const layers: Layer[] = [{ scene: t.active.selector.main, camera: t.active.camera, main: true }];
  const had = Object.getOwnPropertyDescriptor(renderer, 'render'), { render } = renderer;
  const width = eyes()[0]!.viewport.z;
  let depth = 0;
  renderer.render = function (this: WebGLRenderer, scene: Object3D, camera: PerspectiveCamera) {
    const target = renderer.getRenderTarget() as WebGLRenderTarget | null, e = camera?.projectionMatrix?.elements;
    if (!depth && (scene as Scene)?.isScene && camera?.isPerspectiveCamera && !(scene as Scene).overrideMaterial && (!target || (target.width >= width * 0.3 && !(target as { isWebGLCubeRenderTarget?: boolean }).isWebGLCubeRenderTarget)) && Math.abs(e![2]!) < 1e-5 && Math.abs(e![6]!) < 1e-5 && !layers.some((l) => l.scene === scene)) layers.push({ scene: scene as Scene, camera, main: false });
    depth++;
    try { return render.apply(this, [scene, camera] as never); } finally { depth--; }
  } as WebGLRenderer['render'];
  for (let k = 0; k < 20; k++) await atEnd(() => 0);
  if (had) Object.defineProperty(renderer, 'render', had); else delete (renderer as Partial<WebGLRenderer>).render;

  const [a, b] = eyes().map((e) => e.matrixWorld.elements), apart = Math.hypot(a![12]! - b![12]!, a![13]! - b![13]!, a![14]! - b![14]!) / t.rig.meter;
  const worlds: World[] = [];
  let broken = '';
  const { render: draws } = renderer, hadOwn = Object.hasOwn(renderer, 'render');
  renderer.render = function (this: WebGLRenderer, ...a) { try { return draws.apply(this, a); } catch (e) { broken ||= String(e); throw e; } };
  for (const l of layers) {
    const dot = makeDot(l.scene), dots: Dot[] = [];
    let unseen = 0;
    l.scene.add(dot);
    try {
      for (const distance of options.distances ?? (l.main ? [1.5, 5, 50] : [0.7, 2, 8])) for (const [yaw, pitch] of options.places ?? [[0, 0], [-15, 4], [15, 4], [-28, -8], [28, -8]]) {
        let drawn: Matrix4 | null = null; // where it stood when the first eye saw it: what draws the page may have moved it on
        dot.onBeforeRender = () => { drawn ??= dot.matrixWorld.clone(); };
        const place = () => {
          drawn = null;
          const m = eyeIn(l, 0), o = eyeIn(l, 1), e = m.elements, d = distance * t.rig.meter, r = d * SIZE;
          const [x, y, z] = [Math.sin(yaw / DEG) * Math.cos(pitch / DEG), Math.sin(pitch / DEG), -Math.cos(yaw / DEG) * Math.cos(pitch / DEG)];
          const middle = [12, 13, 14].map((i, k) => (e[i]! + o.elements[i]!) / 2 + (e[k]! * x + e[4 + k]! * y + e[8 + k]! * z) * d) as [number, number, number];
          dot.matrix.makeScale(r, r, r).setPosition(...middle);
          dot.matrixWorld.copy(dot.matrix); // pages may update their scenes by hand
          dot.matrix.premultiply(l.scene.matrixWorld.clone().invert());
          dot.matrixWorldNeedsUpdate = true;
        };
        const look = async (): Promise<Dot | null> => {
          const looks: Array<{ pictures: Uint8Array[]; seen: Seen[] }> = [];
          for (const green of [true, false, true]) { // twice: what moves in the game is not the dot
            dot.paint(green);
            place();
            for (let k = 0; k < 2; k++) await atEnd(place); // pages that draw their last picture again
            looks.push({ pictures: await shot(), seen: [0, 1].map((i) => { const p = dot.position.clone().setFromMatrixPosition(drawn ?? dot.matrixWorld).applyMatrix4(eyeIn(l, i).invert()); return { x: p.x, y: p.y, z: p.z }; }) });
          }
          const found = [0, 1].map((i) => {
            const { viewport: v, projectionMatrix: { elements: p } } = eyes()[i]!;
            const [s, other, last] = looks.map((l) => l.seen[i]!) as [Seen, Seen, Seen];
            if (Math.max(s.z, other.z, last.z) > -0.3 * distance * t.rig.meter) return null; // the player has gone past it
            // Beyond the edge for this eye in one of them: something else would be taken for it.
            const beyond = (n: number, size: number, r: number) => Math.abs(n) > 1 - (2 * r) / size;
            if (looks.some(({ seen }) => { const q = seen[i]!, r = (SIZE * p[5]! * v.w) / 2; return beyond((p[0]! * q.x) / -q.z - p[8]!, v.z, r) || beyond((p[5]! * q.y) / -q.z - p[9]!, v.w, r); })) return null;
            // At speed no two frames go equally far: in the other pictures it stands a little beside where it stood in the first.
            const beside = (q: Seen) => [((q.x / -q.z - s.x / -s.z) * p[0]! * v.z) / 2, ((q.y / -q.z - s.y / -s.z) * p[5]! * v.w) / 2].map(Math.round) as [number, number];
            const c = find(looks[0]!.pictures[i]!, looks[1]!.pictures[i]!, looks[2]!.pictures[i]!, v.z, v.w, (SIZE * p[5]! * v.w) / 2, beside(other), beside(last));
            if (!c) return null;
            return { x: Math.atan((c.x * 2 - 1 + p[8]!) / p[0]!) * DEG, y: Math.atan((c.y * 2 - 1 + p[9]!) / p[5]!) * DEG, wx: Math.atan2(s.x, -s.z) * DEG, wy: Math.atan2(s.y, -s.z) * DEG };
          });
          const [L, R] = found;
          if (!L || !R) return null;
          const want = L.wx - R.wx, got = L.x - R.x;
          const r2 = (n: number) => Math.round(n * 100) / 100;
          return { distance, yaw, pitch, across: r2(got - want), up: r2(L.y - L.wy - (R.y - R.wy)), off: r2(Math.hypot(L.x + R.x - L.wx - R.wx, L.y + R.y - L.wy - R.wy) / 2), depth: want > 1 ? r2(got / want) : null };
        };
        // At speed the player goes past a near one, and something of the game may flash like it: what is wrong is wrong again.
        let seen = await look();
        for (let k = 0; k < 2 && (!seen || seen.off > 15); k++) seen = await look() ?? seen;
        if (seen) dots.push(seen); else unseen++;
      }
    } finally {
      l.scene.remove(dot);
      dot.geometry.dispose();
      (dot.material as { dispose(): void }).dispose();
    }
    const around = !l.main && isAround(l.scene, l.camera), most = (k: 'across' | 'up' | 'off') => dots.map((d) => Math.abs(d[k])).sort((a, b) => b - a)[Math.floor(dots.length / 4)] ?? 0; // drops on a window and a mirror of the dot in a wet floor may take some of them
    // What the player holds is shown less deep on purpose: it may be flatter than real, but never apart.
    const flatter = !l.main && !around && dots.every((d) => d.across < LIMIT.across && (d.depth === null || d.depth > -0.05));
    const why = !dots.length ? 'not seen' : most('up') > LIMIT.up ? 'one eye higher' : most('across') > LIMIT.across && !flatter ? 'seen double' : l.main || around ? (most('off') > LIMIT.off ? 'not in its place' : '') : '';
    worlds.push({ name: l.scene.name || (l.main ? 'world' : 'world ' + worlds.length), main: l.main, around, dots, unseen, ok: !why || (why === 'not seen' && !l.main), why });
  }
  if (hadOwn) renderer.render = draws; else delete (renderer as Partial<WebGLRenderer>).render;
  if (broken) throw new Error('the probe itself breaks this page: ' + broken);
  const eyesOk = Math.abs(apart - device.ipd) < 0.001;
  return { ok: eyesOk && worlds.every((w) => w.ok), eyes: { apart, expected: device.ipd }, worlds };
}

interface Seen { x: number; y: number; z: number }

/** The middle of what is green in `a` and `again` and purple in `b`: 0..1 of the picture, from its lower left corner. */
function find(a: Uint8Array, b: Uint8Array, again: Uint8Array, w: number, h: number, radius: number, inB: readonly [number, number], inAgain: readonly [number, number]): { x: number; y: number } | null {
  /** The same place beside the dot in another picture; -1: outside. The purple one left where it was would look like a second green one. */
  const moved = (i: number, [dx, dy]: readonly [number, number]) => {
    const x = ((i / 4) % w) + dx, y = Math.floor(i / 4 / w) + dy;
    return x < 0 || y < 0 || x >= w || y >= h ? -1 : (y * w + x) * 4;
  };
  const greener = (p: Uint8Array, i: number, j: number) => p[i + 1]! - b[j + 1]! + (b[j]! - p[i]! + b[j + 2]! - p[i + 2]!) / 2;
  const at = (i: number) => {
    const j = moved(i, inB), k = moved(i, inAgain);
    return j < 0 || k < 0 ? 0 : Math.min(greener(a, i, j), greener(again, k, j));
  };
  const step = Math.max(1, Math.floor(radius / 2));
  let best = 0, bx = 0, by = 0;
  for (let y = step; y < h - step; y += step) for (let x = step; x < w - step; x += step) {
    let s = 0;
    for (const [i, j] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]] as const) s += at(((y + (j * step) / 2 | 0) * w + (x + (i * step) / 2 | 0)) * 4);
    if (s > best) { best = s; bx = x; by = y; }
  }
  if (best < 5 * 40) return null;
  for (let k = 0; k < 4; k++) {
    const r = Math.ceil(radius * 1.8);
    let sum = 0, sx = 0, sy = 0;
    for (let y = Math.max(0, Math.round(by) - r); y < Math.min(h, by + r); y++) for (let x = Math.max(0, Math.round(bx) - r); x < Math.min(w, bx + r); x++) {
      const v = at((y * w + x) * 4);
      if (v > best / 10) { sum += v; sx += v * (x + 0.5); sy += v * (y + 0.5); }
    }
    if (!sum) return null;
    bx = sx / sum; by = sy / sum;
  }
  if (bx < radius || by < radius || bx > w - radius || by > h - radius) return null; // cut by the edge
  // Something of the page covers a part of it: then its middle is not where it is.
  let strong = 0, most = 0;
  const r = Math.ceil(radius * 1.3), each = (f: (v: number) => void) => { for (let y = Math.max(0, Math.round(by) - r); y < Math.min(h, by + r); y++) for (let x = Math.max(0, Math.round(bx) - r); x < Math.min(w, bx + r); x++) f(at((y * w + x) * 4)); };
  each((v) => { most = Math.max(most, v); });
  each((v) => { if (v > most * 0.4) strong++; });
  const whole = Math.PI * radius ** 2;
  return strong < whole * 0.8 || strong > whole * 2 ? null : { x: bx / w, y: by / h };
}

/** The bright dot in a part of the picture of an eye: the only one there is at that moment. */
function near(px: Uint8Array, w: number, h: number, radius: number, least = 40): { x: number; y: number; bright: number } | null {
  const at = (x: number, y: number) => { const i = (y * w + x) * 4; return px[i + 1]! - Math.max(px[i]!, px[i + 2]!); };
  const step = Math.max(1, Math.floor(radius / 2));
  let most = 0, bx = 0, by = 0;
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { const v = at(x, y); if (v > most) { most = v; bx = x; by = y; } }
  if (most < least) return null;
  const box = (r: number, f: (x: number, y: number, v: number) => void) => { for (let y = Math.max(0, Math.floor(by - r)); y < Math.min(h, by + r); y++) for (let x = Math.max(0, Math.floor(bx - r)); x < Math.min(w, bx + r); x++) f(x, y, at(x, y)); };
  for (let k = 0; k < 4; k++) {
    let sum = 0, sx = 0, sy = 0;
    box(radius * 1.8, (x, y, v) => { if (v > most * 0.4) { sum += v; sx += v * (x + 0.5); sy += v * (y + 0.5); } });
    if (!sum) return null;
    bx = sx / sum; by = sy / sum;
  }
  let n = 0, whole = Math.PI * radius ** 2;
  box(radius * 1.5, (_x, _y, v) => { if (v > most * 0.4) n++; });
  return n < whole * (radius > 8 ? 0.75 : 0.5) || n > whole * 2.2 ? null : { x: bx, y: by, bright: most }; // something covers a part of it, or this is something else
}

/** What each eye has seen of one dot in one frame, degrees. */
export interface Look { t: number; frame: number; across: number; up: number; off: number }
export interface Strand { world: string; main: boolean; around: boolean; distance: number; yaw: number; pitch: number; looks: Look[]; hidden: number; /** only one eye has it: a pillar of a car may be in the way of the other one */ single: number }
export interface LiveDepth { ok: boolean; frames: number; strands: Strand[]; notes: Array<[number, string]>; why: string[] }

/** A player's head is never still. Degrees and meters, `t` in seconds. */
export const headAt = (t: number) => ({
  yaw: 14 * Math.sin(0.7 * t) + 5 * Math.sin(2.9 * t), pitch: 5 * Math.sin(0.9 * t) + 1.5 * Math.sin(3.7 * t), roll: 4 * Math.sin(1.1 * t),
x: 0.1 * Math.sin(0.8 * t), y: 0.05 * Math.sin(1.3 * t), z: 0.22 * Math.sin(0.6 * t), // leans forward and back: far more than a car moves in one frame
});

/**
 * The same, but in every frame while the game goes on and the head moves: what is right in one picture may be wrong in the next one.
 * The dots stay with the page's camera, not with the head, so that they stay in front of the windows.
 */
export async function live(seconds = 20, options: { still?: boolean; dots?: Array<[number, number, number]>; sides?: Array<[number, number, number]>; background?: boolean } = {}): Promise<LiveDepth> {
  const t = (window as never as { __tab2vr: object }).__tab2vr as never as {
    active: { renderer: WebGLRenderer; camera: PerspectiveCamera; selector: { main: Scene } }; frameStats: object; rig: { meter: number };
    eyeFrames?: { pageWorld: Matrix4; drawn: boolean; once: boolean; width: number; height: number; bend: { strength: number } | null; sides: Array<{ around: boolean; scene?: Scene; scenes?: Scene[] }>; camera: PerspectiveCamera } | null;
  };
  const device = (window as never as { __xrDevice: { quaternion: { set(...n: number[]): void }; position: { x: number; y: number; z: number; set(...n: number[]): void } } }).__xrDevice;
  const { renderer } = t.active, gl = renderer.getContext() as WebGL2RenderingContext, home = { x: device.position.x, y: device.position.y, z: device.position.z };
  const eyes = () => renderer.xr.getCamera().cameras as never as Eye[], pageWorld = () => t.eyeFrames?.pageWorld ?? t.active.camera.matrixWorld;
  type Held = Layer & { frame?: number; /** where the first eye stood when this was drawn */ first?: Matrix4; dots: Array<{ mesh: Mesh; strand: Strand; placed: boolean; tried: number; bright: number }> };
  const layers: Held[] = [], notes: LiveDepth['notes'] = [], start = performance.now(), now = () => (performance.now() - start) / 1000;
  const add = (scene: Scene, camera: PerspectiveCamera) => {
    const main = scene === t.active.selector.main;
    let around = false;
    try { around = !main && isAround(scene, camera); } catch { /* not ready */ }
    const l: Held = { scene, camera, main, dots: [] };
    layers.push(l);
    for (const [yaw, pitch, distance] of main ? options.dots ?? [[-9, 4, 6], [7, 6, 40], [20, 2, 15]] : options.sides ?? [[-4, -9, 1], [13, -12, 1.4], [-17, -13, 0.8]]) {
      let mesh: Mesh;
      try { mesh = makeDot(scene); } catch { continue; }
      mesh.visible = false;
      // In a car that moves, the page's camera may stand elsewhere at the end of the frame. The other eye is measured from where the first one was.
      if (!main) mesh.onBeforeRender = (_r, _s, by) => { if (l.frame !== frames && (by as unknown) === camera) { l.frame = frames; l.first = by.matrixWorld.clone(); } };
      scene.add(mesh);
      l.dots.push({ mesh, placed: false, tried: 0, bright: 0, strand: { world: (scene.name || (main ? 'world' : 'world ' + (layers.length - 1))) + ' ' + scene.uuid.slice(0, 4), main, around, distance, yaw, pitch, looks: [], hidden: 0, single: 0 } });
    }
  };
  const had = Object.getOwnPropertyDescriptor(renderer, 'render'), { render } = renderer;
  let depth = 0, frames = 0, before = '';
  const found = new Map<Scene, PerspectiveCamera>();
  renderer.render = function (this: WebGLRenderer, scene: Object3D, camera: PerspectiveCamera) {
    if (!depth && (scene as Scene)?.isScene && camera?.isPerspectiveCamera && !(scene as Scene).overrideMaterial && !found.has(scene as Scene)) {
      const target = renderer.getRenderTarget() as WebGLRenderTarget | null, e = camera.projectionMatrix.elements;
      if ((!target || (target.width >= eyes()[0]!.viewport.z * 0.25 && !(target as { isWebGLCubeRenderTarget?: boolean }).isWebGLCubeRenderTarget)) && Math.abs(e[2]!) < 1e-5 && Math.abs(e[6]!) < 1e-5) found.set(scene as Scene, camera);
    }
    depth++;
    try { return render.apply(this, [scene, camera] as never); } finally { depth--; }
  } as WebGLRenderer['render'];

  const place = (l: Held) => {
    const m = (l.main ? pageWorld() : l.camera.matrixWorld).elements;
    for (const d of l.dots) {
      const { yaw, pitch, distance } = d.strand, far = distance * t.rig.meter, r = far * SIZE;
      const [x, y, z] = [Math.sin(yaw / DEG) * Math.cos(pitch / DEG), Math.sin(pitch / DEG), -Math.cos(yaw / DEG) * Math.cos(pitch / DEG)];
      const middle = [0, 1, 2].map((k) => m[12 + k]! + (m[k]! * x + m[4 + k]! * y + m[8 + k]! * z) * far) as [number, number, number];
      d.mesh.matrix.makeScale(r, r, r).setPosition(...middle);
      d.mesh.matrixWorld.copy(d.mesh.matrix);
      d.mesh.matrix.premultiply(l.scene.matrixWorld.clone().invert());
      d.placed = true;
    }
  };
  const eyeIn = (l: Held, i: number): Matrix4 => { const e = eyes()[i]!.matrixWorld.clone(); return l.main ? e : e.premultiply(pageWorld().clone().invert()).premultiply(l.first ? l.first.clone().multiply(eyes()[0]!.matrixWorld.clone().invert().multiply(pageWorld())) : l.camera.matrixWorld); };
  /** Found far from its place: is it still there without the dot? Then it is a green thing of the page. */
  let doubt: { spots: Array<{ x: number; y: number }>; look: () => void; none: () => void } | null = null;
  const settle = () => {
    if (!doubt) return;
    const same = doubt.spots.some(({ x, y }, i) => {
      const { viewport: v } = eyes()[i]!, px = new Uint8Array(4);
      gl.readPixels(v.x + Math.round(x), v.y + Math.round(y), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px[1]! - Math.max(px[0]!, px[2]!) > 20;
    });
    if (same) doubt.none(); else doubt.look();
    doubt = null;
  };
  const look = (l: Held, d: Held['dots'][number]) => {
    d.tried++;
    let far = false;
    const pixels: Array<{ x: number; y: number }> = [];
    const spots = [0, 1].map((i) => {
      const { viewport: v, projectionMatrix: { elements: p } } = eyes()[i]!, s = d.mesh.position.clone().setFromMatrixPosition(d.mesh.matrixWorld).applyMatrix4(eyeIn(l, i).invert());
      const [tx, ty] = [s.x / -s.z, s.y / -s.z], [cx, cy] = [((tx * p[0]! - p[8]! + 1) / 2) * v.z, ((ty * p[5]! - p[9]! + 1) / 2) * v.w];
      const radius = (d.strand.distance * t.rig.meter * SIZE / -s.z) * p[5]! * v.w / 2 * Math.hypot(1, ty);
      if (s.z > 0 || cx < radius * 2 || cy < radius * 2 || cx > v.z - radius * 2 || cy > v.w - radius * 2) return undefined;
      const within = (reach: number, least?: number) => { // where it should be, and if it isn't there, all around
        const [x, y] = [Math.max(0, Math.round(cx - reach)), Math.max(0, Math.round(cy - reach))], w = Math.min(v.z, Math.round(cx + reach)) - x, h = Math.min(v.w, Math.round(cy + reach)) - y, px = new Uint8Array(w * h * 4);
        gl.readPixels(v.x + x, v.y + y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const at = near(px, w, h, radius, least);
        return at && { x: x + at.x, y: y + at.y, bright: at.bright };
      };
      let at = within(radius * 6);
      if (!at && (at = within(radius * 40, Math.max(90, d.bright * 0.7)))) far = true;
      if (at && !far) d.bright = d.bright ? d.bright * 0.8 + at.bright * 0.2 : at.bright;
      if (at) pixels[i] = at;
      return at && { x: (Math.atan(((at.x / v.z) * 2 - 1 + p[8]!) / p[0]!) - Math.atan(tx)) * DEG, y: (Math.atan(((at.y / v.w) * 2 - 1 + p[9]!) / p[5]!) - Math.atan(ty)) * DEG };
    });
    const [L, R] = spots, r2 = (n: number) => Math.round(n * 100) / 100;
    if (L === undefined || R === undefined) return; // out of the view
    // One of the eyes is always about right. What is far from its place in both is something of the page that looks like the dot, in its menu for one.
    const right = (at: { x: number; y: number } | null) => !!at && Math.hypot(at.x, at.y) < 8;
    if (!right(L) && !right(R)) { d.strand.hidden++; return; }
    if (!L || !R) { d.strand.single++; return; }
    const seen = { t: r2(now()), frame: frames, across: r2(L.x - R.x), up: r2(L.y - R.y), off: r2(Math.hypot(L.x + R.x, L.y + R.y) / 2) };
    if (far) doubt = { spots: pixels, look: () => { d.strand.looks.push(seen); }, none: () => { d.strand.hidden++; } }; else d.strand.looks.push(seen);
  };
  let turn = 0;
  const all = () => layers.flatMap((l) => l.dots.map((d) => ({ l, d })));
  const stats = Object.getPrototypeOf(t.frameStats) as { end(...a: unknown[]): unknown }, { end } = stats;
  const errors: string[] = [];
  stats.end = function (...a) {
    const r = end.apply(this, a);
    try {
      frames++;
      const f = t.eyeFrames, state = f ? `${f.width}x${f.height} once ${f.once} lens ${f.bend?.strength.toFixed(3) ?? '-'} main ${t.active.selector.main.uuid.slice(0, 4)} sides ${f.sides.map((s) => (s.scenes ?? [s.scene!]).map((o) => o.uuid.slice(0, 4)).join('=') + (s.around ? '+' : '-')).join(' ')}` : 'no eye frames';
      if (state !== before) { notes.push([Math.round(now() * 100) / 100, before = state]); }
      const read = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, pack = gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) as WebGLBuffer | null;
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, (renderer.xr as never as { getBaseLayer(): XRWebGLLayer }).getBaseLayer().framebuffer ?? null);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const shown = all().find(({ d }) => d.mesh.visible);
      if (frames % 2 === 0) { settle(); if (shown?.d.placed) look(shown.l, shown.d); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, read);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
      for (const [scene, camera] of found) if (!layers.some((l) => l.scene === scene)) add(scene, camera);
      if (!layers.some((l) => l.scene === t.active.selector.main)) add(t.active.selector.main, t.active.camera);
      for (const l of layers) place(l);
      // One dot at a time, for two frames: what is seen in a wrong place can't be another one.
      const list = all().filter(({ d }) => d.strand.looks.length || d.tried < 8 || frames % 600 < 60); // what has never been seen is only a helper of the page
      if (frames % 2 === 0) turn++;
      for (const { d } of all()) d.mesh.visible = false;
      if (list.length) list[turn % list.length]!.d.mesh.visible = true;
      if (!options.still) {
        const h = headAt(now()), [cy, sy, cx, sx, cz, sz] = [h.yaw, h.pitch, h.roll].flatMap((n) => [Math.cos(n / DEG / 2), Math.sin(n / DEG / 2)]) as [number, number, number, number, number, number];
        device.quaternion.set(cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz);
        device.position.set(home.x + h.x, home.y + h.y, home.z + h.z);
      }
    } catch (e) { if (errors.length < 3) errors.push(String((e as Error).stack ?? e)); }
    return r;
  };
  const finish = (): LiveDepth => {
    stats.end = end;
    if (had) Object.defineProperty(renderer, 'render', had); else delete (renderer as Partial<WebGLRenderer>).render;
    device.quaternion.set(0, 0, 0, 1);
    device.position.set(home.x, home.y, home.z);
    for (const l of layers) for (const { mesh } of l.dots) { l.scene.remove(mesh); mesh.geometry.dispose(); (mesh.material as { dispose(): void }).dispose(); }
    const strands = layers.flatMap((l) => l.dots.map((d) => d.strand)), why = [...errors];
    for (const s of strands) { const w = wrong(s); if (w) why.push(`${s.world} ${s.distance} m: ${w}`); }
    if (!strands.some((s) => s.main && s.looks.length > 4)) why.push('the world was not seen');
    return { ok: !why.length, frames, strands, notes, why };
  };
  if (options.background) { Object.assign(window, { __depthStop: finish }); return { ok: true, frames: 0, strands: [], notes: [], why: [] }; }
  await new Promise((done) => setTimeout(done, seconds * 1000));
  return finish();
}

/** Is this one seen double, for longer than a blink? */
export function wrong(s: Strand): string {
  const bad = (l: Look) => (Math.abs(l.up) > LIMIT.up || (s.main || s.around ? Math.abs(l.across) : l.across) > LIMIT.across);
  const found = s.looks.filter(bad), n = found.length, all = s.looks.length + s.single + s.hidden;
  // A leaf, or a drop on the windscreen, over half of a dot moves its middle, by less than its size and now to this side, now to that. An eye that is late does it more often.
  const one = (k: 'across' | 'up') => Math.abs(found.reduce((sum, l) => sum + Math.sign(l[k]), 0)) >= n * 0.8, half = found.every((l) => Math.hypot(l.across, l.up) < 2 * SIZE * DEG);
  // In the landscape one eye may have the dot behind a pillar, and what is found for it far away is something else.
  const other = s.main && found.every((l) => Math.hypot(l.across, l.up) > 8);
  const often = other || half && (s.main || !one('across') && !one('up')) ? 0.15 : 0.05;
  // Nothing of its own world is ever before a dot. In the landscape a part of the car may be.
  if (s.around && s.looks.length + s.single >= 5 && s.single > 2 && s.single / all > 0.05) return `only one eye has it in ${Math.round((s.single / all) * 100)} % of the frames`;
  if (s.looks.length < 10 || n / s.looks.length < often || n < 3) return '';
  const most = (k: 'across' | 'up') => Math.max(...s.looks.map((l) => Math.abs(l[k])));
  return `double in ${Math.round((n / s.looks.length) * 100)} % of the frames, up to ${most('across')} across, ${most('up')} in height`;
}

Object.assign(window, { __depth: measure, __depthLive: live });
