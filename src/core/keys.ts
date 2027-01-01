// Headset controllers → keyboard and mouse buttons, for pages that know nothing about gamepads. The map comes from the site's profile.
import { Held, type Hand, type InputGate, type Pads } from './input';
import { PointerHold } from './pointer-hold';

type Direction = 'up' | 'down' | 'left' | 'right';
/** Controls of the headset as they are called in profiles. Numbers are xr-standard buttons. */
const CONTROLS = {
  a: ['right', 4], b: ['right', 5], x: ['left', 4], y: ['left', 5],
  'left-trigger': ['left', 0], 'right-trigger': ['right', 0], 'left-grip': ['left', 1], 'right-grip': ['right', 1], 'left-stick-press': ['left', 3],
  'left-stick-up': ['left', 'up'], 'left-stick-down': ['left', 'down'], 'left-stick-left': ['left', 'left'], 'left-stick-right': ['left', 'right'],
  'right-stick-up': ['right', 'up'], 'right-stick-down': ['right', 'down'], 'right-stick-left': ['right', 'left'], 'right-stick-right': ['right', 'right'],
} satisfies Record<string, [Hand, number | Direction]>;

type Name = keyof typeof CONTROLS | 'right-stick-press';
/** `-tap`: pressed and soon let go; `-hold`: held for a while. For buttons only: one button can do two things. */
export type Control = keyof typeof CONTROLS | `${Name}-tap` | `${Name}-hold`;
/**
 * control → KeyboardEvent.code; Mouse0, Mouse2: the left and the right mouse button; Pointer0: the left one for pages that wait for `pointerdown`; Wheel, WheelUp: one step of the wheel, down or up.
 * Button0, Button2: all that a browser sends for a press of that button, also outside play, where it is a click on what `under` says. Pause: Escape, or the mouse is let go, as a browser does it.
 * Several codes with spaces between them take turns, press by press; with a + between them they go together.
 */
export type KeyMap = Partial<Record<Control, string>>;

const AXES: Record<Direction, [axis: number, sign: number]> = { up: [3, -1], down: [3, 1], left: [2, -1], right: [2, 1] };
const HOLD_MS = 500; // shorter than what tab2vr itself does with a held button
const TAP_MS = 80; // how long a page sees the key of a tap
const STEER = { least: 0.15, most: 0.9, period: 110 }; // ms: short enough for the wheels, long enough for a page that draws seldom to see each press
export const PRESS = 0.45, RELEASE = 0.3; // apart, so that a stick held near the edge doesn't chatter

const NAMED: Record<string, [key: string, keyCode: number]> = {
  Space: [' ', 32], Escape: ['Escape', 27], Enter: ['Enter', 13], Tab: ['Tab', 9],
  ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40],
  Minus: ['-', 189], Equal: ['=', 187],
  PageUp: ['PageUp', 33], PageDown: ['PageDown', 34],
  ShiftLeft: ['Shift', 16], ShiftRight: ['Shift', 16], ControlLeft: ['Control', 17], ControlRight: ['Control', 17],
};

/** Old games look at keyCode, newer ones at key or code. */
export function describeKey(code: string): { code: string; key: string; keyCode: number } {
  const [key, keyCode] = NAMED[code] ?? (/^(Key|Digit).$/.test(code) ? [code.at(-1)!.toLowerCase(), code.charCodeAt(code.length - 1)] : [code, 0]);
  return { code, key, keyCode };
}

/** A key turns the wheels all the way or not at all. Pressed for a part of the time only, it turns them that much. */
export function steers(tilt: number, ms: number): boolean {
  const share = (tilt - STEER.least) / (STEER.most - STEER.least);
  return share > 0 && (share >= 0.9 || ms % STEER.period < Math.max(0.2, share) * STEER.period);
}

/** The left stick steers and does nothing else: the profile has the gas on a trigger. */
export function isWheel(map: KeyMap): boolean { return !!map['left-stick-left'] && !!map['left-stick-right'] && !map['left-stick-up'] && !map['left-stick-down']; }

