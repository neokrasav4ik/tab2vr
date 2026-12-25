// Pages whose camera only goes round something: a board, a model, a city. Nothing in them can walk, and in VR the player would stand where the
// page has put its camera, often high above it all. Here the left stick takes the player himself through the page's world, to where he looks,
// and the right one turns him and lifts him. The page's own camera stays where it is and knows nothing of it.
import type { Vec } from './controls';

const DEAD = 0.18;
const SLOW = 2, FAST = 14; // meters a second: a small room and a whole forest are one and the same to the page
const EVEN = 700, GROWS = 2500; // ms: so long at the pace of a walk, and then until the fastest
const TURN = 1.8, LIFT = 0.6; // radians a second; of the pace
const ROUND = 0.9; // radians a second, round what lies before him: the whole world goes by
const AHEAD = 0.7; // radians to either side: he looks at it
const EYES = 1.5, CLOSE = 3; // meters: over it, and so near he is there and walks
const LEAST = 10; // meters: so far from the middle he may always go
const LEVEL = 0.3; // radians: who looks a little down is walking, and does not sink into the ground

const pushed = (v: number): number => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));

export interface Going { /** in the page's world, meters */ move: Vec; /** to the left, radians */ turn: number; /** he goes round what the page shows, and does not turn on the spot */ round?: boolean }

/** Beyond his reach there is nothing, and he would be lost in the dark: at its end he goes along it, and not further out.
 *  He does not sink or rise there of himself: only as far as he asks for it. */
function within(move: Vec, to: Vec, reach: number): Vec {
  const x = move[0] - to[0], y = move[1] - to[1], z = move[2] - to[2];
  const next = Math.hypot(x, y, z), most = Math.max(reach, Math.hypot(...to));
  if (next <= most) return move;
  const along = (y * most) / next + to[1], up = along * move[1] <= 0 ? 0 : Math.sign(along) * Math.min(Math.abs(along), Math.abs(move[1]));
  const flat = Math.hypot(x, z), k = flat ? Math.min(1, Math.sqrt(Math.max(0, most ** 2 - (up - to[1]) ** 2)) / flat) : 0;
  return [to[0] + x * k, up, to[2] + z * k];
}

export class Stroll {
  private held = 0;
  private last: number | null = null;

  /** The stick was pushed while he looked at what the page shows: until it is let go he goes round that. */
  private round: boolean | null = null;
  private toward = false;

  stop(): void { this.held = 0; this.last = null; this.round = null; this.toward = false; }

  /** Once per headset frame. `yaw`, `pitch`: where the head looks in the page's world. `middle`: from his head to what the
   *  page shows from above, meters. `reach`: how far from it the page itself looks at it. Null: he stands. */
  poll(left: { x: number; y: number }, right: { x: number; y: number }, yaw: number, pitch: number, now: number, middle: Vec | null = null, reach = 0): Going | null {
    const s = Math.min(100, now - (this.last ?? now)) / 1000;
    this.last = now;
    const x = pushed(left.x), ahead = -pushed(left.y), sideways = Math.abs(right.x) > Math.abs(right.y), up = sideways ? 0 : -pushed(right.y), side = sideways ? -pushed(right.x) : 0;
    const far = middle ? Math.hypot(middle[0], middle[2]) : 0, aside = middle ? Math.atan2(-middle[0], -middle[2]) - yaw : 0, sees = far > CLOSE && Math.abs(Math.atan2(Math.sin(aside), Math.cos(aside))) < AHEAD;
    if (side) this.round ??= sees; else this.round = null;
    const turn = side * (this.round ? ROUND : TURN) * s, round = turn && this.round ? { round: true } : {};
    if (!x && !ahead && !up) { this.held = 0; this.toward = false; return turn ? { move: [0, 0, 0], turn, ...round } : null; }
    // To a board that lies below him he goes straight, however little he bends his head: level he would pass high above it. The nearer, the slower.
    const to = sees && ahead ? middle![1] + EYES : null, way = to === null ? 0 : Math.hypot(far, to);
    if (this.toward && to === null) this.held = 0; // he is there, and walks
    this.toward = to !== null;
    if (to !== null) { yaw += Math.atan2(Math.sin(aside), Math.cos(aside)); pitch = Math.asin(to / way); }
    this.held += s * 1000;
    const slow = Math.max(SLOW, way * 0.12), fast = to === null ? FAST : Math.max(SLOW, way * 0.5);
    const pace = (slow + (fast - slow) * Math.max(0, Math.min(1, (this.held - EVEN) / GROWS)) ** 2) * s;
    const p = to === null && Math.abs(pitch) < LEVEL ? 0 : pitch, flat = Math.cos(p);
    const move: Vec = [(-Math.sin(yaw) * flat * ahead + Math.cos(yaw) * x) * pace, (Math.sin(p) * ahead + up * LIFT) * pace, (-Math.cos(yaw) * flat * ahead - Math.sin(yaw) * x) * pace];
    return { move: middle ? within(move, middle, Math.max(LEAST, reach)) : move, turn, ...round };
  }
}
