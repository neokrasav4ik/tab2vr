// Headset controllers → a standard gamepad the page can read through navigator.getGamepads().

import { StartWatch } from './pause';

export type Hand = 'left' | 'right';
/** standard gamepad button index → [hand, xr-standard button index]; null: nothing presses it */
export type ButtonMap = Record<string, [Hand, number] | null>;

// standard: 0=A 1=B 2=X 3=Y 4=LB 5=RB 6=LT 7=RT 8=Back 9=Start 10=L3 11=R3 12-15=D-pad
// xr-standard, per hand: 0=trigger 1=grip 3=stick press 4=A/X 5=B/Y
export const DEFAULT_BUTTONS: ButtonMap = {
  0: ['right', 4], 1: ['right', 5], 2: ['left', 4], 3: ['left', 5],
  6: ['left', 0], 7: ['right', 0], 4: ['left', 1], 5: ['right', 1],
  10: ['left', 3], 11: ['right', 3],
};

/** Pages without a profile. Many of them start all over again with the upper button (Y, 3), and there Y is also what leaves VR.
 * So Y is a pause here, as with a keyboard, and the page gets its own Y only together with the left grip. */
const Y = { button: 5, grip: 1, tap: 500, least: 120, most: 700 }; // ms
export const CAREFUL_NAMES: Record<string, string> = { 3: 'left grip + Y', 9: 'Y' };

/** … and what presses them then, in the words of the hints. */
export const pedalNames = (pedals: Record<number, number>): Record<string, string> => Object.fromEntries(Object.entries(pedals).map(([place, button]) => [button, { 0: 'A', 1: 'B', 2: 'X', 4: 'left grip', 5: 'right grip', 6: 'left trigger', 7: 'right trigger' }[place] ?? place]));

export type Pads = Partial<Record<Hand, Gamepad>>;

export function readHands(sources: Iterable<XRInputSource> | undefined): Pads {
  const out: Pads = {};
  for (const s of sources ?? []) if (s.gamepad && s.handedness !== 'none') out[s.handedness] = s.gamepad;
  return out;
}

/** Hides from the page what is meant for the screen in VR. A button hidden once stays hidden until it is released. */
export class InputGate {
  /** The page gets nothing at all. */
  all = false;
  private readonly held = new Set<string>();

  capture(hand: Hand, button: number | 'stick'): void { this.held.add(hand + button); }

  /** Once per frame, before anything is captured. */
  update(hands: Pads): void {
    for (const hand of ['left', 'right'] as const) {
      const pad = hands[hand];
      for (let i = 0; i < 8; i++) this.track(hand + i, !!pad?.buttons[i]?.pressed);
      this.track(hand + 'stick', Math.hypot(pad?.axes[2] ?? 0, pad?.axes[3] ?? 0) > 0.3);
    }
  }
  hides(hand: Hand, what: number | 'stick'): boolean { return this.all || this.held.has(hand + what); }

  private track(key: string, active: boolean): void {
    if (!active) this.held.delete(key);
    else if (this.all) this.held.add(key);
  }
}

export function buildGamepad(hands: Pads, map: ButtonMap, timestamp: number, gate?: InputGate): Gamepad {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  for (const [std, from] of Object.entries(map)) {
    if (!from) continue;
    const [hand, i] = from;
    const b = hands[hand]?.buttons[i];
    if (b && !gate?.hides(hand, i)) buttons[+std] = { pressed: b.pressed, touched: b.touched, value: b.value || (b.pressed ? 1 : 0) };
  }
  const ax = (hand: Hand, i: number) => (gate?.hides(hand, 'stick') ? 0 : hands[hand]?.axes[i] ?? 0);
  return {
    id: 'tab2vr (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp, buttons,
    axes: [ax('left', 2), ax('left', 3), ax('right', 2), ax('right', 3)],
    vibrationActuator: null,
  } as unknown as Gamepad;
}