/** Which ways of the left stick turn something: half of the way is half of a turn. */
export type Smooth = 'none' | 'sides' | 'both';

export class KeySender {
  smooth: Smooth = 'none';
  private readonly turning = new Map<string, number>();
  /** Pages without a profile: what a button of the mouse presses while the page has not caught it, px of the window. */
  under: (() => { el: Element; x: number; y: number } | null) | null = null;
  /** The page hears of a button of the mouse: there may be something to prepare for that. */
  around: (tell: () => void) => void = (tell) => tell();
  /** A short press of a button is over. */
  /** True: it has been seen to, and the page gets no key. */
  onTap: ((control: string) => boolean | void) | null = null;
  /** Lets go of the mouse, if the page has it. */
  unlock: (() => boolean) | null = null;
  /** The last key that was pressed for the page, and when. */
  last: { code: string; at: number } | null = null;
  private now = 0;
  private pressed = new Map<string, Element>();
  private readonly pressedAt = new Map<string, { x: number; y: number }>();
  private controls: Array<{ control: Control; codes: string[]; turn: number }> = [];
  /** when buttons with a tap or a hold were pressed, and until when a tap lasts */
  private readonly since = new Map<string, Held>();
  private readonly tapped = new Map<string, number>();
  private down = new Set<string>();
  private active = new Set<Control>();
  /** controls that have to be let go first, and what they were pressed for */
  private readonly waiting = new Map<Control, string>();
  /** held all along while they were something else for a moment: their keys are down again, their click is not made twice */
  private readonly resumed = new Set<Control>();
  /** Keys that the player has chosen from the ring. */
  readonly chosen = new Set<string>();

  constructor(private readonly win: Window & typeof globalThis, map: KeyMap = {}) { this.use(map); }

  /** Other keys from now on. A control that is held down and has got another one has to be let go first, unless it gets its old one back. */
  use(map: KeyMap): void {
    const before = new Map(this.controls.map((c) => [c.control, c.codes.join(' ')]));
    this.controls = Object.entries(map).map(([control, codes]) => ({ control: control as Control, codes: codes.split(' '), turn: before.get(control as Control) === codes ? 0 : -1 }));
    for (const control of [...this.active]) if (before.get(control) !== map[control]) { this.active.delete(control); this.waiting.set(control, before.get(control) ?? ''); }
    for (const c of this.controls) {
      if (this.waiting.get(c.control) !== map[c.control] || c.codes.length > 1 || c.codes[0]!.split('+').every((code) => code.startsWith('Button'))) continue;
      c.turn = 0;
      this.waiting.delete(c.control);
      this.active.add(c.control);
      this.resumed.add(c.control);
    }
    this.send(new Set(this.controls.filter((c) => this.active.has(c.control)).flatMap((c) => this.codesOf(c))));
  }

  /** Once per headset frame, after the pointer has taken what is meant for the screen in VR. */
  poll(pads: Pads, gate: InputGate, now = 0): void {
    this.now = now;
    if (!this.controls.length && !this.chosen.size && !this.down.size) return;
    for (const c of this.waiting.keys()) if (!this.isActive(c, pads, gate, now)) this.waiting.delete(c);
    const next = new Set<string>(this.chosen); // two controls may share a key
    for (const c of this.controls) {
      if (!this.isActive(c.control, pads, gate, now) || this.waiting.has(c.control)) { this.active.delete(c.control); this.resumed.delete(c.control); continue; }
      if (!this.active.has(c.control)) c.turn = (c.turn + 1) % c.codes.length;
      this.active.add(c.control);
      for (const code of this.codesOf(c)) next.add(code);
    }
    this.send(next);
  }

  private codesOf(c: { control: Control; codes: string[]; turn: number }): string[] {
    const codes = c.codes[Math.max(0, c.turn)]!.split('+');
    return this.resumed.has(c.control) ? codes.filter((code) => !code.startsWith('Button')) : codes;
  }

