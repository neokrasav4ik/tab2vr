// Animation frames: page ↔ headset. While VR is on, requestAnimationFrame callbacks are run on headset frames.

const FAKE_BASE = 1e9;
/** A frame may well have begun a little before the page asked for it. One this much older, ms, waited behind a page that was busy loading. */
const STALE_MS = 100;

/** `run` sees `performance.now()` this many ms behind. It still goes on, for pages that work until their time is up. */
export function withLateClock(win: Window, late: number, run: () => number): number {
  return withClock(win, (now) => now - late, run);
}

/** `run` sees `performance.now()` through `page`. */
export function withClock(win: Window, page: (now: number) => number, run: () => number): number {
  const { performance } = win;
  const own = Object.getOwnPropertyDescriptor(performance, 'now');
  const now = performance.now.bind(performance);
  Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: () => page(now()) });
  try { return run(); } finally {
    if (own) Object.defineProperty(performance, 'now', own);
    else delete (performance as Partial<Performance>).now;
  }
}

export class FrameQueue {
  /** true while the headset drives the frames */
  redirect = false;
  /** three.js is being connected: its canvas may have the size of the headset already, while the page still draws for its window. */
  connecting = false;
  private queue = new Map<number, FrameRequestCallback>();
  private stopped = false;
  private nextId = FAKE_BASE;
  readonly nativeRAF: typeof requestAnimationFrame;
  private readonly now: () => number;
  /** The time that the page was told last. */
  private told = -Infinity;
  /** How many frames the page has asked for. */
  private asked = 0;
  /** Callbacks of the page are running. */
  private running = false;

  /** `onError`: true when the page isn't to blame, and its callback gets another go in the next frame. `stands`: it has not asked for one itself. */
  constructor(win: Window, private readonly onError: (e: unknown, stands: boolean) => boolean | void) {
    this.nativeRAF = win.requestAnimationFrame.bind(win);
    const nativeCAF = win.cancelAnimationFrame.bind(win);
    const { performance } = win;
    this.now = performance ? performance.now.bind(performance) : () => -Infinity;
    win.requestAnimationFrame = (cb) => {
      this.asked++;
      return this.request(this.onward(cb));
    };
    win.cancelAnimationFrame = (id) => { if (!this.queue.delete(id)) nativeCAF(id); };
  }

  private request(cb: FrameRequestCallback): number {
    if (!this.redirect) return this.nativeRAF((time) => { this.last(cb, time); });
    if (!this.stopped) this.queue.set(++this.nextId, cb);
    return this.nextId;
  }

  /**
   * A frame that the browser runs. The last ones before the headset takes over may fail because the canvas has another size than the page knows of
   * (a copy of more pixels than there are): the page would never ask for the next one and stand still in VR for good. It gets another go.
   */
  private last(cb: FrameRequestCallback, time: number): void {
    const { asked } = this;
    try { cb(time); } catch (e) {
      if ((this.connecting || this.redirect) && !this.stopped && this.asked === asked) this.request(cb);
      throw e;
    }
  }

  /**
   * `cb` with a time that never goes back. After a long load the browser gives the first frame the time at which it was due, seconds before the page asked for it,
   * and between the clock of the screen and that of the headset there may be a step too. Pages limit how long a frame may be, but not that it is shorter than
   * nothing: their fades then grow without end, and the picture is torn or black for good.
   */
  private onward(cb: FrameRequestCallback): FrameRequestCallback {
    const asked = this.running ? -Infinity : this.now();
    return (time) => {
      const known = Math.min(this.told, this.now()), at = Math.max(time < asked - STALE_MS ? asked : time, known);
      const outer = this.running;
      this.told = at;
      this.running = true;
      try { cb(at); } finally { this.running = outer; }
    };
  }

  /** Run everything requested before this frame; callbacks added meanwhile wait for the next one. */
  flush(time: number): number {
    const ids = [...this.queue.keys()];
    let ran = 0;
    for (const id of ids) {
      const cb = this.queue.get(id);
      if (!cb) continue; // cancelled by an earlier callback of the same frame
      this.queue.delete(id);
      ran++;
      const last = this.nextId;
      try { cb(time); } catch (e) {
        // Most pages ask for the next frame at the end of this one: after an error they would stand still for good.
        const stands = this.nextId === last;
        if (this.onError(e, stands) && stands) this.queue.set(++this.nextId, cb);
      }
    }
    return ran;
  }

  /**
   * What the page asks for while `run` runs comes before anything else in the next frame, inside `around`: many pages take a new size of their window
   * only in the next frame, and it has to be the size they were told.
   */
  ahead(run: () => void, around: (cb: () => void) => void): void {
    const last = this.nextId;
    try { run(); } finally {
      const all = [...this.queue], asked = all.filter(([id]) => id > last);
      if (asked.length) this.queue = new Map([...asked.map(([id, cb]) => [id, (t: number) => { around(() => { cb(t); }); }] as const), ...all.filter(([id]) => id <= last)]);
    }
  }

  /** The page is not to draw any more. */
  stop(): void { this.stopped = this.redirect = true; this.queue.clear(); }

  /** VR is over: hand the pending callbacks back to the browser. */
  release(): void {
    if (this.stopped) return;
    this.redirect = false;
    // Through the queue, so that ids the page already holds can still be cancelled.
    if (this.queue.size) this.nativeRAF((t) => { this.flush(t); });
  }
}
