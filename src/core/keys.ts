// Headset controllers → keyboard and mouse buttons, for pages that know nothing about gamepads. The map comes from the site's profile.
import type { Hand, InputGate, Pads } from './input';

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
 * Several codes with spaces between them take turns, press by press.
 */
export type KeyMap = Partial<Record<Control, string>>;

const AXES: Record<Direction, [axis: number, sign: number]> = { up: [3, -1], down: [3, 1], left: [2, -1], right: [2, 1] };
const HOLD_MS = 500; // shorter than what tab2vr itself does with a held button
const TAP_MS = 80; // how long a page sees the key of a tap
const PRESS = 0.45, RELEASE = 0.3; // apart, so that a stick held near the edge doesn't chatter

const NAMED: Record<string, [key: string, keyCode: number]> = {
  Space: [' ', 32], Escape: ['Escape', 27], Enter: ['Enter', 13], Tab: ['Tab', 9],
  ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40],
  PageUp: ['PageUp', 33], PageDown: ['PageDown', 34],
  ShiftLeft: ['Shift', 16], ShiftRight: ['Shift', 16], ControlLeft: ['Control', 17], ControlRight: ['Control', 17],
};

/** Old games look at keyCode, newer ones at key or code. */
export function describeKey(code: string): { code: string; key: string; keyCode: number } {
  const [key, keyCode] = NAMED[code] ?? (/^(Key|Digit).$/.test(code) ? [code.at(-1)!.toLowerCase(), code.charCodeAt(code.length - 1)] : [code, 0]);
  return { code, key, keyCode };
}

export class KeySender {
  private readonly controls: Array<{ control: Control; codes: string[]; turn: number }>;
  /** when buttons with a tap or a hold were pressed, and until when a tap lasts */
  private readonly since = new Map<string, number>();
  private readonly tapped = new Map<string, number>();
  private down = new Set<string>();
  private active = new Set<Control>();

  constructor(private readonly win: Window & typeof globalThis, map: KeyMap = {}) {
    this.controls = Object.entries(map).map(([control, codes]) => ({ control: control as Control, codes: codes.split(' '), turn: -1 }));
  }

  /** Once per headset frame, after the pointer has taken what is meant for the screen in VR. */
  poll(pads: Pads, gate: InputGate, now = 0): void {
    if (!this.controls.length) return;
    const next = new Set<string>(); // two controls may share a key
    for (const c of this.controls) {
      if (!this.isActive(c.control, pads, gate, now)) { this.active.delete(c.control); continue; }
      if (!this.active.has(c.control)) c.turn = (c.turn + 1) % c.codes.length;
      this.active.add(c.control);
      next.add(c.codes[c.turn]!);
    }
    this.send(next);
  }

  /** Is this key or button of the mouse held down for the page now? */
  holds(code: string): boolean { return this.down.has(code); }

  release(): void {
    for (const s of [this.active, this.since, this.tapped]) s.clear();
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
    return (pad?.axes[axis] ?? 0) * sign > (this.active.has(control as Control) ? RELEASE : PRESS) && !gate.hides(hand, 'stick');
  }

  private isTimed(control: string, button: string, tap: boolean, pads: Pads, gate: InputGate, now: number): boolean {
    const since = this.since.get(control);
    if (this.isActive(button, pads, gate, now)) {
      if (since === undefined) this.since.set(control, now);
      return !tap && since !== undefined && now - since >= HOLD_MS;
    }
    this.since.delete(control);
    // Not when the button is only hidden from the page: it was meant for something else.
    if (tap && since !== undefined && now - since < HOLD_MS && !gate.all) this.tapped.set(control, now + TAP_MS);
    return now < (this.tapped.get(control) ?? -Infinity);
  }

  private send(next: Set<string>): void {
    const before = this.down;
    this.down = next;
    for (const code of before) if (!next.has(code)) this.fire('keyup', code);
    for (const code of next) if (!before.has(code)) this.fire('keydown', code);
  }

  private fire(type: 'keydown' | 'keyup', code: string): void {
    const { document: doc, KeyboardEvent } = this.win;
    if (/^(Mouse\d|Pointer0|Wheel(Up)?)$/.test(code)) return this.mouse(type === 'keydown', code);
    const shiftKey = this.down.has('ShiftLeft') || this.down.has('ShiftRight');
    (doc.activeElement ?? doc.body).dispatchEvent(new KeyboardEvent(type, { ...describeKey(code), shiftKey, bubbles: true, cancelable: true, composed: true }));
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
