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

export type Control = keyof typeof CONTROLS;
/** control → KeyboardEvent.code; Mouse0, Mouse2: the left and the right mouse button; Wheel: one step of the wheel */
export type KeyMap = Partial<Record<Control, string>>;

const AXES: Record<Direction, [axis: number, sign: number]> = { up: [3, -1], down: [3, 1], left: [2, -1], right: [2, 1] };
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
  private readonly controls: Array<[Control, string]>;
  private down = new Set<string>();
  private active = new Set<Control>();

  constructor(private readonly win: Window & typeof globalThis, map: KeyMap = {}) {
    this.controls = Object.entries(map) as Array<[Control, string]>;
  }

  /** Once per headset frame, after the pointer has taken what is meant for the screen in VR. */
  poll(pads: Pads, gate: InputGate): void {
    if (!this.controls.length) return;
    const next = new Set<string>(); // two controls may share a key
    for (const [control, code] of this.controls) {
      if (this.isActive(control, pads, gate)) { this.active.add(control); next.add(code); } else this.active.delete(control);
    }
    this.send(next);
  }

  release(): void { this.active.clear(); this.send(new Set()); }

  private isActive(control: Control, pads: Pads, gate: InputGate): boolean {
    const [hand, what] = CONTROLS[control] ?? [];
    if (!hand || what === undefined) return false;
    const pad = pads[hand];
    if (typeof what === 'number') return !!pad?.buttons[what]?.pressed && !gate.hides(hand, what);
    const [axis, sign] = AXES[what];
    return (pad?.axes[axis] ?? 0) * sign > (this.active.has(control) ? RELEASE : PRESS) && !gate.hides(hand, 'stick');
  }

  private send(next: Set<string>): void {
    const before = this.down;
    this.down = next;
    for (const code of before) if (!next.has(code)) this.fire('keyup', code);
    for (const code of next) if (!before.has(code)) this.fire('keydown', code);
  }

  private fire(type: 'keydown' | 'keyup', code: string): void {
    const { document: doc, KeyboardEvent } = this.win;
    if (/^(Mouse\d|Wheel)$/.test(code)) return this.mouse(type === 'keydown', code);
    const shiftKey = this.down.has('ShiftLeft') || this.down.has('ShiftRight');
    (doc.activeElement ?? doc.body).dispatchEvent(new KeyboardEvent(type, { ...describeKey(code), shiftKey, bubbles: true, cancelable: true, composed: true }));
  }

  /** For the element that has the mouse: outside play nobody does, and the ray is the mouse. */
  private mouse(down: boolean, code: string): void {
    const { document: doc, MouseEvent, WheelEvent } = this.win;
    const to = doc.pointerLockElement ?? (down ? null : doc.body); // a button that was let go is let go in any case
    const init = { bubbles: true, cancelable: true, composed: true };
    if (code === 'Wheel') { if (down) to?.dispatchEvent(new WheelEvent('wheel', { ...init, deltaY: 100 })); return; }
    const button = Number(code.at(-1));
    to?.dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { ...init, button, buttons: down ? [1, 4, 2][button] ?? 0 : 0 }));
  }
}
