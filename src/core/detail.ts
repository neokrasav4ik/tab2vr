// How sharp a page draws its picture in VR. Pages have limits of their own, made for a monitor: at most 1920 pixels, 80 % of the window. An eye
// of a headset shows far more, so such a picture looks washed out there. The graphics card decides instead: while it has time to spare,
// the picture gets as sharp as the eye can see, and a little more, which smooths its edges; when it runs late, the picture gets smaller.
const FULL = 1.2; // times the pixels of the eye, along a side: more shows no more
const LEAST = 0.6;
export const FREE = 0.6; // of the time of a frame: below that there is room for more
const AIM = 0.72; // what a change aims at
const LATE = 0.88; // above that frames are about to be late
const SAMPLES = 9; // about a second of the game
const SKIP = 2; // samples after a change: buffers are being made
const STEP = 0.06; // smaller changes aren't worth the hitch
const REST = 30_000; // ms after running late, twice as long each time
const LOOK = 6, WAIT = 500; // frames and ms until the page draws at a new size: many wait for the window to come to rest first
const SMOOTH = 1.4; // times the work, at most, with several samples on every edge
const SHARP = 0.95; // from here on edges are what is missing most
const TRIES = 3;
const OTHER = 0.04;
const CALM = 1500; // ms of the right shape
const AGAIN = 10_000; // ms until the next try with a page that insists

export interface Told { /** times the size of the eye */ scale: number; /** the page's own limits don't count */ free: boolean }

/** The page's world is so sharp: 1 as the eye, 0.5 half as many pixels along a side. */
export class Detail {
  told: Told = { scale: 1, free: false };
  /** what the page draws by itself at the size of the eye, and what it draws now */
  own = 0;
  now = 0;
  /** Several samples on the edges of the world. `canSmooth`: the page's own buffer for it can have them, and has none yet. */
  smooth = false;
  canSmooth = false;
  /** The page does not care what it is told. */
  fixed = false;
  private want = 0;
  private samples: number[] = [];
  private frames = 0;
  private since = 0;
  private tries = 0;
  private odd = 0;
  private oddAt = 0;
  /** The shape was right when last seen, or at least once. */
  private right = false;
  private known = false;
  private top = FULL;
  private rest = 0;
  private restUntil = -Infinity;

  /** `free`: may it be changed at all. */
  constructor(private readonly note: (text: string) => void) {}

  /** The page has been told a size, or has begun anew. */
  begin(): void { this.frames = 0; this.samples = []; }

  /** ms of the graphics card for a frame of the game (not of a menu). */
  card(ms: number): void {
    this.samples.push(ms);
    if (this.samples.length > SAMPLES + SKIP) this.samples.splice(SKIP, 1);
  }

  /**
   * After each frame. `size`: of the picture of the world, times the eye's; `shape`: how much wider it is than the eye's; `period`: ms between
   * two frames of the headset. True: tell the page.
   */
  frame(size: number, shape: number, period: number, now: number): boolean {
    if (!size) return false;
    if (!this.frames++) this.since = now;
    // Pages that find themselves too slow, or quick again, change their size on their own, and take it from the real window. That is seen at
    // once, and must not last. Those that do it again and again within moments are asked less often.
    const other = Math.abs(shape - 1) > OTHER;
    if (!(other && this.right) && (this.frames < LOOK || now - this.since < WAIT)) return false;
    if (other) {
      if (this.odd >= TRIES && (!this.known || now - this.oddAt < AGAIN)) return false;
      this.odd++;
      this.oddAt = now;
      this.right = false;
      this.begin();
      return true;
    }
    this.right = this.known = true;
    if (now - this.oddAt > CALM) this.odd = 0;
    const before = this.now;
    this.now = size;
    if (!this.own) { this.own = this.want = size; return false; }
    if (!this.fixed && this.want && Math.abs(size / this.want - 1) > STEP) return this.correct(before, now);
    this.tries = 0;
    const last = this.samples.slice(SKIP).sort((a, b) => a - b), ms = last[Math.floor(last.length * 0.8)];
    if (last.length < SAMPLES || !ms || !period) return false;
    const room = period / ms;
    if (now >= this.restUntil) this.top = FULL;
    if (room * LATE < 1) {
      const next = Math.max(Math.min(LEAST, this.own), size * Math.sqrt(AIM * room));
      if (!this.smooth && (this.fixed || next > size * (1 - STEP))) return false;
      this.wait(now);
      if (this.smooth) return this.edges(false, ms);
      this.top = next;
      return this.go(next, ms);
    }
    if (room * FREE < 1) return false;
    if (!this.smooth && this.canSmooth && (this.fixed || size >= SHARP) && now >= this.restUntil && room * AIM > SMOOTH) return this.edges(true, ms);
    if (this.fixed) return false;
    const next = Math.min(this.top, size * Math.sqrt(AIM * room));
    return next > size * (1 + STEP) && this.go(next, ms);
  }

