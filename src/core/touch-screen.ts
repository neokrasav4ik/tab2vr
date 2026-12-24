// A computer with a touch screen, or only with a driver for one, says so to every page, and many pages then wait for fingers: they show
// the buttons for a phone and take no notice of the mouse or the keys. In a headset there are no fingers: during a session the page is told
// that there is a mouse only. Outside of it nothing changes, and the page's own buttons are there again.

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
  constructor(private readonly win: Window & typeof globalThis) {}

  /** The computer has said to the page that it can be touched. */
  get there(): boolean { return this.hidden || this.win.navigator.maxTouchPoints > 0; }
  private hidden = false;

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
    this.restore?.();
    this.restore = null;
  }
}
