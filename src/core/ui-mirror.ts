// Keeps the screen in VR in step with the page's menus and HUD.
import { Covered } from './covered';
import { VrScreen } from './vr-screen';
import type { Hung } from './flat-world';
import type { Rig } from './rig';
import { shapeOf, type FlatScreen, type Part } from './flat-screen';
import type { Log } from './log';
import { MenuFitter } from './fit-menus';
import { MenuPictures } from './menu-pictures';
import { Hints, withAside } from './hints';
import { HudPieces, type Placed } from './hud-pieces';
import { renameKeyCaps } from './key-caps';
import { anyVisible, applyEdits, barRoomOf, barShiftOf, chooseContent, contentIn, cursorY, drawPageUi, liftOwn, MESSAGE_AT, readingPageUi, readingPictures, OwnAim, viewOf, withoutShades, withoutUnder, type Content, type Layout, type Picture, type Rect, type ScreenState, type TextItem } from './page-ui';
import { PageArt } from './page-art';
import { PageCanvases } from './page-canvases';
import { PageDrawings } from './page-drawings';
import type { FarMark } from './far-marks';
import type { Glass, GlassCanvas } from './far-glass';
import type { Through } from './tied-canvas';
import type { WorldLabels } from './world-labels';
import { CanvasReader } from './small-copy';
import { PictureGate } from './picture-gate';
import type { Profile } from './profile';
import { ReadingPace } from './reading-pace';
import { refresh, type LiveNumber } from './live-numbers';
import { UnderWorld } from './under-world';
import type { Settings } from './settings';

const UPDATE_MS = 200;
const LIVELY = 2000; // ms: how long a name that has just come up is looked at more often, if it moves by itself
const BRIEFLY = 2; // ms for that at a time
const BETWEEN = 1000, NO_MENU = 5000; // ms: a game may move things of its page over all of its window as it is played
const RETRY_MS = 1000; // the page had nothing yet to make our screen from
/** ms: a page says for a tenth of a second that a shot has hit. While he shoots, a page that is quick to read is read twice as often. */
const SHOOTS = 400, QUICK = 8;
const NEXT_STEP = 4;
const SOON_MS = 400; // how long a reading waits for what is on the page's canvases, the first time
const PICTURE_MS = 150; // how long to wait for the page to draw its HUD
const MENU_PIXELS = 2048; // for all of the page, as many as our screen has: a menu may be drawn on a canvas, with small letters
const HUD_PIXELS = 1280; // it changes all the time: keep the uploads small
const BEHIND_MS = 500; // ms: how often a menu gets its moving background anew, if nothing has been pressed
const MOUSE_MS = 3000;
const MESSAGE_MS = 2000;
const NEAR = 60, AWAY = 110; // px from our row of buttons
const NUDGE = 30; // px: less is not a mouse that somebody is using

/** Two updates with the same one look the same. Without the elements of the pictures: React hangs its own records on them, which lead back to the element. */
export const sameness = (what: unknown): string => JSON.stringify(what, (key, value: unknown) => (key === 'canvas' ? undefined : value));

/** How this page's screen is made and drawn. */
export interface ScreenHost<S extends FlatScreen> {
  /** One screen for each of these: the page's renderer or its graphics device. */
  owner: object;
  /** What the screen is made from: if that fails, another one may do. */
  from: object;
  make(): S;
  /** `cursor`: mouse position as fractions of the page. */
  /** `far`: drawings that mark things in the world. `shown`: there is something on the screen itself. */
  draw(screen: S, cursor: { x: number; y: number } | null, far: readonly FarMark[], shown: boolean, glass?: Glass | null): void;
}

/** Nobody knows what is on it now. */
const unknown = (p: Picture): boolean => !p.src && p.version === undefined;

type Canvases = 'finding' | 'pieces' | 'menu';