  /** Is this key or button of the mouse held down for the page now? */
  holds(code: string): boolean { return this.down.has(code); }

  /** This press of a button was for something else: no tap comes of it. */
  forget(button: string): void { for (const kind of ['-tap', '-hold']) this.since.delete(button + kind); }

  /** Presses a key once, though no control has it. */
  tap(code: string): void { this.fire('keydown', code); this.win.setTimeout(() => this.fire('keyup', code), TAP_MS); }

  release(): void {
    for (const s of [this.active, this.since, this.tapped, this.waiting, this.resumed, this.chosen]) s.clear();
    this.send(new Set());
  }

  private isActive(control: string, pads: Pads, gate: InputGate, now: number): boolean {
    const [, button, kind] = /^(.+)-(tap|hold)$/.exec(control) ?? [];
    if (button) return this.isTimed(control, button, kind === 'tap', pads, gate, now);
    const [hand, what] = control === 'right-stick-press' ? ['right', 3] as const : CONTROLS[control as keyof typeof CONTROLS] ?? [];
    if (!hand || what === undefined) return false;
    const pad = pads[hand];
    if (typeof what === 'number') return !!pad?.buttons[what]?.pressed && !gate.hides(hand, what);
    const [axis, sign] = AXES[what];
    if (hand === 'left' && (this.smooth === 'both' || (this.smooth === 'sides' && axis === 2))) {
      const tilt = gate.hides(hand, 'stick') ? 0 : (pad?.axes[axis] ?? 0) * sign;
      if (tilt <= STEER.least) { this.turning.delete(control); return false; }
      if (!this.turning.has(control)) this.turning.set(control, now);
      return steers(tilt, now - this.turning.get(control)!);
    }
    return (pad?.axes[axis] ?? 0) * sign > (this.active.has(control as Control) ? RELEASE : PRESS) && !gate.hides(hand, 'stick');
  }

  private isTimed(control: string, button: string, tap: boolean, pads: Pads, gate: InputGate, now: number): boolean {
    const since = this.since.get(control);
    if (this.isActive(button, pads, gate, now)) {
      if (!since) this.since.set(control, new Held(now));
      else since.goOn(now);
      return !tap && !!since && since.ms >= HOLD_MS;
    }
    this.since.delete(control);
    // Not when the button is only hidden from the page: it was meant for something else.
    if (tap && since && since.ms < HOLD_MS && !gate.all) { if (!this.onTap?.(control)) this.tapped.set(control, now + TAP_MS); }
    return now < (this.tapped.get(control) ?? -Infinity);
  }

  private send(next: Set<string>): void {
    const before = this.down;
    this.down = next;
    // The click comes last: a page that opens a menu or starts on it may listen to no key any more, and the key would stay down for it.
    const up = [...before].filter((code) => !next.has(code)), isClick = (code: string) => /^(Button|Mouse|Pointer)\d/.test(code);
    for (const code of [...up.filter((c) => !isClick(c)), ...up.filter(isClick)]) this.fire('keyup', code);
    for (const code of next) if (!before.has(code)) this.fire('keydown', code);
  }

  private fire(type: 'keydown' | 'keyup', code: string): void {
    if (/^Button\d$/.test(code)) return this.button(type === 'keydown', code);
    if (code === 'Pause') { if (type === 'keyup' || this.unlock?.()) return; this.key('keydown', 'Escape'); return this.key('keyup', 'Escape'); }
    if (/^(Mouse\d|Pointer0|Wheel(Up)?)$/.test(code)) return this.mouse(type === 'keydown', code);
    this.key(type, code);
  }

