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
  /** The hand aims, and the stick turns the body evenly, this many radians a second at most: around a hero steps would only confuse. */
  glide?: number;
  /** Pulled back, the turning stick does something else for the page: no turning about. */
  keepsBack?: boolean;
  /** With `look`: the stick steers what flies. Up is up, as fast as to the sides. */
  flies?: boolean;
  /**
   * With `look`: as on a monitor, shots go where the page's own camera looks, and the stick is the mouse: up looks up. The crosshair is
   * always there, on the point where they go: the player's view stays level and would not show how high the page's camera looks.
   */
  aims?: boolean;
  /**
   * The code of `keys` that takes aim. First person: while it is held, the hand is steadied more, and with `handCamera` the sight
   * of the weapon stands before each eye, on the point where shots go. With `look`: the crosshair is shown while it is held.
   */
  sight?: string;
  /** CSS selector of what gets the mouse when VR starts, for pages without a menu, where a click on the picture starts the game. */
  takes?: string;
}

const STEP = 30;
const CORRECT = 0.12; // share of the remaining error sent with each frame, over the hand's own moves
const SIGHT_CORRECT = 0.2; // while the player takes aim: pages then turn less for the same mouse, and the view would trail behind
const LEAST = 0.01; // pixels
const SETTLE = 3; // frames for the page to place its camera after it has taken the mouse
const JUMP = 0.1; // radians: the page has put the player somewhere else
const DRIFT = 0.03;
const PRESS = 0.6, RELEASE = 0.3;
const HOLD = 380, REPEAT = 200; // ms: held, the stick goes on turning, step by step
const BEHIND = 0.85; // pulled all the way back: about face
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

// A hand held out in the air never rests: it trembles by a few tenths of a degree and drifts. The slower it points, the more
// of that is left out; a fast move goes through almost as it is (the "1 euro" filter by Casiez, Roussel and Vogel).
const REST_HZ = 0.9; // cut-off for a hand at rest
const SIGHT_HZ = 0.5; // the same while the player takes aim
const HZ_PER_SPEED = 14; // more for each radian a second
const SPEED_HZ = 1.5; // cut-off for the speed itself, or the trembling would count as a move
const LOST = 0.25; // seconds without the hand: what it did before says nothing any more

export class SteadyHand {
  private raw: Angles | null = null;
  private out: Angles = { yaw: 0, pitch: 0 };
  private speed: Angles = { yaw: 0, pitch: 0 };

  reset(): void { this.raw = null; }

  /** `dt`: seconds since the last time; `amount`: 0 lets everything through, 1 is usual, more is steadier; `sight`: the player takes aim. */
  poll(ray: Angles, dt: number, amount: number, sight = false): Angles {
    const { raw, out, speed } = this;
    this.raw = ray;
    if (!raw || amount <= 0 || dt > LOST) {
      this.speed = { yaw: 0, pitch: 0 };
      return this.out = ray;
    }
    if (dt <= 0) return out;
    const k = share(SPEED_HZ, dt);
    this.speed = { yaw: speed.yaw + (wrap(ray.yaw - raw.yaw) / dt - speed.yaw) * k, pitch: speed.pitch + ((ray.pitch - raw.pitch) / dt - speed.pitch) * k };
    // One cut-off for both ways, or a slanting move would bend.
    const a = share(((sight ? SIGHT_HZ : REST_HZ) + HZ_PER_SPEED * Math.hypot(this.speed.yaw, this.speed.pitch)) / amount, dt);
    return this.out = { yaw: wrap(out.yaw + wrap(ray.yaw - out.yaw) * a), pitch: out.pitch + (ray.pitch - out.pitch) * a };
  }
}
/** How much of the way to the new value a low-pass filter goes in `dt`. */
function share(hz: number, dt: number): number { return 1 - Math.exp(-2 * Math.PI * hz * dt); }

const BACK = 1200; // ms
const PROBE = 1600; // ms at most
const PROBE_TURN = 0.15; // radians to each side
const PROBE_STEP = 70; // ms
const PROBE_SLOW = 200; // the same for cameras that follow the mouse late

/**
 * Where the page has to look while it is found out whether it shows its hero: a little to the left and to the right. The player's view does
 * not turn with it. Until then the hand must not aim: held low, as people do, it would take the camera behind a hero up to the ceiling.
 */
export class Probe {
  private from: number | null = null;
  /** Null: the hand may aim. `sure`: it is known; `pitch`: how high the page looked before. */
  poll(sure: boolean, pitch: number, now: number): Angles | null {
    const t = now - (this.from ??= now);
    if (sure || t > PROBE) { this.from = -Infinity; return null; }
    return { yaw: Math.floor(t / (t < 6 * PROBE_STEP ? PROBE_STEP : PROBE_SLOW)) % 2 ? -PROBE_TURN : PROBE_TURN, pitch };
  }
}

