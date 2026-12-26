// A flat screen in front of the player: where it hangs, what is on it, and where a controller's ray meets it.
// How it is drawn depends on the page: with its own three.js (vr-screen.ts) or straight with WebGPU (gpu-screen.ts).
import type { Laser } from './laser';
import type { Rect } from './page-ui';

const SHARPNESS = 1365; // canvas pixels per meter of the screen at a distance of 1 m
const MAX_PIXELS = 2048;
export const TILES = 4; // in a row, and as many rows
export const UPLOADS = 3; // tiles a frame: handing a whole screen to the graphics card at once costs a third of a frame
const MAX_ASPECT = 0.75; // a taller screen gets narrower instead
export const DOWN = 0.075, CURSOR = 0.025, DOT = 0.015; // meters at a distance of 1 m
const RAY_WIDTH = 0.004, RAY_LENGTH = 1.2; // meters
const RAY_ROOM = 1.5; // the strip is wider than the ray: its edges are soft in the picture itself, the headset's buffer may not smooth them

export type Vec = [number, number, number];
/** A part of the screen's picture, pixels. */
export interface Part { x: number; y: number; w: number; h: number }
/** In the headset's reference space, real meters. */
export interface Ray { origin: Vec; dir: Vec }
/** x, y: fractions of the page; from, to: the visible part of the ray, relative to the screen's group. */
export interface ScreenHit { x: number; y: number; inside: boolean; from: Vec; to: Vec }
/** Size and distance of the screen, meters; view: the part of the page on it, fractions of the page. */
export interface Shape { width: number; height: number; distance: number; view: Rect }
/** Where the screen's group stands: at the head (real meters), turned by yaw, scaled by k. */
export interface Placement { pos: { x: number; y: number; z: number }; yaw: number; k: number; shape: Shape }

/** `view`: px of the page. */
export function shapeOf(size: { width: number; distance: number }, page: { width: number; height: number }, view: Rect): Shape {
  const aspect = view.h / view.w;
  const width = size.width * Math.min(1, MAX_ASPECT / aspect);
  return {
    width, height: width * aspect, distance: size.distance,
    view: { x: view.x / page.width, y: view.y / page.height, w: view.w / page.width, h: view.h / page.height },
  };
}

/** Null when the ray looks away from the screen's plane. */
export function hitScreen({ origin: o, dir }: Ray, { pos, yaw, k, shape: { width, height, distance, view } }: Placement): ScreenHit | null {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const turn = (x: number, y: number, z: number): Vec => [c * x - s * z, y, s * x + c * z];
  const from = turn((o[0] - pos.x) / k, (o[1] - pos.y) / k, (o[2] - pos.z) / k);
  const d = turn(...dir);
  const t = (-distance - from[2]) / d[2];
  if (!(d[2] < 0 && t > 0)) return null;
  const along = (n: number): Vec => [from[0] + d[0] * n, from[1] + d[1] * n, from[2] + d[2] * n];
  const p = along(t);
  const x = p[0] / width + 0.5, y = 0.5 - (p[1] + DOWN * distance) / height;
  const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
  return { x: view.x + x * view.w, y: view.y + y * view.h, inside, from, to: inside ? p : along(Math.min(t, RAY_LENGTH / k)) };
}

/** Turns after the head only when it looks well away, like the menus of the headset itself. */
export class YawFollower {
  yaw = 0;
  private following = false;
  snap(yaw: number): void { this.yaw = yaw; this.following = false; }
  /** `edge`: how far the head may turn before the screen follows. */
  step(head: number, edge = 0.6): number {
    const d = Math.atan2(Math.sin(head - this.yaw), Math.cos(head - this.yaw));
    if (Math.abs(d) > edge) this.following = true;
    if (this.following) this.yaw += d * 0.1;
    if (Math.abs(d) < 0.05) this.following = false;
    return this.yaw;
  }
}

/** One of the parts the picture is made of. */
export interface Tile { ctx: CanvasRenderingContext2D; part: Part; key: string | null; /** drawn, but not handed over yet */ waiting: boolean }

export abstract class FlatScreen<T extends Tile = Tile> {
  /** Size of the whole picture, pixels. */
  readonly pixels = { width: 0, height: 0 };
  /** Put the screen where the head looks now, without easing. */
  snap = true;
  /** The picture in parts: what changes during play is a number here and there, and only its part is drawn and handed over again. */
  protected readonly tiles: T[] = [];
  protected k = 1;
  protected readonly follower = new YawFollower();
  /** Real meters: the menu stays where it is when the scale of the world changes. */
  protected abstract readonly pos: { x: number; y: number; z: number };
  protected shape: Shape = { width: 1, height: 1, distance: 1, view: { x: 0, y: 0, w: 1, h: 1 } };

  /** The tiles have another size now, and nothing on them. `w`, `h`: without the pixels around. */
  protected abstract resized(w: number, h: number): void;
  /** There is nothing on this part any more. */
  protected abstract clear(tile: T): void;

  /** The bigger the screen looks, the more pixels it gets, up to a limit. */
  fit(shape: Shape, maxPixels = MAX_PIXELS): void {
    this.shape = shape;
    const { pixels } = this;
    const w = Math.max(1, Math.round(Math.min(maxPixels, (shape.width / shape.distance) * SHARPNESS) / TILES));
    const h = Math.max(1, Math.round((w * shape.height) / shape.width));
    if (pixels.width === w * TILES && pixels.height === h * TILES) return;
    pixels.width = w * TILES;
    pixels.height = h * TILES;
    this.tiles.forEach((t, i) => {
      // One pixel more on each side, or the neighbours would not blend into each other.
      t.part = { x: (i % TILES) * w - 1, y: Math.floor(i / TILES) * h - 1, w: w + 2, h: h + 2 };
      const { canvas } = t.ctx;
      canvas.width = t.part.w;
      canvas.height = t.part.h;
      t.key = null;
      t.waiting = false;
    });
    this.resized(w, h);
  }

