// Games where a hero walks and also flies: while he is in the air and goes where the page's camera looks, the right stick takes him up and down.
import type { Vec } from './controls';

const STEP = 200; // ms
const FAST = 3; // units a second: slower than that nobody flies
const STEEP = 0.14; // radians: a flight is told from a walk only while the page looks up or down
const ALIKE = 0.16; // radians between where it looks and where it goes
const AHEAD = 0.9; // cosine: how straight ahead it goes when nobody asks for it
const ENOUGH = 3; // steps

/** Goes where the page's camera looks, up and down as well: it flies. Goes on level, or stands: it does not. */
export class AloftWatch {
  aloft = false;
  private from: { pos: Vec; pitch: number; at: number } | null = null;
  private votes = 0;
  private stood = 0;

  /** He has just taken off, and may still hang in the air for a moment. */
  begin(): void { this.aloft = true; this.votes = 1; this.stood = -1.5; }
  forget(): void { this.aloft = false; this.from = null; this.votes = this.stood = 0; }

  /** `asks`: the player pushes a stick or a button that may move the hero. `hangs`: the page says that he is in the air. `yaw`: where the page's camera looks. Returns whether it has changed. */
  poll(asks: boolean, pos: Vec, pitch: number, now: number, hangs: boolean, yaw: number): boolean {
    const { from, aloft } = this;
    if (!from) { this.from = { pos, pitch, at: now }; return false; }
    const s = (now - from.at) / 1000;
    if (s * 1000 < STEP) return false;
    this.from = { pos, pitch, at: now };
    const [x, y, z] = [pos[0] - from.pos[0], pos[1] - from.pos[1], pos[2] - from.pos[2]], way = Math.hypot(x, y, z);
    if (s > 1 || way > 400 * s) { this.votes = 0; return false; } // a hitch, or the page has put it somewhere else
    if (way < FAST * s) {
      // It hangs in the air, or stands: the stick is free again after a while.
      this.votes = 0;
      if (aloft && !hangs && (this.stood += s) > 1.2) this.aloft = false;
      return aloft !== this.aloft;
    }
    this.stood = 0;
    const goes = Math.asin(y / way), looks = (pitch + from.pitch) / 2, turned = Math.abs(pitch - from.pitch) > 0.3;
    if (turned) return false; // a camera behind a hero swings as it turns
    if (Math.abs(looks) > STEEP && Math.abs(goes) > STEEP * 0.7 && Math.abs(goes - looks) < ALIKE) this.votes = Math.max(1, this.votes + 1);
    else if (Math.abs(looks) > STEEP && Math.abs(goes) < STEEP * 0.4) this.votes = Math.min(-1, this.votes - 1);
    // Nobody asks for it, and it goes on by itself, to where the camera looks. A camera behind a hero swings to the side as he is turned.
    else if (!asks && (-x * Math.sin(yaw) - z * Math.cos(yaw)) > Math.hypot(x, z) * AHEAD && Math.abs(goes - looks) < ALIKE) this.votes = Math.max(1, this.votes + 0.5);
    if (this.votes >= ENOUGH) this.aloft = true;
    if (this.votes <= -ENOUGH - 1) this.aloft = false;
    return aloft !== this.aloft;
  }
}

const POLE = 0.85; // how much of straight up or down it looks there
const HOP = 0.5; // radians between two frames: more is another view, not a flight
const PAST = 0.995; // the same, for being past it: whoever looks straight up with the mouse trembles there

/** The page's camera has gone over the top of a loop: past straight up it hangs upside down. A cut to another view or a roll to the side is not that. */
export class LoopWatch {
  private dir: Vec | null = null;
  private climbs = false;

  /** `roll`: 0 upright, ±π upside down. True once it is over the top. */
  poll(dir: Vec, roll: number): boolean {
    const was = this.dir, upside = Math.abs(roll) > Math.PI / 2;
    this.dir = dir;
    if (!was || was[0] * dir[0] + was[1] * dir[1] + was[2] * dir[2] < Math.cos(HOP)) { this.climbs = false; return false; }
    if (!upside) { this.climbs = Math.abs(dir[1]) > POLE; return false; }
    if (!this.climbs || Math.abs(dir[1]) > PAST) return false;
    this.climbs = false;
    return true;
  }
}