export class MouseAim {
  /** Where the player's body faces in the scene, radians; null: where the page's camera does. */
  heading: number | null = null;
  /** How high the page looked before the hand aimed. */
  level: number | null = null;
  private frames = 0;
  /** the page's view when it last had the mouse */
  private last = 0;
  private hand: Angles | null = null;
  private readonly steady = new SteadyHand();
  private time = 0;
  private rest = { x: 0, y: 0 };
  private armed = false;
  private again = 0;
  /** The body has just turned about. */
  onAbout: (() => void) | null = null;

  constructor(readonly options: MouseLook, private readonly move: (x: number, y: number) => void) {}

  /**
   * Once per headset frame, before the page's. `view`: the page's camera; `ray`: the controller, relative to the body;
   * `stick`: the turning stick; `locked`: the page has the mouse; `now`: ms; `steady`: see `SteadyHand`; `sight`: the player takes aim;
   * `bend`: where the page's camera has to look for the player to see its middle where the hand points.
   */
  poll(view: Angles, ray: Angles | null, stick: { x: number; y: number }, locked: boolean, now: number, steady = 1, sight = false, bend: (to: Angles, heading: number, level: number) => Angles = (to) => to): void {
    const dt = (now - this.time) / 1000;
    this.time = now;
    if (!locked) {
      this.frames = 0;
      this.letGo();
      if (this.heading !== null && Math.abs(wrap(view.yaw - this.last)) > DRIFT) this.heading = null; // a menu with a view of its own
      return;
    }
    if (++this.frames <= SETTLE) return;
    if (this.heading === null || (this.frames === SETTLE + 1 && Math.abs(wrap(view.yaw - this.last)) > JUMP)) this.heading = view.yaw;
    this.level ??= view.pitch;
    this.last = view.yaw;
    this.turn(stick, now, Math.min(LONGEST, dt));
    if (!ray) return this.letGo();
    const held = this.steady.poll(ray, dt, steady, sight); // the hand only: a turn of the body is sharp
    const to = bend({ yaw: this.heading + held.yaw, pitch: Math.max(-MAX_PITCH, Math.min(MAX_PITCH, held.pitch)) }, this.heading, this.level);
    const from = this.hand ?? to;
    this.hand = to;
    const k = sight ? SIGHT_CORRECT : CORRECT;
    this.send(wrap(to.yaw - from.yaw) + wrap(to.yaw - view.yaw) * k, to.pitch - from.pitch + (to.pitch - view.pitch) * k);
  }

  private letGo(): void {
    this.hand = null;
    this.steady.reset();
  }

  private turn({ x, y }: { x: number; y: number }, now: number, dt: number): void {
    const { glide } = this.options, side = Math.abs(x) >= Math.abs(y);
    if (Math.hypot(x, y) < RELEASE) { this.armed = true; this.again = 0; }
    if (this.armed && !this.options.keepsBack && y > BEHIND && Math.abs(x) < RELEASE) {
      this.armed = false;
      this.heading = wrap(this.heading! + Math.PI);
      return this.onAbout?.();
    }
    if (glide) { if (side) this.heading = wrap(this.heading! - curve(x) * glide * dt); return; }
    if (Math.abs(x) < PRESS || !side || !(this.armed || (this.again && now >= this.again))) return;
    this.again = now + (this.armed ? HOLD : REPEAT);
    this.armed = false;
    this.heading = wrap(this.heading! - (Math.sign(x) * (this.options.step ?? STEP) * Math.PI) / 180);
  }

  /** In parts of a pixel: a whole one can be a tenth of a degree, and the crosshair would hop. The smallest moves wait for the next. */
  private send(yaw: number, pitch: number): void {
    const x = this.rest.x - yaw / this.options.turn, y = this.rest.y - pitch / this.options.turn;
    const go = Math.hypot(x, y) >= LEAST;
    this.rest = go ? { x: 0, y: 0 } : { x, y };
    if (go) this.move(x, y);
  }
}

const DEADZONE = 0.15;
const RISE = 0.5; // of the speed of turning
const LONGEST = 0.05; // seconds: after a hitch the view must not leap

/** The stick as a mouse that turns the camera behind the player. */
export class StickLook {
  private rest = { x: 0, y: 0 };
  private last: number | null = null;

  constructor(readonly options: MouseLook, private readonly move: (x: number, y: number) => void) {}

  private to: Angles | null = null;
  private until = 0;

  /** Turns the page's view back to where it looked before a hand aimed with it. In steps: many cameras follow the mouse late. */
  back(to: Angles, now: number): void { this.to = to; this.until = now + BACK; }
  /** Until then the player's view must not turn with the page's. */
  get goesBack(): boolean { return !!this.to; }

