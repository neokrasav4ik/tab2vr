// Keeps the screen in VR in step with the page's menus and HUD.
import type { Laser } from './laser';
import type { Log } from './log';
import { MenuFitter } from './fit-menus';
import { Hints } from './hints';
import { renameKeyCaps } from './key-caps';
import { anyVisible, barRoomOf, barShiftOf, chooseContent, drawPageUi, liftOwn, readPageUi, readPictures, viewOf, withoutShades, type ScreenState } from './page-ui';
import type { Profile } from './profile';
import type { Rig } from './rig';
import type { Settings } from './settings';
import type { Scene, WebGLRenderer, WebGLRenderTarget } from './three';
import { shapeOf, VrScreen } from './vr-screen';

const UPDATE_MS = 200;
const HUD_PIXELS = 1280; // it changes all the time: keep the uploads small
const MOUSE_MS = 3000;
const MESSAGE_MS = 2000;

export class UiMirror {
  state: ScreenState = 'empty';
  texts = 0;
  /** cost of one update, ms (smoothed) */
  cost = 0;
  /** The controller works as a mouse for the page: show all of it. */
  pointing = false;
  /** How far above its place on the page our row of buttons is shown, px; 0: it is not on the screen. */
  barShift = 0;
  private bar: DOMRect | null = null;
  private readonly fitter: MenuFitter;
  private soon: number | null = null;
  private readonly screens = new WeakMap<WebGLRenderer, VrScreen>();
  private screen: VrScreen | null = null;
  private timer: number | null = null;
  private drawn = '';
  private size = { width: 0, distance: 0 };
  private message = { text: '', until: 0 };
  private mouse = { x: 0, y: 0, at: -Infinity };
  private failed: Scene | null = null;
  private errors = 0;
  private readonly bare = new Map<Element, () => void>();
  private readonly renamed = new Map<Element, () => void>();
  private readonly hints: Hints;

  constructor(
    private readonly win: Window & typeof globalThis, private readonly log: Log, private readonly settings: Settings,
    private readonly panel: { readonly settingsRect: DOMRect | null; readonly barRect: DOMRect | null }, private readonly adjusting: () => boolean,
    private readonly page: Pick<Profile, 'menus' | 'menusCover' | 'pictures' | 'picturesHole' | 'picturesBare' | 'fitMenus' | 'keys' | 'buttons' | 'mouse' | 'sameKeys'> = {},
  ) {
    this.hints = new Hints(page);
    this.fitter = new MenuFitter(win);
    // Trusted: not the events our own pointer sends.
    win.addEventListener('mousemove', (e) => { if (e.isTrusted) this.mouse = { x: e.clientX, y: e.clientY, at: this.now() }; }, true);
  }

  start(): void {
    this.stop();
    this.drawn = '';
    // Reading the page is slow, so it runs between headset frames, not inside them.
    this.timer = this.win.setInterval(() => this.update(), UPDATE_MS);
  }

  stop(): void {
    if (this.timer !== null) this.win.clearInterval(this.timer);
    if (this.soon !== null) this.win.clearTimeout(this.soon);
    this.timer = this.soon = null;
    this.pointing = false;
    this.screen = null;
    this.failed = null;
    this.size = { width: 0, distance: 0 };
    this.state = 'empty';
    this.texts = this.barShift = 0;
    this.fitter.restore();
    for (const changed of [this.renamed, this.bare]) { for (const undo of changed.values()) undo(); changed.clear(); }
  }

  /** Short message in front of the eyes. */
  say(text: string, ms = MESSAGE_MS): void { this.message = { text, until: this.now() + ms }; }

  /** The screen, if there is something on it. */
  get visible(): VrScreen | null { return this.enabled() && this.drawn ? this.screen : null; }

  /** Show the result of a press without waiting for the next regular update. */
  refreshSoon(): void {
    this.soon ??= this.win.setTimeout(() => { this.soon = null; this.update(); }, 40);
  }

  /** The screen returns to where the player looks. */
  snap(): void { if (this.screen) this.screen.snap = true; }

