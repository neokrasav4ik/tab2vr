// Pages that turn their view while the mouse drags the picture, and never catch the mouse: the right stick is that drag. Which button they want,
// which way they turn and how far for a pixel is learnt while the player tries it. A page that does not turn gets no further presses.
import { curve, wrap } from './mouse-look';

const DEADZONE = 0.25;
const TRY = 0.45; // px a ms, while nothing is known yet
const LEAST = 90, ENOUGH = 260; // px: a turn before that may be a click or a sway; and by then a page that turns has begun to
const LATE = 600; // ms: some views follow the mouse slowly
const TURNED = 0.05; // radians
const GAIN = 0.005; // radians a pixel, until it has been measured
const GAINS = [0.0008, 0.03] as const;
const WINDOW = 350; // ms: a view that follows slowly keeps up with the mouse by then
const FAR = 3000; // px: a mouse has to be lifted some time

export type DragMove = { do: 'down' | 'move' | 'up'; button: 0 | 2; dx: number };

export class DragTurn {
  /** The page turns its view that way. */
  works = false;
  /** It does not, with neither button. */
  deaf = false;
  private button: 0 | 2 = 0;
  /** which way the view goes when the mouse goes right: 1 is left, as angles go */
  private way = -1;
  private gain = GAIN;
  private time = 0;
  private held: { button: 0 | 2; x: number; path: number; since: number; yaw: number; turned: number } | null = null;
  private mark: { path: number; turned: number; at: number; way: number; fresh: boolean } | null = null;

  /** The try told nothing, and the mouse has been brought back to where it was taken: only the button is still down. */
  private back = false;

  get holds(): boolean { return this.held !== null; }

  /**
   * Once per headset frame. `may`: the stick has nothing else to do here, nor is the button held by the player. `alone`: nothing else turns the
   * view. `speed`: radians a second at most.
   */
  poll(stick: number, yaw: number, may: boolean, alone: boolean, speed: number, now: number): DragMove | null {
    const dt = Math.min(50, Math.max(0, now - this.time)), { held } = this;
    this.time = now;
    if (!may || Math.abs(stick) < DEADZONE || !(this.works || (alone && !this.deaf)) || (held && Math.abs(held.x) > FAR)) return this.leave();
    if (!held) {
      this.held = { button: this.button, x: 0, path: 0, since: now, yaw, turned: 0 };
      this.mark = null;
      return { do: 'down', button: this.button, dx: 0 };
    }
    held.turned += wrap(yaw - held.yaw);
    held.yaw = yaw;
    if (this.back || (!this.works && this.judge(held, now))) return this.leave();
    if (this.works) this.measure(held, Math.sign(stick), alone, now);
    const dx = this.works ? (-curve(stick) * speed * dt) / 1000 / (this.way * this.gain) : Math.sign(stick) * TRY * dt;
    held.x += dx;
    held.path += Math.abs(dx);
    return { do: 'move', button: held.button, dx };
  }

  /** The end of a drag. What a try has moved instead of the view, a gun for one, goes back first. */
  private leave(): DragMove | null {
    const { held } = this;
    if (!held || this.works || this.back || !held.x) return this.stop();
    this.back = true;
    return { do: 'move', button: held.button, dx: -held.x };
  }

  /** The button goes up at once. */
  stop(): DragMove | null {
    const { held } = this;
    if (!held) return null;
    this.held = this.mark = null;
    this.back = false;
    return { do: 'up', button: held.button, dx: 0 };
  }

  /** True: this button does nothing, or it was not to be told. */
  private judge(held: { x: number; turned: number; since: number }, now: number): boolean {
    const far = Math.abs(held.x);
    if (far >= LEAST && Math.abs(held.turned) > TURNED) {
      this.works = true;
      this.way = Math.sign(held.turned / held.x);
      return false;
    }
    if (far < ENOUGH || now - held.since < LATE) return false;
    if (this.button === 0) this.button = 2; else this.deaf = true;
    return true;
  }

  private measure(held: { path: number; turned: number }, way: number, alone: boolean, now: number): void {
    const { mark } = this;
    if (!alone || !mark || mark.way !== way) { this.mark = alone ? { path: held.path, turned: held.turned, at: now, way, fresh: true } : null; return; }
    if (now - mark.at < WINDOW) return;
    const path = held.path - mark.path, turned = Math.abs(held.turned - mark.turned);
    this.mark = { path: held.path, turned: held.turned, at: now, way, fresh: false };
    if (mark.fresh || path < 5 || turned < 0.01) return; // it has only begun to follow, or stands still for a reason of its own
    this.gain = Math.min(GAINS[1], Math.max(GAINS[0], (this.gain + turned / path) / 2));
  }
}

/** Sends it to the page as a mouse would. */
export class DragSender {
  private at: { el: Element; x: number; y: number } | null = null;
  constructor(private readonly win: Window & typeof globalThis) {}

  /** `find`: what is dragged, and where it is taken. */
  send(move: DragMove, find: () => { el: Element; x: number; y: number } | null): void {
    if (move.do === 'down') this.at = find();
    const { at, win } = this;
    if (!at) return;
    at.x += move.dx;
    const held = move.do === 'up' ? 0 : move.button === 2 ? 2 : 1;
    const init: PointerEventInit = {
      bubbles: true, cancelable: true, composed: true, view: win, clientX: at.x, clientY: at.y, screenX: at.x, screenY: at.y, button: move.do === 'move' ? 0 : move.button, buttons: held,
      movementX: move.dx, movementY: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true,
    };
    const el = at.el.isConnected ? at.el : win.document.documentElement;
    el.dispatchEvent(new win.PointerEvent('pointer' + move.do, move.do === 'move' ? { ...init, button: -1 } : init));
    el.dispatchEvent(new win.MouseEvent('mouse' + move.do, init));
    if (move.do === 'up') this.at = null;
  }
}
