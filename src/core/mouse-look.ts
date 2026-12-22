// Controllers → mouse, for first-person pages that aim with the mouse and know nothing about gamepads.
// The right controller points, and the page gets the mouse moves that turn its own view there; the player's head and
// body stay where they are, so aiming never turns the world. The right stick turns the body, in steps.
import type { Quaternion } from 'three';

export interface MouseLook {
  /** How far the page turns its view for one pixel of the mouse, radians. Needn't be exact: the page's camera is watched. */
  turn: number;
  /** One turn of the body with the stick, degrees. */
  step?: number;
  /**
   * Third-person pages: the right stick turns the page's camera, this many radians a second at most, and raises and lowers it.
   * The player looks around freely, and shots go where the head looks: the page's camera is the eye by the time it shoots.
   */
  look?: number;
  /** With `look`: the code of `keys` that takes aim. The crosshair is shown while it is held. */
  sight?: string;
  /** CSS selector of what gets the mouse when VR starts, for pages without a menu, where a click on the picture starts the game. */
  takes?: string;
}

const STEP = 30;
const CORRECT = 0.12; // share of the remaining error sent with each frame, over the hand's own moves
const SETTLE = 3; // frames for the page to place its camera after it has taken the mouse
const JUMP = 0.1; // radians: the page has put the player somewhere else
const DRIFT = 0.03;
const PRESS = 0.6, RELEASE = 0.3;
const MAX_PITCH = 1.4;

export interface Angles { yaw: number; pitch: number }

export function wrap(a: number): number { return a - 2 * Math.PI * Math.round(a / (2 * Math.PI)); }

/** Where something looks along its -Z. */
export function anglesOf(q: Pick<Quaternion, 'x' | 'y' | 'z' | 'w'>): Angles {
  const { x, y, z, w } = q;
  return anglesOfRay([-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))]);
}
export function anglesOfRay([x, y, z]: readonly [number, number, number]): Angles {
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)) };
}

export class MouseAim {
  /** Where the player's body faces in the scene, radians; null: where the page's camera does. */
  heading: number | null = null;
  private frames = 0;
  /** the page's view when it last had the mouse */
  private last = 0;
  private hand: Angles | null = null;
  private rest = { x: 0, y: 0 };
  private armed = false;

  constructor(private readonly options: MouseLook, private readonly move: (x: number, y: number) => void) {}

  /**
   * Once per headset frame, before the page's. `view`: the page's camera; `ray`: the controller, relative to the body;
   * `stick`: the turning stick; `locked`: the page has the mouse.
   */
  poll(view: Angles, ray: Angles | null, stick: { x: number; y: number }, locked: boolean): void {
    if (!locked) {
      this.frames = 0;
      this.hand = null;
      if (this.heading !== null && Math.abs(wrap(view.yaw - this.last)) > DRIFT) this.heading = null; // a menu with a view of its own
      return;
    }
    if (++this.frames <= SETTLE) return;
    if (this.heading === null || (this.frames === SETTLE + 1 && Math.abs(wrap(view.yaw - this.last)) > JUMP)) this.heading = view.yaw;
    this.last = view.yaw;
    this.turn(stick);
    if (!ray) { this.hand = null; return; }
    const to = { yaw: this.heading + ray.yaw, pitch: Math.max(-MAX_PITCH, Math.min(MAX_PITCH, ray.pitch)) };
    const from = this.hand ?? to;
    this.hand = to;
    this.send(wrap(to.yaw - from.yaw) + wrap(to.yaw - view.yaw) * CORRECT, to.pitch - from.pitch + (to.pitch - view.pitch) * CORRECT);
  }

  private turn({ x, y }: { x: number; y: number }): void {
    if (Math.abs(x) < RELEASE) this.armed = true;
    if (!this.armed || Math.abs(x) < PRESS || Math.abs(x) < Math.abs(y)) return;
    this.armed = false;
    this.heading = wrap(this.heading! - (Math.sign(x) * (this.options.step ?? STEP) * Math.PI) / 180);
  }

