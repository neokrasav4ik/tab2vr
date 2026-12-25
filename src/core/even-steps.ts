// Many games move their world in steps of one length (100 in a second, 60), as many in each frame as fit into the time gone by, and draw it as it is
// after the last of them. With 72 frames in a second that is one step in this frame and two in the next: at speed the world jerks. How far the camera
// gets from frame to frame tells the length of the steps, and where in the frame they fall. What moves in steps is then drawn as much further as the time since the last one.
import type { Object3D, PerspectiveCamera, Scene } from 'three';
import { drawMoved, moveOn, stepOf, type Moved } from './skipped-frame';

const RATES = [20, 25, 30, 40, 50, 60, 64, 75, 90, 100, 120, 125, 128, 144]; // steps in a second that games use
const PHASES = 24;
const WINDOW = 60; // frames that are looked at
const EVERY = 20; // frames between two looks
const JERK = 0.22; // speed that changes by this part from one frame to the next is a jerk
const MANY = 0.12; // part of the frames with a jerk, from which on it is seen
const FEW = 0.04; // the same with the steps taken into account: they explain the jerks
const WRONG = 6; // frames that do not fit, before the steps are looked for anew

interface Seen { at: Float64Array; before: Float64Array; frame: number; gap: number; far: number; pace: number; even: number; steps: number }

/** Part of the frames in which the speed changes at once. `counts`: how much time, or how many steps, has gone by in each. */
export function jerks(far: readonly number[], counts: readonly number[]): number {
  let bad = 0, of = 0, last = NaN;
  const all = far.reduce((a, b) => a + b, 0), usual = all / counts.reduce((a, b) => a + b, 0);
  if (!(usual > 0)) return 0;
  for (let i = 0; i < far.length; i++) {
    of++;
    if (!counts[i]) { if (far[i]! > usual * JERK) bad++; continue; }
    const pace = far[i]! / counts[i]!;
    if (Math.abs(pace - last) > JERK * Math.max(pace, last)) bad++;
    last = pace;
  }
  return bad / of;
}

/** The length of the page's steps and when one of them falls, ms. Null: it does not move in steps, or that is not seen. */
export function findSteps(times: readonly number[], far: readonly number[]): { step: number; at: number } | null {
  const gone = far.map((_, i) => times[i + 1]! - times[i]!);
  if (jerks(far, gone) < MANY) return null;
  let best: { step: number; at: number } | null = null, least = FEW;
  for (const rate of RATES) {
    const step = 1000 / rate, fits: number[] = [];
    let low = Infinity;
    for (let p = 0; p < PHASES; p++) {
      const at = (p / PHASES) * step, n = times.map((t) => Math.floor((t - at) / step));
      const bad = jerks(far, far.map((_, i) => n[i + 1]! - n[i]!));
      if (bad < low) { low = bad; fits.length = 0; }
      if (bad === low) fits.push(p);
    }
    if (low >= least) continue;
    least = low;
    // The middle of those that fit equally well; they may go over the end of the circle.
    let x = 0, y = 0;
    for (const p of fits) { x += Math.cos((p / PHASES) * 2 * Math.PI); y += Math.sin((p / PHASES) * 2 * Math.PI); }
    best = { step, at: ((Math.atan2(y, x) / (2 * Math.PI) + 1) % 1) * step };
  }
  return best;
}

export class EvenSteps {
  private times: number[] = [];
  private far: number[] = [];
  private last: Float64Array | null = null;
  private camera: PerspectiveCamera | null = null;
  private found: { step: number; at: number } | null = null;
  private seen = new WeakMap<Object3D, Seen>();
  private frame = 0;
  private wrong = 0;
  private pace = 0; // how far the camera gets in one step

