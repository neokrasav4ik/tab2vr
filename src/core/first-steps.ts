// Pages where tab2vr lets the player go about by himself (stroll.ts) say nothing about it: nobody there would look for a way to walk. So the pictures
// of the controllers stay until both sticks have been tried. And while the page takes its camera somewhere by itself, it often hears no click: that is said too.
import type { Vec } from './controls';

const TRIED = 700; // ms of a pushed stick: then he has seen what it does
const LESSON = 12000; // ms: who does not want to know is left alone
const TOLD = 5000; // ms of flight in all: a film flies its camera from its beginning to its end
const SPAN = 300, SURE = 400; // ms
const ENDLESS = 30000; // ms: a camera that goes round its model all day is nothing to wait for
const WAY = 0.02, TURNED = 0.008; // meters, radians in SPAN: it moves

export class FirstSteps {
  private readonly tried = { left: 0, right: 0 };
  private shown = 0;
  private last: number | null = null;

  untried(hand: 'left' | 'right'): boolean { return this.tried[hand] < TRIED && this.shown < LESSON; }
  /** Once per headset frame while he plays. True: there is a stick he has not tried yet. */
  poll(left: boolean, right: boolean, now: number): boolean {
    const dt = Math.min(100, now - (this.last ?? now));
    this.last = now;
    if (left) this.tried.left += dt;
    if (right) this.tried.right += dt;
    const on = this.untried('left') || this.untried('right');
    if (on) this.shown += dt;
    return on;
  }
}

/** Is the page's camera on a way of its own? */
export class OwnFlight {
  on = false;
  private told = 0;
  private last: number | null = null;
  private past: Array<{ pos: Vec; dir: Vec; at: number }> = [];
  private since: number | null = null;

  stop(): void { this.on = false; this.past = []; this.since = null; }
  /** Once per headset frame. True: the player is to be told to wait. The page does it again and again, and he knows it by then. */
  tells(now: number): boolean {
    const dt = Math.min(100, now - (this.last ?? now));
    this.last = now;
    if (!this.on || this.told >= TOLD) return false;
    this.told += dt;
    return true;
  }
  /** `held`: the player drags the picture himself. */
  poll(pos: Vec, dir: Vec, held: boolean, now: number): boolean {
    const { past } = this;
    if (held) { this.stop(); return false; }
    past.push({ pos, dir, at: now });
    while (past.length > 2 && now - past[1]!.at >= SPAN) past.shift();
    const from = past[0]!, far = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    if (now - from.at < SPAN) return this.on;
    if (far(pos, from.pos) < WAY && far(dir, from.dir) < TURNED) this.since = null;
    else this.since ??= now;
    const ms = this.since === null ? -1 : now - this.since;
    return (this.on = ms >= SURE && ms < ENDLESS);
  }
}
