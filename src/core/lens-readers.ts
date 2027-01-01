// While the page's camera looks wherever the headset can, its lens is much wider than on a monitor, so that the page leaves nothing out that one eye may
// see. But a page that works out by itself where its marks go on a canvas reads that lens too: its marks crowd in the middle, while letters and the
// distance from a mark to its name stay as they are. That part of the page gets the lens of the monitor, and all the rest keeps the wide one.
// Which part that is shows in what it does: for a moment some of those who read the lens get one that is wider still, which takes nothing away from
// anybody, and the marks move or they don't. From all of them those go that make no difference.
import type { PerspectiveCamera } from './three';

const WIDER = 0.5; // times the wide one: a mark halfway to the edge goes a quarter of the way
const DEEP = 3; // callers: the same few lines of three.js work for all parts of a page
const GETTER = 3; // calls of ours between the one who reads and the look at who it is
const FAILS = 20; // times nothing has moved with all of them
const MOST = 200; // of them

/** The last ones who are not ours. Null: it is ourselves, or nobody knows. */
export function siteIn(stack: unknown): string | null {
  if (typeof stack !== 'string') return null;
  const lines = stack.split('\n').filter((l) => /:\d+:\d+\)?$/.test(l)), file = (l: string) => l.replace(/^.*?[(]|^\s*at\s+(?:async\s+)?/, '').replace(/:\d+:\d+\)?$/, ''), ours = lines[0] && file(lines[0]);
  let i = 0;
  while (i < GETTER && lines[i] && file(lines[i]!) === ours) i++;
  return !lines[i] || file(lines[i]!) === ours ? null : lines.slice(i, i + DEEP).map((l) => l.trim()).join('|');
}

/** Takes away from a set, part by part, what is not needed for the marks to move. Every "no" is only believed if all that is left still moves them right after it. */
export class Sieve {
  /** What is tried now. */
  trial: ReadonlySet<string>;
  done: ReadonlySet<string> | null = null;
  failed = false;
  private left: string[];
  private size: number;
  private from = 0;
  private sure = false;
  private control = false;
  /** One who would keep the lens for good is asked twice. */
  private twice = false;
  private fails = 0;

  constructor(all: Iterable<string>) { this.left = [...all]; this.size = this.left.length; this.trial = new Set(this.left); }

  /** Have the marks moved? */
  take(moved: boolean): void {
    if (this.done || this.failed) return;
    if (!this.sure || this.control) {
      if (!moved) { if (++this.fails >= FAILS) this.failed = true; if (this.control) { this.control = false; this.next(); } return; } // the one before says nothing: once more
      this.fails = 0;
      if (this.control) { this.control = false; if (this.size === 1 && !this.twice) this.twice = true; else { this.twice = false; this.from += this.size; } } else { this.sure = true; this.size = Math.ceil(this.left.length / 2); }
      this.next();
      return;
    }
    if (moved) { this.twice = false; this.left = this.left.filter((s) => this.trial.has(s)); this.next(); return; }
    this.control = true;
    this.trial = new Set(this.left);
  }

  private next(): void {
    if (this.left.length === 1) { this.done = new Set(this.left); return; }
    if (this.from >= this.left.length) {
      if (this.size === 1) { this.done = new Set(this.left); return; }
      this.from = 0;
      this.size = Math.min(Math.ceil(this.size / 2), Math.ceil(this.left.length / 2));
    }
    const { left, from, size } = this;
    this.trial = new Set(left.filter((_, i) => i < from || i >= from + size));
  }
}

export class LensReaders {
  /** Nobody of the page's was found who places marks. */
  failed = false;
  /** The page works now, and its camera has the wide lens. */
  private live = false;
  private real: number[];
  private readonly own: number[] = [];
  private readonly wide: number[] = [];
  private readonly sites = new Set<string>();
  private readonly writers = new Set<string>();
  /** What somebody has got in the place of the real ones, until we have seen what he did with them. */
  private given: { to: number[]; site: string } | null = null;
  private k = 1;
  private sieve: Sieve | null = null;
  private asked = false;
  private readonly undo: () => void;