export class UiMirror {
  state: ScreenState = 'empty';
  texts = 0;
  /** Without those of our own panel, which comes and goes with the mouse. */
  pageTexts = 0;
  /** How often it has looked at the page to the end. */
  looks = 0;
  /** cost of one update, ms (smoothed) */
  cost = 0;
  /** The controller works as a mouse for the page: show all of it. */
  pointing = false;
  /** Something of ours is shown out in the world, whether there is anything on the screen or not. */
  pointed = false;
  /** How far above its place on the page our row of buttons is shown, px; 0: it is not on the screen. */
  barShift = 0;
  private bar: DOMRect | null = null;
  /**
   * The mouse has come up to our row of buttons, and the row has come down to it, to where it really is on the page. If it stayed above
   * the page, the mouse would be pushed on towards it, out of the page and into the browser's own bars, where its clicks are lost.
   */
  private lowered = false;
  private readonly fitter: MenuFitter;
  private soon: number | null = null;
  /** the update that is going on, and the timer of its next step */
  private going: Generator<boolean | void, void> | null = null;
  private began = 0;
  /** What is on the page's canvases, not here yet: the readings go on without it. One at a time, the card is asked for one thing only. `seen`: the last reading that needed it. */
  private late: { what: Canvases; reading: Generator<boolean | void, unknown>; seen: number } | null = null;
  /** The page's canvases as the last reading has found them. Null: not known yet. */
  private found: HTMLCanvasElement[] | null = null;
  /** What has come once since our screen was last empty: from then on it is waited for. */
  private readonly known = new Set<Canvases>();
  /** Nothing has been read since the headset is on. */
  private first = true;
  private step: number | null = null;
  private spent = 0;
  private readonly pace = new ReadingPace();
  private readonly covered: Covered;
  /** Until then nothing that comes over the game by itself is taken for a menu; and what has just come was not over one. */
  private calmUntil = -Infinity;
  private cameAt = -Infinity;
  private overGame = false;
  /** The last reading has found nothing new. */
  private same = false;
  private again = false;
  /** What is on the screen: its numbers, and how a few of its parts are drawn once more. */
  private live: { numbers: LiveNumber[]; again(places: Rect[]): Generator<void, void> } | null = null;
  private counting: Generator<void, void> | null = null;
  private readonly screens = new WeakMap<object, FlatScreen>();
  private screen: FlatScreen | null = null;
  private timer: number | null = null;
  private drawn = '';
  private size = { width: 0, distance: 0 };
  private message = { text: '', until: 0 };
  private mouse = { x: 0, y: 0, at: -Infinity };
  private outside = false;
  /** Where the mouse was when VR began, until it is really moved. It has just pressed Enter VR in that row: the row must not come down to it. */
  private resting: { x: number; y: number } | null = null;
  /** what the screen could not be made from, and when: a page may still be loading its scene */
  private failed: { from: object; at: number } | null = null;
  private errors = 0;
  private readonly bare = new Map<Element, () => void>();
  private readonly renamed = new Map<Element, () => void>();
  private hints: Hints;
  /** Pages without a profile: is this a menu? */
  guess: ((l: Layout) => boolean | undefined) | null = null;
  /** Pages without a profile: is the game itself drawn on this canvas? With this, the page's other canvases are looked for. */
  game: ((c: HTMLCanvasElement) => boolean) | null = null;
  /** Is it the game's, and nothing of the page shows through it? */
  solid: ((c: HTMLCanvasElement) => boolean) | null = null;
  /** … and which one is it? */
  gameCanvas: (() => HTMLCanvasElement | null) | null = null;
  /** a canvas over the page's window on which it shows its world now, see `CanvasCopies.shownOn` */
  worldOn: (() => HTMLCanvasElement | null) | null = null;
  private readonly under = new UnderWorld();
  /** … and on this one something else, by another renderer of the page? */
  other: ((c: HTMLCanvasElement) => boolean) | null = null;
  /** … a part of the middle of a large one that is left out: our own crosshair is in the world. */
  hole = 0;
  /** … or only small marks there are left out, and canvases stay whole: ours is there while the page has one (`aim.found`). */
  marksHole = 0;
  readonly aim = new OwnAim();
  /** What was on the screen at the last update. */
  last: Content | null = null;
  /** Something of the page's is on the screen there. */
  shows(x: number, y: number): boolean {
    const l = this.last, on = (r: Rect) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    return !!l && (l.items.some(on) || l.boxes.some(on) || !!l.pictures?.some(on) || !!l.drawings?.some(on));
  }
  /** The page shows a menu, and not only because the mouse on the desk has moved. */
  menu = false;
  /** The page's canvases in a menu, as they were brought over last. */
  private behind: { key: string; at: number; pictures: Picture[] } | null = null;
  private readonly gate = new PictureGate();
  private readonly art: PageArt;
  private readonly canvases: PageCanvases;
  private readonly drawings: PageDrawings;
  /** Can the screen show what is out in the world? */
  worldSeen = false;
  /** Names that the page puts over things in its world. */
  labels: WorldLabels | null = null;
  /** The laser does not reach what can be pressed in the HUD. */
  unreached: (() => boolean) | null = null;
  private far: readonly FarMark[] = [];
  /** A canvas of the page with marks on things of its world. */
  private glass: GlassCanvas | null = null;
  /** What the page looks through now. */
  set through(f: () => Through | null) { this.canvases.through = f; }
  /** The marks on a canvas of the page have been looked at. */
  set looked(f: (trial: boolean, moved: boolean | null) => void) { this.pieces.looked = f; }
  /** Names are shown out there now. */
  private naming = false;
  /** What each of them was when it was last looked at on its own, and when that was, and since when it is that. */
  private readonly comers = new Map<HTMLElement, { key: string; at: number; since: number; lively: boolean }>();
  private readonly reader: CanvasReader;
  private readonly pieces: HudPieces;
  private readonly ofMenus: MenuPictures;

