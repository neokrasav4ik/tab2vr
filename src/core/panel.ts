// Small on-page panel. Lives in a shadow root so that the page's styles and ours don't mix.
import type { Tab2VR } from './index';
import { LIT, PANEL_TAG } from './page-ui';
import { READY, withoutPrivate } from './start-advice';
import { SETTINGS_CSS, SettingsView } from './settings-view';

// Pressed with the ray of a controller, too: at a desk that is shown in the headset, and in VR. A hand trembles by about a degree, so every
// button is at least 48 px high there, and at least 2.5 degrees in VR, where the page is always as wide as the screen.
const CSS = `
:host{all:initial;position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;font:clamp(18px,1vw,26px)/1.25 system-ui,sans-serif;color:#fff;user-select:none}
[hidden],:host([quiet]){display:none!important}
.bar{position:relative;display:flex;width:max-content;margin:auto;gap:.6em;align-items:center;padding:.4em;border-radius:.8em;background:rgba(12,14,20,.82);max-width:96vw;box-sizing:border-box}
button{font:inherit;color:#fff;background:#3a3f4b;border:0;border-radius:.5em;min-height:2.7em;min-width:2.7em;padding:0 1em;cursor:pointer;white-space:nowrap}
button.main{background:#2a6df4;font-weight:600}
button[${LIT}]{background:#5d6579;box-shadow:0 0 0 3px #ffc85a}
button.main[${LIT}]{background:#4d88ff}
button:disabled{opacity:.5;cursor:default;box-shadow:none}
.hint{padding:.6em 1em;max-width:30em}
/* What is seldom needed comes under the row when the mouse is on it. The row itself never moves: nothing slips from under the ray. */
.under{position:absolute;top:100%;left:50%;transform:translateX(-50%);width:max(100%,19em);padding-top:.3em;display:flex;flex-direction:column;gap:.3em;visibility:hidden;transition:visibility 0s .5s}
.under>*{background:rgba(12,14,20,.82);border-radius:.8em}
.under span{padding:.5em .8em;font-size:.85em;text-align:center;overflow-wrap:anywhere}
.under span:empty{display:none}
.tools{display:flex;gap:.6em;padding:.4em}
.tools button:first-child{flex:1}
.bar:hover .under,.bar:focus-within .under{visibility:visible;transition-delay:0s}
:host([says]) .under span{visibility:visible}
:host([settings]) .under{display:none}
/* In VR the row is shown above the page, where there is room for all of it. A mouse pushed up to the edge of the page is on it, too. */
:host([vr]){font-size:max(16px,1.15vw)}
:host([vr]) .under,:host([vr]) .tools{display:contents}
:host([vr]) .under>*{visibility:visible;background:none}
:host([vr]) .under span{width:16em;box-sizing:border-box;padding:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
:host([vr]) .bar button{position:relative;visibility:visible}
:host([vr]) .bar button::before{content:'';position:absolute;inset:-20px 0 0}
${SETTINGS_CSS}`;
const HINT = 'Panel hidden. Alt+H shows it again, or the tab2vr icon of the browser: Show the panel';
const HINT_MS = 6000;
const COPIED_MS = 4000;
const DOUBLE_PRESS_MS = 1000;

export class Panel {
  private host: HTMLElement | null = null;
  private bar!: HTMLElement;
  private vr!: HTMLButtonElement;
  private center!: HTMLButtonElement;
  private status!: HTMLElement;
  /** what is left of the hidden panel for a few seconds */
  private hint!: HTMLElement;
  private hintTimer: number | undefined;
  private hidden = false;
  /** a short answer to a press, instead of the usual status */
  private answer = { text: '', until: 0 };
  private settings!: SettingsView;
  settingsOpen = false;