  /** The page draws its world: `draw` it where it would be at this time. True: it was moved on. */
  draw(scene: Scene, camera: PerspectiveCamera, time: number, draw: () => void): boolean {
    this.frame++;
    if (camera !== this.camera) this.forget(camera);
    if (camera.matrixAutoUpdate) camera.updateWorldMatrix(true, false);
    const m = camera.matrixWorld.elements, was = this.times[this.times.length - 1];
    if (!this.last || was === undefined || !(time > was) || time - was > 200) {
      this.forget(camera);
      this.last = Float64Array.from(m);
      this.times.push(time);
      draw();
      return false;
    }
    const far = stepOf(m, this.last);
    this.last.set(m);
    this.times.push(time); this.far.push(far);
    if (this.far.length > WINDOW) { this.far.shift(); this.times.shift(); }
    if (!this.found && this.far.length === WINDOW && this.frame % EVERY === 0) {
      this.found = findSteps(this.times, this.far);
      this.seen = new WeakMap(); this.wrong = 0; this.pace = 0;
    }
    const steps = this.found && this.count(was, time, far);
    if (steps === null) { draw(); return false; }
    const { step, at } = this.found!, late = (((time - at) % step) + step) % step, moved: Moved[] = [];
    if ((scene as { matrixWorldAutoUpdate?: boolean }).matrixWorldAutoUpdate ?? (scene as { autoUpdate?: boolean }).autoUpdate ?? true) scene.updateMatrixWorld();
    const move = (o: Object3D) => {
      const s = this.note(o, steps, time - was);
      if (!s?.gap || s.steps >= s.even) return;
      const to = [...o.matrixWorld.elements] as Moved['to'], own = [...to] as Moved['own'];
      if (moveOn(s.at, s.before, late / (s.gap * step), to)) moved.push({ o, own, to });
    };
    scene.traverseVisible(move);
    if (this.seen.get(camera)?.frame !== this.frame) move(camera);
    // Without the camera all the rest would jerk against it.
    if (!moved.some((x) => x.o === camera)) { draw(); return false; }
    drawMoved(scene, camera, moved, draw);
    return true;
  }

  private forget(camera: PerspectiveCamera): void {
    this.camera = camera;
    this.last = this.found = null;
    this.times = []; this.far = [];
  }

  /** Steps in this frame. The clock tells it but for one, where a step falls close to the frame; how far the camera got tells that one. Null: a cut, or no steps any more. */
  private count(was: number, time: number, far: number): number | null {
    const f = this.found!, { step } = f, n = Math.floor((time - f.at) / step) - Math.floor((was - f.at) / step);
    const real = this.pace ? far / this.pace : n, near = Math.round(real);
    if (near !== n && Math.abs(near - n) === 1 && Math.abs(real - near) < 0.2) {
      const late = (((time - f.at) % step) + step) % step; // since the last step by the clock
      if (near > n && step - late < step * 0.3) f.at -= step - late + 0.01;
      else if (near < n && late < step * 0.3) f.at += late + 0.01;
      else return this.miss();
      this.wrong = Math.max(0, this.wrong - 0.1);
      this.pace = near ? far / near : this.pace;
      return near;
    }
    if (n ? this.pace && Math.abs(real - n) > n * 0.4 : real > 0.3) { if (n) this.pace = far / n; return this.miss(); }
    if (n) this.pace = far / n;
    this.wrong = Math.max(0, this.wrong - 0.1);
    return n;
  }

  private miss(): null {
    if (++this.wrong >= WRONG) this.forget(this.camera!);
    this.seen = new WeakMap();
    return null;
  }

  /** What moves with the clock and not in steps is even already: of each thing it is noted which of the two fits better. */
  private note(o: Object3D, steps: number, gone: number): Seen | null {
    const s = this.seen.get(o), m = o.matrixWorld.elements;
    if (!s) { this.seen.set(o, { at: Float64Array.from(m), before: Float64Array.from(m), frame: this.frame, gap: 0, far: 0, pace: 0, even: 0, steps: 0 }); return null; }
    if (s.frame !== this.frame - 1) { s.at.set(m); s.gap = 0; s.frame = this.frame; return null; }
    s.frame = this.frame;
    const far = stepOf(m, s.at);
    if (!steps) {
      if (far > 1e-6) { s.steps += far; s.at.set(m); s.gap = 0; } else s.even += s.far;
      return s;
    }
    [s.at, s.before] = [s.before, s.at];
    s.at.set(m);
    if (s.gap) {
      s.steps = s.steps * 0.9 + Math.abs(far / steps - s.far);
      s.even = s.even * 0.9 + (Math.abs(far / gone - s.pace) * gone) / steps;
    }
    s.gap = steps; s.far = far / steps; s.pace = far / gone;
    return s;
  }
}
