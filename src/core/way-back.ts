// Some games open another page for the race itself: "Quick Race" is a link. No headset session lives through that, and the browser wants
// a press from the player before it gives the next one. So the new page remembers that the player was in VR, and any press on it goes back in.
import { READY } from './start-advice';

const KEY = 'tab2vr.back';
const FRESH_MS = 60_000; // from one page to the next
const WAIT_MS = 180_000; // for the game to load, and for the press
export const BACK = 'Another page of the game has opened: click anywhere to go back into VR';

type Win = Window & typeof globalThis;

/** `at`: what the page before has left. Was that just now? */
export function justLeft(at: string | null, now: number): boolean {
  const ago = at ? now - Number(at) : NaN;
  return ago >= 0 && ago < FRESH_MS;
}

export class WayBack {
  private until = 0;
  /** `ready`: is there something to go into; `own`: the tag of our panel, its buttons do what they say. */
  constructor(private readonly win: Win, ready: () => boolean, enter: () => void, own: string) {
    const at = this.storage((s) => { const v = s.getItem(KEY); s.removeItem(KEY); return v; });
    if (!justLeft(at, Date.now())) return;
    this.until = win.performance.now() + WAIT_MS;
    const press = (e: PointerEvent) => {
      if (!this.waits) return stop();
      if (!e.isTrusted || e.button !== 0 || !ready()) return;
      stop();
      if ((e.target as Element | null)?.localName !== own) enter();
    };
    const stop = () => { this.until = 0; win.removeEventListener('pointerdown', press, true); };
    win.addEventListener('pointerdown', press, true);
  }

  private get waits(): boolean { return this.win.performance.now() < this.until; }

  /** The page goes away. `inVr`: with the player in VR; or on the way back there, when one page only leads to the next. */
  leaves(inVr: boolean): void { if (inVr || this.waits) this.storage((s) => s.setItem(KEY, String(Date.now()))); }

  /** What the panel says instead of `usual`. */
  advice(usual: string): string { return usual === READY && this.waits ? BACK : usual; }

  /** Of this tab only. Some pages may not have one. */
  private storage<T>(use: (s: Storage) => T): T | null { try { return use(this.win.sessionStorage); } catch { return null; } }
}
