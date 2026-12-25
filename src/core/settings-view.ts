// The settings part of the panel. It is also shown on the screen in VR, where there is no keyboard
// and native drop-down lists are invisible: hence big controls and no <select>.
import type { Tab2VR } from './index';
import { LIT } from './page-ui';
import type { Settings } from './settings';

type Keys<T> = { [K in keyof Settings]: Settings[K] extends T ? K : never }[keyof Settings];
interface Common { label: string; note?: (app: Tab2VR) => string; /** does nothing on WebGPU pages */ webgl?: boolean; /** only for pages with three.js: it is about their lights and materials */ three?: boolean; /** pages that it is for */ on?: (app: Tab2VR) => boolean }
type Control =
  | (Common & { kind: 'check'; key: Keys<boolean>; invert?: boolean })
  | (Common & { kind: 'range'; key: Keys<number>; min: number; max: number; step: number; maxIsOff?: boolean; /** the slider holds the binary logarithm */ log?: boolean })
  | (Common & { kind: 'choice'; key: Keys<number>; options: (app: Tab2VR) => Array<[number, string]> });

const meters = (key: Keys<number>) => (app: Tab2VR) => app.settings[key].toFixed(2) + ' m';

const CONTROLS: Control[] = [
  { kind: 'check', key: 'fullPicture', label: 'Full picture', on: (app) => app.choosesPicture, note: () => 'turn off if it looks wrong or is slow, needs restart' },
  { kind: 'check', key: 'autoSharp', webgl: true, label: 'Auto sharpness', note: () => 'as sharp and smooth as your graphics card can do in time' },
  {
    kind: 'range', key: 'framebufferScale', label: 'Resolution', min: 0.4, max: 1.5, step: 0.05,
    note: ({ settings: { framebufferScale: k }, xrInfo, presenting, scaling }) => {
      if (scaling === 'none') return 'always ×1 on this page';
      const size = xrInfo ? ` ≈ ${Math.round((xrInfo.width / xrInfo.scale) * k)}×${Math.round((xrInfo.height / xrInfo.scale) * k)}` : '';
      return '×' + k.toFixed(2) + size + (scaling === 'restart' && presenting && xrInfo && xrInfo.scale !== k ? ', needs restart' : '');
    },
  },
  {
    kind: 'choice', key: 'frameRate', label: 'Headset frame rate',
    options: (app) => {
      const rates = new Set([...app.frameRates, ...(app.settings.frameRate ? [app.settings.frameRate] : [])]);
      return [[0, 'Default'], ...[...rates].sort((a, b) => a - b).map((r): [number, string] => [r, String(r)])];
    },
    note: (app) => (app.session?.frameRate ? 'now ' + app.session.frameRate + ' Hz' : app.presenting ? '' : 'more in VR'),
  },
  { kind: 'check', key: 'shadows', three: true, label: 'Shadows' },
  { kind: 'check', key: 'softShadows', three: true, label: 'Soft shadows' },
  {
    kind: 'choice', key: 'shadowSize', three: true, label: 'Shadow detail',
    options: () => [[0, 'Page'], [512, '512'], [1024, '1024'], [2048, '2048'], [4096, '4096']],
  },
  {
    kind: 'choice', key: 'shadowEvery', three: true, label: 'Update shadows',
    options: () => [[1, 'Every frame'], [2, '1 of 2'], [3, '1 of 3'], [4, '1 of 4']],
  },
  {
    kind: 'range', key: 'drawDistance', three: true, label: 'Draw distance', min: 50, max: 2500, step: 50, maxIsOff: true,
    note: (app) => (app.settings.drawDistance ? app.settings.drawDistance + ' m' : 'as on the page'),
  },
  { kind: 'range', key: 'exposure', label: 'Brightness', min: 0.5, max: 2, step: 0.05, note: (app) => '×' + app.settings.exposure.toFixed(2) },
  { kind: 'check', key: 'filmColors', webgl: true, label: 'Film colours', note: () => 'if the picture is dark and harsh' },
  { kind: 'range', key: 'forward', label: 'View forward', min: -5, max: 5, step: 0.05, note: meters('forward') },
  { kind: 'range', key: 'up', label: 'View up', min: -3, max: 3, step: 0.05, note: meters('up') },
  {
    kind: 'range', key: 'worldScale', label: 'World scale', min: -4, max: 4, step: 0.1, log: true,
    note: ({ settings: { worldScale: k }, eyeDistance: mm }) => '×' + k + (mm ? ` · eyes ${(mm / k).toFixed(mm / k < 10 ? 1 : 0)} mm` : ''),
  },
  {
    kind: 'range', key: 'steadyAim', label: 'Steady aim', min: 0, max: 3, step: 0.25, on: (app) => app.aimsByHand,
    note: ({ settings: { steadyAim: k } }) => (k ? '×' + k.toFixed(2) + ', more is calmer but slower' : 'off'),
  },
  {
    kind: 'range', key: 'weaponParallax', label: 'Weapon parallax', min: 0, max: 1, step: 0.05, on: (app) => app.holdsWeapon,
    note: ({ settings: { weaponParallax: k } }) => Math.round(k * 100) + '%, ' + (k ? 'less is easier for the eyes' : 'flat'),
  },
  {
    kind: 'range', key: 'weaponSize', label: 'Weapon size', min: 0.5, max: 1, step: 0.05, on: (app) => app.holdsWeapon,
    note: ({ settings: { weaponSize: k } }) => Math.round(k * 100) + '%' + (k === 1 ? ', as in the game' : ''),
  },
  { kind: 'check', key: 'chase', label: 'View from behind' },
  { kind: 'check', key: 'levelHorizon', label: 'Level horizon' },
  { kind: 'check', key: 'steadyWalk', label: 'No head bobbing', note: ({ settings: { steadyWalk: on } }) => (on ? 'walking does not shake the view' : 'as in the game') },
  { kind: 'check', key: 'menuScreen', label: 'Page menus in VR' },
  { kind: 'range', key: 'menuWidth', label: 'Menu size', min: 1, max: 4, step: 0.1, note: meters('menuWidth') },
  { kind: 'range', key: 'settingsWidth', label: 'Settings size', min: 0.8, max: 3, step: 0.1, note: meters('settingsWidth') },
  { kind: 'range', key: 'menuDistance', label: 'Menu distance', min: 1, max: 4, step: 0.1, note: meters('menuDistance') },
  { kind: 'check', key: 'hud', label: 'HUD during play' },
  { kind: 'check', key: 'buttonHelp', label: 'Button hints', note: ({ settings: { buttonHelp: on } }) => (on ? 'briefly, and when you look at a controller' : 'off') },
  { kind: 'check', key: 'hideLayers', webgl: true, invert: true, label: 'WebXR Layers', note: () => 'experimental, needs restart' },
  { kind: 'check', key: 'antialias', webgl: true, label: 'MSAA 4×', note: () => 'after a page reload' },
];