  /** `key`: what is on this part; '' for nothing, null if that can't be told. `paint`: draws it. */
  show(key: (part: Part) => string | null, paint: (ctx: CanvasRenderingContext2D, part: Part) => void): void { for (const _ of this.showing(key, paint)); }

  /** `only`: the other parts, and those of which it can't be told, wait for the next time. The same in small steps, one after each part that is drawn: a few of them take longer than there is between two frames of the headset. */
  *showing(key: (part: Part) => string | null, paint: (ctx: CanvasRenderingContext2D, part: Part) => void, only?: (part: Part) => boolean): Generator<void, void> {
    for (const t of this.tiles) {
      if (only && !only(t.part)) continue;
      const k = key(t.part);
      if (only && k === null) continue;
      if (k !== null && k === t.key) continue;
      t.key = k;
      if (k === '') { t.waiting = false; this.clear(t); continue; }
      paint(t.ctx, t.part);
      this.soften(t);
      t.waiting = true;
      yield;
    }
  }

  /** Nothing on the pixels around the whole picture: it ends softly there, whatever buffer it is drawn to. */
  private soften({ ctx, part: { x, y, w, h } }: T): void {
    const { width, height } = this.pixels;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (x < 0) ctx.clearRect(0, 0, 1, h);
    if (y < 0) ctx.clearRect(0, 0, w, 1);
    if (x + w > width) ctx.clearRect(w - 1, 0, 1, h);
    if (y + h > height) ctx.clearRect(0, h - 1, w, 1);
  }

  private turn = 0;
  /** The next few parts to hand over. Everyone's turn comes, even if the first ones change all the time. */
  protected next(): T[] {
    const n = this.tiles.length, out: T[] = [];
    for (let i = 0; i < n && out.length < UPLOADS; i++) {
      const at = (this.turn + i) % n, t = this.tiles[at]!;
      if (t.waiting) out.push(t);
      if (out.length === UPLOADS) this.turn = at + 1;
    }
    for (const t of out) t.waiting = false;
    return out;
  }

  /** Where a controller's ray meets the screen, as it stood in the last frame. */
  hit(ray: Ray): ScreenHit | null { return hitScreen(ray, { pos: this.pos, yaw: this.follower.yaw, k: this.k, shape: this.shape }); }

  /** A point of the page → its place on the screen. */
  point(x: number, y: number): Vec {
    const { width, height, distance, view } = this.shape;
    return [((x - view.x) / view.w - 0.5) * width, (0.5 - (y - view.y) / view.h) * height - DOWN * distance, -distance];
  }

  /** Where the head looks → where the screen hangs, radians. */
  protected follow(heading: number): number {
    const { width, distance } = this.shape;
    return this.follower.step(heading, Math.max(0.6, Math.atan(width / 2 / distance))); // a wide screen can be looked over
  }
}

/** Whatever we draw for the graphics card is drawn on a CPU canvas: uploading it doesn't make the page wait for another GPU context, a busy one for 200 ms. */
export const onCpu = (c: HTMLCanvasElement): CanvasRenderingContext2D => c.getContext('2d', { willReadFrequently: true })!;

export function tileCanvas(doc: Document): CanvasRenderingContext2D {
  const image = doc.createElement('canvas');
  const ctx = onCpu(image);
  image.width = image.height = 1;
  return ctx;
}

/** A flat strip along the ray, turned to face the eyes (which are at the group's origin): a column-major matrix for a square of 1 x 1. */
export function rayStrip({ from: a, to: b }: Laser['hit']): number[] {
  const mid: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const d: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  let w = cross(d, mid);
  if (Math.hypot(...w) < 1e-6) w = cross(d, [1, 0, 0]);
  const n = (RAY_WIDTH * RAY_ROOM) / (Math.hypot(...w) || 1);
  return [...d, 0, w[0] * n, w[1] * n, w[2] * n, 0, 0, 0, 1, 0, ...mid, 1];
}

const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Fades out towards the hand. */
export function drawRay(c: HTMLCanvasElement): HTMLCanvasElement {
  c.width = 64; c.height = 24;
  const g = onCpu(c);
  const fill = g.createLinearGradient(0, 0, 64, 0);
  fill.addColorStop(0, 'rgba(120,170,255,0.1)');
  fill.addColorStop(1, 'rgba(225,235,255,0.9)');
  g.fillStyle = fill;
  for (let y = 0; y < 24; y++) {
    g.globalAlpha = Math.max(0, Math.min(1, (10 - Math.abs(y - 11.5)) / 4)); // half of it where the ray ends: 8 rows from the middle
    if (g.globalAlpha) g.fillRect(0, y, 64, 1);
  }
  return c;
}

export function drawDot(c: HTMLCanvasElement): HTMLCanvasElement {
  c.width = c.height = 64;
  const g = onCpu(c);
  g.beginPath(); g.arc(32, 32, 26, 0, Math.PI * 2);
  g.fillStyle = '#fff'; g.fill();
  g.lineWidth = 7; g.strokeStyle = '#2a6df4'; g.stroke();
  return c;
}

export function drawArrow(c: HTMLCanvasElement): HTMLCanvasElement {
  c.width = c.height = 64;
  const g = onCpu(c);
  g.beginPath();
  for (const [x, y] of [[4, 4], [4, 54], [18, 41], [28, 62], [37, 58], [27, 37], [46, 37]] as const) g.lineTo(x, y);
  g.closePath();
  g.fillStyle = '#fff'; g.fill();
  g.lineWidth = 4; g.strokeStyle = '#000'; g.stroke();
  return c;
}