  /** No larger picture for a while, longer each time. */
  private wait(now: number): void {
    this.rest = this.rest ? this.rest * 2 : REST;
    this.restUntil = now + this.rest;
  }

  /** No news for the page: its buffer changes behind its back. */
  private edges(smooth: boolean, ms: number): false {
    this.smooth = smooth;
    this.note(`sharpness: ${smooth ? 'smooth edges' : 'no smooth edges any more'}, the graphics card needs ${ms.toFixed(1)} ms`);
    this.begin();
    return false;
  }

  private go(next: number, ms: number): boolean {
    this.note(`sharpness: ${percent(this.now)} → ${percent(next)} of the eye, the graphics card needs ${ms.toFixed(1)} ms`);
    const scale = (this.told.scale * next) / this.now, free = this.told.free || next > this.own || scale > 1; // it may have come down with its own limits meanwhile
    // Without its limits a page may draw as large as it is told: the first time that must not be too much.
    this.told = { scale: free && !this.told.free ? Math.min(scale, next) : scale, free };
    this.want = next;
    this.begin();
    return true;
  }

  /** The page has made something else of it: a part of what it was told, or what it always makes. */
  private correct(before: number, time: number): boolean {
    const { now, want, told } = this;
    if (++this.tries > TRIES || Math.abs(now / before - 1) < 0.01) {
      if (Math.abs(now / this.own - 1) < 0.01) {
        this.fixed = true;
        this.note(`sharpness: the page always draws ${percent(now)} of the eye`);
        this.told = { scale: 1, free: false };
        return told.scale !== 1;
      }
      this.want = now; // the best it can do
      this.top = Math.min(this.top, now);
      this.wait(time); // asking again at once would only cost another hitch
      this.tries = 0;
      return false;
    }
    this.told = { scale: Math.min(4, Math.max(0.25, (told.scale * want) / now)), free: told.free };
    this.begin();
    return true;
  }
}

const percent = (k: number): string => Math.round(k * 100) + ' %';

const round = (n: number, to: number): boolean => Math.abs(n - to * Math.round(n / to)) < 1e-3 * to;
/** 0.5 or 0.525 is a share that somebody has chosen, 1920 / 2689 isn't. */
const chosen = (n: number): boolean => round(n * 1000, 1);

/** `size` or a little more, so that no share of it that a page may calculate looks like a limit. */
export function unround(size: number): number {
  let n = Math.round(size);
  while (!(n % 2 && n % 3 && n % 5)) n++;
  return n;
}

/**
 * While `run` runs, a limit for the size of a picture doesn't limit what the page has just been told: `sizes` (of `unround`), at one pixel
 * to a px. The usual ways to write one: `min(1920, width)`, `min(devicePixelRatio, 2200 / width)`, `min(1, sqrt(2e6 / (width * height)))`.
 */
export function withoutLimits(math: Pick<Math, 'min'>, sizes: readonly [number, number], run: () => void): void {
  const { min } = math, area = sizes[0] * sizes[1], told = (n: number) => sizes.some((s) => Math.abs(s - n) < 1);
  const limitsSize = (n: number) => n >= 480 && n < Math.max(...sizes) && !told(n);
  const limitsShare = (n: number) => n > 0.1 && n < 1 && !chosen(n) && (sizes.some((s) => n * s >= 480 && round(n * s, 10)) || round(n * n * area, 100));
  math.min = (...n) => {
    const least = min(...n);
    if (n.length < 2 || !(n.some(told) ? limitsSize(least) : limitsShare(least))) return least;
    const rest = n.some(told) ? n.filter((x) => !limitsSize(x)) : [1, ...n.filter((x) => !limitsShare(x))];
    return min(...rest);
  };
  try { run(); } finally { math.min = min; }
}
