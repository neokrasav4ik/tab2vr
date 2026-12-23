// Pages without a profile: what plays them, from facts about their input and their camera. Nothing is pressed here to find out:
// all of it is learnt from what the player does.
import type { KeyMap } from './keys';
import type { MouseLook } from './mouse-look';

export type Vec = readonly [number, number, number];
/** mouse: the page has caught the mouse, keys go with it; gamepad: it reads one; keys: neither. */
export type Channel = 'mouse' | 'gamepad' | 'keys';
/** What the page's camera does when it turns: it stays where it is, or goes around what it follows. */
export type Person = 'first' | 'third';

const WALK: KeyMap = { 'left-stick-up': 'KeyW', 'left-stick-down': 'KeyS', 'left-stick-left': 'KeyA', 'left-stick-right': 'KeyD' };
const ARROWS: Record<string, string> = { KeyW: 'ArrowUp', KeyS: 'ArrowDown', KeyA: 'ArrowLeft', KeyD: 'ArrowRight' };
const ON_FOOT: KeyMap = {
  ...WALK, 'right-trigger': 'Button0', 'left-trigger': 'Button2', 'left-grip': 'ShiftLeft', 'right-grip': 'KeyR',
  a: 'KeyE', b: 'KeyC', x: 'Space', 'y-tap': 'Pause', 'right-stick-press-tap': 'Wheel',
};
/** Good for walking and for driving, as long as nobody knows which of them it is. */
const ANY: KeyMap = {
  ...WALK, 'right-trigger': 'Button0+KeyW', 'left-trigger': 'KeyS', 'left-grip': 'ShiftLeft', 'right-grip': 'Space',
  a: 'KeyE', b: 'KeyC', 'x-hold': 'KeyR', 'y-tap': 'Pause', // R puts a car back on the road, or starts the race again: not by accident
};

/** `menu`: the page shows one, and the trigger is a click there, also beside the buttons. */
export function layoutOf(channel: Channel | null, menu: boolean, arrows: boolean, wheel = false): KeyMap {
  if (!channel || channel === 'gamepad') return {};
  const map: KeyMap = { ...(channel === 'mouse' && !wheel ? ON_FOOT : ANY), ...(menu && { 'right-trigger': 'Button0' }) };
  return arrows ? Object.fromEntries(Object.entries(map).map(([c, codes]) => [c, codes.replace(/Key[WASD]/, (k) => ARROWS[k]!)])) : map;
}

const TURN = 0.0022; // radians for a pixel of the mouse: what most pages take
const LOOK = 1.8; // radians a second

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
export const distance = (a: Vec, b: Vec): number => Math.hypot(...sub(a, b));

/** Tells the first person from the third while the player looks around without walking. */
export class PersonWatch {
  private from: { pos: Vec; dir: Vec } | null = null;
  private votes = 0;

  /** `still`: the player has not asked to move for a while. Returns an answer once there is one. */
  poll(pos: Vec, dir: Vec, still: boolean): Person | null {
    if (!still) { this.from = null; return null; }
    if (!this.from) { this.from = { pos, dir }; return null; }
    const turned = sub(dir, this.from.dir), moved = sub(pos, this.from.pos);
    const long = Math.hypot(...turned);
    if (long < 0.12) return null;
    this.from = { pos, dir };
    if (long > 0.8) return null; // the page has put its camera somewhere else
    // A camera that looks at something `radius` ahead goes the other way as it turns.
    const radius = -dot(moved, turned) / (long * long), way = Math.hypot(...moved);
    const around = radius > 0.7 && radius * long > way * 0.8;
    if (!around && way > long * 0.5) return null; // it moves for another reason
    this.votes = Math.max(-4, Math.min(4, this.votes + (around ? 1 : -1)));
    return this.votes >= 3 ? 'third' : this.votes <= -3 ? 'first' : null;
  }
}

