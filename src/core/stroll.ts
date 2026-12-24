// Pages whose camera only goes round something: a board, a model, a city. Nothing in them can walk, and in VR the player would stand where the
// page has put its camera, often high above it all. Here the left stick takes the player himself through the page's world, to where he looks,
// and the right one turns him and lifts him. The page's own camera stays where it is and knows nothing of it.
import type { Vec } from './controls';

const DEAD = 0.18;
const SLOW = 2, FAST = 14; // meters a second: a small room and a whole forest are one and the same to the page
const EVEN = 700, GROWS = 2500; // ms: so long at the pace of a walk, and then until the fastest
const TURN = 1.8, LIFT = 0.6; // radians a second; of the pace
const LEVEL = 0.3; // radians: who looks a little down is walking, and does not sink into the ground

const pushed = (v: number): number => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

export interface Going { /** in the page's world, meters */ move: Vec; /** to the left, radians */ turn: number }

export class Stroll {
  private held = 0;
  private last: number | null = null;

  stop(): void { this.held = 0; this.last = null; }

  /** Once per headset frame. `yaw`, `pitch`: where the head looks in the page's world. Null: he stands. */
  poll(left: { x: number; y: number }, right: { x: number; y: number }, yaw: number, pitch: number, now: number): Going | null {
    const s = Math.min(100, now - (this.last ?? now)) / 1000;
    this.last = now;
    const x = pushed(left.x), ahead = -pushed(left.y), sideways = Math.abs(right.x) > Math.abs(right.y), up = sideways ? 0 : -pushed(right.y), turn = sideways ? -pushed(right.x) * TURN * s : 0;
    if (!x && !ahead && !up) { this.held = 0; return turn ? { move: [0, 0, 0], turn } : null; }
    this.held += s * 1000;
    const pace = (SLOW + (FAST - SLOW) * Math.max(0, Math.min(1, (this.held - EVEN) / GROWS)) ** 2) * s;
    const p = Math.abs(pitch) < LEVEL ? 0 : pitch, flat = Math.cos(p);
    return { move: [(-Math.sin(yaw) * flat * ahead + Math.cos(yaw) * x) * pace, (Math.sin(p) * ahead + up * LIFT) * pace, (-Math.cos(yaw) * flat * ahead - Math.sin(yaw) * x) * pace], turn };
  }
}
