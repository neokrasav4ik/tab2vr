// Y is a pause. On pages that are played with a gamepad it presses Start, and some of them know no such button: their pause is only on
// the keyboard. Whether a page looks at Start is seen from what it reads.

/** never: it has not looked at Start; all: it reads every button there is, and nobody knows what for; own: it looks for this one. */
export type Looks = 'never' | 'all' | 'own';
/** What the page shows: a menu, and how many texts. `caught`: it has the mouse. `looks`: how often we have looked at it. */
export interface Shown { menu: boolean; texts: number; caught?: boolean; looks?: number }

const START = 9, NOBODYS = 16; // the last one is hardly ever used by itself
const WAIT = 900; // ms: our own look at the page's menus comes a few times a second
const LOOKS = 2; // the first may have begun before the button was pressed. A page that is slow gets the time it needs: a second key would close its menu again
const FEW = 2; // texts: a clock and a counter may come and go

/** Notes which buttons of a gamepad the page looks at. */
export class StartWatch {
  looks: Looks = 'never';
  private start = false;
  private nobodys = false;

  /** Hands out the buttons of one reading. */
  noting<T>(buttons: readonly T[]): T[] {
    this.settle();
    const out = [...buttons];
    for (const [i, seen] of [[START, () => { this.start = true; }], [NOBODYS, () => { this.nobodys = true; }]] as const) {
      const value = buttons[i]!;
      Object.defineProperty(out, i, { enumerable: true, configurable: true, get: () => { seen(); return value; } });
    }
    return out;
  }

  /** The page is done with the last reading. */
  settle(): Looks {
    if (this.start) { if (!this.nobodys) this.looks = 'own'; else if (this.looks === 'never') this.looks = 'all'; }
    this.start = this.nobodys = false;
    return this.looks;
  }
}

/** Presses the key for a pause where Start does nothing. */
export class PauseKey {
  private asked: { at: number; shown: Shown } | null = null;

  /** The player wants a pause. True: press the key right away. */
  ask(now: number, looks: Looks, shown: Shown): boolean {
    this.asked = looks === 'all' ? { at: now, shown } : null;
    return looks === 'never';
  }

  /** True once: Start was pressed, and the page shows the same as before. */
  poll(now: number, shown: Shown): boolean {
    const { asked } = this;
    if (!asked) return false;
    if (shown.menu !== asked.shown.menu || Math.abs(shown.texts - asked.shown.texts) > FEW) { this.asked = null; return false; }
    if (asked.shown.caught && !shown.caught) { this.asked = null; return false; } // it lets go of the mouse for its menu
    if (now - asked.at < WAIT || (shown.looks ?? LOOKS) - (asked.shown.looks ?? 0) < LOOKS) return false;
    this.asked = null;
    return true;
  }
}

/** What Y can do for a pause: the button Start of a gamepad, Escape, or the key that the page names for it. */
export type Way = 'start' | 'escape' | 'key';
const WATCH = 1500; // ms: so long we look whether the game goes on
const STEP = 1e-4;
const FADES = 1 / 4; // a camera that glides to its rest is slower at the end by more than that: the game has stopped
const STILL = 700; // ms without a move: it stood still already when Y was pressed

/** What a page says of its pause may be wrong or missing. What counts is what comes of it: no menu after Y, and the game goes on, then the
 * next Y tries another way. A game that stands still may have stopped without a word: nothing is changed then, for Y has to start it again. */
export class PauseWays {
  /** The way to go; null: as the page says. */
  way: Way | null = null;
  /** It has brought a menu: that is it. */
  sure = false;
  /** Every way was tried, more than one press in all, and the game went on each time: the page has no pause. A menu after Y takes that back. */
  none = false;
  private readonly tried = new Set<Way>();
  private misses = 0;
  /** The last Y may have stopped the game: the next one starts it again, and says nothing of its way. */
  private stopped = false;
  /** The way before this one, where one press was enough to leave it: it may have been the right one after all. */
  private left: Way | null = null;
  private place: readonly number[] = [];
  private movedAt = -Infinity;
  private asked: { at: number; by: Way; /** the game stood still when it was pressed */ stood: boolean; /** it may only end a pause */ ends: boolean; /** how far the camera went in the first and in the last third of the watch */ went: [number, number]; /** pressed just before it, and nothing came of that */ before: readonly Way[]; /** pressed again too soon: a pause may have come and gone */ twice: boolean; /** the page has let go of the mouse, as for a menu */ lets: boolean; shown: Shown; from: number | null; pos: readonly number[]; polls: number; moves: number } | null = null;

  /** Something else was tried after Y: what comes now is no answer to it. */
  drop(): void { this.asked = null; }

  /** Y was pressed and has done this. */
  pressed(now: number, by: Way, shown: Shown): void {
    const was = this.asked;
    this.asked = shown.menu || this.sure ? null : { at: now, by, stood: now - this.movedAt > STILL, ends: this.stopped || (!!was?.ends && was.by !== by), went: [0, 0], before: was && was.by !== by ? [...was.before, was.by] : [], twice: was?.by === by, lets: false, shown, from: null, pos: [], polls: 0, moves: 0 };
    this.stopped = false;
  }

