// Some games open another page for the race itself, or load their own page again. No headset session lives through that, and the browser
// gives the next one only for a press of the mouse, which the player can't see with the headset on. So in VR the page stays: it stops, and
// the next one opens in a frame that covers it. tab2vr runs in the frame too, and goes on there with the session of the page around it.
import type { Log } from './log';

type Win = Window & typeof globalThis;

export interface Navigate extends Event {
  navigationType: string; hashChange: boolean; downloadRequest: string | null; formData: FormData | null;
  destination: { url: string; sameDocument: boolean };
}

/** What the page around gives to the one in its frame. */
export interface Lent {
  session: XRSession;
  /** the frame draws to the headset now */
  taken(): void;
  /** the page in the frame goes away: the next one there may go on */
  gone(): void;
  /** the frame can't go on */
  failed(why: string): void;
}

/** What the page needs from tab2vr for that. */
export interface Host {
  /** the session that a next page could go on with; null: not in VR, or one that can't be passed on */
  session(): XRSession | null;
  /** the page draws no more, and the headset shows the waiting room */
  pause(): void;
  /** the next page draws to the headset */
  resumed(): void;
  end(why: string): void;
}

/** Another page, or this one again, that can open in a frame here. `at`: the address of the page that asks. */
export function opensPage(e: Pick<Navigate, 'cancelable' | 'navigationType' | 'hashChange' | 'downloadRequest' | 'formData' | 'destination'>, at: string): boolean {
  if (!e.cancelable || e.destination.sameDocument || e.hashChange || e.navigationType === 'traverse' || e.downloadRequest !== null || e.formData) return false;
  try { return new URL(e.destination.url).origin === new URL(at).origin; } catch { return false; }
}

/** What the page around this one lends it, if it is one that tab2vr has opened. */
export function lentTo(win: Win): Lent | null {
  try {
    if (win.parent === win || /^about:/.test(win.location.href)) return null;
    return (win.parent as Win & { __tab2vr?: { nextPage?: NextPage } }).__tab2vr?.nextPage?.lend(win) ?? null;
  } catch { return null; } // a page of another site
}

/** Some sites answer a frame with an error, and the tab with the page. */
function refused(win: Win): boolean {
  const [page] = win.performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return (page?.responseStatus ?? 0) >= 400;
}

export class NextPage {
  private frame: HTMLIFrameElement | null = null;
  /** the address that the frame shows, or is to show */
  private next = '';
  private leaving = false;
  /** the page is told that it is closed, and is not */
  stopping = false;
  /** the page in the frame has drawn to the headset */
  private shows = false;
  private readonly sounds = new Set<AudioContext>();
  /** how the session itself gives its frames */
  private ask: { of: XRSession; frames: XRSession['requestAnimationFrame'] } | null = null;

  constructor(private readonly win: Win, private readonly log: Log, private readonly host: Host) {
    this.watchSound();
    (win as unknown as { navigation?: EventTarget }).navigation?.addEventListener('navigate', (event) => {
      const e = event as Navigate;
      if (e.defaultPrevented || this.leaving || !host.session() || !opensPage(e, win.location.href)) return;
      e.preventDefault();
      this.open(e.destination.url);
    });
  }

  /** The frame's page asks as soon as it starts. */
  lend(asks: Window): Lent | null {
    const session = this.host.session();
    if (!session || !this.frame || this.frame.contentWindow !== asks) return null;
    this.tellTimeOf(asks, session);
    const { host, frame } = this, here = (act: () => void) => { if (this.frame === frame) act(); };
    return {
      session,
      taken: () => here(() => { this.shows = true; host.resumed(); }),
      gone: () => here(() => host.pause()),
      failed: (why) => here(() => host.end(why)),
    };
  }

  /**
   * The session counts its time from the start of this page, the page in the frame from its own: that is minutes less. When it leaves VR
   * its clock would jump back, and a world that moves by the time since the last frame falls apart.
   */
  private tellTimeOf(page: Window, session: XRSession): void {
    if (this.ask?.of !== session) this.ask = { of: session, frames: session.requestAnimationFrame };
    const { frames } = this.ask, later = this.win.performance.timeOrigin - page.performance.timeOrigin;
    session.requestAnimationFrame = (cb) => frames.call(session, (time, frame) => cb(time + later, frame));
  }

