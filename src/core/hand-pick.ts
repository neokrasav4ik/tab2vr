// The page finds out what a click means by sending a ray from its own camera through the cursor. A player who has walked away from that camera
// points at something else. So while the page hears of the mouse, its camera is where his head is and looks to where his hand points, and the
// cursor is in the middle of the window: what the page finds is what he sees under the dot, however near or far that is.
import type { Matrix4 } from 'three';
import { anglesOfRay, SteadyHand } from './mouse-look';
import type { MathHooks } from './math-hooks';
import type { Object3D, PerspectiveCamera } from './three';

const TRIES = 30; // moves: a page that has not looked at its camera by then does that at another time, if at all
const MOVED = 0.002; // radians, and shares of a scene unit
const MIDDLE = 0.004; // of the picture, -1..1: the cursor is on whole pixels

export class HandPick {
  private at: Matrix4 | null = null;
  private inverse: Matrix4 | null = null;
  private told: Matrix4 | null = null;
  private sent = 0;
  private reads = 0;
  private readonly hand = new SteadyHand();
  private polledAt = 0;

  /** The page looks for what is under the cursor with its camera, at the moment it hears of it, or that is not known yet. */
  get works(): boolean { return !!this.at && (this.reads > 0 || this.sent < TRIES); }
  get known(): boolean { return this.reads > 0; }
  /** Camera → world, as the page sees it for a click. */
  get world(): Matrix4 | null { return this.works ? this.at : null; }

  stop(): void { this.at = this.told = null; }

  /** Many pages keep the cursor and look again in each of their frames: what lies under it may have moved. That is the same question, with the same answer. */
  again(hooks: MathHooks, camera: Object3D): void {
    hooks.sight = (c, x, y) => (this.known && c === camera && Math.abs(x) < MIDDLE && Math.abs(y) < MIDDLE ? this.at : null);
  }

  /** Where the hand points without its tremble: a piece on a board across the glade is no wider than that. `amount`: see `SteadyHand`. */
  steady(dir: readonly [number, number, number], amount: number, now: number): [number, number, number] {
    const { yaw, pitch } = this.hand.poll(anglesOfRay(dir), (now - this.polledAt) / 1000, amount);
    this.polledAt = now;
    return [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  }

  /** `at`: from the head to where the hand points. True: that is news for the page. */
  aim(at: Matrix4): boolean {
    (this.at ??= at.clone()).copy(at);
    (this.inverse ??= at.clone()).copy(at).invert();
    const a = at.elements, b = this.told?.elements;
    return !b || [8, 9, 10, 12, 13, 14].some((i) => Math.abs(a[i]! - b[i]!) > MOVED);
  }

  /** The page hears of the mouse in `tell`. */
  during(camera: PerspectiveCamera, move: boolean, tell: () => void): void {
    const { at, inverse } = this;
    if (!at || !inverse || !this.works) return tell();
    if (move) { this.sent++; (this.told ??= at.clone()).copy(at); }
    const read = (m: Matrix4) => ({ configurable: true, enumerable: true, get: () => { this.reads++; return m; } }), still = { configurable: true, writable: true, value: () => {} };
    const ways = { matrixWorld: read(at), matrixWorldInverse: read(inverse), updateMatrixWorld: still, updateWorldMatrix: still };
    const old = Object.entries(ways).map(([k]) => [k, Object.getOwnPropertyDescriptor(camera, k)] as const);
    try { Object.defineProperties(camera, ways); tell(); } finally {
      for (const [k, d] of old) if (d) Object.defineProperty(camera, k, d); else delete (camera as unknown as Record<string, unknown>)[k];
    }
  }
}