  constructor(private readonly camera: PerspectiveCamera, private readonly win: Window & typeof globalThis, private readonly told: (n: number) => void) {
    const matrix = camera.projectionMatrix as unknown as { elements: number[] }, self = this;
    this.real = matrix.elements;
    Object.defineProperty(matrix, 'elements', { configurable: true, enumerable: true, get: function elements() { self.written(); return self.live ? self.forReader() : self.real; }, set: (v: number[]) => { self.real = v; } });
    this.undo = () => { Object.defineProperty(matrix, 'elements', { configurable: true, enumerable: true, writable: true, value: self.real }); };
  }

  /** The camera has the wide lens now. `k`: the page's own one is so many times longer. */
  begin(k: number): void {
    if (this.failed) return;
    this.written();
    this.k = k;
    this.live = true;
  }
  end(): void { this.written(); this.live = false; }

  /** What draws the picture needs no answer of ours. */
  aside<T>(draw: () => T): T {
    const { live } = this;
    this.live = false;
    try { return draw(); } finally { this.live = live; }
  }

  /** What the page sees its marks through now. `trial`: it is only to find out who places them. */
  get lens(): { lens: number[]; trial: boolean } {
    this.written();
    this.measure();
    if (this.sieve?.done) return { lens: this.own.slice(), trial: false };
    return this.trying ? { lens: this.wide.slice(), trial: true } : { lens: this.real.slice(), trial: false };
  }

  /** The marks have been looked at, and it is still not known who places them: shall there be a trial? */
  get wanted(): boolean {
    if (this.failed || this.sieve?.done) return false;
    if (this.sites.size) this.sieve ??= new Sieve(this.sites);
    return !!this.sieve;
  }
  /** From the next frame on it is one, or no longer. Call it between frames. */
  ask(on: boolean): void { this.asked = on; }
  /** The marks of a trial have been looked at. Null: whether they have moved can't be told from what is there. */
  judge(moved: boolean | null): void {
    const { sieve } = this;
    if (moved === null || this.failed || !sieve || !this.wanted) return;
    sieve.take(moved);
    const { done, failed } = sieve;
    if (done) this.told(done.size);
    else if (failed) { this.failed = true; this.dispose(); }
  }

  dispose(): void { this.end(); this.undo(); }

  private measure(): void { for (const [to, by] of [[this.own, this.k], [this.wide, WIDER]] as const) { for (let i = 0; i < 16; i++) to[i] = this.real[i]!; to[0]! *= by; to[5]! *= by; } }

  /** Who asks for the numbers may be about to change them. That is meant for the camera, and he is no reader. */
  private written(): void {
    const { given } = this;
    if (!given) return;
    this.given = null;
    const by = given.to === this.own ? this.k : WIDER;
    if (given.to.every((v, i) => v === this.real[i]! * (i && i !== 5 ? 1 : by))) return;
    for (let i = 0; i < 16; i++) this.real[i] = given.to[i]!;
    this.sites.delete(given.site);
    this.writers.add(given.site);
    this.sieve = null; // without him, from the start
  }

  private give(to: number[], site: string): number[] { this.measure(); this.given = { to, site }; return to; }

  private get trying(): boolean { return !!this.sieve && !this.sieve.done && this.asked; }

  private forReader(): number[] {
    const { sieve } = this, site = this.siteNow();
    if (!site || this.writers.has(site)) return this.real;
    if (sieve?.done) return sieve.done.has(site) ? this.give(this.own, site) : this.real;
    if (!sieve && this.sites.size < MOST) this.sites.add(site);
    return this.trying && sieve!.trial.has(site) ? this.give(this.wide, site) : this.real;
  }

  private siteNow(): string | null {
    const { Error: E } = this.win, before = E.stackTraceLimit;
    try { E.stackTraceLimit = DEEP + 3; return siteIn(new E().stack); } catch { return null; } finally { E.stackTraceLimit = before; }
  }
}
