// The page's hints name keys of the keyboard ("E", "[LMB]", "Shift to sprint"). In VR they name what the player holds.
// Only our copy of the page is changed, never the page itself.
import { DEFAULT_BUTTONS } from './input';
import { UNIT } from './key-words';
import type { Control } from './keys';
import type { Profile } from './profile';

/** A part of a text to show differently. */
export interface Edit { start: number; end: number; text: string }

interface Label { text: string; how?: 'hold' | 'press' }

const STICK = { up: ' ↑', down: ' ↓', left: ' ←', right: ' →' } as const;
const XR_BUTTONS: Record<string, string> = {
  right0: 'right trigger', left0: 'left trigger', right1: 'right grip', left1: 'left grip', right3: 'right stick', left3: 'left stick',
  right4: 'A', right5: 'B', left4: 'X', left5: 'Y',
};
/** Names on the buttons of a gamepad → standard index. A, B, X and Y only where the page is played with one. */
const PAD: Record<string, number> = { lb: 4, rb: 5, lt: 6, rt: 7, l3: 10, r3: 11, a: 0, b: 1, x: 2, y: 3, select: 8, start: 9 };
const NAMES: Record<string, string> = {
  space: 'Space', spacebar: 'Space', shift: 'ShiftLeft', 'left shift': 'ShiftLeft', ctrl: 'ControlLeft', 'left ctrl': 'ControlLeft', control: 'ControlLeft',
  esc: 'Escape', escape: 'Escape', enter: 'Enter', return: 'Enter', tab: 'Tab', '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight',
  lmb: 'Mouse0', click: 'Mouse0', 'left click': 'Mouse0', 'left mouse': 'Mouse0', 'left mouse button': 'Mouse0',
  rmb: 'Mouse2', 'right click': 'Mouse2', 'right mouse': 'Mouse2', 'right mouse button': 'Mouse2',
  wheel: 'Wheel', 'mouse wheel': 'Wheel', 'scroll wheel': 'Wheel',
};
const OPPOSITE = [['up', 'down'], ['left', 'right']] as const;

// In a sentence only what can't be a usual word there; letters must be capitals.
const WORDS = '[Ll]eft [Mm]ouse(?: [Bb]utton)?|[Rr]ight [Mm]ouse(?: [Bb]utton)?|[Ll]eft[ -][Cc]lick|[Rr]ight[ -][Cc]lick|(?:[Mm]ouse|[Ss]croll) [Ww]heel|[Ll]eft (?:[Ss]hift|[Cc]trl)|' +
  '[Ss]pace(?:bar)?|SPACE|[Ss]hift|SHIFT|[Cc]trl|CTRL|[Ee]sc(?:ape)?|ESC|[Ee]nter|ENTER|[Tt]ab|TAB|[LR]MB|[Cc]lick|CLICK|[Ww]heel|[Mm]ouse|MOUSE|[Aa]rrow keys|[LR][BT]';
const KEY = `(?:${WORDS}|[WASD]{4}|[A-Z] ?/ ?[A-Z]|[A-Z]{1,2})(?![\\w'’])`;
const STICK_KEYS = /\[[A-Z]\](?:\s?\[[A-Z]\]){1,3}/g; // [W][A][S][D]
const BRACKETS = /\[\s*([^[\]]{1,18}?)\s*\]/g;
const VERB = new RegExp(`\\b(press|hold|tap|hit|mash|pressing|holding)( down)?( the)? (${KEY})( key| button)?`, 'gi');
/** "E to use", "Q or right click to zoom", "Shift — boost": at the start of a phrase, with a purpose after it. */
const NEXT = '(?:\\s*/\\s*|\\s+(?:or|and)\\s+(?:the\\s+)?)';
const PHRASE = new RegExp(`(^\\s*|[,;.·•|(/]\\s*|:\\s+|\\b(?:or|and)\\s+(?:the\\s+)?)(${KEY})(?=(?:${NEXT}${KEY})*(?:\\s+(?:to|for)\\s|\\s*[—–]\\s))`, 'g');
const JOINED = /^\s*(?:or|and|\/)\s*(?:the\s+)?$/;

