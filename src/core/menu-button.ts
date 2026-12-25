// Some pages know no key for their menu: there is a small button at the edge of the window, and nothing else. In the headset it is far
// from the eyes and small, so Y presses it: once Escape was sent and nothing came of it, and from then on right away.
import { isOwn } from './page-pointer';
import type { Shown } from './pause';

const PAUSE = /^\s*(?:(?:open|show|toggle)\s+)?(?:the\s+)?(?:game\s+)?(?:pause|пауза)(?:\s+(?:the\s+)?(?:game|menu))?\s*$/iu;
const MENU = /^\s*(?:(?:open|show|toggle)\s+)?(?:the\s+)?(?:game\s+)?(?:menu|settings|options|меню|настройки|menü|einstellungen|paramètres|menú|ajustes|opciones)(?:\s+menu)?\s*$/iu;
const SIGN = /^\s*[☰≡⚙⏸]\uFE0F?\s*$/u;
const WAIT = 900; // ms: our own look at the page's menus comes a few times a second
const LOOKS = 2;
const FEW = 2; // texts
const STEP = 1e-4;
const STILL = 700; // ms without a move of the camera before Y: it stood still already

type Win = Window & typeof globalThis;

/** What a button is called: what is read out for it, or what is written on it. */
const nameOf = (b: Element): string => b.getAttribute('aria-label') || b.textContent?.trim() || b.getAttribute('title') || '';
/** 2: a pause, 1: a menu, 0: something else. "Main menu" and "Quit" leave the game: not those. */
export const rank = (name: string): number => (PAUSE.test(name) || /^\s*⏸/u.test(name) && SIGN.test(name) ? 2 : MENU.test(name) || SIGN.test(name) ? 1 : 0);

const usable = (win: Win, el: Element): boolean => {
  const r = el.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
  if (!el.isConnected || r.width < 4 || r.height < 4 || x < 0 || y < 0 || x > win.innerWidth || y > win.innerHeight || el.matches(':disabled')) return false;
  const top = win.document.elementsFromPoint(x, y).find((e) => !isOwn(e));
  return !!top && el.contains(top) && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
};

/** The page's own button for its menu, if a mouse could press it now. */
export function findMenuButton(win: Win): HTMLElement | null {
  const all = [...win.document.querySelectorAll<HTMLElement>('button,[role="button"]')].map((b) => ({ b, n: isOwn(b) ? 0 : rank(nameOf(b)) }));
  return all.filter(({ n }) => n > 0).sort((a, b) => b.n - a.n).find(({ b }) => usable(win, b))?.b ?? null;
}

const press = (win: Win, el: HTMLElement): void => {
  const r = el.getBoundingClientRect(), at = { bubbles: true, cancelable: true, composed: true, view: win, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 };
  const pointer = { ...at, pointerId: 1, pointerType: 'mouse', isPrimary: true };
  el.dispatchEvent(new win.PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  el.dispatchEvent(new win.MouseEvent('mousedown', { ...at, buttons: 1 }));
  el.dispatchEvent(new win.PointerEvent('pointerup', pointer));
  el.dispatchEvent(new win.MouseEvent('mouseup', at));
  el.dispatchEvent(new win.MouseEvent('click', { ...at, detail: 1 }));
};

export class MenuButton {
  /** It has brought a menu: Y presses it from now on. */
  known: HTMLElement | null = null;
  private asked: { at: number; shown: Shown; stood: boolean; el: HTMLElement | null } | null = null;
  private readonly vain = new WeakSet<HTMLElement>();
  private place: readonly number[] = [];
  private movedAt = -Infinity;

  constructor(private readonly win: Win, private readonly find: () => HTMLElement | null = () => findMenuButton(win), private readonly can: (el: HTMLElement) => boolean = (el) => usable(win, el)) {}

  /** There is one, whether Y has pressed it yet or not. */
  get there(): boolean { return !!this.known || !!this.find(); }

  /** Y. True: the button is pressed, and no key is needed. */
  press(): boolean {
    if (!this.known) return false; // the key is on its way, and what comes of it is still to be seen
    if (!this.known.isConnected) this.known = this.find();
    if (!this.known || !this.can(this.known)) return false;
    press(this.win, this.known);
    return true;
  }

  /** Y was pressed and has sent a key. */
  sent(now: number, shown: Shown): void { this.asked = shown.menu || this.known ? null : { at: now, shown, stood: now - this.movedAt > STILL, el: null }; }

  /** `pos`: where the game has its camera. 'pressed': nothing came of the key, and the button is pressed. 'known': that has brought a menu. */
  poll(now: number, shown: Shown, pos: readonly number[]): 'pressed' | 'known' | null {
    if (this.place.length !== pos.length || pos.some((v, i) => Math.abs(v - this.place[i]!) > STEP)) this.movedAt = now;
    this.place = [...pos];
    const { asked } = this;
    if (!asked) return null;
    const came = shown.menu || Math.abs(shown.texts - asked.shown.texts) > FEW || !!asked.shown.caught && !shown.caught;
    if (asked.el) {
      if (came || asked.el.getAttribute('aria-expanded') === 'true') { this.known = asked.el; this.asked = null; return 'known'; }
      if (now - asked.at > 2 * WAIT && (shown.looks ?? LOOKS) - (asked.shown.looks ?? 0) >= LOOKS) { this.vain.add(asked.el); this.asked = null; }
      return null;
    }
    if (came) { this.asked = null; return null; }
    if (now - asked.at < WAIT || (shown.looks ?? LOOKS) - (asked.shown.looks ?? 0) < LOOKS) return null;
    this.asked = null;
    if (!asked.stood && now - this.movedAt > STILL) return null; // it has stopped without a word: that was the pause
    const el = this.find();
    if (!el || this.vain.has(el)) return null;
    this.asked = { ...asked, at: now, shown, el };
    press(this.win, el);
    return 'pressed';
  }
}
