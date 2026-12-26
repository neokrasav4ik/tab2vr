// A computer with a touch screen, or only with a driver for one, says so to every page, and many pages then wait for fingers: they show
// the buttons for a phone, take no notice of the mouse or the keys and draw a poorer picture. Most of them ask once, while they load. So where
// the mouse comes first (a desktop computer or a laptop), the page never hears of the touch screen: a finger is still a click there. Where
// fingers come first, the page is told that there is a mouse only during a session: in a headset there are no fingers.
// Its style sheets ask the computer, not the page: during a session they, too, are made to find a mouse. Else buttons for thumbs lie over the
// game, where nobody can use them, and a column of them looks like a menu: then the trigger only clicks, and a car gets no gas.

const HANDLERS = ['ontouchstart', 'ontouchmove', 'ontouchend', 'ontouchcancel'];
const NEVER = '(max-width: 0px)', ALWAYS = '(min-width: 0px)';

/** The same question for a computer with a mouse and no touch screen. Null: it does not ask about that. */
export function withMouse(media: string): string | null {
  const asked = media
    .replace(/\(\s*(?:any-)?pointer\s*(?::\s*(\w+)\s*)?\)/gi, (_, v?: string) => (!v || v.toLowerCase() === 'fine' ? ALWAYS : NEVER))
    .replace(/\(\s*(?:any-)?hover\s*(?::\s*(\w+)\s*)?\)/gi, (_, v?: string) => (!v || v.toLowerCase() === 'hover' ? ALWAYS : NEVER));
  return asked === media ? null : asked;
}

const LOOK_MS = 1000; // a page may bring more styles while it is played

/** The style sheets of the page as on a computer with a mouse only, and back again. */
export class MouseStyles {
  private readonly changed = new Map<MediaList, [theirs: string, ours: string]>();
  private readonly seen = new WeakMap<CSSStyleSheet, number>(); // and how many rules it had: scripts add rules to a sheet that is there already
  constructor(private readonly doc: Document) {}

  /** What has come since the last look. */
  look(): void {
    for (const sheet of [...this.doc.styleSheets, ...(this.doc.adoptedStyleSheets ?? [])]) this.sheet(sheet);
  }

  back(): void {
    // Not where the page has written something else there meanwhile.
    for (const [media, [theirs, ours]] of this.changed) if (media.mediaText === ours) media.mediaText = theirs;
    this.changed.clear();
  }

  private sheet(sheet: CSSStyleSheet): void {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { return; } // from another site, or not loaded yet
    if (this.seen.get(sheet) === rules.length) return;
    this.seen.set(sheet, rules.length);
    this.ask(sheet.media);
    this.rules(rules);
  }

  private rules(rules: CSSRuleList): void {
    for (const rule of rules as Iterable<CSSRule> & CSSRuleList) {
      const { media, cssRules, styleSheet } = rule as CSSRule & { media?: MediaList; cssRules?: CSSRuleList; styleSheet?: CSSStyleSheet | null };
      if (media) this.ask(media);
      if (styleSheet) this.sheet(styleSheet);
      if (cssRules?.length) this.rules(cssRules);
    }
  }

  private ask(media: MediaList): void {
    const theirs = media.mediaText, ours = theirs && withMouse(theirs);
    if (!ours) return;
    media.mediaText = ours;
    this.changed.set(media, [theirs, media.mediaText]);
  }
}

export class TouchScreen {
  private styles: MouseStyles | null = null;
  private looking = 0;
  private restore: (() => void) | null = null;
  /** Before the page's own scripts: it finds a mouse only, for as long as it is open. */
  constructor(private readonly win: Window & typeof globalThis) {
    this.coarse = this.asksCoarse();
    if (!this.there || !win.matchMedia('(pointer: fine)').matches) return;
    this.hide();
    this.always = true;
    // Many pages look only whether these are there.
    for (const owner of [win, win.Document.prototype, win.HTMLElement.prototype, win.SVGElement.prototype]) for (const name of HANDLERS) Reflect.deleteProperty(owner, name);
  }

  /** The computer has said to the page that it can be touched. */
  get there(): boolean { return !this.always && (this.hidden || this.coarse || this.win.navigator.maxTouchPoints > 0); }
  /** Some drivers name no points, and the styles of the page find fingers all the same. */
  private coarse = false;
  private asksCoarse(): boolean { return this.win.matchMedia('(any-pointer: coarse)').matches; }
  private hidden = false;
  private always = false;

  /** A session begins: from here on the page finds a mouse only, in its styles as well. */
  begin(): void {
    if (this.styles) return;
    if (!this.always && !this.hidden) this.coarse = this.asksCoarse(); // it may have been plugged in since
    if (!this.always && !this.there) return;
    this.hide();
    const styles = this.styles = new MouseStyles(this.win.document);
    styles.look();
    this.looking = this.win.setInterval(() => styles.look(), LOOK_MS);
  }

  /** It is over: the page is as it was. */
  end(): void {
    this.win.clearInterval(this.looking);
    this.styles?.back();
    this.styles = null;
    this.show();
  }

  private hide(): void {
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

  private show(): void {
    if (this.always) return;
    this.restore?.();
    this.restore = null;
  }
}