const PRESSED = 0.5; // of the stick's way
const HITCH = 100; // ms
/** How long a button has been held, as far as the frames have seen it. A hitch of the page is no time that the player has held it: a short press must not become a long one. */
export class Held {
  ms = 0;
  constructor(private last: number) {}
  goOn(now: number): number { this.ms += Math.min(HITCH, now - this.last); this.last = now; return this.ms; }
}

/** Fires once when a button has been held for `ms`. A short press still goes to the page. */
export class HoldButton {
  private held: Held | null = null;
  private fired = false;
  constructor(private readonly hand: Hand, private readonly index: number, private readonly ms: number, private readonly action: () => void, /** the press is for something else */ private readonly not?: () => boolean) {}
  poll(hands: Pads, now: number): void {
    if (!hands[this.hand]?.buttons[this.index]?.pressed) { this.held = null; this.fired = false; return; }
    if (this.not?.()) this.fired = true;
    this.held ??= new Held(now);
    if (this.held.goOn(now) >= this.ms && !this.fired) { this.fired = true; this.action(); }
  }
}

/** Tells once of each press that a menu may come or go with. */
export class MenuPresses {
  private readonly down = { left: 0, right: 0 };
  /** `menu`: one is open. Then any button may close it, else only Y opens one. */
  poll(hands: Pads, menu: boolean): boolean {
    let found = false;
    for (const hand of ['left', 'right'] as const) {
      const now = hands[hand]?.buttons.reduce((n, b, i) => n | (+b.pressed << i), 0) ?? 0, fresh = now & ~this.down[hand];
      this.down[hand] = now;
      if (menu ? fresh : hand === 'left' && fresh & (1 << 5)) found = true;
    }
    return found;
  }
}