  /** Call once per headset frame, after the scene has been drawn. */
  draw(renderer: WebGLRenderer, render: WebGLRenderer['render'], scene: Scene, target: WebGLRenderTarget | null, rig: Rig, laser: Laser | null): void {
    this.screen ??= this.create(renderer, scene, target);
    if (!this.visible) return;
    const { bar, mouse } = this;
    const x = mouse.x / this.win.innerWidth, y = mouse.y / this.win.innerHeight;
    const onBar = this.barShift && bar && mouse.x >= bar.left && mouse.x <= bar.right && mouse.y >= bar.top && mouse.y <= bar.bottom;
    const cursor = this.mouseActive() && x >= 0 && y >= 0 && x <= 1 && y <= 1 ? { x, y: onBar ? y - this.barShift / this.win.innerHeight : y } : null;
    this.visible.draw(render, rig, cursor, laser);
  }

  private create(renderer: WebGLRenderer, scene: Scene, target: WebGLRenderTarget | null): VrScreen | null {
    const known = this.screens.get(renderer);
    if (known) { known.snap = true; return known; }
    if (this.failed === scene) return null;
    try {
      const s = new VrScreen(this.win.document, renderer, scene, target);
      this.screens.set(renderer, s);
      this.log.info('menu screen ready');
      return s;
    } catch (e) {
      this.failed = scene; // another scene may do
      this.log.error('no menu screen in VR', e);
      return null;
    }
  }

  private update(): void {
    const { screen, settings } = this;
    if (!screen) return;
    if (!this.enabled()) { this.state = 'empty'; this.barShift = 0; this.fitter.restore(); return; }
    const t0 = this.now();
    try {
      if (this.page.fitMenus) this.fitter.update(this.page.fitMenus);
      const layout = readPageUi(this.win, this.page.menusCover ? this.page.menus : undefined, this.hints);
      const { settingsRect } = this.panel;
      const settingsOpen = !!settingsRect;
      if (!this.size.width || !this.adjusting()) this.size = { width: settingsOpen ? settings.settingsWidth : settings.menuWidth, distance: settings.menuDistance };
      let content = chooseContent(layout, {
        hud: settings.hud, settingsOpen, mouseActive: this.mouseActive() || this.pointing,
        menu: this.page.menus ? anyVisible(this.win.document, this.page.menus) : undefined,
        pictures: !!this.page.pictures && anyVisible(this.win.document, this.page.pictures),
      });
      if (content.state === 'menu' && this.state !== 'menu') screen.snap = true;
      if (this.page.pictures && content.state !== 'empty' && !settingsOpen) {
        content.pictures = readPictures(this.win.document, this.page.pictures, content.state === 'menu' && this.page.menusCover ? this.page.menus : undefined, this.page.picturesHole);
        for (const { canvas } of content.pictures) if ('getContext' in canvas && !this.renamed.has(canvas)) this.renamed.set(canvas, renameKeyCaps(canvas, this.hints));
        if (this.page.picturesBare) {
          for (const { canvas } of content.pictures) if ('getContext' in canvas && !this.bare.has(canvas)) this.bare.set(canvas, withoutShades(canvas));
        }
      }
      this.state = content.state;
      this.texts = content.items.length;
      this.bar = content.state === 'menu' ? this.panel.barRect : null;
      this.barShift = barShiftOf(this.bar);
      if (this.barShift) content = liftOwn(content, this.barShift);
      const message = t0 < this.message.until ? this.message.text : '';
      const pointing = this.pointing && !settingsOpen;
      const visible = content.items.length > 0 || !!content.pictures?.length || !!message || pointing;
      const { width, height } = layout;
      const view = viewOf(layout, settingsRect, barRoomOf(this.bar));
      const next = visible ? JSON.stringify([width, height, view, this.size, content, message, settingsOpen, pointing]) : '';
      if (next !== this.drawn || content.pictures?.some((p) => !p.src)) { // what is in a canvas can't be compared
        this.drawn = next;
        if (visible) {
          screen.fit(shapeOf(this.size, { width, height }, view), content.state === 'hud' ? HUD_PIXELS : undefined);
          drawPageUi(screen.ctx, view, content, message, settingsOpen ? 'solid' : pointing ? 'frame' : 'none');
          screen.changed();
        }
      }
    } catch (e) {
      if (++this.errors <= 3) this.log.error('menu screen', e);
    }
    const ms = this.now() - t0;
    this.cost = this.cost ? this.cost * 0.8 + ms * 0.2 : ms;
  }

  /** Our own settings are always shown, or there would be no way to turn the screen back on from VR. */
  private enabled(): boolean { return this.settings.menuScreen || this.pointing || !!this.panel.settingsRect; }
  private mouseActive(): boolean { return this.now() - this.mouse.at < MOUSE_MS; }
  private now(): number { return this.win.performance.now(); }
}