  constructor(
    private readonly win: Window & typeof globalThis, private readonly log: Log, private readonly settings: Settings,
    private readonly panel: { readonly settingsRect: DOMRect | null; readonly barRect: DOMRect | null }, private readonly adjusting: () => boolean,
    private readonly page: Pick<Profile, 'menus' | 'menusCover' | 'pictures' | 'picturesHole' | 'picturesBare' | 'picturesRedrawn' | 'fitMenus' | 'keys' | 'buttons' | 'mouse' | 'sameKeys' | 'pinned' | 'bars' | 'plates' | 'keyCaps'> = {},
  ) {
    this.hints = new Hints(page);
    this.art = new PageArt(win);
    this.covered = new Covered(win);
    this.reader = new CanvasReader(win);
    this.drawings = new PageDrawings(win, this.art, (text) => applyEdits(text, this.hints.edits(text)));
    this.canvases = new PageCanvases(win, this.reader, (c) => !!this.other?.(c));
    this.pieces = new HudPieces(win, this.reader, (c) => this.canvases.throughOf(c), () => this.log.info('menu screen: the page marks things of its world on a canvas, they are shown out there'));
    this.canvases.always = (c) => this.pieces.tied.is(c);
    this.ofMenus = new MenuPictures(win, (c) => !!this.solid?.(c));
    this.fitter = new MenuFitter(win);
    // Trusted: not the events our own pointer sends.
    win.addEventListener('mousemove', (e) => {
      if (!e.isTrusted) return;
      this.mouse = { x: e.clientX, y: e.clientY, at: this.now() };
      if (this.resting && Math.hypot(e.clientX - this.resting.x, e.clientY - this.resting.y) > NUDGE) this.resting = null;
      const lowered = !this.resting && this.nearBar();
      if (lowered !== this.lowered) { this.lowered = lowered; this.refreshSoon(); }
    }, true);
    // Out of the page: nothing it presses there comes to us, so there must be no cursor that seems to be on something.
    win.document.addEventListener('mouseout', (e) => { if (e.isTrusted && !e.relatedTarget) this.outside = true; }, true);
    // A pause begins or ends with it. On the window: who listens on the document is taken for the page, see PointerLock.cares.
    win.addEventListener('pointerlockchange', () => {
      if (this.timer === null) return;
      if (win.document.pointerLockElement) this.leaveMenu();
      this.hurry();
    }, true);
    win.document.addEventListener('mouseover', (e) => { if (e.isTrusted) this.outside = false; }, true);
  }

  /** The page is played with other buttons from now on. */
  setControls(page: ConstructorParameters<typeof Hints>[0]): void { this.hints = new Hints({ ...this.page, ...page }); }

  start(): void {
    this.stop();
    this.drawn = '';
    this.late = null;
    this.known.clear();
    this.found = null;
    this.first = true;
    this.resting = { x: this.mouse.x, y: this.mouse.y };
    this.pace.reset();
    this.covered.reset();
    this.calmUntil = this.cameAt = -Infinity;
    // Reading the page is slow, so it runs between headset frames, not inside them.
    let half = false;
    this.timer = this.win.setInterval(() => {
      half = !half;
      this.greet();
      if (this.covers()) return;
      if (half) this.count();
      if (!half || (this.hole && this.now() - this.aim.shotAt < SHOOTS && this.cost < QUICK)) this.update();
    }, UPDATE_MS / 2);
  }

  stop(): void {
    if (this.timer !== null) this.win.clearInterval(this.timer);
    if (this.soon !== null) this.win.clearTimeout(this.soon);
    if (this.step !== null) this.win.clearTimeout(this.step);
    this.timer = this.soon = this.step = this.going = this.live = this.counting = null;
    this.again = false;
    this.pointing = this.naming = false;
    this.comers.clear();
    this.screen = null;
    this.failed = null;
    this.size = { width: 0, distance: 0 };
    this.far = [];
    this.glass = null;
    this.pointed = false;
    this.state = 'empty';
    this.menu = false;
    this.texts = this.pageTexts = this.barShift = 0;
    this.lowered = false;
    this.fitter.restore();
    this.gate.release(); // the last one on, the first one off
    for (const changed of [this.renamed, this.bare]) { for (const undo of changed.values()) undo(); changed.clear(); }
    this.behind = null;
    this.pieces.release();
    this.canvases.release();
    this.reader.release();
  }

  /** All of it can be pressed: what is on it only the page knows. */
  isSheet(el: Element): boolean { return !!this.game && el === this.canvases.sheet; }

  /** Short message in front of the eyes. */
  say(text: string, ms = MESSAGE_MS): void { this.message = { text, until: this.now() + ms }; }

  /** The screen, if there is something on it. */
  get visible(): FlatScreen | null { return this.enabled() && this.drawn ? this.screen : null; }

  /** Show the result of a press without waiting for the next regular update. */
  refreshSoon(): void {
    if (this.behind) this.behind.at = -Infinity;
    this.soon ??= this.win.setTimeout(() => { this.soon = null; if (this.going) this.again = true; else this.update(); }, 40);
  }

  /** The player has pressed something that a menu comes or goes with, and waits for it. */
  hurry(): void { this.pace.hurry(this.now()); this.refreshSoon(); }

  /**
   * The game has caught the mouse, and with that no page is taken for a menu, see guess: ours goes at once, not after a reading of the page, which takes a
   * second when there are few frames. A reading that has begun before still has the menu's words, and is dropped.
   * Not in the middle of a press on the menu: a game in a pause may catch the mouse for it and give it back at once, and the press would come to nothing.
   */
  private leaveMenu(): void {
    if (this.state !== 'menu' || !this.guess || this.page.menus || this.canvases.sheet || this.pointing || this.adjusting() || this.panel.settingsRect) return;
    if (this.step !== null) this.win.clearTimeout(this.step);
    this.going = this.step = this.counting = this.live = null;
    this.again = this.menu = false;
    this.state = 'empty';
    this.drawn = '';
    this.late = null;
    this.known.clear();
    this.found = null;
    this.screen?.wipe();
  }

