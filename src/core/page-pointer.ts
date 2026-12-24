// A mouse for the page, driven by a controller: finds what is under a point and sends the events a mouse would send.
// The browser's own reactions to a real mouse (dragging sliders, drop-down lists) don't happen for such events, so they are done here.
import { describeKey } from './keys';
import { PANEL_TAG } from './page-ui';

const CLICKABLE = 'button,a[href],input,select,textarea,label,summary,[role="button"],[role="tab"],[role="menuitem"],[role="option"],[onclick]';
const TEXT_INPUT = /^(text|search|email|url|tel|password|number)$/;
/** A field that asks who is playing: by its own words, or by the few that stand beside it. */
const NAME = /\b(name|nick(name)?|callsign|username|player|pilot|handle)\b|(^|\s)(имя|ник|позывной)/i, OTHER = /mail|password|search|chat|message|code|room|server|find/i;
const PLAYER = 'Player';
const BESIDE = 160; // letters: more is not a label of the field, but a whole menu
/** The hand shakes: a press that moved less than this is still a click, px. */
const CLICK_SLOP = 40;
const DOUBLE_MS = 500;

type Win = Window & typeof globalThis;
interface Press { el: Element; range: HTMLInputElement | null; x: number; y: number }

const parentOf = (el: Element): Element | null => {
  const root = el.getRootNode();
  return el.parentElement ?? ((root as Partial<ShadowRoot>).host ?? null);
};
export const isOwn = (el: Element): boolean => {
  for (let e: Element | null = el; e; e = parentOf(e)) if (e.localName === PANEL_TAG) return true;
  return false;
};

/** Value of a slider at a fraction of its length. */
export function sliderValue(min: number, max: number, step: number, fraction: number): number {
  const v = min + Math.round((Math.max(0, Math.min(1, fraction)) * (max - min)) / step) * step;
  return +Math.min(max, v).toFixed(6);
}

export class PagePointer {
  private over: Element | null = null;
  private press: Press | null = null;
  private clicked: { el: Element | null; at: number } = { el: null, at: 0 };

  /** `sheet`: is this canvas a map or a menu that the page has drawn itself? */
  constructor(private readonly win: Win, private readonly sheet: (el: Element) => boolean = () => false) {}

  get pressed(): boolean { return this.press !== null; }

  /** The innermost element at a point, either of the tab2vr panel or of the page under it. */
  pick(x: number, y: number, own: boolean): Element | null {
    let el = this.win.document.elementsFromPoint(x, y).find((e) => isOwn(e) === own) ?? null;
    for (let inner; el?.shadowRoot && (inner = el.shadowRoot.elementFromPoint(x, y)) && inner !== el;) el = inner;
    return el;
  }

  /** The control `el` belongs to, or null if there is nothing to press. */
  clickable(el: Element | null): Element | null {
    if (!el || el.closest(':disabled')) return null;
    if (el.localName === 'canvas') return this.sheet(el) ? el : el.closest('button,a[href],[role="button"]'); // an icon; the scene itself is no button
    for (let e: Element | null = el; e; e = parentOf(e)) if (e.matches(CLICKABLE)) return e;
    return this.win.getComputedStyle(el).cursor === 'pointer' ? el : null;
  }

  /** The slider under the pointer, also when it points at the slider's label. */
  slider(el: Element | null): HTMLInputElement | null {
    const c = this.clickable(el);
    const input = c?.localName === 'label' ? (c as HTMLLabelElement).control : c;
    return input?.localName === 'input' && (input as HTMLInputElement).type === 'range' ? (input as HTMLInputElement) : null;
  }

  move(el: Element | null, x: number, y: number): void {
    if (this.press) {
      if (this.press.range) this.drag(this.press.range, x);
      else this.send(this.press.el, 'move', x, y, 1);
      return;
    }
    const prev = this.over;
    if (el !== prev) {
      this.over = el;
      if (prev?.isConnected) {
        this.send(prev, 'out', x, y, 0, el);
        for (let e: Element | null = prev; e && !(el && contains(e, el)); e = parentOf(e)) this.send(e, 'leave', x, y, 0, el);
      }
      if (el) {
        this.send(el, 'over', x, y, 0, prev);
        for (let e: Element | null = el; e && !(prev && contains(e, prev)); e = parentOf(e)) this.send(e, 'enter', x, y, 0, prev);
      }
    }
    if (el) this.send(el, 'move', x, y, 0);
  }

  down(el: Element, x: number, y: number): void {
    this.move(el, x, y);
    const range = el.localName === 'input' ? this.slider(el) : null;
    this.press = { el, range, x, y };
    this.send(el, 'down', x, y, 1);
    if (range) this.drag(range, x);
  }

  up(el: Element | null, x: number, y: number): void {
    const p = this.press;
    if (!p) return;
    this.press = null;
    this.send(p.el, 'up', x, y, 0);
    if (p.range) return void this.fire(p.range, 'change');
    if (el !== p.el && Math.hypot(x - p.x, y - p.y) > CLICK_SLOP) return;
    const control = this.clickable(p.el);
    let named = false;
    if (control?.localName === 'select') return this.nextOption(control as HTMLSelectElement);
    if (control?.localName === 'textarea' || (control?.localName === 'input' && TEXT_INPUT.test((control as HTMLInputElement).type))) {
      (control as HTMLElement).focus();
      named = control.localName === 'input' && this.asksName(control as HTMLInputElement);
    }
    // Unlike el.click(), it carries the coordinates; the browser still toggles check boxes and follows links.
    const now = this.win.performance.now();
    const twice = p.el === this.clicked.el && now - this.clicked.at < DOUBLE_MS;
    this.clicked = twice ? { el: null, at: 0 } : { el: p.el, at: now };
    p.el.dispatchEvent(new this.win.MouseEvent('click', { ...this.init(x, y, 0), detail: twice ? 2 : 1 }));
    if (twice && p.el.isConnected) p.el.dispatchEvent(new this.win.MouseEvent('dblclick', { ...this.init(x, y, 0), detail: 2 }));
    if (named && !twice) this.giveName(control as HTMLInputElement);
  }