export class VirtualGamepad {
  readonly gate = new InputGate();
  /** The page is played with something else: it must not see two at once. */
  silent = false;
  private given = false;
  /** Buttons that the player has chosen from the ring. */
  readonly chosen = new Set<number>();
  /** The right stick is pressed for the page only once it is let go: held down, it is ours. */
  private stick: Held | null = null;
  private pressUntil = -Infinity;
  /** The hand aims with the mouse, and the right stick turns the player: the page must not turn with it, too. */
  aimed = false;
  /** Nothing that may start the game again goes with a single button. */
  careful = false;
  /** The right stick takes a hero up or down who only goes where he looks: ahead, 0..1, unless the left stick says otherwise. */
  ahead = 0;
  /** The D-pad takes the hero to the side: the left stick presses it. 'only': and that is all it does to the side. */
  sideways: 'only' | 'too' | null = null;
  /** Triggers that are the gas and the brake, where the page has them on other buttons: which button of the page is pressed in place of which. */
  pedals: Record<number, number> = {};
  /** Y was pressed for a pause. True: it has been seen to, and Start is not pressed. */
  onPause: (() => boolean) | null = null;
  /** Start was pressed, and the page has not looked at the gamepad all the time: it does not while a menu of its own is open. */
  onUnseen: (() => void) | null = null;
  readonly start = new StartWatch();
  private reads = 0;
  private sticks = false;
  /** Y was pressed; null: it is not, or it was meant for something else */
  private yHeld: Held | null = null;
  private yUp = true;
  /** the pause: when it was asked for, and how often the page has seen it since */
  private pause: { at: number; seen: number } | null = null;
  private readonly map: ButtonMap;
  constructor(private readonly win: Window, private readonly session: () => XRSession | null, overrides: ButtonMap = {}) {
    this.map = { ...DEFAULT_BUTTONS, ...overrides };
    const nav = win.navigator;
    const native = nav.getGamepads?.bind(nav) ?? (() => []);
    nav.getGamepads = () => {
      if (!this.session()) return native();
      this.reads++;
      if (this.pause) this.pause.seen++;
      // Many pages stop the game when a gamepad they have seen is gone: it stays, and nothing on it is pressed.
      if (this.silent) return this.given ? [this.rest(), null, null, null] : [null, null, null, null];
      this.given = true;
      const pad = this.read(), { axes } = pad;
      if (this.careful) (pad as { buttons: readonly GamepadButton[] }).buttons = this.start.noting(pad.buttons);
      Object.defineProperty(pad, 'axes', { enumerable: true, get: () => { this.sticks = true; return axes; } });
      return [pad, null, null, null];
    };
  }
  /** How often the page has asked since the last time. */
  takeReads(): number { const n = this.reads; this.reads = 0; return n; }
  /** Whether it has looked at the sticks since the last time. */
  takeSticks(): boolean { const used = this.sticks; this.sticks = false; return used; }
  /** Once per headset frame, after the pointer has taken what is meant for the screen in VR. */
  poll({ left, right }: Pads, now: number): void {
    if (!this.careful) return;
    const press = !!right?.buttons[3]?.pressed && !this.gate.hides('right', 3);
    if (press) (this.stick ??= new Held(now)).goOn(now);
    else {
      if (this.stick && !this.gate.hides('right', 3) && this.stick.ms < Y.tap) this.pressUntil = now + Y.least;
      this.stick = null;
    }
    const on = !!left?.buttons[Y.button]?.pressed, hidden = this.gate.hides('left', Y.button);
    if (on && this.yUp) this.yHeld = hidden || left!.buttons[Y.grip]?.pressed ? null : new Held(now);
    else if (on && hidden) this.yHeld = null;
    else if (on) this.yHeld?.goOn(now);
    else if (this.yHeld) {
      if (this.yHeld.ms < Y.tap) this.pause = this.onPause?.() ? null : { at: now, seen: 0 };
      this.yHeld = null;
    }
    this.yUp = !on;
    // Pages that draw seldom have to see it, too.
    if (this.pause && now - this.pause.at > ((this.pause.seen > 1) ? Y.least : Y.most)) { const { seen } = this.pause; this.pause = null; if (!seen) this.onUnseen?.(); }
  }
  read(): Gamepad {
    const hands = readHands(this.session()?.inputSources), pad = buildGamepad(hands, this.map, this.win.performance.now(), this.gate);
    if (this.aimed) (pad.axes as number[]).fill(0, 2);
    if (!this.careful) return pad;
    const was = [...pad.buttons];
    for (const [place, button] of Object.entries(this.pedals)) (pad.buttons as GamepadButton[])[button] = was[Number(place)]!;
    if (this.ahead && Math.hypot(pad.axes[0]!, pad.axes[1]!) < 0.3) (pad.axes as number[])[1] = -this.ahead;
    const set = (i: number, on: boolean) => { (pad.buttons as GamepadButton[])[i] = { pressed: on, touched: on, value: +on }; };
    set(3, pad.buttons[3]!.pressed && !!hands.left?.buttons[Y.grip]?.pressed && !this.yHeld);
    set(9, !!this.pause);
    set(11, this.win.performance.now() < this.pressUntil);
    if (this.sideways) {
      const [x, y] = pad.axes as [number, number], far = Math.abs(x) > PRESSED && Math.abs(x) > Math.abs(y);
      set(14, far && x < 0);
      set(15, far && x > 0);
      if (this.sideways === 'only') (pad.axes as number[])[0] = 0;
    }
    for (const b of this.chosen) set(b, true);
    return pad;
  }
  /** Nothing is pressed on it. */
  private rest(): Gamepad { return buildGamepad({}, this.map, this.win.performance.now()); }
  /** Many games start polling only after this event. */
  announce(connected: boolean): void {
    const e = new Event(connected ? 'gamepadconnected' : 'gamepaddisconnected');
    Object.defineProperty(e, 'gamepad', { value: { ...this.read(), connected } });
    this.win.dispatchEvent(e);
  }
}