  /** The screen returns to where the player looks. */
  snap(): void { if (this.screen) this.screen.snap = true; }

  /** The page's frame begins and ends: its canvases are drawn only if they are about to be shown. */
  pageBegins(): void { this.gate.begin(); }
  pageEnds(): void { this.gate.end(); this.canvases.frameEnds(); }
  /** Another renderer of the page than the game's has drawn on its canvas. */
  drewBeside(c: HTMLCanvasElement): void { this.canvases.drew(c, this.state === 'menu'); }

  /** Where our screen hangs, whether there is anything on it or not. Null: it is switched off, or it can't be made. */
  screenFor<S extends FlatScreen>(host: ScreenHost<S>): S | null {
    this.screen ??= this.create(host);
    return this.enabled() ? this.screen as S | null : null;
  }

  /** Where the page's window hangs, for a world that belongs to it. Null: there is no screen for it yet. */
  hung(rig: Rig): Hung | null { return this.screen instanceof VrScreen ? this.screen.hung(rig) : null; }

  /** Call once per headset frame, after the scene has been drawn. */
  draw<S extends FlatScreen>(host: ScreenHost<S>): void {
    this.screen ??= this.create(host);
    const screen = this.enabled() ? this.screen : null, shown = !!this.drawn, far = this.enabled() ? this.far : [], through = this.enabled() && this.glass ? this.canvases.throughOf(this.glass.canvas) : null;
    if (!screen || (!shown && !far.length && !this.pointed && !through)) return;
    const { bar, mouse } = this;
    const x = mouse.x / this.win.innerWidth, y = mouse.y / this.win.innerHeight;
    const cursor = this.mouseActive() && !this.outside && x >= 0 && y >= 0 && x <= 1 && y <= 1 ? { x, y: cursorY(mouse, bar, this.barShift) / this.win.innerHeight } : null;
    host.draw(screen as S, cursor, far, shown, through && { ...this.glass!, through });
  }

  private create({ owner, from, make }: ScreenHost<FlatScreen>): FlatScreen | null {
    const known = this.screens.get(owner);
    if (known) { known.snap = true; return known; }
    const again = this.failed?.from === from;
    if (again && this.now() - this.failed!.at < RETRY_MS) return null;
    try {
      const s = make();
      this.screens.set(owner, s);
      this.log.info('menu screen ready');
      return s;
    } catch (e) {
      this.failed = { from, at: this.now() };
      if (!again) this.log.error('no menu screen in VR yet', e);
      return null;
    }
  }

  /** Something has come over the game: the page is read at once, and in large pieces. What a reading has found before is no longer so. */
  private covers(): boolean {
    const now = this.now(), asked = this.pace.asked(now), awaited = asked !== null;
    if (!this.screen || this.first || !this.enabled()) return false;
    // A press is answered at once, and after that no more often than the rest, or a page that moves would never be read to its end.
    if (now < this.calmUntil && !(awaited && (asked > this.cameAt || now >= this.cameAt + BETWEEN))) return false;
    if (!this.covered.changed(awaited)) return false;
    this.cameAt = now;
    this.calmUntil = now + BETWEEN;
    this.overGame = this.state !== 'menu';
    this.pace.rush(now);
    if (this.step !== null) this.win.clearTimeout(this.step);
    if (this.going && this.drawn) this.drawn = 'again'; // it may have been about to show that
    this.going = this.step = this.counting = null;
    this.again = false;
    this.update(true);
    return true;
  }

  private update(asked = false): void {
    if (!asked && this.covers()) return;
    if (this.going || !this.screen) return;
    this.gate.ask();
    this.going = this.updating(this.screen);
    this.spent = 0;
    this.pace.ends(this.began = this.now());
    if (this.step === null) this.goOn();
  }

  /**
   * "SPIN-OUT!" over somebody is there for a second, and a reading of the page may take as long. So the names out there are looked at between readings
   * as well: only what has come, gone or got other words is read, and what the page lets grow or fade meanwhile. Their numbers wait for the next reading.
   */
  private greet(): void {
    const { labels, comers } = this;
    if (!labels || !this.naming || !this.enabled()) return;
    const now = this.now();
    try {
      for (const el of labels.around()) {
        const was = comers.get(el), key = `${el.className}|${el.style.visibility}|${el.style.display}|${+(el.style.opacity || 1) > 0}|${(el.textContent ?? '').replace(/\d+/g, '0')}`;
        if (was?.key === key && !(was.lively && now - was.since < LIVELY)) continue;
        if (labels.isPressed(el) || this.far.some((m) => m.el !== el && m.el.contains(el))) { comers.set(el, { key, at: -Infinity, since: now, lively: false }); continue; } // whether that is out there is up to the readings
        const marks = labels.isShown(el) ? [...this.collected(this.drawings.labels([el], (e) => labels.isMiddle(e)))] : [];
        this.far = [...this.far.filter((m) => m.el !== el), ...marks];
        const since = was?.key === key ? was.since : now;
        comers.set(el, { key, at: now, since, lively: el.getAnimations({ subtree: true }).some((a) => a.playState === 'running') });
        if (this.now() - now > BRIEFLY) break;
      }
      for (const el of comers.keys()) if (!el.isConnected) { comers.delete(el); this.far = this.far.filter((m) => m.el !== el); }
    } catch (e) { if (++this.errors <= 3) this.log.error('names', e); }
  }

