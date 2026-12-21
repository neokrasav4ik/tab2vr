// Small on-page panel. Lives in a shadow root so that the page's styles and ours don't mix.
import type { Tab2VR } from './index';
import { PANEL_TAG } from './page-ui';
import { SETTINGS_CSS, SettingsView } from './settings-view';

const CSS = `
:host{all:initial;position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647}
[hidden]{display:none!important}
.bar{display:flex;width:max-content;margin:auto;gap:6px;align-items:center;padding:6px 8px;border-radius:10px;background:rgba(12,14,20,.82);
  color:#fff;font:13px/1.3 system-ui,sans-serif;user-select:none;max-width:94vw}
button{font:inherit;color:#fff;background:#3a3f4b;border:0;border-radius:7px;padding:5px 10px;cursor:pointer;white-space:nowrap}
button.main{background:#2a6df4}
button:disabled{opacity:.5;cursor:default}
.bar span.long{white-space:normal;max-width:480px;opacity:1}
.bar span{opacity:.8;max-width:340px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${SETTINGS_CSS}`;

export class Panel {
  private host: HTMLElement | null = null;
  private bar!: HTMLElement;
  private vr!: HTMLButtonElement;
  private center!: HTMLButtonElement;
  private status!: HTMLElement;
  private settings!: SettingsView;
  settingsOpen = false;

  constructor(private readonly win: Window & typeof globalThis, private readonly app: Tab2VR) {
    const doc = win.document;
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => this.mount());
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
    const button = (text: string, title: string, act: () => void) => {
      const b = doc.createElement('button');
      b.textContent = text;
      b.title = title;
      b.addEventListener('click', () => { b.blur(); act(); });
      bar.append(b);
      return b;
    };
    this.vr = button('Enter VR', 'Alt+V', () => this.toggle());
    this.vr.className = 'main';
    this.center = button('Recenter', 'Alt+R', () => this.app.recenter());
    button('Settings', 'Alt+S', () => this.toggleSettings());
    button('Copy diagnostics', 'Copies a technical report to the clipboard', () => void this.copy());
    this.status = doc.createElement('span');
    bar.append(this.status);
    button('×', 'Hide (Alt+H)', () => this.hide());
    // Clicks on the panel must not reach the page (shooting, pointer lock).
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'keydown', 'keyup', 'wheel', 'input', 'change']) {
      this.host.addEventListener(t, (e) => e.stopPropagation());
    }
    this.settings = new SettingsView(doc, this.app, () => this.toggleSettings());
    this.settings.element.hidden = true;
    root.append(bar, this.settings.element);
    doc.body.append(this.host);
    this.win.setInterval(() => { this.stayOnTop(); this.refresh(); }, 500);
    this.refresh();
  }

  /** A modal <dialog> blocks everything outside it, so while one is open the panel moves inside. */
  private stayOnTop(): void {
    const doc = this.win.document;
    const modals = [...doc.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal'));
    const parent = modals.at(-1) ?? doc.body;
    if (this.host && this.host.parentElement !== parent) parent.append(this.host);
  }

  /** Where the open settings are on the page. */
  get settingsRect(): DOMRect | null { return this.settingsOpen && this.host ? this.host.getBoundingClientRect() : null; }

  /** Where the row of buttons is on the page, unless it is hidden or a part of the open settings. */
  get barRect(): DOMRect | null { return !this.settingsOpen && this.host && !this.host.hidden ? this.bar.getBoundingClientRect() : null; }

  refresh(): void {
    if (!this.host) return;
    this.vr.textContent = this.app.presenting ? 'Exit VR' : 'Enter VR';
    this.vr.disabled = !this.app.presenting && !this.app.ready;
    this.center.hidden = !this.app.presenting;
    const text = this.app.log.last();
    this.status.textContent = text;
    this.status.classList.toggle('long', !this.app.presenting && text.length > 60); // why VR can't start must be readable in full
    if (this.settingsOpen) this.settings.refresh();
  }

  toggleSettings(): void {
    if (!this.host) return;
    this.settingsOpen = !this.settingsOpen;
    this.settings.element.hidden = !this.settingsOpen;
    if (this.settingsOpen && this.host.hidden) this.hide(); // bring the hidden panel back
    this.refresh();
  }

  private toggle(): void {
    if (this.app.presenting) this.app.exit();
    else void this.app.enter();
  }

  private hide(): void {
    if (!this.host) return;
    this.host.hidden = !this.host.hidden;
    this.host.style.display = this.host.hidden ? 'none' : '';
    if (this.host.hidden && this.settingsOpen) this.toggleSettings();
  }

  private async copy(): Promise<void> {
    const text = JSON.stringify(this.app.report(), null, 1);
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
        return this.app.log.info('could not copy diagnostics');
      }
    }
    this.app.log.info('diagnostics copied');
    this.app.say('Diagnostics copied');
  }

  private onKey(e: KeyboardEvent): void {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const { app } = this;
    const step = e.shiftKey ? 0.25 : 0.05;
    const act = {
      KeyV: () => this.toggle(), KeyX: () => app.exit(), KeyR: () => app.recenter(), KeyH: () => this.hide(), KeyS: () => this.toggleSettings(),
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
