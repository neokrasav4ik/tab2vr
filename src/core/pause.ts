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
  private asked: { at: number; by: Way; /** pressed just before it, and nothing came of that */ before: readonly Way[]; /** pressed again too soon: a pause may have come and gone */ twice: boolean; /** the page has let go of the mouse, as for a menu */ lets: boolean; shown: Shown; from: number | null; pos: readonly number[]; polls: number; moves: number } | null = null;

  /** Y was pressed and has done this. */
  pressed(now: number, by: Way, shown: Shown): void {
    const was = this.asked;
    this.asked = shown.menu || this.sure ? null : { at: now, by, before: was && was.by !== by ? [...was.before, was.by] : [], twice: was?.by === by, lets: false, shown, from: null, pos: [], polls: 0, moves: 0 };
  }

  /** `pos`: where the game has its camera. True once: another way from now on. */
  poll(now: number, shown: Shown, pos: readonly number[], ways: () => readonly Way[]): boolean {
    const { asked } = this;
    if (!asked) return false;
    if (shown.menu) { this.asked = null; this.sure = true; const other = this.way !== asked.by; this.way = asked.by; const back = this.none; this.none = false; return other || back; }
    if (asked.by === 'start' && asked.shown.caught && !shown.caught) asked.lets = true;
    if (now - asked.at < WAIT || (shown.looks ?? LOOKS) - (asked.shown.looks ?? 0) < LOOKS) return false;
    if (asked.from !== null) { asked.polls++; if (pos.some((v, i) => Math.abs(v - asked.pos[i]!) > STEP)) asked.moves++; }
    asked.from ??= now;
    asked.pos = [...pos];
    if (now - asked.from < WATCH) return false;
    this.asked = null;
    const all = ways(), next = all[(all.indexOf(asked.by) + 1) % all.length];
    // More to read than before, and it stays: something has come up. What a game says for a moment comes and goes.
    if (asked.lets || shown.texts - asked.shown.texts > FEW || asked.moves < asked.polls / 2) return false;
    const { none } = this, other = !!next && next !== asked.by;
    if (!asked.twice) { this.misses++; for (const w of [...asked.before, asked.by]) this.tried.add(w); }
    this.none ||= this.misses > 1 && all.every((w) => this.tried.has(w));
    if (other) this.way = next;
    return other || this.none !== none;
  }
}
