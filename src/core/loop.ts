// Animation frames: page ↔ headset. While VR is on, requestAnimationFrame callbacks are run on headset frames.

const FAKE_BASE = 1e9;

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
  private queue = new Map<number, FrameRequestCallback>();
  private stopped = false;
  private nextId = FAKE_BASE;
  readonly nativeRAF: typeof requestAnimationFrame;

  /** `onError`: true when the page isn't to blame, and its callback gets another go in the next frame. */
  constructor(win: Window, private readonly onError: (e: unknown) => boolean | void) {
    this.nativeRAF = win.requestAnimationFrame.bind(win);
    const nativeCAF = win.cancelAnimationFrame.bind(win);
    win.requestAnimationFrame = (cb) => {
      if (!this.redirect) return this.nativeRAF(cb);
      if (!this.stopped) this.queue.set(++this.nextId, cb);
      return this.nextId;
    };
    win.cancelAnimationFrame = (id) => { if (!this.queue.delete(id)) nativeCAF(id); };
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
        if (this.onError(e) && this.nextId === last) this.queue.set(++this.nextId, cb);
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