  /** A mouse moves by whole pixels: what is left goes with the next move. */
  private send(yaw: number, pitch: number): void {
    const x = this.rest.x - yaw / this.options.turn, y = this.rest.y - pitch / this.options.turn;
    const [px, py] = [Math.round(x), Math.round(y)];
    this.rest = { x: x - px, y: y - py };
    if (px || py) this.move(px, py);
  }
}

const DEADZONE = 0.15;
const RISE = 0.5; // of the speed of turning
const LONGEST = 0.05; // seconds: after a hitch the view must not leap

/** The stick as a mouse that turns the camera behind the player. */
export class StickLook {
  private rest = { x: 0, y: 0 };
  private last: number | null = null;

  constructor(private readonly options: MouseLook, private readonly move: (x: number, y: number) => void) {}

  /** Once per headset frame, before the page's. `now`: ms. */
  poll(stick: { x: number; y: number }, now: number): void {
    const dt = this.last === null ? 0 : Math.min(LONGEST, (now - this.last) / 1000);
    this.last = now;
    const way = (dt * (this.options.look ?? 0)) / this.options.turn;
    const x = this.rest.x + curve(stick.x) * way, y = this.rest.y - curve(stick.y) * way * RISE; // up: the camera rises and looks down
    const [px, py] = [Math.round(x), Math.round(y)];
    this.rest = { x: x - px, y: y - py };
    if (px || py) this.move(px, py);
  }
}

/** Slow near the middle, nothing at rest. */
function curve(v: number): number {
  const a = Math.max(0, Math.abs(v) - DEADZONE) / (1 - DEADZONE);
  return Math.sign(v) * a * a;
}

/** The browser gives the mouse to a page only after a real click, and in a headset there is none: during a session the page gets it from us. */
export class PointerLock {
  /** What has the mouse during a session. */
  element: Element | null = null;
  private readonly native: () => Element | null;
  private active = false;

  constructor(private readonly win: Window & typeof globalThis) {
    const { document: doc, Element, Document } = win;
    const getter = Object.getOwnPropertyDescriptor(Document.prototype, 'pointerLockElement')?.get;
    this.native = () => (getter?.call(doc) as Element | null | undefined) ?? null;
    const self = this;
    const request = Element.prototype.requestPointerLock, exit = doc.exitPointerLock;
    Element.prototype.requestPointerLock = function (this: Element, ...args: []) {
      if (!self.active) return request.apply(this, args);
      self.set(this);
      return Promise.resolve();
    } as typeof request;
    doc.exitPointerLock = () => { if (self.active) self.set(null); else exit.call(doc); };
    Object.defineProperty(doc, 'pointerLockElement', { configurable: true, get: () => (self.active ? self.element : self.native()) });
  }

  /** `takes`: what gets the mouse if nothing has it yet. */
  start(takes?: string): void {
    const own = this.native();
    this.element = own ?? (takes ? this.win.document.querySelector(takes) : null);
    this.active = true;
    if (this.element && !own) this.tell();
    if (own) this.win.Document.prototype.exitPointerLock.call(this.win.document); // the page keeps it, the mouse is free
  }

  /** The page learns that it has lost the mouse, as after Escape. */
  stop(): void {
    if (!this.active) return;
    this.active = false;
    const had = this.element;
    this.element = null;
    if (had) this.tell();
  }

  move(x: number, y: number): void {
    this.element?.dispatchEvent(new this.win.MouseEvent('mousemove', { movementX: x, movementY: y, bubbles: true, cancelable: true, composed: true, view: this.win }));
  }

  private set(element: Element | null): void {
    if (this.element === element) return;
    this.element = element;
    this.win.setTimeout(() => this.tell());
  }
  private tell(): void { this.win.document.dispatchEvent(new this.win.Event('pointerlockchange', { bubbles: true })); }
}
