// A computer with a touch screen, or only with a driver for one, says so to every page, and many pages then wait for fingers: they show
// the buttons for a phone, take no notice of the mouse or the keys and draw a poorer picture. Most of them ask once, while they load. So where
// the mouse comes first (a desktop computer or a laptop), the page never hears of the touch screen: a finger is still a click there. Where
// fingers come first, the page is told that there is a mouse only during a session: in a headset there are no fingers.

const HANDLERS = ['ontouchstart', 'ontouchmove', 'ontouchend', 'ontouchcancel'];
const NEVER = '(max-width: 0px)', ALWAYS = '(min-width: 0px)';

/** The same question for a computer with a mouse and no touch screen. Null: it does not ask about that. */
export function withMouse(media: string): string | null {
  const asked = media
    .replace(/\(\s*(?:any-)?pointer\s*(?::\s*(\w+)\s*)?\)/gi, (_, v?: string) => (!v || v.toLowerCase() === 'fine' ? ALWAYS : NEVER))
    .replace(/\(\s*(?:any-)?hover\s*(?::\s*(\w+)\s*)?\)/gi, (_, v?: string) => (!v || v.toLowerCase() === 'hover' ? ALWAYS : NEVER));
  return asked === media ? null : asked;
}

export class TouchScreen {
  private restore: (() => void) | null = null;
  /** Before the page's own scripts: it finds a mouse only, for as long as it is open. */
  constructor(private readonly win: Window & typeof globalThis) {
    if (!this.there || !win.matchMedia('(pointer: fine)').matches) return;
    this.hide();
    this.always = true;
    // Many pages look only whether these are there.
    for (const owner of [win, win.Document.prototype, win.HTMLElement.prototype, win.SVGElement.prototype]) for (const name of HANDLERS) Reflect.deleteProperty(owner, name);
  }

  /** The computer has said to the page that it can be touched. */
  get there(): boolean { return !this.always && (this.hidden || this.win.navigator.maxTouchPoints > 0); }
  private hidden = false;
  private always = false;

  /** From here on the page finds a mouse only. */
  hide(): void {
    if (this.restore || !this.there) return;
    const { win } = this, nav = win.navigator, lists = win.MediaQueryList.prototype;
    const points = Object.getOwnPropertyDescriptor(nav, 'maxTouchPoints'), matches = Object.getOwnPropertyDescriptor(lists, 'matches');
    const ask = win.matchMedia, theirs = matches?.get;
    Object.defineProperty(nav, 'maxTouchPoints', { configurable: true, get: () => 0 });
    // Also for the lists that the page has made before and goes on asking.
    if (theirs) Object.defineProperty(lists, 'matches', { ...matches, get(this: MediaQueryList): boolean {
      const media = withMouse(this.media);
      return theirs.call(media === null ? this : ask.call(win, media)) as boolean;
    } });
    this.hidden = true;
    this.restore = () => {
      if (points) Object.defineProperty(nav, 'maxTouchPoints', points); else delete (nav as unknown as Record<string, unknown>).maxTouchPoints;
      if (matches) Object.defineProperty(lists, 'matches', matches);
      this.hidden = false;
    };
  }

  show(): void {
    if (this.always) return;
    this.restore?.();
    this.restore = null;
  }
}
