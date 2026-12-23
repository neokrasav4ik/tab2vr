// Games that go back to their menu by opening their own page again: a headset session does not live through that. In VR the page
// stays, and the game starts again in it: everything the old one left running is stopped, and its scripts run once more.
// Only for pages that hold everything in one element and whose scripts can run twice: the profile says so.
import type { Log } from './log';

export interface StartsAgain {
  /** What the addresses of all of the game's own scripts have in common. */
  scripts: string;
  /** CSS selector of the element that holds everything the game shows. The page itself has it empty. */
  root: string;
  /** Global variables of the game: a new one must not find those of the old one. */
  globals: string[];
  /** Parts of the page's address that the game forgets on the way to its menu. */
  keep?: string[];
}

type Win = Window & typeof globalThis;
type Callback = (...args: unknown[]) => unknown;
interface Navigate extends Event {
  navigationType: string; hashChange: boolean; downloadRequest: string | null; formData: FormData | null;
  destination: { url: string; sameDocument: boolean };
}

/** Where the game wants to go, if that is its own page again; null: somewhere else. */
export function againAt(from: string, to: string, keep: readonly string[] = []): string | null {
  const a = new URL(from), b = new URL(to);
  if (a.origin !== b.origin || a.pathname !== b.pathname) return null;
  for (const k of keep) {
    const v = a.searchParams.get(k);
    if (v !== null && !b.searchParams.has(k)) b.searchParams.set(k, v);
  }
  return b.href;
}

/** Did a script with this in its address call the function that asks? `depth`: how many functions of ours are in between. */
export function calledBy(stack: string | undefined, scripts: string, depth: number): boolean {
  return !!stack?.split('\n').filter((l) => /^\s*at /.test(l))[depth]?.includes(scripts);
}

export class FreshStart {
  private era = 0;
  private listeners: AbortController;
  private readonly workers = new Set<Worker>();
  private readonly sounds = new Set<AudioContext>();
  private readonly players = new Set<HTMLMediaElement>();
  private readonly observers = new Set<{ disconnect(): void }>();
  private readonly intervals = new Set<number>();
  private scripts: string[] = [];

  /** `wanted`: is the player in VR; `discard`: throws the game's 3D view away. */
  constructor(private readonly win: Win, private readonly options: StartsAgain, private readonly log: Log, wanted: () => boolean, private readonly discard: () => void) {
    this.listeners = new win.AbortController();
    this.watchCallbacks();
    this.watchThings();
    win.document.addEventListener('DOMContentLoaded', () => { this.scripts = this.tags().map((s) => s.src); }, { once: true });
    const { navigation } = win as unknown as { navigation?: EventTarget };
    navigation?.addEventListener('navigate', (event) => {
      const e = event as Navigate;
      if (!wanted() || !this.scripts.length || !e.cancelable || e.destination.sameDocument || e.hashChange || e.navigationType === 'reload' || e.downloadRequest !== null || e.formData) return;
      const url = againAt(win.location.href, e.destination.url, options.keep);
      if (!url) return;
      e.preventDefault();
      this.start(url);
    });
  }

  private tags(): HTMLScriptElement[] {
    return [...this.win.document.querySelectorAll<HTMLScriptElement>('script[src]')].filter((s) => s.src.includes(this.options.scripts));
  }

  private start(url: string): void {
    const { win, options } = this, { document: doc } = win;
    this.log.info('the game goes back to its menu: it starts again without leaving the page');
    this.era++;
    this.listeners.abort();
    this.listeners = new win.AbortController();
    const stop = (what: string, act: () => void) => { try { act(); } catch (e) { this.log.error('stopping the old game: ' + what, e); } };
    for (const o of this.observers) stop('observer', () => o.disconnect());
    for (const w of this.workers) stop('worker', () => w.terminate());
    for (const p of this.players) stop('music', () => p.pause());
    for (const s of this.sounds) if (s.state !== 'closed') stop('sound', () => void s.close().catch(() => {}));
    for (const id of this.intervals) win.clearInterval(id);
    for (const set of [this.intervals, this.observers, this.workers, this.players, this.sounds]) set.clear();
    stop('3D view', this.discard);
    doc.querySelector(options.root)?.replaceChildren();
    for (const k of options.globals) delete (win as unknown as Record<string, unknown>)[k];
    for (const s of this.tags()) s.remove(); // or the game believes that what it needs is already being loaded
    win.history.replaceState(null, '', url);
    for (const src of this.scripts) {
      const s = doc.createElement('script');
      s.src = src;
      s.async = false; // one after another
      doc.head.append(s);
    }
  }

  /** Called right from a function that stands in for one of the browser's. */
  private fromGame(): boolean { return calledBy(new Error().stack, this.options.scripts, 2); }

  /** What the old game has asked to be called for is not called any more. */
  private watchCallbacks(): void {
    const { win } = this, self = this;
    for (const name of ['requestAnimationFrame', 'setTimeout', 'setInterval', 'requestIdleCallback'] as const) {
      const own = win[name] as unknown as (cb: unknown, ...rest: unknown[]) => number;
      (win as unknown as Record<string, unknown>)[name] = function (cb: unknown, ...rest: unknown[]): number {
        if (typeof cb !== 'function' || !self.fromGame()) return own.call(win, cb, ...rest);
        const { era } = self;
        const id = own.call(win, (...args: unknown[]) => { if (era === self.era) (cb as Callback).apply(win, args); }, ...rest);
        if (name === 'setInterval') self.intervals.add(id); // the old game stays in memory while one of them goes on
        return id;
      };
    }
    const target = win.EventTarget.prototype, { addEventListener } = target;
    target.addEventListener = function (this: EventTarget, type: string, listener: EventListenerOrEventListenerObject | null, how?: boolean | AddEventListenerOptions) {
      if (!self.fromGame()) return addEventListener.call(this, type, listener, how);
      const o = typeof how === 'object' && how ? how : { capture: !!how };
      const { signal } = self.listeners;
      return addEventListener.call(this, type, listener, { ...o, signal: o.signal ? win.AbortSignal.any([o.signal, signal]) : signal });
    };
  }

  /** What goes on by itself: workers, sound, music, observers. */
  private watchThings(): void {
    const { win } = this;
    this.watch('Worker', this.workers);
    this.watch('AudioContext', this.sounds);
    this.watch('ResizeObserver', this.observers);
    this.watch('MutationObserver', this.observers);
    const media = win.HTMLMediaElement.prototype, { play } = media, { players } = this;
    media.play = function (this: HTMLMediaElement) { players.add(this); return play.call(this); };
  }

  private watch(name: 'Worker' | 'AudioContext' | 'ResizeObserver' | 'MutationObserver', made: { add(o: never): unknown }): void {
    const { win } = this, Own = win[name] as unknown as new (...args: unknown[]) => object;
    if (!Own) return;
    const self = this;
    (win as unknown as Record<string, unknown>)[name] = new Proxy(Own, {
      construct(Class, args, as) {
        const mine = self.fromGame();
        const o = Reflect.construct(Class, args, as) as object;
        if (mine) made.add(o as never);
        return o;
      },
    });
  }
}