  /** In one go. */
  private collected<T>(work: Generator<unknown, T>): T { for (;;) { const step = work.next(); if (step.done) return step.value; } }

  /** What a reading has found, but those that have been looked at since it began are newer. */
  private withComers(marks: readonly FarMark[]): readonly FarMark[] {
    const { comers, began } = this, newer = (el: Element) => (comers.get(el as HTMLElement)?.at ?? -Infinity) >= began;
    for (const [el, { at }] of comers) if (at < began && !marks.some((m) => m.el === el)) comers.delete(el); // it is looked at anew
    return [...marks.filter((m) => !newer(m.el)), ...this.far.filter((m) => newer(m.el))];
  }

  /** The numbers that have changed since the page was read. While the page is being read they take the place of a piece of that. */
  private count(): void {
    if (!this.live?.numbers.length || this.counting) return;
    this.counting = this.recount(this.live);
    if (this.step === null) this.goOn();
  }
  private *recount(live: NonNullable<UiMirror['live']>): Generator<void, void> {
    const places = refresh(live.numbers);
    if (!places.length) return;
    this.drawn = 'numbers'; // the next reading is compared part by part
    yield;
    for (const _ of live.again(places)) { yield; if (this.live !== live) return; }
  }

  /** Between frames of the headset there is little time, less than an update of a big page takes. */
  private goOn(): void {
    this.step = null;
    const t0 = this.now(), piece = this.pace.piece(t0, this.first);
    let done = false, waits = false, counted = 0;
    try {
      do {
        if (this.counting) {
          if (this.counting.next().done) this.counting = null;
          counted = this.now() - t0;
          done = !this.counting && !this.going;
          continue;
        }
        const step = this.going?.next();
        done = !step || !!step.done;
        waits = step?.value === true;
      } while (!done && !waits && this.now() - t0 < piece);
    } catch (e) {
      done = true;
      this.counting = null;
      if (++this.errors <= 3) this.log.error('menu screen', e);
    }
    const now = this.now();
    this.pace.ends(now);
    this.spent += now - t0 - counted;
    if (!done) { this.step = this.win.setTimeout(() => this.goOn(), NEXT_STEP); return; }
    if (!this.going) return;
    this.going = null;
    this.looks++;
    if (this.same || this.state !== 'menu') this.pace.calm();
    if (this.overGame && this.state !== 'menu') this.calmUntil = now + NO_MENU;
    this.overGame = false;
    this.first = false;
    this.cost = this.cost ? this.cost * 0.8 + this.spent * 0.2 : this.spent;
    if (this.again) { this.again = false; this.update(); }
  }

  /**
   * The graphics card hands over what is on a canvas when it has done all it was given before, a busy one after seconds, and the page may have many.
   * The first time we do not wait that long: what needs no card is shown, and stays up to date meanwhile. Null: it is not here yet.
   */
  private *inTime<T>(what: Canvases, begin: () => Generator<boolean | void, T>): Generator<boolean | void, T | null> {
    const { late } = this;
    if (late && late.what !== what) return null;
    const reading = (late?.reading ?? begin()) as Generator<boolean | void, T>;
    // Asked only once in each reading, a slow page would have it seconds after it is there: the readings after the first one stay for a while.
    const from = late ? this.now() : this.began;
    for (;;) {
      const step = reading.next();
      if (step.done) { this.late = null; this.known.add(what); return step.value; }
      if (step.value === true && !this.known.has(what) && this.now() - from > SOON_MS) { this.late = { what, reading, seen: this.began }; return null; }
      yield step.value;
    }
  }

