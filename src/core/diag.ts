// Frame statistics and the diagnostic report.

const LONGEST = 250; // ms: longer than that is a pause (the headset was taken off), not a slow frame
const RATES = [60, 72, 80, 90, 120, 144];
const USUAL = 72, SLOWEST = (1000 / RATES[0]!) * 1.08; // no headset is slower than that

/** All frames of one kind, from the start of the session. */
class Tally {
  frames = 0;
  private time = 0;
  private jsTime = 0;
  /** how many took so many ms */
  readonly intervals = new Uint32Array(LONGEST + 1);
  private readonly scripts = new Uint32Array(LONGEST + 1);
  private readonly cards = new Uint32Array(LONGEST + 1);
  /** in how many the page has drawn a new picture: it may have a limit of its own below the rate of the headset */
  fresh = 0;
  private cardFrames = 0;
  private cardTime = 0;
  /** ms of the script by what it was busy with */
  readonly parts: Record<string, number> = {};

  add(interval: number, js: number): void {
    this.frames++;
    this.time += interval;
    this.jsTime += js;
    this.intervals[Math.round(interval)]!++;
    this.scripts[Math.min(LONGEST, Math.round(js))]!++;
  }
  addCard(ms: number): void {
    this.cardFrames++;
    this.cardTime += ms;
    this.cards[Math.min(LONGEST, Math.round(ms))]!++;
  }
  /** `period`: how long the headset shows a frame, ms. */
  summary(period: number | null): object | null {
    const { frames: n } = this;
    if (!n) return null;
    let late = 0;
    if (period) for (let ms = Math.ceil(period * 1.5); ms <= LONGEST; ms++) late += this.intervals[ms]!;
    return {
      frames: n, fps: +((n * 1000) / this.time).toFixed(1), newFps: +((this.fresh * 1000) / this.time).toFixed(1), latePercent: period ? +((late * 100) / n).toFixed(1) : null,
      p95Ms: share(this.intervals, n, 0.95), worstMs: share(this.intervals, n, 1), jsMs: +(this.jsTime / n).toFixed(1), jsP95Ms: share(this.scripts, n, 0.95),
      jsParts: Object.fromEntries(Object.entries(this.parts).map(([k, ms]) => [k, +(ms / n).toFixed(1)])),
      gpuMs: this.cardFrames ? +(this.cardTime / this.cardFrames).toFixed(1) : null, gpuP95Ms: this.cardFrames ? share(this.cards, this.cardFrames, 0.95) : null,
    };
  }
}

/** The number of ms that this share of the frames didn't exceed. */
function share(counts: Uint32Array, n: number, part: number): number {
  let seen = 0;
  for (let ms = 0; ms < counts.length; ms++) if ((seen += counts[ms]!) >= n * part) return ms;
  return counts.length - 1;
}

export class FrameStats {
  frames = 0;
  /** A menu is open: pages do much less then, and its frames say nothing about the play. */
  menu = false;
  private readonly play = new Tally();
  private readonly menus = new Tally();
  private lastJs = 0;
  /** frame interval / all our and the page's JS in it, ms (smoothed) */
  interval = 0;
  js = 0;
  private last = 0;

  /** When the frame began. */
  get began(): number { return this.last; }

  begin(now: number): void {
    const dt = now - this.last;
    if (this.last && dt < LONGEST) {
      this.interval = this.interval ? this.interval * 0.95 + dt * 0.05 : dt;
      (this.menu ? this.menus : this.play).add(dt, this.lastJs);
    }
    this.last = now;
    this.frames++;
  }
  end(now: number): void {
    const ms = this.lastJs = now - this.last;
    this.js = this.js ? this.js * 0.95 + ms * 0.05 : ms;
  }

  /** This much of the script of this frame went into `what`. */
  part(what: string, ms: number): void {
    const { parts } = this.menu ? this.menus : this.play;
    parts[what] = (parts[what] ?? 0) + ms;
  }
  /** The page has drawn a new picture in this frame, and the headset does not get its last one again. */
  fresh(): void { (this.menu ? this.menus : this.play).fresh++; }
  /** The graphics card has worked so long on a frame. */
  card(ms: number, menu: boolean): void { (menu ? this.menus : this.play).addCard(ms); }

  /** The smoothed numbers above only tell about the last moments. These are about all of the session. */
  summary(hz: number | null): { play: object | null; menu: object | null } {
    const period = this.period(hz);
    return { play: this.play.summary(period), menu: this.menus.summary(period) };
  }

  /**
   * ms between two frames of the headset, null: not known yet. Not every browser tells its rate, and what it tells may be wrong. The quickest frames show it:
   * none comes before the headset asks for it. But when all of them are late they come at a half or a third of the rate.
   */
  period(hz?: number | null): number | null {
    const n = this.play.frames + this.menus.frames;
    if (n < this.seenAt || n >= this.seenAt * 1.2 + 20) { this.seen = this.quickest(n); this.seenAt = n; }
    const { seen } = this, told = hz ? 1000 / hz : 0, slow = !!seen && seen > SLOWEST;
    if (!told) return slow ? 1000 / USUAL : seen;
    if (!seen || slow || seen < told * 1.08) return told;
    const times = seen / told;
    return Math.abs(times - Math.round(times)) > 0.1 ? seen : told; // 72 instead of 90 Hz is another rate, 45 is every second frame
  }
  private seen: number | null = null;
  private seenAt = 0;

  private quickest(n: number): number | null {
    if (n < 100) return null;
    const all = this.play.intervals.map((k, ms) => k + this.menus.intervals[ms]!), quick = share(all, n, 0.1);
    let sum = 0, count = 0;
    for (let ms = quick; ms < quick * 1.6; ms++) { sum += ms * all[ms]!; count += all[ms]!; }
    const mean = sum / count, near = RATES.map((r) => 1000 / r).sort((a, b) => Math.abs(a - mean) - Math.abs(b - mean))[0]!;
    return Math.abs(near - mean) < near * 0.08 ? near : mean;
  }
}

/** Known problems that can be recognised from the numbers. */
export function hints(s: { frames: number; interval: number; js: number }, headsetHz: number | null): string[] {
  const out: string[] = [];
  // Coarse Windows timer: frames arrive every ~15.6 ms although there is little work and the headset is faster.
  if (s.frames > 300 && s.interval > 14.8 && s.interval < 16.4 && s.js < 7 && (headsetHz ?? 0) > 70) {
    out.push('Stuck at ~65 fps with little work per frame: looks like the coarse Windows system timer, not this site.');
  }
  return out;
}

export function gpuName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** The name of the graphics card before the page has drawn anything; empty if the browser does not say. */
export function cardName(): string {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl', { powerPreference: 'high-performance' });
  if (!gl) return '';
  const name = gpuName(gl);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
}

/** The oldest error that nobody has asked about yet; 0 if there is none. Forgets them all. */
export function takeGlError(gl: WebGLRenderingContext | WebGL2RenderingContext): number {
  const first = gl.getError();
  for (let i = 0; i < 10 && gl.getError(); i++); // a lost context never runs out of them
  return first;
}
