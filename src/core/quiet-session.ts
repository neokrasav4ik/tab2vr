// Some pages drive their frames themselves and stop as soon as three.js says that a headset is on: in VR, they expect, somebody else does it.
// Nobody does, and the world stands still. For such a page there is no headset in its own code, only where three.js draws.

interface Presenting { isPresenting: boolean }

const IDLE = 30; // frames in which the page has run and drawn nothing: it may as well be loading, or wait in a menu
const TRIAL = 90; // frames until it is clear that this was not the reason

export class QuietSession {
  private idle = 0;
  private trial = 0;
  private state: 'watching' | 'trying' | 'on' | 'off' = 'watching';
  /** the page's own code is running */
  private inside = false;
  private drawn = false;
  private hidden = false;

  /** `onFound`: the page draws again. */
  constructor(private readonly xr: Presenting, private readonly onFound: () => void) {}

  /** The page's own code. */
  page<T>(run: () => T): T {
    this.inside = true;
    this.hidden = (this.state === 'trying' || this.state === 'on') && this.xr.isPresenting;
    if (this.hidden) this.xr.isPresenting = false;
    try { return run(); } finally {
      if (this.hidden) this.xr.isPresenting = true;
      this.inside = this.hidden = false;
    }
  }

  /** three.js draws. */
  draw<T>(run: () => T): T {
    if (this.inside) this.drawn = true;
    if (!this.hidden || this.xr.isPresenting) return run();
    this.xr.isPresenting = true;
    try { return run(); } finally { this.xr.isPresenting = false; }
  }

  /** After each frame in VR. `ran`: callbacks of the page. */
  frame(ran: number): void {
    const { drawn } = this;
    this.drawn = false;
    if (this.state === 'watching') {
      this.idle = drawn ? 0 : this.idle + (ran ? 1 : 0);
      if (this.idle >= IDLE) this.state = 'trying';
    } else if (this.state === 'trying') {
      if (drawn) { this.state = 'on'; this.onFound(); } else if (++this.trial >= TRIAL) this.state = 'off';
    }
  }
}