// Large enough for the ray of a controller: see panel.ts. A window that is too low for all of it gets fewer rows at a time, not smaller ones.
export const SETTINGS_CSS = `
.settings{width:min(49em,96vw);margin-top:8px;padding:.5em .8em;border-radius:.8em;background:rgba(10,12,16,.94);max-height:calc(100vh - 24px - 3.5em);box-sizing:border-box;display:flex;flex-direction:column}
/* Only the settings scroll. The buttons under them are always there: in VR nothing would tell that there is something below. */
.settings .list{display:flex;gap:.6em;min-height:0}
.settings .rows{flex:1;min-width:0;overflow:auto;scrollbar-width:none}
.settings .more{display:flex;flex-direction:column;gap:.6em;width:3.4em}
.settings .more button{flex:1;padding:0;font-size:1.3em;min-height:0}
.settings .row{display:grid;grid-template-columns:10em minmax(0,1fr) 11.5em;gap:.8em;align-items:center;min-height:3em;padding:0 .6em;border-radius:.5em}
.settings label[${LIT}]{background:rgba(255,255,255,.14);box-shadow:inset 0 0 0 2px #ffc85a}
.settings label.row{cursor:pointer}
.settings .stats{color:#ffd36b;font-size:.8em;font-variant-numeric:tabular-nums}
.settings .note{opacity:.8;font-size:.8em}
.settings .help{font-size:.8em;opacity:.8}
.settings [hidden]{display:none}
.settings input{font:inherit;margin:0;accent-color:#2a6df4;cursor:pointer}
.settings input[type=checkbox]{width:1.9em;height:1.9em}
.settings input[type=range]{appearance:none;width:100%;height:3em;background:none}
.settings input[type=range]::-webkit-slider-runnable-track{height:.5em;border-radius:.25em;background:linear-gradient(90deg,#2a6df4 var(--at,0%),#6b7080 var(--at,0%))}
.settings input[type=range]::-webkit-slider-thumb{appearance:none;width:1.7em;height:1.7em;margin-top:-.6em;border-radius:50%;background:#fff}
.settings .choice{display:flex;gap:.45em}
.settings .choice button{flex:1 1 auto;min-width:0;min-height:0;height:2.7em;padding:0 .5em;font-size:.95em}
.settings .choice button[aria-pressed=true]{background:#2a6df4}
.settings .actions{display:flex;gap:.6em;justify-content:center;margin-top:.5em}
/* A screen in VR that is higher than three quarters of its width gets narrower, and all of it smaller. */
:host([vr][settings]){font-size:18px}
:host([vr]) .settings{max-height:min(100vh - 24px - 3.5em,31em)}
@media (max-width:940px){.settings .row{grid-template-columns:8em minmax(0,1fr) 7em}.settings .actions button{padding:0 .5em}}
@media (max-height:480px){.settings .stats,.settings .help{display:none}}`;