  /** Yields after each piece of work; true: there is nothing to do yet. */
  private *updating(screen: FlatScreen): Generator<boolean | void, void> {
    const { settings } = this, began = this.now(), was = this.state;
    this.same = true;
    if (!this.enabled()) { this.state = 'empty'; this.barShift = 0; this.far = []; this.glass = null; this.live = null; this.fitter.restore(); return; }
    if (this.page.fitMenus) this.fitter.update(this.page.fitMenus);
    yield;
    const world = this.game && this.worldSeen ? this.drawings.overWorld() : [], apart = this.state !== 'menu' && !!this.unreached?.();
    let names = this.game && this.labels ? yield* this.labels.finding(!this.hole, apart) : [];
    // A profile picks what is shown of the HUD. An open menu is shown as on any other page: without its plates and shades a window that opens over it lets the menu through.
    const opened = !this.game && !!this.page.menus && anyVisible(this.win.document, this.page.menus);
    let shaped = was === 'menu' || this.first || this.overGame; // what comes over the game is likely a menu
    const read = () => readingPageUi(this.win, this.page.menusCover ? this.page.menus : undefined, this.hints, this.page.pinned, this.page.bars, this.page.plates, opened ? this.page.menus! : !!this.game, names.length ? [...world, ...names] : world, this.art, this.gameCanvas?.(), shaped);
    let layout = yield* read();
    yield;
    // While the card still has to hand over what is on them, they are the ones we have found before: without them nobody would need it, and it would be asked for again and again.
    if (this.game && (!this.late || this.late.what === 'finding')) this.found = yield* this.inTime('finding', () => this.canvases.finding(this.game!));
    const there = this.game ? this.found : [], sheet = this.game && there ? this.canvases.sheet : null;
    let found = there?.filter((c) => c.isConnected) ?? [];
    yield;
    const menu = this.page.menus ? anyVisible(this.win.document, this.page.menus) : !!sheet || this.guess?.(layout);
    if (menu && apart && names.some((el) => this.labels!.isPressed(el))) { // now the laser comes, and they have to be there for it
      names = names.filter((el) => !this.labels!.isPressed(el));
      shaped = true;
      layout = yield* read();
    }
    // A picture over a screen in a cockpit is out there with the rest of it, see `fitOf`.
    if (!menu && settings.hud && !this.panel.settingsRect) found = found.filter((c) => !names.some((el) => el.contains(c) && this.labels!.fitOf(el)));
    const pictures = this.page.pictures ? anyVisible(this.win.document, this.page.pictures) : found.length > 0;
    yield;
    const { settingsRect } = this.panel;
    const settingsOpen = !!settingsRect;
    if (!this.size.width || !this.adjusting()) this.size = { width: settingsOpen ? settings.settingsWidth : settings.menuWidth, distance: settings.menuDistance };
    const large = ({ canvas }: Picture) => { if (!('getBoundingClientRect' in canvas)) return false; const { width, height } = canvas.getBoundingClientRect(); return this.canvases.isLarge(width, height); }; // as it is on the page: here it may be narrower
    const choose = () => chooseContent(layout, { hud: settings.hud, settingsOpen, mouseActive: this.mouseActive() || this.pointing, menu, pictures });
    let content = choose(), glass: GlassCanvas | null = null;
    if (content.state === 'menu' && !shaped && !settingsOpen) { // or it would stand there upright first
      shaped = true;
      layout = yield* read();
      content = choose();
    }
    if (content.state === 'menu' && this.state !== 'menu') screen.snap = true;
    if (pictures && content.state !== 'empty' && !settingsOpen) {
      content.pictures = yield* readingPictures(this.win.document, this.page.pictures ?? found, content.state === 'menu' && this.page.menusCover ? this.page.menus : undefined, this.page.picturesHole, this.art, (this.page.pictures && !opened) || sheet ? undefined : layout.panels);
      if (sheet) for (const p of content.pictures) p.back = this.win.getComputedStyle(sheet).backgroundColor;
      else if (!this.page.pictures) for (const p of content.pictures) if (large(p) && 'getContext' in p.canvas) this.pieces.watch(p.canvas);
      for (const { canvas } of content.pictures) if ('getContext' in canvas && !this.renamed.has(canvas)) this.renamed.set(canvas, renameKeyCaps(canvas, () => this.hints));
      if (!this.page.pictures && this.hole && !sheet) for (const p of content.pictures) if (large(p)) p.hole = this.hole;
      if (this.page.picturesBare || (!this.page.pictures && !sheet)) {
        for (const p of content.pictures) { const { canvas } = p; if ((this.page.picturesBare || large(p)) && 'getContext' in canvas && !this.bare.has(canvas)) this.bare.set(canvas, withoutShades(canvas, !this.page.pictures)); }
      }
    }
    if (this.game && !settingsOpen && content.state === 'menu') {
      const own = yield* this.ofMenus.finding();
      const pictures = own.length ? yield* readingPictures(this.win.document, own, undefined, undefined, this.art, layout.panels) : [];
      if (pictures.length) content.pictures = [...pictures.map((p) => ({ ...p, behind: this.ofMenus.isBackground(p) })), ...(content.pictures ?? [])];
    }
    if (!this.page.pictures && content.state === 'hud' && content.pictures) {
      yield;
      const { items, pictures: all } = content; // a laser needs everything in its place, but only a menu is pressed
      content.pictures = (yield* this.inTime('pieces', () => this.inPieces(all, large, layout, items))) ?? undefined;
      glass = this.glassOf(all.filter(large));
    }
    if (this.game && content.state === 'menu' && content.pictures) {
      yield;
      const { pictures: all } = content, words = content.items.some((i) => !i.own);
      // A menu that is drawn on a canvas itself shows at once what the laser points at.
      content.pictures = (yield* this.inTime('menu', () => this.inMenu(all, layout, words ? BEHIND_MS : 0))) ?? undefined;
    } else this.behind = null;
    if (this.game && !settingsOpen && settings.hud) {
      const { drawings, pictures } = yield* this.drawings.reading(world, layout.panels);
      const aside = layout.aside ?? [];
      if (drawings.length) content.drawings = !aside.length ? drawings : withAside(drawings, aside, (d, by) => ({
        ...d, x: d.x + by, shapes: d.shapes.map((s) => ({ ...s, m: s.m.map((v, i) => (i === 4 ? v + by : v)) })),
        ...(d.solid && { solid: d.solid.map((r) => ({ ...r, x: r.x + by })) }), ...(d.open && { open: { ...d.open, x: d.open.x + by } }) }));
      if (pictures.length) content.pictures = [...(content.pictures ?? []), ...(!aside.length ? pictures : withAside(pictures, aside, (p, by) => (p.clip ? p : { ...p, x: p.x + by })))];
      const canvas = content.state === 'menu' ? null : this.gameCanvas?.();
      if (canvas) {
        const own = yield* this.ofMenus.overGame(canvas, layout.panels ?? []);
        if (own.length) {
          content.pictures = [...(yield* readingPictures(this.win.document, own, undefined, undefined, this.art)), ...(content.pictures ?? [])];
          const hands = yield* this.ofMenus.hands(own);
          if (hands.length) {
            content.drawings = [...(content.drawings ?? []), ...hands];
            content.boxes = content.boxes.filter((b) => b.own || !hands.some((h) => Math.abs(h.x - b.x) < 2 && Math.abs(h.y - b.y) < 2 && Math.abs(h.w - b.w) < 3 && Math.abs(h.h - b.h) < 3)); // not once more as if they stood straight
          }
        }
      }
      if (content.state === 'empty' && (content.drawings?.length || content.pictures?.length)) Object.assign(content, { state: 'hud', boxes: layout.boxes.filter((b) => !b.own) });
    }
    const middle = this.hole || this.marksHole;
    if (middle && !this.page.pictures && content.state === 'hud') content = this.aim.without(content, layout, middle, this.now(), !this.hole);
    else if (middle && !this.page.pictures && content.state === 'empty') this.aim.without({ state: 'hud', items: layout.items, boxes: layout.boxes }, layout, middle, this.now(), !this.hole); // a page without a word may have one
    else this.aim.found = false;
    const far = content.state !== 'menu' && !settingsOpen && settings.hud;
    this.naming = far && !!this.game;
    const marks = [...(far && world.length ? yield* this.drawings.marks(world) : []), ...(far && names.length ? yield* this.drawings.labels(names, (el) => this.labels!.isMiddle(el), (el) => this.labels!.fitOf(el)) : [])];
    this.far = this.naming ? this.withComers(marks) : marks;
    this.glass = far && content.pictures ? glass : null;
    if (content.pictures && this.far.some((m) => m.pictures?.length)) content.pictures = content.pictures.filter((p) => !this.far.some((m) => m.pictures?.some((q) => q.canvas === p.canvas)));
    if (this.page.picturesRedrawn) {
      for (const { canvas } of content.pictures ?? []) if ('getContext' in canvas) this.gate.hold(canvas);
      while (!this.gate.ready && this.now() - began < PICTURE_MS) yield true;
    }
    if (this.late && this.late.seen !== this.began) this.late = null; // nobody needs it any more
    if (!settingsOpen) content = this.under.without(content, layout, !!this.worldOn?.());
    this.last = content;
    this.state = content.state;
    this.menu = content.state === 'menu' && (menu ?? !this.mouseActive());
    this.texts = content.items.length;
    this.pageTexts = content.items.reduce((n, i) => n + (i.own ? 0 : 1), 0);
    this.bar = content.state === 'menu' ? this.panel.barRect : null;
    if (!this.mouseActive()) this.lowered = false;
    this.barShift = this.lowered ? 0 : barShiftOf(this.bar);
    if (this.barShift) content = liftOwn(content, this.barShift);
    else if (this.bar) content = withoutUnder(content, this.bar);
    const message = this.now() < this.message.until ? this.message.text : '';
    const pointing = this.pointing && !settingsOpen;
    const visible = content.items.length > 0 || !!content.pictures?.length || !!content.drawings?.length || !!message || pointing;
    const { width, height } = layout;
    const view = viewOf(layout, settingsRect, barRoomOf(this.bar));
    const numbers = content.state === 'hud' && !settingsOpen && layout.numbers?.length ? layout.numbers.filter((n) => content.items.includes(n.item)) : [];
    refresh(numbers);
    this.live = null;
    const next = visible ? sameness([width, height, view, this.size, content, message, settingsOpen, pointing]) : '';
    const same = next === this.drawn && !content.pictures?.some(unknown); // what is in a canvas can't be compared
    this.same = same;
    this.drawn = next;
    if (!visible) return;
    screen.fit(shapeOf(this.size, { width, height }, view), content.state === 'hud' ? HUD_PIXELS : undefined);
    const { pixels } = screen, backdrop = settingsOpen ? 'solid' : pointing ? 'frame' : 'none';
    const s = (this.art.scale = pixels.width / view.w);
    const on = (p: Part) => contentIn(content, { x: view.x + p.x / s, y: view.y + p.y / s, w: p.w / s, h: p.h / s });
    const key = (p: Part) => {
      const here = on(p), middle = MESSAGE_AT * pixels.height, room = pixels.width * 0.03;
      const says = p.y < middle + room && p.y + p.h > middle - room ? message : '';
      if (here.pictures?.some(unknown)) return null;
      return here.items.length || here.boxes.length || here.wide || here.pictures || here.drawings || says || backdrop !== 'none' ? sameness([view, here, says, backdrop]) : '';
    };
    const paint = (ctx: CanvasRenderingContext2D, p: Part) => drawPageUi(ctx, view, on(p), message, backdrop, pixels, p);
    if (numbers.length) {
      const near = (places: Rect[], p: Part) => contentIn({ state: 'hud', items: places as TextItem[], boxes: [] }, { x: view.x + p.x / s, y: view.y + p.y / s, w: p.w / s, h: p.h / s }).items.length > 0;
      this.live = { numbers, again: (places) => screen.showing(key, paint, (p) => near(places, p)) };
    }
    const fresh = (content.state === 'menu' || was === 'menu') && (was !== this.state || this.pace.hurried(this.now()));
    if (!same) yield* screen.showing(key, paint, undefined, fresh);
  }

