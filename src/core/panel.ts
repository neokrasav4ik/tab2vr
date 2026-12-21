// Small on-page panel. Lives in a shadow root so that the page's styles and ours don't mix.
import type { Tab2VR } from './index';

const CSS = `
:host{all:initial;position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647}
.bar{display:flex;gap:6px;align-items:center;padding:6px 8px;border-radius:10px;background:rgba(12,14,20,.82);
  color:#fff;font:13px/1.3 system-ui,sans-serif;user-select:none;max-width:94vw}
button{font:inherit;color:#fff;background:#3a3f4b;border:0;border-radius:7px;padding:5px 10px;cursor:pointer;white-space:nowrap}
button.main{background:#2a6df4}
button:disabled{opacity:.5;cursor:default}
span{opacity:.8;max-width:340px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;

export class Panel {
  private host: HTMLElement | null = null;
  private vr!: HTMLButtonElement;
  private center!: HTMLButtonElement;
  private status!: HTMLElement;

  constructor(private readonly win: Window & typeof globalThis, private readonly app: Tab2VR) {
    const doc = win.document;
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => this.mount());
    else this.mount();
    win.addEventListener('keydown', (e) => this.onKey(e), true);
  }

  private mount(): void {
    const doc = this.win.document;
    this.host = doc.createElement('tab2vr-panel');
    const root = this.host.attachShadow({ mode: 'open' });
    const sheet = new this.win.CSSStyleSheet(); // unlike <style>, not blocked by the page's CSP
    sheet.replaceSync(CSS);
    root.adoptedStyleSheets = [sheet];
    const bar = doc.createElement('div');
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
    button('Copy diagnostics', 'Copies a technical report to the clipboard', () => void this.copy());
    this.status = doc.createElement('span');
    bar.append(this.status);
    button('×', 'Hide (Alt+H)', () => this.hide());
    // Clicks on the panel must not reach the page (shooting, pointer lock).
    for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart']) {
      this.host.addEventListener(t, (e) => e.stopPropagation());
    }
    root.append(bar);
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

  refresh(): void {
    if (!this.host) return;
    this.vr.textContent = this.app.presenting ? 'Exit VR' : 'Enter VR';
    this.vr.disabled = !this.app.presenting && !this.app.ready;
    this.center.hidden = !this.app.presenting;
    this.status.textContent = this.app.log.last();
  }

  private toggle(): void {
    if (this.app.presenting) this.app.exit();
    else void this.app.enter();
  }

  private hide(): void {
    if (this.host) this.host.hidden = !this.host.hidden;
    if (this.host) this.host.style.display = this.host.hidden ? 'none' : '';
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
      if (!ok) return this.app.log.info('could not copy diagnostics');
    }
    this.app.log.info('diagnostics copied');
  }

  private onKey(e: KeyboardEvent): void {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const act = { KeyV: () => this.toggle(), KeyR: () => this.app.recenter(), KeyX: () => this.app.exit(), KeyH: () => this.hide() }[e.code];
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  }
}