/** How far the page turns for one pixel of the mouse. */
export class TurnWatch {
  private px = 0;
  private yaw = 0;
  private frames = 0;
  constructor(public turn = TURN) {}
  sent(x: number): void { this.px += x; }
  /** `yaw`: how much the page's view has turned since the last frame. */
  poll(yaw: number): void {
    this.yaw += yaw;
    if (++this.frames < 20) return;
    const found = -this.yaw / this.px;
    if (Math.abs(this.px) > 40 && found > 0.0002 && found < 0.03) this.turn += (found - this.turn) * 0.4;
    this.px = this.yaw = this.frames = 0;
  }
}

/** The player asks for something, and nothing moves. Once something has, the page listens: later it is only a wall. */
export class DeafWatch {
  private from: Vec | null = null;
  private ms = 0;
  private heard = false;
  constructor(private readonly patience: number) {}
  /** True once, when that has gone on for too long. */
  poll(asks: boolean, pos: Vec, dt: number): boolean {
    if (!asks || this.heard) { this.from = null; return false; } // the time of several tries adds up
    this.from ??= pos;
    if (distance(pos, this.from) > 0.3) this.heard = true;
    this.ms += dt;
    if (this.heard || this.ms < this.patience) return false;
    this.ms = 0;
    this.from = null;
    return true;
  }
}

const STEP = 400; // ms

/** Sideways: a car turns, and only while it rolls; who walks steps aside. */
export class WheelWatch {
  wheel = false;
  private votes = 0;
  private from: { pos: Vec; yaw: number; at: number; side: number } | null = null;

  poll(side: number, pos: Vec, yaw: number, now: number): void {
    const way = Math.abs(side) > 0.5 ? Math.sign(side) : 0, { from } = this;
    if (!way || !from || from.side !== way) { this.from = way ? { pos, yaw, at: now, side: way } : null; return; }
    if (now - from.at < STEP) return;
    this.from = { pos, yaw, at: now, side: way };
    const turned = -wrap(yaw - from.yaw) * way, moved = distance(pos, from.pos);
    if (turned > 0.03 && turned < 1.5) this.votes++;
    else if (moved > 0.2 && Math.abs(turned) < 0.01) this.votes--;
    this.votes = Math.max(-3, Math.min(3, this.votes));
    if (this.votes >= 2) this.wheel = true;
    if (this.votes <= -2) this.wheel = false;
  }
}

export interface InputFacts {
  /** ms */
  now: number;
  /** the page has the mouse now */
  locked: boolean;
  /** it has asked for the mouse at some time: a click on it will catch it again */
  wanted: boolean;
  /** how often the page has read the gamepad since the last time */
  padReads: number;
  menu: boolean;
  /** the page's own camera */
  pos: Vec;
  dir: Vec;
  yaw: number;
  /** the left stick, the triggers */
  walks: boolean;
  forward: boolean;
  /** the left stick to the side, -1..1 */
  side: number;
  drives: boolean;
}

const LISTEN = 1000; // ms: before that nobody can say whether the page reads the gamepad
const STILL = 600; // ms without walking: the page's camera has caught up

export class ControlChoice {
  channel: Channel | null = null;
  person: Person = 'first';
  arrows = false;
  why = '';
  private menu = false;
  private readonly persons = new PersonWatch();
  private readonly gain: TurnWatch;
  private readonly wheels = new WheelWatch();
  private readonly noWalk = new DeafWatch(1500);
  private readonly noPad = new DeafWatch(6000);
  private padDeaf = false;
  private began: number | null = null;
  private last = 0;
  private walkedAt = -Infinity;
  private lookedAt = -Infinity;
  private yaw: number | null = null;
  private reads = 0;
  private listened = 0;
  private readsPad = false;
  /** Enough frames were seen to say so. */
  private counted = false;

  constructor(saved: { person?: unknown; turn?: unknown } = {}) {
    if (saved.person === 'third') this.person = 'third';
    this.gain = new TurnWatch(typeof saved.turn === 'number' && saved.turn > 0.0002 && saved.turn < 0.03 ? saved.turn : undefined);
  }