const RISES = 0.55; // how much of straight up it looks: from about there a page has the ground out of its picture, and need not draw it
const ALONG = 0.95; // it goes where it looks
const RISE_MS = 1000;

/** The page's camera flies steeply up behind something, on and on. With a level horizon the player would lose that out of sight, and look down at a world that the page has stopped drawing. */
export class SteepRise {
  private was: Vec | null = null;
  private last = 0;
  private ms = 0;

  /** True once it has gone up like that for a while. */
  poll(pos: Vec, dir: Vec, now: number): boolean {
    const { was } = this, dt = Math.min(100, now - this.last);
    this.was = pos;
    this.last = now;
    if (!was) return false;
    const x = pos[0] - was[0], y = pos[1] - was[1], z = pos[2] - was[2], way = Math.hypot(x, y, z);
    if (!way && dir[1] > RISES) return false; // the page draws less often than the headset
    this.ms = dir[1] > RISES && x * dir[0] + y * dir[1] + z * dir[2] > way * ALONG ? this.ms + dt : 0;
    if (this.ms < RISE_MS) return false;
    this.ms = 0;
    return true;
  }
}

const TOP = 1.05; // radians: as steep as the stick makes it
const SWING = 3.2; // radians a second
const DEAD = 0.2;

/** Up on the stick is up, however the hand is held; let go, and the page looks again where the hand points. */
export class Climb {
  private at: number | null = null;
  private time = 0;
  get on(): boolean { return this.at !== null; }
  /** `up`: the stick, -1..1. `pitch`: of the hand. Returns the pitch to look at. */
  poll(up: number, pitch: number, now: number): number {
    const dt = Math.min(0.05, (now - this.time) / 1000), push = Math.max(0, Math.abs(up) - DEAD) / (1 - DEAD);
    this.time = now;
    if (!push && this.at === null) return pitch;
    const to = push ? pitch + (Math.sign(up) * TOP - pitch) * push : pitch, from = this.at ?? pitch;
    this.at = from + Math.max(-SWING * dt, Math.min(SWING * dt, to - from));
    if (!push && Math.abs(this.at - pitch) < 0.02) { this.at = null; return pitch; }
    return this.at;
  }
}

/** A key, or the number of a button of the page's gamepad. */
export type Press = string | number;
export interface AirKeys {
  /** what the page calls "Fly" now */
  fly: Press | null;
  /** what was "Fly" before, or is said to be */
  known?: Press | null;
  jump: Press | null;
  /** the page says that he is in the air: a jump would be "Drop" now */
  hangs: boolean;
}
const UP = 0.6, BACK = 0.35;
const LEAVES = 350, HOLDS = 1400, WAITS = 3500, TAPS = 160; // ms: until his feet are off the ground; the longest jump; for the page to offer a flight; one press

/** Most pages want a jump and then another key in the air. Here it is one push of the right stick: up. */
export class TakeOff {
  private step: { at: number; jump: Press | null; fly: Press | null } | null = null;
  private armed = true;
  /** What the page sees pressed for it now. */
  readonly pressed = new Set<Press>();

  stop(): void { this.step = null; this.pressed.clear(); }

  /** `stick`: up is 1. True: he has taken off. */
  poll(stick: number, aloft: boolean, keys: AirKeys, now: number): boolean {
    if (Math.abs(stick) < BACK) this.armed = true;
    if (!this.step && this.armed && Math.abs(stick) > UP) {
      this.armed = false;
      const air = aloft || keys.hangs;
      // In the air it is only for a hero who hangs there: who flies already goes up and down by himself.
      if (air ? keys.fly !== null : stick > 0 && keys.jump !== null) this.step = { at: now, jump: air ? null : keys.jump, fly: air ? keys.fly : null };
    }
    const { step } = this;
    if (!step) return false;
    const ms = now - step.at;
    if (step.fly === null) {
      const fly = keys.fly ?? keys.known ?? null;
      if (ms > LEAVES && fly !== null) { step.fly = fly; step.at = now; }
      else if (ms > HOLDS && ms <= WAITS) step.jump = null;
      else if (ms > WAITS) { this.stop(); return false; }
    } else if (ms > TAPS) { this.stop(); return true; }
    this.pressed.clear();
    for (const k of [step.jump, step.fly]) if (k !== null) this.pressed.add(k);
    return false;
  }
}
