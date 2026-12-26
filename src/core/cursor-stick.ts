// Pages that go where the cursor is in their window and never catch the mouse: a bird flies towards it, a ship follows it. The right
// controller is that cursor, as a hand on a mouse, and the right stick adds to it. Whether the page cares at all is learnt while the player tries it.
import { SteadyHand, wrap, type Angles } from './mouse-look';

const DEADZONE = 0.12;
const CURVE = 1.5; // fine near the middle: some pages have their full turn long before the edge of the window
const REACH = 0.95; // of the way to the edge: at the edge itself the cursor would leave the page
const LEAST = 0.5; // px
const DEAF = 40; // moves that nobody has read
const HELD = 0.45; // of the stick's way
const BEGUN = 350, LONG = 750; // ms: by then a camera that only leans a little has done so, and one that is steered turns on
const TURNS = 0.04, RESTS = 0.01; // radians between the two
const SPRING = 0.004; // of the stick's way in a ms: it has been let go, and is not moved by the thumb
const SPRUNG = 120; // ms

const WHOLE = { yaw: 0.49, pitch: 0.38 }; // radians from the middle to the edge of the window: as far as a wrist goes with ease
const SETTLED = 0.2; // radians a second: the hand has come to rest
const REST = 450, PATIENCE = 2500; // ms: for how long; and by then it need not
const LOWERED = 0.15, EARLY = 4000; // radians, ms: a hand that has pointed at the menu until now is lowered, and rests there
const AT_MENU = -0.15; // radians: a hand that is lower than this from the start is at rest already, and further down is a way to go
const NEAR = 0.1; // radians: flying straight on. A hand that sinks slowly takes the middle along
const SINKS = 4000; // ms
const AHEAD = 0.2; // radians: a hand at rest points about this close to straight on
const LEANS = 0.02; // radians
const WINDOW = Math.PI / 2; // radians: as wide as a window looks to a hand that drags in it
const SLOP = 40, TAP = 250; // px, ms: a hand shakes as it pulls the trigger. Less than this is a click where the cursor was, more is a drag
const SWINGS = 0.02; // radians
const ASIDE = 1.4; // radians
const UNHEARD = 300; // moves of a hand that points at something: a game that listens has begun by then
export interface Point { x: number; y: number }
export interface Area { x: number; y: number; w: number; h: number }

/**
 * How far the hand has turned from where it rests, -1..1 each way. Where that is differs from player to player, and in the menu it has just pointed
 * at some button: so the middle is where it comes to rest once the game goes on.
 */
export class CursorHand {
  private middle: Angles | null = null;
  private last: Angles | null = null;
  private began: number | null = null;
  private quiet = 0;
  private lowered = false;
  /** It has not come to rest anywhere else since it pointed at the menu. */
  private fresh = true;
  private time = 0;
  private readonly steady = new SteadyHand();

  /** Where the hand is now is the middle: a drag begins there. */
  center(): void { if (this.last) { this.middle = this.last; this.lowered = true; this.fresh = false; } }

  begin(): void { this.middle = this.last = this.began = null; this.quiet = 0; this.lowered = false; this.fresh = true; this.steady.reset(); }