  private key(type: 'keydown' | 'keyup', code: string): void {
    const { document: doc, KeyboardEvent } = this.win;
    if (code.startsWith('Shift:')) return this.withShift(type, code);
    if (type === 'keydown') this.last = { code, at: this.now };
    const shiftKey = this.down.has('ShiftLeft') || this.down.has('ShiftRight');
    // Escape closes a <dialog> of the page by itself, but the browser does that only for a real key.
    const dialog = type === 'keydown' && code === 'Escape' ? [...doc.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter((d) => d.matches(':modal')).at(-1) : undefined;
    const goes = (doc.activeElement ?? doc.body).dispatchEvent(new KeyboardEvent(type, { ...describeKey(code), shiftKey, bubbles: true, cancelable: true, composed: true }));
    if (dialog?.open && goes && dialog.dispatchEvent(new this.win.Event('cancel', { cancelable: true })) && dialog.open) dialog.close();
  }

  /** A letter that the page wants together with Shift, as fingers do it: Shift goes down first and comes up last. */
  private withShift(type: 'keydown' | 'keyup', code: string): void {
    const { document: doc, KeyboardEvent } = this.win, letter = describeKey(code.slice(6)), own = !this.down.has('ShiftLeft');
    if (type === 'keydown') this.last = { code, at: this.now };
    const send = (key: object, shiftKey: boolean) => (doc.activeElement ?? doc.body).dispatchEvent(new KeyboardEvent(type, { ...key, shiftKey, bubbles: true, cancelable: true, composed: true }));
    if (own && type === 'keydown') send(describeKey('ShiftLeft'), true);
    send({ ...letter, key: letter.key.toUpperCase() }, true);
    if (own && type === 'keyup') send(describeKey('ShiftLeft'), false);
  }

  private button(down: boolean, code: string): void {
    const { document: doc, MouseEvent, PointerEvent } = this.win;
    // Caught while the button is held: it is let go where it went down. Anywhere else the page would take the click for a drag.
    const locked = doc.pointerLockElement, under = locked ? null : this.under?.() ?? null, at = under ?? (down ? null : this.pressedAt.get(code));
    const to = down ? locked ?? under?.el : this.pressed.get(code);
    if (!to) return;
    if (down) { this.pressed.set(code, to); if (at) this.pressedAt.set(code, { x: at.x, y: at.y }); } else { this.pressed.delete(code); this.pressedAt.delete(code); }
    const button = Number(code.at(-1));
    const init = { bubbles: true, cancelable: true, composed: true, view: this.win, clientX: at?.x ?? 0, clientY: at?.y ?? 0, button, buttons: down ? [1, 4, 2][button] ?? 0 : 0, detail: 1 };
    this.around(() => {
      const hold = PointerHold.of(this.win);
      hold.send(to, new PointerEvent(down ? 'pointerdown' : 'pointerup', { ...init, detail: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true }), new MouseEvent(down ? 'mousedown' : 'mouseup', init));
      if (button === 0 && !down) hold.clicked(to).dispatchEvent(new MouseEvent('click', init));
      if (button === 2 && down) to.dispatchEvent(new MouseEvent('contextmenu', init));
    });
  }

  /** For the element that has the mouse: outside play nobody does, and the ray is the mouse. */
  private mouse(down: boolean, code: string): void {
    const { document: doc, MouseEvent, WheelEvent } = this.win;
    const to = doc.pointerLockElement ?? (down ? null : doc.body); // a button that was let go is let go in any case
    const init = { bubbles: true, cancelable: true, composed: true };
    if (code.startsWith('Wheel')) { if (down) to?.dispatchEvent(new WheelEvent('wheel', { ...init, deltaY: code === 'WheelUp' ? -100 : 100 })); return; }
    const button = Number(code.at(-1));
    if (code === 'Pointer0') { to?.dispatchEvent(new this.win.PointerEvent(down ? 'pointerdown' : 'pointerup', { ...init, pointerType: 'mouse', button, buttons: down ? 1 : 0 })); return; }
    to?.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { ...init, button, buttons: down ? [1, 4, 2][button] ?? 0 : 0 }));
  }
}