  /**
   * A page may start its sound only when somebody presses something, and waits for a key or the mouse. The player has pressed enough for the
   * browser on the page before, but this one hears nothing of it when the race is driven with the controllers: so their trigger is told to it.
   */
  wakeSound(session: XRSession): void {
    const { win, sounds } = this;
    let left = 3;
    const pressed = () => win.setTimeout(() => { // what the trigger does by itself comes first
      if ([...sounds].some((c) => c.state === 'running')) left = 0;
      if (left-- <= 0) return session.removeEventListener('selectstart', pressed);
      const to = win.document.documentElement, common = { bubbles: true, cancelable: true, composed: true };
      for (const type of ['keydown', 'keyup']) to.dispatchEvent(new win.KeyboardEvent(type, { ...common, key: 'Alt', code: 'AltLeft' }));
      const mouse = { ...common, pointerId: 1, pointerType: 'mouse', isPrimary: true };
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) to.dispatchEvent(new (type.startsWith('p') ? win.PointerEvent : win.MouseEvent)(type, mouse));
    }, 300);
    session.addEventListener('selectstart', pressed);
  }

  private open(url: string): void {
    const { win, host } = this, { document: doc } = win;
    this.next = url;
    this.shows = false;
    if (this.frame) { // the page in the frame sends the whole tab on
      host.pause();
      this.frame.contentWindow!.location.replace(url);
      return;
    }
    this.log.info('the game opens another page: it opens inside this one, and VR goes on');
    this.stopPage();
    host.pause();
    const frame = this.frame = doc.createElement('iframe');
    frame.allow = 'xr-spatial-tracking; gamepad; autoplay; fullscreen; clipboard-write';
    // A frame starts with an empty page, and the first real one takes its window over when somebody has looked into it, as cookie banners do:
    // tab2vr would have started in the empty one, and not again. The page after an empty one that was loaded always gets a window of its own.
    frame.srcdoc = '<!doctype html>';
    frame.style.cssText = 'all: initial !important; position: fixed !important; inset: 0 !important; width: 100% !important; height: 100% !important; border: 0 !important; z-index: 2147483647 !important; background: #000 !important';
    frame.addEventListener('load', () => this.loaded());
    doc.body.replaceChildren(frame);
  }

  private loaded(): void {
    const { win, frame, next: url } = this;
    let at: string | null = null;
    try { at = frame!.contentWindow!.location.href; } catch { /* the site forbids frames, or has sent us to another one */ }
    if (at === null) return this.leave(url);
    if (at === 'about:srcdoc') return frame!.contentWindow!.location.replace(url);
    if (/^about:/.test(at)) return;
    if (!this.shows && refused(frame!.contentWindow as Win)) return this.leave(url);
    win.history.replaceState(null, '', at); // the tab shows it, and loads it again when asked to
    win.document.title = frame!.contentDocument!.title;
    frame!.contentWindow!.focus();
  }

  /** It can't stay inside: the tab goes there, as without us, and one press brings VR back. */
  private leave(url: string): void {
    this.log.info('the next page does not open inside this one: VR ends');
    this.leaving = true;
    this.win.location.href = url;
  }

  /** The page believes that it is closed; and what goes on by itself is stopped. */
  private stopPage(): void {
    const { win } = this, { document: doc } = win;
    const stop = (what: string, act: () => void) => { try { act(); } catch (e) { this.log.error('stopping the page: ' + what, e); } };
    this.stopping = true;
    stop('its end', () => { win.dispatchEvent(new win.PageTransitionEvent('pagehide')); });
    this.stopping = false;
    for (const s of this.sounds) if (s.state !== 'closed') stop('sound', () => void s.close().catch(() => {}));
    this.sounds.clear();
    for (const p of doc.querySelectorAll<HTMLMediaElement>('audio, video')) stop('music', () => p.pause());
    stop('timers', () => { for (let id = win.setTimeout(() => {}); id > 0; id--) win.clearTimeout(id); });
  }

  private watchSound(): void {
    const { win, sounds } = this, Own = win.AudioContext;
    if (!Own) return;
    win.AudioContext = new Proxy(Own, {
      construct(Class, args, as) {
        const c = Reflect.construct(Class, args, as) as AudioContext;
        sounds.add(c);
        c.addEventListener('statechange', () => { if (c.state === 'closed') sounds.delete(c); });
        return c;
      },
    });
  }
}