  /** `ahead`: which way the player sits. */
  poll(ray: Angles | null, amount: number, now: number, ahead = 0): Point {
    const dt = now - this.time;
    this.time = now;
    if (!ray) { this.last = null; this.steady.reset(); return { x: 0, y: 0 }; }
    const at = this.steady.poll(ray, dt / 1000, amount), { last } = this;
    this.last = at;
    this.began ??= now;
    const speed = last && dt > 0 ? Math.hypot(wrap(at.yaw - last.yaw), at.pitch - last.pitch) / (dt / 1000) : Infinity;
    this.quiet = speed < SETTLED ? this.quiet + dt : 0;
    if (!this.middle) {
      if (this.quiet < REST && now - this.began < PATIENCE) return { x: 0, y: 0 };
      this.middle = at;
    }
    else if (!this.lowered && now - this.began < EARLY && this.quiet >= REST && this.middle.pitch > AT_MENU) {
      const down = this.middle.pitch - at.pitch; // more to the side than down is a turn
      if (down > LOWERED && Math.abs(wrap(at.yaw - this.middle.yaw)) < down) { this.middle = at; this.lowered = true; }
    }
    if (this.fresh && this.quiet >= REST && Math.hypot(wrap(at.yaw - this.middle.yaw), at.pitch - this.middle.pitch) > NEAR) {
      // The button was off to the side, and the hand has come back from it: that is no turn, however long the player waited.
      const aside = Math.abs(wrap(this.middle.yaw - ahead)), left = Math.abs(wrap(at.yaw - ahead));
      if (aside > AHEAD && left < AHEAD && aside - left > NEAR) this.middle = at;
      this.fresh = false;
    }
    const yaw = wrap(at.yaw - this.middle.yaw), pitch = at.pitch - this.middle.pitch;
    if (Math.hypot(yaw, pitch) < NEAR) { const k = Math.min(1, dt / SINKS); this.middle = { yaw: wrap(this.middle.yaw + yaw * k), pitch: this.middle.pitch + pitch * k }; }
    const cut = (v: number) => Math.max(-1, Math.min(1, v));
    return { x: cut(-yaw / WHOLE.yaw), y: cut(-pitch / WHOLE.pitch) };
  }
}

/**
 * A page that shoots where the cursor is, and whose view the player does not turn: the cursor is where the ray of the hand goes through its picture.
 * `ray`: in the world; `inverse`, `lens`: the page's camera, world → camera → picture.
 */
export class CursorRay {
  private readonly steady = new SteadyHand();
  private time = 0;

  begin(): void { this.steady.reset(); }

  poll(ray: ArrayLike<number>, inverse: ArrayLike<number>, lens: ArrayLike<number>, area: Area, amount: number, now: number): Point {
    const turned = (i: number) => inverse[i]! * ray[0]! + inverse[i + 4]! * ray[1]! + inverse[i + 8]! * ray[2]!, x = turned(0), y = turned(1), z = turned(2);
    const dt = (now - this.time) / 1000, at = this.steady.poll({ yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) }, dt, amount);
    this.time = now;
    // Beside or behind the player there is no picture: the cursor waits at the edge he went over.
    const yaw = Math.max(-ASIDE, Math.min(ASIDE, at.yaw)), side = -Math.tan(yaw), up = Math.tan(Math.max(-ASIDE, Math.min(ASIDE, at.pitch))) / Math.cos(yaw);
    const cut = (v: number) => Math.max(-REACH, Math.min(REACH, v));
    return { x: area.x + (area.w / 2) * (1 + cut(lens[0]! * side - lens[8]!)), y: area.y + (area.h / 2) * (1 - cut(lens[5]! * up - lens[9]!)) };
  }
}

/** Decides where the cursor is, from the hand, the stick and from what the page does with it. */
export class CursorStick {
  /** The page's view goes on turning while the cursor is away from the middle: that is a rudder, and a click belongs to it. */
  steers = false;
  /** The cursor is a place, where something stands or looks: it stays when the stick is let go. */
  private stays = false;
  /** The view only leans after the cursor: a hand that is never still would rock the player. */
  leans = false;
  /** The stick was held, and nobody has asked where the cursor is. */
  private mute = false;
  /** A drag turns the page's camera, as round a model: with the hand it would throw the player's whole world about. */
  swings = false;
  private press: { hand: Point; from: Point; since: number; drags: boolean; view: Angles } | null = null;
  private votes = 0;
  private rests = 0;
  /** how it looked with the cursor in the middle */
  private ahead: Angles | null = null;
  private at: Point | null = null;
  private stick: Point = { x: 0, y: 0 };
  private time = 0;
  private sprung = -Infinity;
  private sent = 0;
  private reads = 0;
  private hold: { way: Point; since: number; from: Angles; view: Angles | null } | null = null;

