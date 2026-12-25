// Controller rays pointing at the screen in VR: trigger = mouse button, stick = scrolling and sliders, B = close.
import { InputGate, type Hand, type Pads } from './input';
import { PagePointer } from './page-pointer';
import type { FlatScreen, Ray, ScreenHit } from './flat-screen';

/**
 * off: the game has the controllers; menu: the page shows a menu, only what does something there is taken from the game: presses on its
 * buttons, a stick over a slider or over a list that is longer than its window;
 * page: the ray is a mouse for the whole page; settings: only our own settings can be pressed.
 */
const HUD_PART = 0.2; // of the window
const DWELL_MS = 150, FIRED_MS = 500;
/** hud: the game goes on, its mouse is free, and what it shows over its picture can be clicked. */
export type LaserMode = 'off' | 'hud' | 'menu' | 'page' | 'settings';
export interface Laser { hit: ScreenHit; pressed: boolean }

const LOOK_MS = 50; // how often to check what is under the ray
const REPEAT_FIRST_MS = 350, REPEAT_MS = 70;
const SCROLL_SPEED = 900; // px per second
const DEAD_ZONE = 0.5;
const SETTLE_MS = 700; // after the last step of a slider
const TRIGGER = 0, STICK = 3, B = 5;

/** Turns a held stick into steps: one at once, then a pause, then a quick series. */
export class Repeater {
  private direction = 0;
  private next = 0;
  /** After reset the stick has to return to the centre first. */
  private armed = false;
  reset(): void { this.armed = false; this.direction = 0; }
  poll(value: number, now: number): number {
    const d = Math.abs(value) > DEAD_ZONE ? Math.sign(value) : 0;
    if (!d) { this.armed = true; this.direction = 0; return 0; }
    if (!this.armed) return 0;
    if (d !== this.direction) { this.direction = d; this.next = now + REPEAT_FIRST_MS; return d; }
    if (now < this.next) return 0;
    this.next = now + REPEAT_MS;
    return d;
  }
}

export function rayOf(frame: XRFrame, source: XRInputSource, space: XRReferenceSpace): Ray | null {
  const m = frame.getPose(source.targetRaySpace, space)?.transform.matrix;
  return m ? { origin: [m[12]!, m[13]!, m[14]!], dir: [-m[8]!, -m[9]!, -m[10]!] } : null;
}

export class LaserPointer {
  mode: LaserMode = 'off';
  clicks = 0;
  private hand: Hand = 'right';
  private readonly page: PagePointer;
  private readonly held: Record<Hand, boolean> = { left: false, right: false };
  private closeHeld = false;
  private at: { x: number; y: number } | null = null;
  private under: Element | null = null;
  private control: Element | null = null;
  private lookedAt = -Infinity;
  private polledAt = 0;
  private readonly steps = new Repeater();
  private nudgedAt = -Infinity;
  private controlAt = 0;
  private firedAt = -Infinity;

  constructor(private readonly win: Window & typeof globalThis, private readonly gate: InputGate, private readonly on: { close(): void; changed(): void; barShift(): number; onBar(x: number, y: number): boolean; sheet?(el: Element): boolean; shown?(x: number, y: number): boolean }) {
    this.page = new PagePointer(win, (el) => !!on.sheet?.(el));
  }

  /** Something is being pressed or moved: the screen must keep its size and the world its scale, or the slider would slip from under the ray. */
  get adjusting(): boolean { return this.page.pressed || this.win.performance.now() - this.nudgedAt < SETTLE_MS; }

  /** What is under the ray while the page shows a menu. */
  get target(): { el: Element; x: number; y: number } | null {
    return this.mode === 'menu' && this.at && this.under ? { el: this.under, x: this.at.x * this.win.innerWidth, y: this.at.y * this.win.innerHeight } : null;
  }

  reset(): void {
    this.nudgedAt = -Infinity;
    this.page.cancel();
    this.mode = 'off';
    this.at = this.under = this.control = null;
    this.lookedAt = -Infinity;
    this.gate.all = false;
    this.steps.reset();
  }