export class Hints {
  private readonly controls = new Map<string, Control>();
  private readonly keyboard: boolean;

  constructor(private readonly page: Pick<Profile, 'keys' | 'buttons' | 'mouse' | 'sameKeys' | 'keyCaps'> & { /** a gamepad's button → what presses it */ padNames?: Record<string, string> } = {}) {
    // A key may have several controls: the plainest one is named.
    const rank = (c: string) => (c.endsWith('-hold') ? 2 : c.endsWith('-tap') ? 1 : 0);
    const map = Object.entries(page.keys ?? {}).sort(([a], [b]) => rank(a) - rank(b)) as Array<[Control, string]>;
    for (const [control, codes] of map) for (const code of codes.split(/[ +]/)) {
      const name = code === 'Pause' ? 'Escape' : code.replace('Button', 'Mouse');
      if (!this.controls.has(name)) this.controls.set(name, control);
    }
    for (const [key, same] of Object.entries(page.sameKeys ?? {})) {
      const control = this.controls.get(same);
      if (control && !this.controls.has(key)) this.controls.set(key, control);
    }
    this.keyboard = map.length > 0;
  }

  /** Is this element one of the keys in the page's list of what they do? */
  lists(el: Element): boolean { return !!this.page.keyCaps && el.matches(this.page.keyCaps); }

  /** A text that is nothing but the name of a key, on a picture of one. Null: leave it.
   * Outside play the page gets no right button and no wheel of the mouse from the controllers: `mouse` is false then. */
  cap(text: string, mouse = true): string | null {
    const label = this.label(text, true);
    if (!mouse && /^(?:rmb|right.(?:click|mouse)|.*wheel$)/i.test(text.trim())) return null;
    return label && capital(label.how === 'hold' ? 'hold ' + label.text : label.how === 'press' ? 'press ' + label.text : label.text);
  }

  /** Keys side by side that are one stick together. */
  stick(letters: string[]): string | null {
    const codes = letters.map((l) => (/^[A-Z]$/i.test(l) ? 'Key' + l.toUpperCase() : /^[←↑→↓]$/.test(l) ? NAMES[l]! : '')), stick = codes.every(Boolean) ? this.stickOf(codes) : null;
    return stick && capital(stick);
  }

  /** Keys named inside a text. */
  edits(text: string): Edit[] {
    const found: Array<Edit & { alone: string }> = [];
    const add = (start: number, end: number, label: Label | null, verb = '') => {
      if (!label || found.some((e) => start < e.end && end > e.start)) return;
      const how = label.how === 'hold' ? 'hold ' : label.how === 'press' ? 'press ' : verb && verb + ' ';
      const s = how + label.text;
      found.push({ start, end, text: /^\s*$/.test(text.slice(0, start)) || (verb && isCapital(text[start]!)) ? capital(s) : s, alone: label.text });
    };
    for (const m of text.matchAll(STICK_KEYS)) {
      const stick = this.stick(m[0].match(/[A-Z]/g)!);
      if (stick) found.push({ start: m.index, end: m.index + m[0].length, text: `[${stick}]`, alone: stick });
    }
    for (const m of text.matchAll(BRACKETS)) {
      if (found.some((e) => m.index >= e.start && m.index < e.end)) continue;
      const label = /^\d$/.test(m[1]!) ? null : this.label(m[1]!, true);
      if (label) found.push({ start: m.index, end: m.index + m[0].length, text: `[${this.cap(m[1]!)}]`, alone: label.text });
    }
    for (const m of text.matchAll(VERB)) {
      const [all, verb, down = '', , key] = m;
      if (/^(?:[a-z]{1,2}|[a-z] ?\/.*|[wasd]{4}|wheel|mouse)$/.test(key!)) continue; // "press on": VERB ignores the case
      add(m.index, m.index + all.length, this.label(key!, true), verb!.toLowerCase() + down);
    }
    for (const m of text.matchAll(PHRASE)) {
      const key = m[2]!, start = m.index + m[1]!.replace(/the\s+$/, '').length;
      if (/^[WASD]$/.test(key)) continue; // "A to B"
      if (/^arrow keys$/i.test(key)) { // the same as the letters named before them
        const last = found.find((e) => e.end <= start && JOINED.test(text.slice(e.end, start)));
        if (last) last.end = m.index + m[0].length;
        continue;
      }
      add(start, m.index + m[0].length, this.label(key, /^\s*[—–]/.test(text.slice(m.index + m[0].length))));
    }
    found.sort((a, b) => a.start - b.start);
    // "Q or right click" may be the same trigger twice.
    for (let i = found.length - 1; i > 0; i--) {
      const [a, b] = [found[i - 1]!, found[i]!];
      if (a.alone === b.alone && JOINED.test(text.slice(a.end, b.start))) { a.end = b.end; found.splice(i, 1); }
    }
    return found.map(({ start, end, text: t }) => ({ start, end, text: t }));
  }