  /** A session begins, or goes on with another picture of the page. */
  begin(): void { this.began = this.yaw = null; this.reads = this.listened = 0; this.counted = false; this.walkedAt = -Infinity; }

  get turn(): number { return this.gain.turn; }
  sent(x: number): void { this.gain.sent(x); this.lookedAt = this.last; }
  get mouse(): MouseLook | undefined {
    if (this.channel !== 'mouse') return undefined;
    return this.person === 'third' ? { turn: this.turn, look: LOOK, sight: 'Button2' } : { turn: this.turn };
  }
  /** The left stick turns wheels. */
  get wheel(): boolean { return this.wheels.wheel && (this.channel === 'keys' || (this.channel === 'mouse' && this.person === 'third')); }
  get keys(): KeyMap { return layoutOf(this.channel, this.menu, this.arrows, this.wheel); }

  /** Once per headset frame. True: the controls are others now. */
  poll(f: InputFacts): boolean {
    const dt = Math.min(100, f.now - this.last);
    this.last = f.now;
    this.began ??= f.now;
    const before = [this.channel, this.person, this.arrows, this.menu, this.wheel].join();
    this.menu = f.menu;
    if (f.walks) this.walkedAt = f.now;
    this.countReads(f.padReads);
    this.chooseChannel(f, dt);
    if (f.locked) {
      if (this.yaw !== null) this.gain.poll(wrap(f.yaw - this.yaw));
      this.yaw = f.yaw;
      this.person = this.persons.poll(f.pos, f.dir, f.now - this.walkedAt > STILL) ?? this.person;
    } else this.yaw = null;
    // The mouse turns the view too: then nobody knows what else has.
    const drives = this.channel === 'keys' || (f.locked && this.person === 'third' && f.now - this.lookedAt > STILL);
    if (this.channel !== 'gamepad' && !f.menu) this.wheels.poll(drives ? f.side : 0, f.pos, f.yaw, f.now);
    const plays = !f.menu && (this.channel === 'keys' || (this.channel === 'mouse' && f.locked));
    if (this.noWalk.poll(plays && f.forward, f.pos, dt)) this.arrows = !this.arrows;
    return before !== [this.channel, this.person, this.arrows, this.menu, this.wheel].join();
  }

  /** Some pages ask once, or only on some screen: that is not being played with one. */
  private countReads(reads: number): void {
    if (reads) this.reads++;
    if (++this.listened < 30) return;
    this.counted = true;
    this.readsPad = this.reads >= 12; // of 30: the page may draw more seldom than the headset
    this.reads = this.listened = 0;
  }

  private chooseChannel(f: InputFacts, dt: number): void {
    const set = (channel: Channel, why: string) => { if (this.channel !== channel) { this.channel = channel; this.why = why; } };
    if (this.channel === 'gamepad' && this.noPad.poll(!f.menu && (f.walks || f.drives), f.pos, dt)) {
      this.padDeaf = true;
      return set(f.locked ? 'mouse' : 'keys', 'the page reads a gamepad, but nothing moves');
    }
    const pad = this.readsPad && !this.padDeaf;
    // In the first person the hand has to aim, also on pages that could be played with a gamepad. From behind a hero a gamepad is better.
    if (pad && this.person === 'third' && (f.locked || this.channel === 'mouse')) return set('gamepad', 'the page reads a gamepad and shows its hero');
    if (f.locked && (this.channel !== 'gamepad' || this.person === 'first')) return set('mouse', 'the page has caught the mouse');
    if (this.channel === 'mouse' || !this.counted || f.now - this.began! < LISTEN) return;
    if (f.wanted && !this.readsPad) return set('mouse', 'the page plays with the mouse');
    if (pad) set('gamepad', 'the page reads a gamepad');
    else if (this.channel === null) set('keys', 'the page reads no gamepad and has not caught the mouse');
  }
}