  /** Once per headset frame, before the page reads its gamepad. */
  poll(mode: LaserMode, screen: FlatScreen | null, rays: Partial<Record<Hand, Ray>>, pads: Pads, now: number): Laser | null {
    if (mode !== this.mode) { this.reset(); this.mode = mode; }
    const full = mode === 'page' || mode === 'settings';
    this.gate.all = full;

    const down = { left: isDown(pads.left, TRIGGER), right: isDown(pads.right, TRIGGER) };
    const pressed = (h: Hand) => down[h] && !this.held[h];
    const close = isDown(pads.right, B);
    const closing = close && !this.closeHeld;
    const edges = { left: pressed('left'), right: pressed('right') };
    Object.assign(this.held, down);
    this.closeHeld = close;
    const dt = Math.min(100, now - this.polledAt) / 1000;
    this.polledAt = now;
    if (mode === 'off' || !screen) return null;
    if (full && closing) { this.on.close(); return null; }

    const hits = { left: rays.left && screen.hit(rays.left), right: rays.right && screen.hit(rays.right) };
    if (!this.page.pressed) {
      // The hand that pulls the trigger takes over; so does the only one that points at the screen.
      const other: Hand = this.hand === 'left' ? 'right' : 'left';
      if (hits[other] && ((edges[other] && hits[other].inside) || !hits[this.hand] || (hits[other].inside && !hits[this.hand]!.inside))) {
        this.hand = other;
        this.at = null;
      }
    }
    const { hand } = this;
    if (mode === 'hud' && !this.page.pressed && down[hand] && !edges[hand]) { this.firedAt = now; this.leave(); return null; } // the game has the trigger
    const hit = hits[hand];
    if (!hit) { if (this.page.pressed) this.page.cancel(); else if (mode === 'hud') this.leave(); this.at = null; return null; }
    this.smooth(hit, screen);
    // Above the page's top edge is our row of buttons, which really lies on the page.
    const x = hit.x * this.win.innerWidth;
    const y = hit.y * this.win.innerHeight + (hit.y < 0 ? this.on.barShift() : 0);

    if (this.page.pressed) {
      if (down[hand]) this.page.move(null, x, y);
      else {
        this.look(hit, x, y, now);
        this.page.up(this.under, x, y);
        this.clicks++;
        this.pulse(pads[hand], 0.5);
      }
      this.on.changed();
    } else {
      if (edges[hand] || now - this.lookedAt >= LOOK_MS) {
        const before = this.control;
        this.look(hit, x, y, now);
        if (this.control && this.control !== before) this.pulse(pads[hand], 0.15);
        const lights = this.control !== before && (mode === 'settings' || hit.y < 0); // ours show at once what the ray is on
        // In a menu, moves over the scene itself would turn the game's camera.
        this.page.move((mode === 'menu' || mode === 'hud') && !this.control ? null : this.under, x, y);
        if (lights) this.on.changed();
      }
      // A trigger pulled before the ray came to a button belongs to the game.
      if (edges[hand] && this.under && (this.control || mode === 'page') && (mode !== 'hud' || this.meant(now))) {
        this.gate.capture(hand, TRIGGER);
        this.page.down(this.under, x, y);
        this.on.changed();
      }
    }
    if (mode === 'hud') return this.control || this.page.pressed ? { hit, pressed: this.page.pressed } : null;
    if (full || mode === 'menu') this.stick(pads, x, y, now, dt, full);
    return { hit, pressed: this.page.pressed };
  }

  private look(hit: ScreenHit, x: number, y: number, now: number): void {
    this.lookedAt = now;
    this.under = hit.inside ? this.page.pick(x, y, this.mode === 'settings' || hit.y < 0 || this.on.onBar(x, y)) : null;
    const before = this.control;
    this.control = this.page.clickable(this.under);
    if (this.mode === 'hud' && this.control && !this.page.pressed && !this.onHud(this.control, x, y)) this.control = null;
    if (this.control !== before) this.controlAt = now;
  }

  /** A button that the player sees, not the game's picture or a sheet over all of it that listens for clicks. */
  private onHud(control: Element, x: number, y: number): boolean {
    const { width, height } = control.getBoundingClientRect();
    return control.localName !== 'canvas' && width * height < this.win.innerWidth * this.win.innerHeight * HUD_PART && this.on.shown?.(x, y) !== false;
  }

  /** The hand has come to the button to press it: it does not sweep over it, and is not firing. */
  private meant(now: number): boolean { return now - this.controlAt >= DWELL_MS && now - this.firedAt >= FIRED_MS; }

  private leave(): void { this.control = null; this.page.move(null, 0, 0); }

  private stick(pads: Pads, x: number, y: number, now: number, dt: number, full: boolean): void {
    let sx = 0, sy = 0, by: Hand = 'right';
    for (const h of ['left', 'right'] as const) {
      const p = pads[h];
      if (!p || isDown(p, STICK)) continue; // pressing the stick tilts it a little
      const [px, py] = [p.axes[2] ?? 0, p.axes[3] ?? 0];
      if (Math.hypot(px, py) > Math.hypot(sx, sy)) [sx, sy, by] = [px, py, h];
    }
    const sideways = Math.abs(sx) > Math.abs(sy);
    const step = this.steps.poll(sideways ? sx : 0, now);
    const slider = step ? this.page.slider(this.under) : null;
    if (!full && (slider || (!sideways && Math.abs(sy) > DEAD_ZONE && this.under && this.page.scrolls(this.under, sy)))) this.gate.capture(by, 'stick');
    else if (!full) return;
    if (slider) { this.page.nudge(slider, step); this.nudgedAt = now; this.on.changed(); }
    if (!sideways && Math.abs(sy) > DEAD_ZONE && this.under) { this.page.scroll(this.under, x, y, sy * SCROLL_SPEED * dt); this.on.changed(); }
  }

  /** Takes the tremble out of the hand; quick moves are followed at once. */
  private smooth(hit: ScreenHit, screen: FlatScreen): void {
    const { at } = this;
    if (at) {
      const k = Math.min(1, 0.25 + Math.hypot(hit.x - at.x, hit.y - at.y) * 15);
      hit.x = at.x + (hit.x - at.x) * k;
      hit.y = at.y + (hit.y - at.y) * k;
      if (hit.inside) hit.to = screen.point(hit.x, hit.y);
    }
    this.at = { x: hit.x, y: hit.y };
  }

  private pulse(pad: Gamepad | undefined, strength: number): void {
    const motor = (pad as unknown as { hapticActuators?: Array<{ pulse?(v: number, ms: number): Promise<unknown> }> } | undefined)?.hapticActuators?.[0];
    try { motor?.pulse?.(strength, 15)?.catch?.(() => {}); } catch { /* no vibration */ }
  }
}

function isDown(pad: Gamepad | undefined, i: number): boolean { return !!pad?.buttons[i]?.pressed; }