export class SettingsView {
  readonly element: HTMLElement;
  private readonly stats: HTMLElement;
  private readonly rows: HTMLElement;
  /** there are more settings than fit the window */
  private readonly more: HTMLElement;
  private readonly up: HTMLButtonElement;
  private readonly down: HTMLButtonElement;
  private readonly inVr: HTMLElement[] = [];
  private readonly updates: Array<() => void> = [];

  constructor(private readonly doc: Document, private readonly app: Tab2VR, onClose: () => void) {
    this.element = this.make('div', 'settings');
    this.stats = this.make('div', 'stats');
    const help = this.make('div', 'help');
    help.textContent = 'Trigger: press · stick: scroll, move the slider under the ray · B: close · hold left stick: recenter · hold Y: exit VR';
    this.rows = this.make('div', 'rows');
    this.rows.append(...CONTROLS.map((c) => this.row(c)));
    this.rows.addEventListener('scroll', () => this.showMore());
    this.more = this.make('div', 'more');
    this.up = this.button('▲', () => this.scroll(-1));
    this.down = this.button('▼', () => this.scroll(1));
    this.up.title = 'Settings above';
    this.down.title = 'Settings below';
    this.more.append(this.up, this.down);
    const list = this.make('div', 'list');
    list.append(this.rows, this.more);
    this.element.append(this.stats, help, list);
    const actions = this.make('div', 'actions');
    const point = this.button('Point at the page', () => app.pointAtPage());
    this.inVr.push(point, help);
    actions.append(
      this.button('Restart VR', () => app.restart(), 'main'),
      point,
      this.button('Reset view', () => app.resetView()),
      this.button('Defaults', () => app.resetSettings()),
      this.button('Close', onClose),
    );
    this.element.append(actions);
  }