  /** Once per headset frame, before the page's. `now`: ms; `view`: where the page's camera looks. */
  poll(stick: { x: number; y: number }, now: number, view?: Angles): void {
    const dt = this.last === null ? 0 : Math.min(LONGEST, (now - this.last) / 1000);
    this.last = now;
    if (this.to && view) {
      if (now > this.until || Math.hypot(stick.x, stick.y) > PRESS) this.to = null;
      else this.move((-wrap(this.to.yaw - view.yaw) * CORRECT) / this.options.turn, (-(this.to.pitch - view.pitch) * CORRECT) / this.options.turn);
    }
    const way = (dt * (this.options.look ?? 0)) / this.options.turn;
    const x = this.rest.x + curve(stick.x) * way, y = this.rest.y + curve(stick.y) * way * (this.options.flies ? 1 : this.options.aims ? RISE : -RISE); // without a crosshair up means: the camera rises and looks down
    const [px, py] = [Math.round(x), Math.round(y)];
    this.rest = { x: x - px, y: y - py };
    if (px || py) this.move(px, py);
  }
}

/** Slow near the middle, nothing at rest. */
export function curve(v: number): number {
  const a = Math.max(0, Math.abs(v) - DEADZONE) / (1 - DEADZONE);
  return Math.sign(v) * a * a;
}

/** The browser gives the mouse to a page only after a real click, and in a headset there is none: during a session the page gets it from us. */
export class PointerLock {
  /** What has the mouse during a session. */
  element: Element | null = null;
  /** Gives the page its own functions back. */
  private restore: (() => void) | null = null;
  /** The page had put something of its own in the place of the browser's. */
  get ownWay(): boolean { return !!this.restore; }
  private active = false;
  /** The page had it during this session. */
  had = false;
  /** The page has asked for it at some time, also before the session. */
  wanted = false;

  /** The page itself lets go of it now. */
  onLeave: (() => void) | null = null;

  /** The page has it without having asked, see `lend`. */
  lent = false;

  /** The page listens to whether it has it: it will take it at a click. */
  cares = false;

  /** What the page wanted to catch the mouse with when the browser said no, and it has not changed its mind since. */
  refused: Element | null = null;
  private asked: Element | null = null;
  /** The page has it, though it wanted to give it back at once, see `grant`. */
  kept = false;
  private granting = false;
  /** The headset has it, no longer the browser. */
  private started = false;
  /** What has the mouse as the browser sees it, and how to let go of it there. */
  private browser: { has: () => Element | null; exit: () => void } = { has: () => null, exit: () => {} };

  /** `pointer`: the page is told about its moves as a browser does it, with events of the pointer, too. */
  constructor(private readonly win: Window & typeof globalThis, private readonly pointer = false) {
    const { document: doc, Element, Document } = win;
    // The page may put something of its own there later: a game that has put itself into a frame hands the mouse of the window on to it.
    const theirs = () => Object.getOwnPropertyDescriptor(Document.prototype, 'pointerLockElement')?.get, browsers = theirs();
    const self = this;
    const listen = doc.addEventListener;
    doc.addEventListener = function (this: Document, type: string, ...rest: [never, never]) {
      if (type === 'pointerlockchange') self.cares = true;
      return listen.call(this, type, ...rest);
    } as typeof listen;
    const request = Element.prototype.requestPointerLock, exit = doc.exitPointerLock;
    Element.prototype.requestPointerLock = function (this: Element, ...args: []) {
      self.wanted = true;
      if (!self.active) { self.asked = this; self.refused = null; return request.apply(this, args); }
      self.set(this);
      return Promise.resolve();
    } as typeof request;
    listen.call(doc, 'pointerlockerror', () => { if (!self.started) self.refused = self.asked; });
    listen.call(doc, 'pointerlockchange', () => { self.refused = null; });
    const leave = () => {
      if (self.granting && self.element) { self.kept = true; return; }
      self.refused = null;
      if (self.active) { if (self.element) self.onLeave?.(); self.set(null); } else (Document.prototype.exitPointerLock ?? exit).call(win.document);
    };
    doc.exitPointerLock = this.leave = leave;
    const get = () => (self.active ? self.element : ((theirs()?.call(win.document) as Element | null | undefined) ?? null));
    Object.defineProperty(doc, 'pointerLockElement', { configurable: true, get });
    // The browser takes the mouse away while VR starts: another window comes to the front, or a page has asked twice in a row and is
    // without it for a moment. Many games stop there, as after Escape. From the start on only our own word counts.
    win.addEventListener('pointerlockchange', (e) => {
      if (!this.active || !e.isTrusted || this.ownWay) return;
      const now = this.browser.has();
      if (this.element || !now) return e.stopImmediatePropagation();
      this.element = now; // asked for before the start, granted after it
      this.had = true;
      if (this.started) this.browser.exit();
    }, true);
    this.browsers = () => {
      const own = Object.getOwnPropertyDescriptor(doc, 'pointerLockElement'), exit = Object.getOwnPropertyDescriptor(doc, 'exitPointerLock')?.value === leave ? Document.prototype.exitPointerLock : doc.exitPointerLock;
      const has = own && own.get !== get ? () => (own.get ? own.get.call(doc) : own.value) : () => theirs()?.call(doc);
      return { has: () => (has() as Element | null | undefined) ?? null, exit: () => exit.call(doc) };
    };
    const ask = Element.prototype.requestPointerLock;
    this.takeOver = () => {
      const { document: doc } = win; // a frame may have got another one since, in the same window
      if (theirs() === browsers && Object.getOwnPropertyDescriptor(doc, 'pointerLockElement')?.get === get) return null; // a page that only wraps the request still ends up here
      const places = [[Element.prototype, 'requestPointerLock', { configurable: true, writable: true, value: ask }], [doc, 'exitPointerLock', { configurable: true, writable: true, value: leave }], [doc, 'pointerLockElement', { configurable: true, get }]] as const;
      const before = places.map(([o, k]) => Object.getOwnPropertyDescriptor(o, k));
      for (const [o, k, d] of places) Object.defineProperty(o, k, d);
      return () => places.forEach(([o, k], i) => { const d = before[i]; if (d) Object.defineProperty(o, k, d); else delete (o as unknown as Record<string, unknown>)[k]; });
    };
  }
  /** Puts ours in the place of what the page has put there. */
  private readonly leave: () => void;
  private readonly takeOver: () => (() => void) | null;