  /** `pos`: where the game has its camera. True once: another way from now on. */
  poll(now: number, shown: Shown, pos: readonly number[], ways: () => readonly Way[]): boolean {
    if (this.place.length !== pos.length || pos.some((v, i) => Math.abs(v - this.place[i]!) > STEP)) this.movedAt = now;
    this.place = [...pos];
    const { asked } = this;
    if (!asked) return false;
    if (shown.menu) {
      // Where nothing has paused it before, it may as well be the end of the game that came just then: only a second time is sure.
      const other = this.way !== asked.by, back = this.none;
      this.asked = null; this.sure = !back; this.way = asked.by; this.none = false;
      return other || back;
    }
    if (asked.by === 'start' && asked.shown.caught && !shown.caught) asked.lets = true;
    if (now - asked.at < WAIT || (shown.looks ?? LOOKS) - (asked.shown.looks ?? 0) < LOOKS) return false;
    if (asked.from !== null) {
      asked.polls++;
      if (pos.some((v, i) => Math.abs(v - asked.pos[i]!) > STEP)) asked.moves++;
      const third = Math.floor((now - asked.from) * 3 / WATCH);
      if (third !== 1) asked.went[third ? 1 : 0] += Math.hypot(...pos.map((v, i) => v - asked.pos[i]!));
    }
    asked.from ??= now;
    asked.pos = [...pos];
    if (now - asked.from < WATCH) return false;
    this.asked = null;
    const all = ways(), next = all[(all.indexOf(asked.by) + 1) % all.length];
    // More to read than before, and it stays: something has come up. What a game says for a moment comes and goes.
    const rests = asked.moves < asked.polls / 2 || asked.went[1] < asked.went[0] * FADES;
    if (asked.lets || shown.texts - asked.shown.texts > FEW || rests) {
      this.stopped = !asked.ends;
      // It stood still before and does so after, and this way is a new one: the press before may have been the pause.
      const back = rests && asked.stood && asked.by === this.way && this.left && all.includes(this.left) ? this.left : null;
      if (back) { this.way = back; this.left = null; this.stopped = true; }
      return !!back;
    }
    if (asked.ends) return false;
    const { none } = this, other = !!next && next !== asked.by;
    if (!asked.twice) { this.misses++; for (const w of [...asked.before, asked.by]) this.tried.add(w); }
    this.none ||= this.misses > 1 && all.every((w) => this.tried.has(w));
    if (other) { this.left = asked.by; this.way = next; }
    return other || this.none !== none;
  }
}

const OFTEN = 5, LATELY = 3000; // so many messages in so many ms: others are in this game, or it is run elsewhere

/** Does the page play with somebody over the net? A world that others go on with can't be stopped here. */
export class OnlineWatch {
  private readonly came: number[] = [];
  private readonly calls = new Set<{ connectionState?: string }>();

  constructor(private readonly win: Window & typeof globalThis) {
    this.noting('WebSocket', (s) => { s.addEventListener('message', () => { this.heard(); }); });
    this.noting('RTCPeerConnection', (c) => { this.calls.add(c as unknown as { connectionState?: string }); });
  }

  heard(): void { this.came.push(this.win.performance.now()); if (this.came.length > OFTEN) this.came.shift(); }

  get with(): boolean {
    for (const c of this.calls) if (c.connectionState === 'closed') this.calls.delete(c);
    return [...this.calls].some((c) => c.connectionState === 'connected') || (this.came.length === OFTEN && this.win.performance.now() - this.came[0]! < LATELY);
  }

  private noting(name: 'WebSocket' | 'RTCPeerConnection', made: (one: EventTarget) => void): void {
    const Own = this.win[name] as (new (...args: never[]) => EventTarget) | undefined;
    if (!Own) return;
    (this.win as unknown as Record<string, unknown>)[name] = new Proxy(Own, {
      construct: (target, args, as) => { const one = Reflect.construct(target, args, as) as EventTarget; try { made(one); } catch { /* the page has its own all the same */ } return one; },
    });
  }
}

const TRIES = 300; // ms: the page gets its key or its button all the same, and the frames to see it. It may have a pause by now
const GOES = 500; // ms: what was under way when it was stopped has come to its end by then

/**
 * A pause for a page that has none: it gets no frames, as in a tab that nobody looks at, which every page has to live with. Its world is drawn on from where
 * the head is. One that moves its world by a timer goes on all the same: that is no pause, and it gets its frames back.
 */
export class HeldPage {
  /** Since when, ms, or from when on; null: it runs. */
  private since: number | null = null;
  private held = false;
  private place: readonly number[] | null = null;
  /** It went on without frames. */
  failed = false;

  get on(): boolean { return this.held; }
  hold(now: number, atOnce = false): void { this.since = atOnce ? now : now + TRIES; this.held = atOnce; this.place = null; }
  go(): void { this.since = this.place = null; this.held = false; }

  /** `pos`: where the game has its camera. 'holds' once: from now on. 'goes' once: it has not stopped, or shows a menu that has to work. */
  poll(now: number, pos: readonly number[], menu: boolean): 'holds' | 'goes' | null {
    if (this.since === null) return null;
    if (!menu) {
      if (!this.held && now >= this.since) { this.held = true; return 'holds'; }
      if (now - this.since < GOES) return null;
      this.place ??= [...pos];
      if (!pos.some((v, i) => Math.abs(v - this.place![i]!) > STEP)) return null;
      this.failed = true;
    }
    const was = this.held;
    this.go();
    return was ? 'goes' : null;
  }
}
