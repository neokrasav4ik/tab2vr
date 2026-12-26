// A page that draws at most 60 times a second leaves out every sixth frame of a headset with 72. The world would stand still in that one,
// and at speed that is seen as a stutter. The page's frames before it tell how everything moves: in the left out one it is drawn that much further.
import type { Matrix4, Object3D, PerspectiveCamera, Scene, SkinnedMesh } from 'three';

const KNOWN = 3; // frames in a row that the page has drawn, before one is left out: two tell the step, the third that it is steady
const FAR = 2.5; // one step this many times the step before is a jump: a cut to another camera, a new place
const TURN = 0.95; // cosine between two frames: a wheel turns further, and only its place is moved on

interface Seen { at: Float64Array; before: Float64Array; frame: number; count: number }

/** How far the matrix has moved. */
export const stepOf = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.hypot(a[12]! - b[12]!, a[13]! - b[13]!, a[14]! - b[14]!);

/** `now` moved on by `k` steps like the one from `before`. False: it does not move. */
export function moveOn(now: ArrayLike<number>, before: ArrayLike<number>, k: number, out: number[] | Float32Array | Float64Array): boolean {
  let moved = false, turned = true;
  for (let i = 0; i < 16 && !moved; i++) moved = now[i] !== before[i];
  if (!moved) return false;
  for (let c = 0; c < 12 && turned; c += 4) {
    const dot = now[c]! * before[c]! + now[c + 1]! * before[c + 1]! + now[c + 2]! * before[c + 2]!;
    const long = Math.hypot(now[c]!, now[c + 1]!, now[c + 2]!) * Math.hypot(before[c]!, before[c + 1]!, before[c + 2]!);
    turned = dot >= long * TURN;
  }
  for (let i = 0; i < 16; i++) out[i] = i >= 12 || turned ? now[i]! + (now[i]! - before[i]!) * k : now[i]!;
  return true;
}

export interface Moved { o: Object3D; own: Matrix4['elements']; to: Matrix4['elements'] }

/** The bones of a body are placed in the world: its own place goes with them, or it would be moved on twice. */
function bind(o: Object3D): void {
  const body = o as SkinnedMesh;
  if (body.isSkinnedMesh && body.bindMode === 'attached') body.bindMatrixInverse.copy(body.matrixWorld).invert();
}

/** Another function on this one object. Returns what gives the old one back. */
function instead<T extends object, K extends keyof T>(o: T, name: K, make: (theirs: T[K]) => T[K]): () => void {
  const own = Object.getOwnPropertyDescriptor(o, name);
  Object.defineProperty(o, name, { value: make(o[name]), configurable: true, writable: true });
  return () => { if (own) Object.defineProperty(o, name, own); else delete o[name]; };
}

/** These are where they are moved on to, whenever three.js draws, until what this returns is called: then everything is where the page has put it. */
export function holdMoved(scene: Scene, moved: readonly Moved[]): () => void {
  // three.js places everything anew before it draws (before r152 whatever `matrixWorldAutoUpdate` says): moved on right after that
  const place = () => { for (const { o, to } of moved) { o.matrixWorld.fromArray(to); bind(o); } };
  const back = instead(scene, 'updateMatrixWorld', (theirs) => (force?: boolean) => { theirs.call(scene, force); place(); });
  place();
  return () => {
    back();
    for (const { o, own } of moved) { o.matrixWorld.fromArray(own); bind(o); o.matrixWorldNeedsUpdate = true; }
  };
}

/** `draw` with these where they are moved on to, the camera too. */
export function drawMoved(scene: Scene, camera: PerspectiveCamera, moved: readonly Moved[], draw: () => void): void {
  const undo = holdMoved(scene, moved);
  const back = instead(camera, 'updateWorldMatrix', () => () => { /* it is where it has to be */ });
  try { draw(); } finally { back(); undo(); }
}

/** `run` with the camera there. */
export function withCameraAt(camera: PerspectiveCamera, at: Moved | null, run: () => void): void {
  if (!at) return run();
  const back = instead(camera, 'updateWorldMatrix', () => () => { /* it is where it has to be */ });
  camera.matrixWorld.fromArray(at.to);
  try { run(); } finally { back(); camera.matrixWorld.fromArray(at.own); }
}

export class SkippedFrame {
  private seen = new WeakMap<Object3D, Seen>();
  private frame = 0;
  private row = 0; // frames in a row that the page has drawn
  private skips: number[] = []; // which frames it has left out
  private times: [number, number] = [0, 0];

  /** Does the page leave out single frames, again and again? One that has stopped (a pause, a menu) leaves out all of them. */
  get active(): boolean { return this.skips.length > 2; }

  /** After a frame that the page has drawn. */
  drawn(scene: Scene, camera: PerspectiveCamera, time: number): void {
    this.frame++; this.row++;
    this.times = [this.times[1], time];
    while (this.skips.length && this.frame - this.skips[0]! > 60) this.skips.shift();
    if (!this.active) return;
    scene.traverseVisible((o) => { this.note(o); });
    this.note(camera);
  }

  private note(o: Object3D): void {
    const s = this.seen.get(o), m = o.matrixWorld.elements;
    if (!s) return void this.seen.set(o, { at: Float64Array.from(m), before: new Float64Array(16), frame: this.frame, count: 1 });
    if (s.frame === this.frame) return;
    s.count = s.frame === this.frame - 1 ? s.count + 1 : 1;
    s.frame = this.frame;
    [s.at, s.before] = [s.before, s.at];
    s.at.set(m);
  }

  /** The page has drawn nothing in this frame: `draw` its world where it would be by now. True: it was moved on. */
  skipped(scene: Scene, camera: PerspectiveCamera, time: number, draw: () => void): boolean {
    const { row } = this, was = this.active, [before, last] = this.times;
    this.row = 0;
    if (row) this.skips.push(this.frame); else this.skips.length = 0;
    const k = (time - last) / (last - before);
    if (!was || row < KNOWN || !(k > 0 && k < 1.6) || !this.steady(camera)) { draw(); return false; }
    const moved: Moved[] = [], known = new Set<Object3D>();
    const move = (o: Object3D) => {
      const s = this.seen.get(o);
      if (!s || s.frame !== this.frame || s.count < 2 || known.has(o)) return;
      const to = [...o.matrixWorld.elements] as Matrix4['elements'], own = [...to] as Matrix4['elements'];
      if (moveOn(s.at, s.before, k, to)) { known.add(o); moved.push({ o, own, to }); }
    };
    scene.traverseVisible(move);
    move(camera);
    drawMoved(scene, camera, moved, draw);
    return moved.length > 0;
  }

  private lastStep = 0;
  /** Not in the frame after a cut. */
  private steady(camera: PerspectiveCamera): boolean {
    const s = this.seen.get(camera);
    if (!s || s.count < 2) return false;
    const step = stepOf(s.at, s.before), usual = this.lastStep;
    this.lastStep = step;
    return step <= Math.max(usual * FAR, 0.05);
  }
}