  refresh(): void {
    const { app } = this;
    const { interval, js } = app.frameStats;
    this.stats.textContent = app.presenting && interval
      ? `${Math.round(1000 / interval)} fps · ${interval.toFixed(1)} ms per frame, scripts ${js.toFixed(1)} ms · ${app.xrInfo?.width}×${app.xrInfo?.height}`
      : 'Not in VR';
    for (const el of this.inVr) el.hidden = !app.presenting;
    for (const u of this.updates) u();
    this.showMore();
  }

  private showMore(): void {
    const { scrollTop, scrollHeight, clientHeight } = this.rows;
    this.more.hidden = scrollHeight <= clientHeight + 2;
    this.up.disabled = scrollTop <= 2;
    this.down.disabled = scrollHeight - clientHeight - scrollTop <= 2;
  }

  /** The last row that was seen stays in sight. */
  private scroll(way: number): void {
    const { rows } = this, row = [...rows.children].find((r) => r.clientHeight)?.clientHeight ?? 0;
    rows.scrollTop += way * Math.max(row, rows.clientHeight - row);
    this.showMore();
  }

  private row(c: Control): HTMLElement {
    const { app } = this;
    const row = this.make(c.kind === 'choice' ? 'div' : 'label', 'row'); // a label would press the first button
    const name = this.make('span', '');
    name.textContent = c.label;
    const note = this.make('span', 'note');
    row.append(name, c.kind === 'choice' ? this.choice(c) : this.input(c), note);
    this.updates.push(() => setText(note, c.note?.(app) ?? ''));
    if (c.on) row.hidden = !c.on(app);
    if (c.webgl) this.updates.push(() => { row.hidden = app.usesWebGpu; });
    if (c.three) this.updates.push(() => { row.hidden = app.isDirect; });
    return row;
  }

  private input(c: Control & { kind: 'check' | 'range' }): HTMLElement {
    const { app } = this;
    const input = this.make('input', '');
    input.dataset['key'] = c.key;
    if (c.kind === 'check') {
      input.type = 'checkbox';
      input.addEventListener('change', () => { app.change({ [c.key]: input.checked !== !!c.invert }); input.blur(); });
      this.updates.push(() => { input.checked = app.settings[c.key] !== !!c.invert; });
    } else {
      Object.assign(input, { type: 'range', min: String(c.min), max: String(c.max), step: String(c.step) });
      const fill = () => input.style.setProperty('--at', ((+input.value - c.min) / (c.max - c.min)) * 100 + '%');
      input.addEventListener('input', () => {
        fill();
        const v = +input.value;
        app.change({ [c.key]: c.log ? +(2 ** v).toPrecision(3) : c.maxIsOff && v >= c.max ? 0 : v });
      });
      input.addEventListener('change', () => input.blur()); // or the arrow keys would move it during play
      this.updates.push(() => { const v = app.settings[c.key]; input.value = String(c.log ? Math.log2(v) : c.maxIsOff && !v ? c.max : v); fill(); });
    }
    return input;
  }

  private choice(c: Control & { kind: 'choice' }): HTMLElement {
    const { app } = this;
    const box = this.make('span', 'choice');
    let shown = '';
    this.updates.push(() => {
      const options = c.options(app);
      if (shown !== String(options)) {
        shown = String(options);
        box.replaceChildren(...options.map(([value, label]) => {
          const b = this.button(label, () => app.change({ [c.key]: value }));
          b.dataset['value'] = String(value);
          return b;
        }));
      }
      for (const b of box.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset['value'] === String(app.settings[c.key])));
    });
    return box;
  }

  private button(text: string, act: () => void, className = ''): HTMLButtonElement {
    const b = this.make('button', className);
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', () => { b.blur(); act(); });
    return b;
  }

  private make<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
    const el = this.doc.createElement(tag);
    if (className) el.className = className;
    return el;
  }
}

function setText(el: HTMLElement, text: string): void { if (el.textContent !== text) el.textContent = text; }