  /** The one whose marks are out in the world. What hangs at its edges is on our screen, and not there as well. */
  private glassOf(pictures: readonly Picture[]): GlassCanvas | null {
    const p = pictures.find(({ canvas }) => 'getContext' in canvas && this.pieces.tied.is(canvas));
    return p ? { canvas: p.canvas as HTMLCanvasElement, without: this.pieces.hung(p.canvas as HTMLCanvasElement), marks: this.pieces.marksOn(p.canvas as HTMLCanvasElement), opacity: p.opacity ?? 1 } : null;
  }

  /** The page's canvases over its game. One over the whole window is shown by what is on it, and what hangs at its edges is large enough to read. */
  private *inPieces(pictures: Picture[], large: (p: Picture) => boolean, { width: w, height: h }: Layout, others: readonly Rect[]): Generator<true, Picture[]> {
    const out: Picture[] = [], parts: Array<Placed & { canvas: HTMLCanvasElement; p: Picture }> = [];
    for (const p of pictures) {
      const { canvas } = p;
      if (!('getContext' in canvas)) { out.push(p); continue; }
      const pieces = large(p) ? yield* this.pieces.of(canvas, p, { w, h }, others) : null, a = p.h * (p.hole ?? 0);
      const back = { ...(p.back && { back: p.back }), ...(p.opacity !== undefined && { opacity: p.opacity }) }, left = [...(p.without ?? []), ...(a ? [{ x: p.x + (p.w - a) / 2, y: p.y + (p.h - a) / 2, w: a, h: a }] : [])], without = left.length ? { without: left } : {};
      if (pieces) for (const piece of pieces) parts.push({ canvas, ...piece, p: { canvas, ...piece.to, ...back, ...without } });
      else parts.push({ canvas, from: p.from ?? { x: 0, y: 0, w: canvas.width, h: canvas.height }, to: { x: p.x, y: p.y, w: p.w, h: p.h }, p });
    }
    if (!parts.length) return out;
    const sheet = yield* this.pieces.sheet(parts, HUD_PIXELS / w);
    return sheet ? [...out, ...sheet.pieces.map(({ from, to, version }, i): Picture => ({ ...parts[i]!.p, canvas: sheet.canvas, ...to, from, version }))] : pictures;
  }

