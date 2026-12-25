// Pictures of the controllers in VR with what each button does written beside it, and a ring for what has no button of its own.
// They are there when the game begins, when the buttons change (a hero takes off), and whenever the player looks at a controller.
import type { Choice, Part, Row } from './button-labels';
import type { Ray, Vec } from './flat-screen';
import type { Hand } from './input';

const W = 640, H = 400, RING = 640;
const FONT = '"Segoe UI", system-ui, sans-serif, "Segoe UI Emoji", "Noto Color Emoji"';
const FIRST = 11000, CHANGED = 6000; // ms
const LONGEST = 12000; // ms in front of the player at a time, whatever there is to say
const REST = 4; // … and then so many times as long without them
const LOOK = 0.3, AWAY = 0.7; // radians: the player looks at a controller, and does not aim along his look with it
const LOOK_MS = 250;

/** Where the parts are on the drawing of the right controller, seen from above; the left one is its mirror picture. */
const AT: Record<Part, [x: number, y: number]> = { upper: [72, 138], lower: [52, 178], stick: [122, 176], trigger: [92, 52], grip: [150, 262] };
const ORDER: Part[] = ['trigger', 'upper', 'lower', 'stick', 'grip'];

export function drawCard(c: HTMLCanvasElement, hand: Hand, rows: readonly Row[], fresh: boolean): void {
  c.width = W; c.height = H;
  const g = c.getContext('2d')!, right = hand === 'right', X = (x: number) => (right ? x : W - x);
  g.fillStyle = 'rgba(12,18,28,0.82)';
  g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, 28); g.fill();
  // the controller
  g.strokeStyle = '#9fb4cc'; g.fillStyle = '#26323f'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(X(right ? 72 : 128), 40, 56, 46, 16); g.fill(); g.stroke(); // trigger
  g.beginPath(); g.ellipse(X(96), 160, 72, 82, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(X(right ? 78 : 146), 226, 68, 140, 28); g.fill(); g.stroke();
  const letters: Partial<Record<Part, string>> = right ? { upper: 'B', lower: 'A' } : { upper: 'Y', lower: 'X' };
  const list = [...rows].filter((r) => r.hand === hand).sort((a, b) => ORDER.indexOf(a.part) - ORDER.indexOf(b.part)).slice(0, 9);
  const used = new Set(list.map((r) => r.part));
  for (const part of ORDER) {
    const [x, y] = AT[part];
    g.beginPath(); g.arc(X(x), y, part === 'stick' ? 24 : 16, 0, Math.PI * 2);
    g.fillStyle = used.has(part) ? '#e9f1ff' : '#46566a'; g.fill();
    if (letters[part]) { g.fillStyle = '#132033'; g.font = `700 22px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(letters[part], X(x), y + 1); }
  }
  // what they do
  const step = Math.min(58, (H - 30) / Math.max(1, list.length)), top = (H - step * list.length) / 2 + step / 2, size = Math.min(37, step * 0.64);
  list.forEach((r, i) => {
    const y = top + i * step, [px, py] = AT[r.part], lit = fresh && r.now;
    g.strokeStyle = lit ? '#ffd45e' : 'rgba(170,195,225,0.75)'; g.lineWidth = lit ? 4 : 2;
    g.beginPath(); g.moveTo(X(px + (r.part === 'stick' ? 24 : 16)), py); g.lineTo(X(196), y); g.lineTo(X(212), y); g.stroke();
    if (lit) { g.fillStyle = 'rgba(255,212,94,0.22)'; g.beginPath(); g.roundRect(right ? 212 : 10, y - step / 2 + 2, W - 222, step - 4, 10); g.fill(); }
    g.textBaseline = 'middle'; g.textAlign = right ? 'left' : 'right';
    let x = 222;
    const put = (text: string, style: string, font: string) => { g.fillStyle = style; g.font = font; g.fillText(text, X(x), y); x += g.measureText(text).width + 10; };
    put(r.icon, '#fff', `${size}px ${FONT}`);
    if (r.how) put(r.how, '#8fd0ff', `600 ${size * 0.8}px ${FONT}`);
    put(r.text, lit ? '#ffe49a' : '#fff', `600 ${size}px ${FONT}`);
  });
}

export function drawRing(c: HTMLCanvasElement, choices: readonly Choice[], at: number | null): void {
  c.width = c.height = RING;
  const g = c.getContext('2d')!, n = choices.length, m = RING / 2;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  choices.forEach((it, i) => {
    const mid = (i / n) * Math.PI * 2 - Math.PI / 2, half = Math.PI / n - 0.02, on = i === at;
    g.beginPath(); g.arc(m, m, m - 6, mid - half, mid + half); g.arc(m, m, m * 0.36, mid + half, mid - half, true); g.closePath();
    g.fillStyle = on ? 'rgba(42,109,244,0.95)' : 'rgba(12,18,28,0.82)'; g.fill();
    g.strokeStyle = on ? '#fff' : '#9fb4cc'; g.lineWidth = on ? 5 : 2; g.stroke();
    const x = m + Math.cos(mid) * m * 0.67, y = m + Math.sin(mid) * m * 0.67;
    g.fillStyle = '#fff'; g.font = `44px ${FONT}`; g.fillText(it.icon, x, y - 22);
    let size = 26;
    do g.font = `600 ${size}px ${FONT}`; while (g.measureText(it.text).width > (n > 5 ? 150 : 190) && --size > 15);
    g.fillText(it.text, x, y + 26);
  });
  g.beginPath(); g.arc(m, m, m * 0.32, 0, Math.PI * 2); g.fillStyle = 'rgba(12,18,28,0.82)'; g.fill();
  g.fillStyle = '#cfe0f5'; g.font = `40px ${FONT}`; g.fillText('🕹️', m, m - 18);
  g.font = `600 22px ${FONT}`; g.fillText(at === null ? 'tilt' : 'let go', m, m + 26);
}

const TILT = 0.55;
/** The right stick, pressed and tilted, chooses from the ring; let go, it is done. Pressed and not tilted it stays what it was. */
export class Ring {
  at: number | null = null;
  open = false;
  private since: number | null = null;
  /** `took`: what has just been chosen. */
  poll(pad: Gamepad | undefined, n: number, now: number, hidden: boolean): { took: number | null } {
    const pressed = !!pad?.buttons[3]?.pressed && n > 0;
    if (!pressed || (hidden && !this.open)) {
      const took = this.open ? this.at : null;
      this.open = false; this.at = this.since = null;
      return { took };
    }
    this.since ??= now;
    const [x, y] = [pad!.axes[2] ?? 0, pad!.axes[3] ?? 0];
    if (Math.hypot(x, y) > TILT) {
      this.open = true;
      this.at = Math.round(((Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1) * n) % n;
    }
    return { took: null };
  }
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const angle = (a: Vec, b: Vec): number => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((Math.hypot(...a) * Math.hypot(...b)) || 1))));

/** When the pictures are there, and where: in front of the player, low, or at the controllers. */
export class CardWatch {
  private until = 0;
  private looks = 0;
  private last = 0;
  private started = false;
  /** ms they have been in front of the player, less what he has had without them */
  private spent = 0;
  private full = false;
  /** The player does not want them. */
  off = false;
  fresh = false;
  /** Something has changed that the player has to know. */
  announce(now: number, ms = CHANGED): void { this.until = Math.max(this.until, now + ms); this.fresh = true; }
  poll(playing: boolean, head: { pos: Vec; dir: Vec }, rays: Partial<Record<Hand, Ray>>, now: number): 'front' | 'hands' | null {
    const dt = Math.min(100, now - this.last);
    this.last = now;
    if (this.off) { this.until = this.looks = 0; return null; }
    if (!playing) { this.looks = 0; if (this.started && this.until > now) this.until += dt; return null; }
    if (!this.started) { this.started = true; this.until = now + FIRST; }
    const at = (['left', 'right'] as const).some((h) => {
      const r = rays[h];
      return !!r && angle(sub(r.origin, head.pos), head.dir) < LOOK && angle(r.dir, head.dir) > (h === 'right' ? AWAY : 0);
    });
    this.looks = at ? Math.min(LOOK_MS + 400, this.looks + dt) : Math.max(0, this.looks - dt);
    if (this.looks > LOOK_MS) return 'hands';
    if (this.spent >= LONGEST) this.full = true;
    else if (!this.spent) this.full = false;
    if (now < this.until && !this.full) { this.spent += dt; return 'front'; }
    this.spent = Math.max(0, this.spent - dt / REST);
    this.fresh = false;
    return null;
  }
}

interface Pose { at: Vec; size: [number, number] }

/** One picture in the headset's space, however it is drawn there. */
export interface CardPicture {
  readonly canvas: HTMLCanvasElement;
  visible: boolean;
  /** Something else is on the canvas now. */
  changed(): void;
  /** A square of 1 x 1 in the middle → its place. */
  put(matrix: number[]): void;
}
/** The player's head: its matrix in the headset's space, and that space's units in a real meter. */
export interface Head { matrix: ArrayLike<number>; meter: number; near: number }

export class HandCards {
  readonly watch = new CardWatch();
  rows: Row[] = [];
  choices: Choice[] = [];
  private readonly cards: Record<'left' | 'right' | 'ring', { picture: CardPicture; key: string }>;
  /** where the cards in front hang: they do not go along with small turns of the head */
  private yaw: number | null = null;

  /** `make`: a hidden picture of this size. */
  constructor(make: (canvas: HTMLCanvasElement) => CardPicture, doc: Document, private readonly ring: Ring) {
    const card = (w: number, h: number) => ({ picture: make(Object.assign(doc.createElement('canvas'), { width: w, height: h })), key: '' });
    this.cards = { left: card(W, H), right: card(W, H), ring: card(RING, RING) };
  }

  /** Something lies below, before the player's eyes: the cards stay over it. */
  high = false;

  /** The player has opened our settings: there he can always look up what each button does. */
  asked = false;

  /** Once per headset frame, after the picture is finished. Null: there is nothing to show, and nothing to draw. */
  place(head: Head, playing: boolean, rays: Partial<Record<Hand, Ray>>, now: number): 'front' | 'hands' | 'ring' | null {
    const { matrix: e, meter } = head;
    const pos: Vec = [e[12]! / meter, e[13]! / meter, e[14]! / meter], dir: Vec = [-e[8]!, -e[9]!, -e[10]!];
    const where = this.ring.open ? 'ring' : this.asked && this.rows.length > 0 && (rays.left || rays.right) ? 'hands' : this.watch.poll(playing && this.rows.length > 0, { pos, dir }, rays, now);
    if (!where) { this.yaw = null; return null; }
    const heading = Math.atan2(-dir[0], -dir[2]), off = this.yaw === null ? 0 : Math.atan2(Math.sin(heading - this.yaw), Math.cos(heading - this.yaw));
    this.yaw = this.yaw === null ? heading : this.yaw + (Math.abs(off) > 0.35 ? off * 0.1 : 0);
    const { left, right, ring } = this.cards;
    ring.picture.visible = where === 'ring';
    left.picture.visible = right.picture.visible = where !== 'ring';
    const front = (side: number, down: number, far: number): Vec => {
      const [s, c] = [Math.sin(this.yaw!), Math.cos(this.yaw!)];
      return [pos[0] - s * far + c * side, pos[1] - down, pos[2] - c * far - s * side];
    };
    if (where === 'ring') {
      this.paint(ring, `${this.ring.at}|${this.choices.map((c) => c.icon + c.text).join()}`, (c) => drawRing(c, this.choices, this.ring.at));
      this.put(ring.picture, head, pos, { at: front(0, 0.12, 0.95), size: [0.44, 0.44] });
    } else for (const hand of ['left', 'right'] as const) {
      const card = this.cards[hand], side = hand === 'left' ? -1 : 1, ray = rays[hand], mine = this.rows.filter((r) => r.hand === hand);
      if (where === 'hands' && !ray) { card.picture.visible = false; continue; }
      this.paint(card, `${this.watch.fresh}|${mine.map((r) => r.part + r.how + r.icon + r.text + !!r.now).join()}`, (c) => drawCard(c, hand, mine, this.watch.fresh));
      const at: Vec = where === 'front' ? front(side * 0.215, this.high ? 0.08 : 0.42, 1.05) : [ray!.origin[0], ray!.origin[1] + 0.13, ray!.origin[2]];
      this.put(card.picture, head, pos, { at, size: where === 'front' ? [0.4, 0.25] : [0.3, 0.1875] });
    }
    return where;
  }

  private paint(card: { picture: CardPicture; key: string }, key: string, draw: (c: HTMLCanvasElement) => void): void {
    if (card.key === key) return;
    card.key = key;
    draw(card.picture.canvas);
    card.picture.changed();
  }

  /** Turned to face the eyes. */
  private put(picture: CardPicture, { matrix: e, meter: m, near }: Head, eye: Vec, { at, size }: Pose): void {
    const d = sub(eye, at), long = Math.hypot(...d) || 1, z: Vec = [d[0] / long, d[1] / long, d[2] / long];
    const wide = Math.hypot(z[0], z[2]) || 1, x: Vec = [z[2] / wide, 0, -z[0] / wide], y: Vec = [z[1] * x[2], z[2] * x[0] - z[0] * x[2], -z[1] * x[0]];
    // As with the screen: a near plane further away than this would cut it off.
    // It is the nearest corner that counts: beside and above the middle of the view the card is turned, and that one comes closer.
    const ahead = (v: Vec) => -(v[0] * e[8]! + v[1] * e[9]! + v[2] * e[10]!), corner = -ahead(d) - (Math.abs(ahead(x)) * size[0] + Math.abs(ahead(y)) * size[1]) / 2;
    const k = Math.max(1, (near * 1.3) / (Math.max(corner, long * 0.4) * m)), [w, h] = [size[0] * k * m, size[1] * k * m];
    picture.put([x[0] * w, x[1] * w, x[2] * w, 0, y[0] * h, y[1] * h, y[2] * h, 0, z[0], z[1], z[2], 0, (eye[0] - d[0] * k) * m, (eye[1] - d[1] * k) * m, (eye[2] - d[2] * k) * m, 1]);
  }
}
