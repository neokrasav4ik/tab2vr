// Games that a site shows inside a frame from another address (itch.io, Claude artifacts). tab2vr runs in the page and in the frame
// separately: the one with the 3D view shows the panel, the others say on theirs what the player can do.

export interface FoundFrame { url: string; /** may it open VR there? */ vr: boolean }

/**
 * The frame a page may show its game in: the largest, larger than any canvas of the page itself. Ads are smaller, but a video or a
 * consent window looks the same from outside: only tab2vr inside the frame knows for sure.
 * The extension's popup sends this function into pages as text: it must not use anything from outside.
 */
export function findGameFrame(): (FoundFrame & { element: HTMLIFrameElement }) | null {
  const area = (e: Element): number => {
    const { width, height } = e.getBoundingClientRect();
    return Math.min(width, height) > 300 && width * height >= 120_000 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ? width * height : 0;
  };
  let element: HTMLIFrameElement | null = null, most = 0;
  for (const f of document.querySelectorAll('iframe')) {
    const a = area(f);
    if (a > most) { most = a; element = f; }
  }
  if (!element) return null;
  for (const c of document.querySelectorAll('canvas')) if (area(c) >= most) return null;
  const policy = (element as { featurePolicy?: { allowsFeature(name: string): boolean } }).featurePolicy;
  return { element, url: element.src, vr: policy?.allowsFeature('xr-spatial-tracking') ?? true };
}

/** Does the site, and the page around this frame, let it open VR? */
export function vrAllowed(doc: Document): boolean {
  return (doc as { featurePolicy?: { allowsFeature(name: string): boolean } }).featurePolicy?.allowsFeature('xr-spatial-tracking') ?? true;
}

/**
 * What there is in a page, for the page around it.
 * game: a 3D view; blocked: one that may not open VR; foreign: a game that is not made with three.js; waiting: tab2vr, but no 3D view yet;
 * closed: its game may be in a frame without tab2vr.
 */
export type FrameState = 'game' | 'blocked' | 'foreign' | 'waiting' | 'closed';
const STATES: readonly unknown[] = ['game', 'blocked', 'foreign', 'waiting', 'closed'] satisfies FrameState[];

const ICON = 'press the tab2vr icon of the browser, then “';
const OWN_TAB = `VR is not allowed in this frame: ${ICON}Open the frame in its own tab”`;
const SITE_BLOCKS = 'This site does not allow VR';
const WAITING = 'No 3D scene yet, neither on this page nor in its frame: start the game first';
const FOREIGN = 'tab2vr can\'t show this game in VR: it is not made with three.js';
const NO_SCENE = 'No 3D scene on this page yet: start the game. If the game is in the frame from another site, ';
const CLOSED = `${NO_SCENE}${ICON}VR in the frame”`;
const BARRED = `${NO_SCENE}${ICON}Open the frame in its own tab”`;
/** A frame that has just appeared has not had the time to answer. */
const ANSWER_MS = 3000;

export class GameFrame {
  private readonly answers = new WeakMap<object, FrameState>();
  private readonly inside: boolean;
  private readonly allowed: boolean;
  private since = { element: null as Element | null, at: 0 };
  private told: FrameState | null = null;
  private shown = false;
  /** the game is in a frame of this page, and has its own panel there */
  elsewhere = false;
  /** why VR can't start from here */
  advice: string | null = null;
  private address: string | null = null;

  /** `hasView`: has the page itself a 3D view? `foreign`: does it draw one without three.js? */
  constructor(private readonly win: Window & typeof globalThis, private readonly hasView: () => boolean, private readonly foreign: () => boolean = () => false) {
    this.inside = win.parent !== win;
    this.allowed = vrAllowed(win.document);
    win.addEventListener('message', (e: MessageEvent<unknown>) => {
      const state = (e.data as { tab2vr?: unknown } | null)?.tab2vr;
      if (e.source && STATES.includes(state)) this.answers.set(e.source, state as FrameState);
    });
    this.tell('waiting');
  }

  get blocked(): boolean { return !this.allowed; }
  get report(): object { return { inside: this.inside, vrAllowed: this.allowed, game: this.address?.split(/[?#]/)[0] ?? null, elsewhere: this.elsewhere }; }
  /** Nothing to press here: a frame without a game, such as an ad, or a page whose game has a panel of its own. */
  get quiet(): boolean { return this.elsewhere || (this.inside && !this.shown); }

  update(): void {
    const view = this.hasView(), found = this.look(), inner = found?.element.contentWindow;
    const answer = inner ? this.answers.get(inner) : undefined;
    this.elsewhere = answer === 'game' || answer === 'blocked';
    this.address = found?.url || null;
    if (view && Math.min(this.win.innerWidth, this.win.innerHeight) > 300) this.shown = true;
    const own = view || this.shown; // a game may throw its view away and make another one
    if (!this.elsewhere && !own && found && !answer && this.win.performance.now() - this.since.at < ANSWER_MS) return;
    this.advice = this.elsewhere || (!own && !found) ? null
      : own ? (this.allowed ? null : this.inside ? OWN_TAB : SITE_BLOCKS)
      : answer === 'foreign' ? FOREIGN : answer === 'waiting' ? WAITING : found!.vr ? CLOSED : BARRED;
    this.tell(this.elsewhere ? answer! : own ? (this.allowed ? 'game' : 'blocked') : found ? answer ?? 'closed' : this.inside && this.foreign() ? 'foreign' : 'waiting');
  }

  private look(): ReturnType<typeof findGameFrame> {
    const found = findGameFrame();
    if (found?.element !== this.since.element) this.since = { element: found?.element ?? null, at: this.win.performance.now() };
    return found;
  }

  private tell(state: FrameState): void {
    if (!this.inside || this.told === state) return;
    this.told = state;
    this.win.parent.postMessage({ tab2vr: state }, '*');
  }
}