  /**
   * The page's canvases in a menu, in their places. Our screen is drawn without the graphics card: from the canvas itself it would bring over
   * each of its parts one by one, and the game would wait for every one of them.
   */
  private *inMenu(pictures: Picture[], { width: w, height: h }: Layout, often: number): Generator<true, Picture[]> {
    const live = pictures.filter((p): p is Picture & { canvas: HTMLCanvasElement } => 'getContext' in p.canvas && unknown(p));
    if (!live.length) return pictures;
    const key = sameness([w, h, live]), known = this.behind;
    let shown = known?.key === key && known.pictures.length === live.length && this.now() - known.at < often ? known.pictures : null;
    if (!shown) {
      const at = this.now(), dense = MENU_PIXELS / w;
      const sheet = yield* this.pieces.sheet(live.map((p) => ({ canvas: p.canvas, from: p.from ?? { x: 0, y: 0, w: p.canvas.width, h: p.canvas.height }, to: { x: p.x, y: p.y, w: p.w, h: p.h } })), dense);
      if (!sheet) return pictures;
      shown = sheet.pieces.map(({ from, to, version }, i): Picture => ({ ...live[i]!, canvas: sheet.canvas, ...to, from, version }));
      this.behind = { key, at, pictures: shown };
    }
    return pictures.map((p) => shown[live.indexOf(p as (typeof live)[number])] ?? p);
  }

  /** Our own settings are always shown, or there would be no way to turn the screen back on from VR. */
  private enabled(): boolean { return this.settings.menuScreen || this.pointing || !!this.panel.settingsRect; }
  private nearBar(): boolean {
    const { bar, mouse: { x, y } } = this, far = this.lowered ? AWAY : NEAR;
    return !!bar?.height && x > bar.left - far && x < bar.right + far && y < bar.bottom + far;
  }
  /** Is our row of buttons in its place on the page here? It is over whatever the page has there. */
  onBar(x: number, y: number): boolean {
    const { bar } = this;
    return this.lowered && !!bar && x >= bar.left && x <= bar.right && y >= bar.top && y <= bar.bottom;
  }
  /** Somebody at the desk points at the page with a real mouse. Once the game has caught it there is nothing to point with, and the menu that he has just closed must not stay for that. */
  private mouseActive(): boolean { return !this.win.document.pointerLockElement && this.now() - this.mouse.at < MOUSE_MS; }
  private now(): number { return this.win.performance.now(); }
}