  /** `sure`: it is a key for certain. A letter that no control presses then must not pass for a button of the controller. */
  private label(text: string, sure: boolean): Label | null {
    const name = text.trim().toLowerCase().replace(/[-\s]+/g, ' ');
    if (name === 'mouse') return this.page.mouse ? { text: this.page.mouse.look ? 'right stick' : 'right controller' } : null;
    const letters = name.replace(/[ /]/g, '');
    if (/^[a-z]{2,4}$/.test(letters) && !(name in NAMES)) {
      const stick = this.stickOf([...letters].map((c) => 'Key' + c.toUpperCase()));
      if (stick) return { text: stick };
    }
    const code = NAMES[name] ?? (/^[a-z]$/.test(name) ? 'Key' + name.toUpperCase() : /^\d$/.test(name) ? 'Digit' + name : null);
    const control = code && this.controls.get(code);
    if (control) return nameOf(control);
    if (this.keyboard && /^[a-z]$/.test(name)) return sure && /^[abxy]$/.test(name) ? { text: name.toUpperCase() + ' key' } : null;
    return this.padButton(name);
  }

  private padButton(name: string): Label | null {
    const index = PAD[name];
    if (index === undefined) return null;
    const other = this.page.padNames?.[index];
    if (other) return { text: other };
    const from = { ...DEFAULT_BUTTONS, ...this.page.buttons }[index];
    const text = from && XR_BUTTONS[from[0] + from[1]];
    return text ? { text, ...(from[1] === 3 && { how: 'press' as const }) } : null;
  }

  /** All directions of one stick, or two opposite ones. */
  private stickOf(codes: string[]): string | null {
    const ways = new Set<string>();
    let hand = '';
    for (const code of codes) {
      const m = /^(left|right)-stick-(up|down|left|right)$/.exec(this.controls.get(code) ?? '');
      if (!m || (hand && hand !== m[1])) return null;
      hand = m[1]!;
      ways.add(m[2]!);
    }
    return ways.size === codes.length && (ways.size === 4 || (ways.size === 2 && OPPOSITE.some((p) => p.every((w) => ways.has(w))))) ? hand + ' stick' : null;
  }
}

function nameOf(control: Control): Label {
  const [, base, hold] = /^(.+?)(?:-tap|(-hold))?$/.exec(control)!;
  const m = /^(left|right)-stick-(up|down|left|right|press)$/.exec(base!);
  const text = m ? `${m[1]} stick${m[2] === 'press' ? '' : STICK[m[2] as keyof typeof STICK]}` : base!.length === 1 ? base!.toUpperCase() : base!.replace('-', ' ');
  return hold ? { text, how: 'hold' } : m?.[2] === 'press' ? { text, how: 'press' } : { text };
}