  /** The page reads where the cursor is. */
  get heard(): boolean { return this.reads > 0; }
  get deaf(): boolean { return !this.heard && this.sent >= DEAF; }
  /** The page does not turn with it: nobody listens, or the view has stayed where it was. */
  get still(): boolean { return !this.steers && (this.deaf || this.stays || this.mute); }
  /** It has not been found out yet whether anybody listens. */
  get asks(): boolean { return this.reads < 3; }
  /** Where the cursor is, if it is ours. */
  get point(): Point | null { return this.heard ? this.at : null; }
  read(): void { this.reads++; }
  /** The hand has pointed about for long, and nobody has looked. */
  get unheard(): boolean { return !this.heard && this.sent >= UNHEARD; }
  /** The hand says itself where the cursor is. Returns that, if it moves. */
  put(to: Point): Point | null {
    if (this.at && Math.hypot(to.x - this.at.x, to.y - this.at.y) < LEAST) return null;
    if (this.at) this.sent++;
    return this.at = to;
  }

  /** Something else has taken the cursor away, as a press on a button of the page: it is brought back, also to where it was. */
  moved(): void { this.at = this.hold = null; }

  /** The game goes on after a menu, or begins: it may listen now, and the cursor is where the menu was pressed last. */
  begin(): void {
    this.at = this.hold = null;
    this.sent = this.reads = this.rests = 0;
    this.stick = { x: 0, y: 0 };
    this.stays = this.leans = this.mute = false; // the view may only have stood still for a moment, as in slow motion: found out anew
  }

  /** The button of the mouse goes down: from here on it is a drag, or up again. */
  drag(on: boolean): void {
    if (on && !this.heard) this.begin(); // many pages read the cursor only while it is dragged: whoever took no notice of it is asked again
    this.grip = on ? this.at ?? 'middle' : null;
  }
  private grip: Point | 'middle' | null = null;

  /**
   * Once per headset frame of the game. `alone`: nothing else that the player does turns the view; `held`: a button of the mouse is down.
   * Returns where the cursor goes, if it moves.
   */
  poll(stick: Point, area: Area, view: Angles, alone: boolean, now: number, held = false): Point | null {
    const dt = Math.max(1, now - this.time), long = Math.hypot(stick.x, stick.y), before = Math.hypot(this.stick.x, this.stick.y);
    this.time = now;
    this.stick = stick;
    if (this.grip) {
      // As far as the hand turns, and at once: a drag has no middle to rest in.
      const from = this.grip === 'middle' ? this.grip = { x: area.x + area.w / 2, y: area.y + area.h / 2 } : this.grip, px = area.w / WINDOW;
      const to = { x: from.x + stick.x * WHOLE.yaw * px, y: from.y + stick.y * WHOLE.pitch * px };
      this.hold = null;
      if (this.deaf || (this.at && Math.hypot(to.x - this.at.x, to.y - this.at.y) < LEAST)) return null;
      if (this.at) this.sent++;
      return this.at = to;
    }
    this.watch(stick, long, view, alone, now);
    if (this.deaf) return null;
    if ((before - long) / dt > SPRING) this.sprung = now; else if (long > before) this.sprung = -Infinity;
    if (this.stays && this.at && (long < DEADZONE || now - this.sprung < SPRUNG)) return null;
    const far = long < DEADZONE ? 0 : ((Math.min(1, long) - DEADZONE) / (1 - DEADZONE)) ** CURVE / long;
    const to = { x: area.x + (area.w / 2) * (1 + stick.x * far * REACH), y: area.y + (area.h / 2) * (1 + stick.y * far * REACH) };
    const swings = this.swings;
    if (this.clicks(to, view, alone, now, held)) return this.swings === swings ? null : this.at = this.press!.from; // the camera goes back as well: the player has nothing else to bring it up again with
    if (this.at && Math.hypot(to.x - this.at.x, to.y - this.at.y) < LEAST) return null;
    if (this.at || long >= DEADZONE) this.sent++; // the first one only takes it to the middle
    return this.at = to;
  }