  private readonly browsers: () => PointerLock['browser'];

  /** VR is being started: what the page has now it keeps, whatever the browser does until the headset is there. */
  hold(): void {
    if (this.active) return;
    this.browser = this.browsers();
    const own = this.win.document.pointerLockElement;
    this.restore = this.takeOver();
    this.element = own;
    this.active = true;
    this.had = !!own;
  }

  /** `takes`: what gets the mouse if nothing has it yet. */
  start(takes?: string): void {
    this.hold();
    this.started = true;
    this.had = !!this.element;
    if (!this.element && takes && (this.element = this.win.document.querySelector(takes))) { this.had = true; this.tell(); }
    if (this.browser.has()) this.browser.exit(); // the page keeps it, the mouse is free
  }

  /** The page learns that it has lost the mouse, as after Escape. If VR has not come about, it may still have it. */
  stop(): void {
    if (!this.active) return;
    this.active = this.started = false;
    this.restore?.();
    this.restore = null;
    const had = this.element;
    this.element = null;
    this.lent = this.kept = false;
    if (had && this.browser.has() !== had) this.tell();
  }

  /**
   * The browser gives the mouse only soon after a click. A page that asked at the end of a long load plays on without it, and many of them
   * then neither turn nor pause, not even with a gamepad. A session has no such limit: the page gets what it asked for.
   * Some have noted the refusal and give back at once what comes later. They have it all the same, until they let go of it at another time.
   */
  grant(): boolean {
    const { refused } = this;
    if (!this.active || this.element || !refused?.isConnected) return false;
    this.refused = null;
    this.set(refused, true);
    return true;
  }

  move(x: number, y: number): void {
    const { element, win } = this, init = { bubbles: true, cancelable: true, composed: true, view: win };
    if (!element) return;
    const events = this.pointer ? [new win.PointerEvent('pointermove', { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true })] : [];
    for (const e of [...events, new win.MouseEvent('mousemove', init)]) {
      Object.defineProperties(e, { movementX: { value: x }, movementY: { value: y } }); // the event itself would drop the parts of a pixel
      element.dispatchEvent(e);
    }
  }

  /**
   * On a computer with a touch screen a page may have made up its mind while it was loading: it never asks for the mouse, though it listens to
   * whether it has it. Then it gets it all the same. That says nothing about its menus: it won't ask again after one.
   */
  lend(element: Element | null): void {
    if (!this.active || this.element || !element) return;
    const { had } = this;
    this.set(element);
    this.had = had;
    this.lent = true;
  }

  /** As Escape does it. False: the page did not have it, or counts itself as one that has not: there Escape is a key like any other. */
  letGo(): boolean {
    if (!this.active || !this.element) return false;
    const { kept } = this;
    this.set(null);
    return !kept;
  }

  private set(element: Element | null, granted = false): void {
    if (this.element === element && !this.kept) return; // who gave it back and asks again waits for the answer
    this.element = element;
    this.lent = this.kept = false;
    this.had ||= !!element;
    this.win.setTimeout(() => {
      this.granting = granted && this.element === element;
      try { this.tell(); } finally { this.granting = false; }
    });
  }
  private tell(): void { this.win.document.dispatchEvent(new this.win.Event('pointerlockchange', { bubbles: true })); }
}