  constructor(private readonly win: Window & typeof globalThis, private readonly app: Tab2VR) {
    const doc = win.document;
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => this.mount(), { once: true }); // some pages send it again by hand
    else this.mount();
    win.addEventListener('keydown', (e) => this.onKey(e), true);
  }

  private mount(): void {
    const doc = this.win.document;
    this.host = doc.createElement(PANEL_TAG);
    const root = this.host.attachShadow({ mode: 'open' });
    const sheet = new this.win.CSSStyleSheet(); // unlike <style>, not blocked by the page's CSP
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
    const bar = this.bar = doc.createElement('div');
    bar.className = 'bar';
    const button = (text: string, title: string, act: () => void, to = bar) => {
      const b = doc.createElement('button');
      b.textContent = text;
      b.title = title;
      b.addEventListener('click', (e) => {
        b.blur();
        if (e.detail < 2) act(); // the row moves when its texts change: the second press of a double click may be on another button
      });
      to.append(b);
      return b;
    };
    this.vr = button('Enter VR', 'Alt+V', () => this.toggle());
    this.vr.className = 'main';
    this.center = button('Recenter', 'Alt+R', () => this.app.recenter());
    button('Settings', 'Alt+S', () => this.toggleSettings());
    const under = doc.createElement('div'), tools = doc.createElement('div');
    under.className = 'under';
    tools.className = 'tools';
    this.status = doc.createElement('span');
    under.append(this.status, tools);
    bar.append(under);
    button('Copy diagnostics', 'Copies a technical report to the clipboard', () => void this.copy(), tools);
    button('×', 'Hide (Alt+H)', () => this.setHidden(true), tools);
    this.hint = doc.createElement('div');
    this.hint.className = 'bar hint';
    this.hint.textContent = HINT;
    this.hint.hidden = true;
    // What the mouse or the ray is on. Not :hover: that is only for a real mouse, and the screen in VR has to show it as well.
    let lit: Element | null = null;
    const light = (e: Event) => {
      const on = (e.target as Element).closest('button,label'), out = e.type === 'pointerout';
      if (out ? on !== lit : on === lit) return;
      const next = out ? null : on;
      lit?.removeAttribute(LIT);
      next?.setAttribute(LIT, '');
      lit = next;
    };
    // Moves, too: after Enter VR the mouse still lies on the row, and the browser reports it anew whenever the row changes under it.
    for (const t of ['pointerover', 'pointermove', 'pointerout']) root.addEventListener(t, light);
    // Clicks on the panel must not reach the page (shooting, pointer lock).
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'keydown', 'keyup', 'wheel', 'input', 'change']) {
      this.host.addEventListener(t, (e) => e.stopPropagation());
    }
    this.settings = new SettingsView(doc, this.app, () => this.toggleSettings());
    this.settings.element.hidden = true;
    root.append(bar, this.hint, this.settings.element);
    doc.body.append(this.host);
    this.win.setInterval(() => { this.stayOnTop(); this.refresh(); }, 500);
    this.refresh();
  }

  /** A modal <dialog> blocks everything outside it, so while one is open the panel moves inside. */
  private stayOnTop(): void {
    const doc = this.win.document;
    const modals = [...doc.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal'));
    const parent = modals.at(-1) ?? doc.body;
    const { host } = this;
    if (!host || host.parentElement === parent) return;
    parent.append(host);
    // A dialog that is moved or cut off by the page's styles would do the same to the panel, if it weren't lifted out of it.
    host.popover = parent === doc.body ? null : 'manual';
    if (host.popover) host.showPopover();
  }

  /** Where the open settings are on the page. */
  get settingsRect(): DOMRect | null { return this.settingsOpen && this.host ? this.host.getBoundingClientRect() : null; }

  /** Where the row of buttons is on the page, unless it is hidden or a part of the open settings. */
  get barRect(): DOMRect | null { return !this.settingsOpen && this.host && !this.hidden ? this.bar.getBoundingClientRect() : null; }

  refresh(): void {
    if (!this.host) return;
    const { app } = this;
    if (!app.presenting) app.framed.update();
    this.host.toggleAttribute('quiet', app.framed.quiet && !app.presenting);
    this.vr.textContent = app.presenting ? 'Exit VR' : app.entering ? 'Cancel' : 'Enter VR';
    this.vr.disabled = !app.presenting && !app.entering && (!app.ready || app.framed.blocked);
    this.center.hidden = !app.presenting;
    this.host.toggleAttribute('vr', app.presenting);
    if (app.presenting && !this.hint.hidden) this.showHint(false); // there is another one in VR
    this.host.toggleAttribute('settings', this.settingsOpen);
    const says = this.win.performance.now() < this.answer.until ? this.answer.text : app.trouble ?? app.framed.advice ?? app.advice;
    this.host.toggleAttribute('says', !!app.entering || (!!says && says !== READY)); // to be read without looking for it; a large button that can be pressed says enough
    this.status.textContent = says ?? app.log.last();
    if (this.settingsOpen) this.settings.refresh();
  }

  toggleSettings(): void {
    if (!this.host) return;
    this.settingsOpen = !this.settingsOpen;
    this.settings.element.hidden = !this.settingsOpen;
    if (this.settingsOpen) this.setHidden(false);
    this.refresh();
  }

  private toggle(): void {
    const { app } = this;
    if (app.presenting) app.exit();
    else if (!app.entering) void app.enter();
    else if (app.entering.for > DOUBLE_PRESS_MS) app.exit(); // the second press of a double click must not cancel
  }

  /** From the browser's icon of the extension, and when there is something the player must read. */
  show(): void { this.setHidden(false); }

  private setHidden(hidden: boolean): void {
    if (!this.host || this.hidden === hidden) return;
    this.hidden = hidden;
    this.bar.hidden = hidden;
    if (hidden && this.settingsOpen) this.toggleSettings();
    if (hidden && this.app.presenting) this.app.say('Panel hidden. Hold the right stick to open the tab2vr menu', HINT_MS);
    this.showHint(hidden && !this.app.presenting);
  }

  private showHint(on: boolean): void {
    this.win.clearTimeout(this.hintTimer);
    this.hint.hidden = !on;
    if (on) this.hintTimer = this.win.setTimeout(() => this.showHint(false), HINT_MS);
  }

  private async copy(): Promise<void> {
    const text = withoutPrivate(JSON.stringify(this.app.report(), null, 1));
    try { await this.win.navigator.clipboard.writeText(text); } catch {
      const doc = this.win.document;
      const area = doc.createElement('textarea');
      area.value = text;
      (this.host?.parentElement ?? doc.body).append(area);
      area.select();
      const ok = doc.execCommand('copy');
      area.remove();
      if (!ok) {
        this.app.say('Could not copy: press Copy diagnostics with the mouse');
        return this.reply('could not copy diagnostics');
      }
    }
    this.reply('diagnostics copied');
    this.app.say('Diagnostics copied');
  }

  private reply(text: string): void {
    this.answer = { text, until: this.win.performance.now() + COPIED_MS };
    this.app.log.info(text);
  }

  private onKey(e: KeyboardEvent): void {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const { app } = this;
    const step = e.shiftKey ? 0.25 : 0.05;
    const act = {
      KeyV: () => { if (!e.repeat) this.toggle(); }, KeyX: () => app.exit(), KeyR: () => app.recenter(), KeyH: () => this.setHidden(!this.hidden), KeyS: () => this.toggleSettings(),
      KeyI: () => app.moveView(step, 0), KeyK: () => app.moveView(-step, 0), KeyO: () => app.moveView(0, step), KeyL: () => app.moveView(0, -step),
      KeyC: () => app.toggleChase(), Digit0: () => app.resetView(),
      KeyM: () => app.change({ menuScreen: !app.settings.menuScreen }), KeyU: () => app.change({ hud: !app.settings.hud }),
    }[e.code];
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  }
}