const isCapital = (c: string) => c !== c.toLowerCase();
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Does the page show a key with this element? 'maybe': only a bold letter in front of what it does. `caught`: the page has the mouse. */
export function keyCapOf(el: Element, caught = false): 'yes' | 'maybe' | 'no' {
  if (!caught && el.closest('button,a,[role="button"]')) return 'no'; // the ray presses these, but there is none while the page has the mouse
  if (el.localName === 'kbd' || /(?:^|[-_\s])(?:key|kbd|keycap)(?:$|[-_\s])/i.test(el.getAttribute('class') ?? '')) return 'yes';
  const does = el.closest('[aria-keyshortcuts]')?.getAttribute('aria-keyshortcuts')?.toLowerCase().split(/\s+/); // a page says itself which keys do what the button does
  if (does?.includes((el.textContent ?? '').trim().toLowerCase())) return 'yes';
  return /^(?:b|strong|dt)$/.test(el.localName) && /^\s*[a-z]/i.test(textAfter(el)) && !UNIT.test(textAfter(el)) ? 'maybe' : 'no';
}

function textAfter(el: Element): string {
  // "<i><b>Q</b><b>E</b></i>Down / up": the text is beside the box with all of the keys.
  const box = el.parentElement, keys = box && box.childNodes.length < 6 && [...box.childNodes].every((n) => (n.nodeType === 1 ? (n as Element).localName === el.localName && (n.textContent ?? '').trim().length < 9 : !(n.textContent ?? '').trim()));
  return (keys ? box : el).nextSibling?.textContent ?? '';
}

/** A single letter in bold may as well be a grade, a digit the number of a slot. */
export function isLikelyKey(text: string, cap: 'yes' | 'maybe'): boolean { return !(cap === 'yes' ? /^\s*\d\s*$/ : /^\s*[\dWASD]\s*$/).test(text); }

interface Placed { x: number; y: number; w: number; h: number; own: boolean; /** how much wider than on the page */ grown?: number; /** part of a paragraph: how far to the right that goes */ edge?: number; /** grows to the left */ listed?: boolean }

/** The names of buttons are longer than those of keys: moves what stands to the right of them on the same line. */
export function makeRoom(items: Placed[], width: number): void {
  const done = new Set<Placed>();
  for (const grown of items) {
    if (!grown.grown || done.has(grown)) continue;
    const mid = grown.y + grown.h / 2;
    const row = items.filter((i) => i.own === grown.own && Math.abs(i.y + i.h / 2 - mid) < Math.min(i.h, grown.h) * 0.6).sort((a, b) => a.x - b.x);
    // What stands close together belongs together.
    const before = row.map((i) => ({ x: i.x, right: i.x + i.w - (i.grown ?? 0) }));
    const apart = grown.h * 2.5;
    let first = row.indexOf(grown), last = first;
    while (first > 0 && before[first]!.x - before[first - 1]!.right < apart) first--;
    while (last < row.length - 1 && before[last + 1]!.x - before[last]!.right < apart) last++;
    const run = row.slice(first, last + 1);
    if (grown.listed) {
      const end = run.findLastIndex((i) => i.listed && i.grown);
      let back = run.reduce((sum, i) => sum + (i.listed ? i.grown ?? 0 : 0), 0);
      const lack = Math.max(0, back - run[0]!.x); // no room up to the edge: what they do gives way
      run.forEach((i, k) => { i.x += lack; if (k <= end) { i.x -= back; back -= i.grown ?? 0; } done.add(i); });
      continue;
    }
    const [left, right] = [before[first]!.x, before[last]!.right];
    let shift = 0;
    for (const i of run) { i.x += shift; shift += i.grown ?? 0; done.add(i); }
    if (grown.edge !== undefined) { // a line of a paragraph is squeezed instead
      const k = Math.min(1, (Math.max(grown.edge, right) - left) / (right + shift - left));
      for (const i of run) { i.x = Math.round(left + (i.x - left) * k); if (k < 1) i.w = Math.max(1, Math.round((i.w * k - 4) / 1.08)); } // drawPageUi lets a text be that much wider
      continue;
    }
    const centered = Math.abs((left + right) / 2 - width / 2) < width * 0.04;
    let back = centered ? shift / 2 : 0;
    back = Math.min(Math.max(back, right + shift - width), Math.max(0, left));
    for (const i of run) i.x = Math.round(i.x - back);
  }
}