  /** The button is down, and the cursor stays where it was pressed. */
  private clicks(to: Point, view: Angles, alone: boolean, now: number, held: boolean): boolean {
    if (!held || !this.at || this.steers) { this.press = null; return false; }
    const p = this.press ??= { hand: to, from: this.at, since: now, drags: false, view };
    if (!p.drags) { p.view = view; p.drags = !this.swings && now - p.since > TAP && Math.hypot(to.x - p.hand.x, to.y - p.hand.y) > SLOP; }
    else if (alone && Math.hypot(wrap(view.yaw - p.view.yaw), view.pitch - p.view.pitch) > SWINGS) { this.swings = true; p.drags = false; p.hand = to; }
    return !p.drags;
  }

  private watch(stick: Point, long: number, view: Angles, alone: boolean, now: number): void {
    if (long < DEADZONE) this.ahead = view;
    const { hold } = this;
    const same = !!hold && long > HELD && (stick.x * hold.way.x + stick.y * hold.way.y) / long > 0.9;
    if (!alone || !same) { this.hold = alone && long > HELD ? { way: { x: stick.x / long, y: stick.y / long }, since: now, from: this.ahead ?? view, view: null } : null; return; }
    const held = now - hold.since;
    if (!hold.view) { if (held >= BEGUN) hold.view = view; return; }
    if (held < LONG) return;
    if (this.mute = !this.heard && this.sent > 0) return;
    this.hold = null;
    const leant = Math.hypot(wrap(hold.view.yaw - hold.from.yaw), hold.view.pitch - hold.from.pitch) > LEANS;
    const yaw = -wrap(view.yaw - hold.view.yaw), pitch = -(view.pitch - hold.view.pitch);
    const sideways = Math.abs(hold.way.x) > Math.abs(hold.way.y), turned = sideways ? yaw : pitch, way = Math.sign(sideways ? hold.way.x : hold.way.y);
    if (Math.abs(turned) > TURNS) {
      // Up may be down, as in a plane, but to the right is to the right.
      if (sideways) this.votes = Math.max(-2, Math.min(3, this.votes + Math.sign(turned) * way)); else if (this.votes) this.votes = Math.min(3, this.votes + 1);
      this.rests = 0;
      if (this.votes >= 2) { this.steers = true; this.stays = this.leans = false; }
    } else if (Math.abs(yaw) < RESTS && Math.abs(pitch) < RESTS && ++this.rests >= 2 && !this.steers) { this.stays = true; this.leans ||= leant; }
  }
}

/** Sends it to the page as a mouse would. */
export class CursorSender {
  private to: { el: Element; until: number } | null = null;
  private last: Point | null = null;
  /** The page shows the cursor there, and has not hidden it to draw its own. */
  seen = false;

  constructor(private readonly win: Window & typeof globalThis, private readonly pick: (x: number, y: number) => Element | null) {}

  /** `buttons`: those that are held down; `onRead`: somebody has asked where it is. */
  move(at: Point, buttons: number, now: number, onRead: (() => void) | null): void {
    const { win, last } = this;
    if (!this.to || now > this.to.until || !this.to.el.isConnected) { const el = this.pick(at.x, at.y); this.to = el && { el, until: now + 1000 }; this.seen = !!el && win.getComputedStyle(el).cursor !== 'none'; } // finding it makes the browser lay out the page
    if (!this.to) return;
    this.last = at;
    const init: PointerEventInit = {
      bubbles: true, cancelable: true, composed: true, view: win, clientX: at.x, clientY: at.y, screenX: at.x, screenY: at.y, button: 0, buttons,
      movementX: last ? at.x - last.x : 0, movementY: last ? at.y - last.y : 0, pointerId: 1, pointerType: 'mouse', isPrimary: true,
    };
    for (const e of [new win.PointerEvent('pointermove', { ...init, button: -1 }), new win.MouseEvent('mousemove', init)]) {
      if (onRead) for (const [name, value] of [['clientX', at.x], ['x', at.x], ['pageX', at.x + win.scrollX], ['offsetX', at.x]] as const) {
        const real = name === 'offsetX' ? e.offsetX : value;
        Object.defineProperty(e, name, { configurable: true, get: () => { onRead(); return real; } });
      }
      this.to.el.dispatchEvent(e);
    }
  }
}
