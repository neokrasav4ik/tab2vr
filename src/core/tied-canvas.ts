// A HUD that the page draws on a canvas over its game has two kinds of things on it: instruments, which stay where they are, and marks that stand on
// things of the world: a ring around a target, a line along the horizon. On our screen near the player a mark would be beside its thing, and seen
// double with it. What the canvas shows tells them apart: when the view turns, a mark goes the other way, exactly as far as the world behind it.
import { type Rect } from './page-ui';

/** Through what the page looked when it drew: matrices of three.js. */
export interface Through { world: ArrayLike<number>; lens: ArrayLike<number> }
type At = readonly [x: number, y: number];

const TURNED = 3; // cells that the world has gone: less may be a thing of its own
const NEAR = 1.25; // cells
const ALIKE = 2; // cells: its size may change by this much
const AGO = 20000, MANY = 8; // ms, readings: a busy graphics card may take seconds for one
const SURE = 4; // readings
const DOUBT = 0.25; // of a reading: one in which nothing has gone with the world
const QUICK = 0.35, STAYS = 0.6; // how soon a cell is known, and from when on what is in it stays there

/** Where a place in the picture (0..1, down) is after the view has turned, if it is far away. Null: behind the player. */
export function wentTo([x, y]: At, before: Through, now: Through): At | null {
  const { lens: a, world: m } = before, { lens: b, world: n } = now;
  const u = (x * 2 - 1 + a[8]!) / a[0]!, v = (1 - y * 2 + a[9]!) / a[5]!;
  const [dx, dy, dz] = [0, 1, 2].map((i) => m[i]! * u + m[4 + i]! * v - m[8 + i]!) as [number, number, number];
  const [p, q, r] = [0, 4, 8].map((i) => n[i]! * dx + n[i + 1]! * dy + n[i + 2]! * dz) as [number, number, number];
  return r < -1e-6 ? [((b[0]! * p) / -r - b[8]! + 1) / 2, (1 - ((b[5]! * q) / -r - b[9]!)) / 2] : null;
}

interface Reading { at: number; through: Through; pieces: Rect[] }
interface Known { votes: number; tied: boolean; past: Reading[]; /** how often a cell is filled, at any time and while the view turns; below 0: not known yet */ always: Float32Array; turning: Float32Array; turnedFrom: Through }

export class TiedCanvases {
  private readonly known = new WeakMap<HTMLCanvasElement, Known>();
  /** `size`: cells in a row, and as many rows. */
  constructor(private readonly size: number, private readonly found: () => void = () => {}) {}

  is(canvas: HTMLCanvasElement): boolean { return !!this.known.get(canvas)?.tied; }

  /** What is on it now. `pieces`: in cells. */
  note(canvas: HTMLCanvasElement, filled: ArrayLike<number>, pieces: readonly Rect[], through: Through, now: number): void {
    const { size } = this;
    let k = this.known.get(canvas);
    if (!k) this.known.set(canvas, (k = { votes: 0, tied: false, past: [], always: new Float32Array(size * size).fill(-1), turning: new Float32Array(size * size).fill(-1), turnedFrom: through }));
    const turned = this.shift(k.turnedFrom, through) >= TURNED;
    if (turned) k.turnedFrom = through;
    for (const cells of turned ? [k.always, k.turning] : [k.always]) for (let i = 0; i < cells.length; i++) cells[i] = cells[i]! < 0 ? +!!filled[i] : cells[i]! * (1 - QUICK) + (filled[i] ? QUICK : 0);
    k.past = k.past.filter((r) => now - r.at < AGO).slice(-MANY);
    const before = k.tied ? undefined : k.past.findLast((r) => this.shift(r.through, through) >= TURNED);
    k.past.push({ at: now, through, pieces: [...pieces] });
    if (!before || !before.pieces.length || !pieces.length) return;
    k.votes = Math.max(0, k.votes + (this.goes(before, pieces, through) ? 1 : -DOUBT));
    if (k.votes < SURE) return;
    k.tied = true;
    this.found();
  }

  /** Of those that are filled, the cells with what stays in its place whatever the view does. */
  steady(canvas: HTMLCanvasElement, filled: ArrayLike<number>): Uint8Array<ArrayBuffer> {
    const k = this.known.get(canvas);
    return Uint8Array.from(filled, (f: number, i: number) => +(!!f && !!k && (k.turning[i]! < 0 ? k.always[i]! : k.turning[i]!) >= STAYS));
  }

  private goes({ through: then, pieces: before }: Reading, pieces: readonly Rect[], through: Through): boolean {
    const { size } = this, mid = (r: Rect): At => [r.x + r.w / 2, r.y + r.h / 2], close = (a: At, b: At) => Math.abs(a[0] - b[0]) <= NEAR && Math.abs(a[1] - b[1]) <= NEAR;
    return pieces.some((p) => {
      const at = mid(p);
      if (before.some((b) => close(mid(b), at))) return false; // it was there before
      return before.some((b) => {
        const [x, y] = mid(b), to = Math.abs(b.w - p.w) <= ALIKE && Math.abs(b.h - p.h) <= ALIKE ? wentTo([x / size, y / size], then, through) : null;
        return !!to && close([to[0] * size, to[1] * size], at);
      });
    });
  }

  /** How far the middle of the picture has gone, in cells. */
  private shift(from: Through, to: Through): number {
    const at = wentTo([0.5, 0.5], from, to);
    return at ? Math.max(Math.abs(at[0] - 0.5), Math.abs(at[1] - 0.5)) * this.size : Infinity;
  }
}