  private asksName(input: HTMLInputElement): boolean {
    if (input.type !== 'text' || input.readOnly) return false;
    const own = [input.name, input.id, input.placeholder, input.autocomplete, input.getAttribute('aria-label'), ...[...(input.labels ?? [])].map((l) => l.textContent)].join(' ').replace(/([a-z])([A-Z])|[_-]+/g, '$1 $2');
    if (OTHER.test(own)) return false;
    if (NAME.test(own)) return true;
    for (let e = parentOf(input), i = 0; e && i < 3; e = parentOf(e), i++) {
      const words = (e as HTMLElement).innerText?.trim() ?? '';
      if (words.length > BESIDE || OTHER.test(words)) return false;
      if (NAME.test(words)) return true;
    }
    return false;
  }

  /** There is no keyboard in VR, and many games don't start without a name: the first press gives one, the next is Enter. */
  private giveName(input: HTMLInputElement): void {
    if (!input.value.trim()) return this.setValue(input, this.win.HTMLInputElement.prototype, input.maxLength > 0 ? PLAYER.slice(0, input.maxLength) : PLAYER);
    const key = (type: string): boolean => input.dispatchEvent(new this.win.KeyboardEvent(type, { ...describeKey('Enter'), bubbles: true, cancelable: true, composed: true }));
    if (key('keydown') && input.isConnected) input.form?.requestSubmit(); // the browser does that only for a real key
    key('keyup');
  }

  /** The pointer has left or VR is over: no click. */
  cancel(): void {
    const p = this.press;
    this.press = null;
    if (p) this.send(p.el, 'cancel', p.x, p.y, 0);
    if (this.over) this.move(null, 0, 0);
  }

  /** One step of a slider: more precise than dragging. */
  nudge(slider: HTMLInputElement, direction: number): void {
    const before = slider.value;
    if (direction > 0) slider.stepUp();
    else slider.stepDown();
    if (slider.value === before) return;
    this.fire(slider, 'input');
    this.fire(slider, 'change');
  }

  /** Is there more of it that way? */
  scrolls(el: Element, dy: number): boolean {
    for (let e: Element | null = el; e; e = parentOf(e)) {
      const more = dy < 0 ? e.scrollTop > 0 : e.scrollTop + e.clientHeight < e.scrollHeight - 1;
      if (more && /auto|scroll/.test(this.win.getComputedStyle(e).overflowY)) return true;
    }
    return false;
  }

  scroll(el: Element, x: number, y: number, dy: number): void {
    if (!el.dispatchEvent(new this.win.WheelEvent('wheel', { ...this.init(x, y, 0), deltaY: dy }))) return;
    for (let e: Element | null = el; e; e = parentOf(e)) {
      if (e.localName === PANEL_TAG) return; // the page behind the settings stays where it is
      if (e.scrollHeight > e.clientHeight && /auto|scroll/.test(this.win.getComputedStyle(e).overflowY)) { e.scrollTop += dy; return; }
    }
    this.win.scrollBy(0, dy);
  }

  private drag(input: HTMLInputElement, x: number): void {
    const r = input.getBoundingClientRect();
    const min = +input.min || 0, max = input.max === '' ? 100 : +input.max;
    const v = String(sliderValue(min, max, +input.step || (max - min) / 1000, (x - r.left) / (r.width || 1)));
    if (v !== input.value) this.setValue(input, this.win.HTMLInputElement.prototype, v);
  }

  /** The list itself is not visible in VR: each press picks the next option. */
  private nextOption(s: HTMLSelectElement): void {
    const options = [...s.options];
    for (let i = 1; i < options.length; i++) {
      const o = options[(s.selectedIndex + i) % options.length]!;
      if (o.disabled) continue;
      this.setValue(s, this.win.HTMLSelectElement.prototype, o.value);
      this.fire(s, 'change');
      return;
    }
  }

  /** Through the prototype's setter: frameworks put their own one on the element and would miss the change. */
  private setValue(el: Element, proto: object, value: string): void {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    this.fire(el, 'input');
  }

  private fire(el: Element, type: string): void { el.dispatchEvent(new this.win.Event(type, { bubbles: true, composed: true })); }

  private init(x: number, y: number, buttons: number, relatedTarget: Element | null = null): PointerEventInit {
    return {
      bubbles: true, cancelable: true, composed: true, view: this.win, clientX: x, clientY: y, button: 0, buttons, relatedTarget,
      pointerId: 1, pointerType: 'mouse', isPrimary: true, detail: 1,
    };
  }

  private send(el: Element, what: 'move' | 'over' | 'out' | 'enter' | 'leave' | 'down' | 'up' | 'cancel', x: number, y: number, buttons: number, related: Element | null = null): void {
    const init = this.init(x, y, buttons, related);
    if (what === 'enter' || what === 'leave') init.bubbles = false;
    el.dispatchEvent(new this.win.PointerEvent('pointer' + what, { ...init, detail: 0 }));
    el.dispatchEvent(new this.win.MouseEvent('mouse' + (what === 'cancel' ? 'up' : what), init));
  }
}

function contains(outer: Element, inner: Element): boolean {
  for (let e: Element | null = inner; e; e = parentOf(e)) if (e === outer) return true;
  return false;
}
