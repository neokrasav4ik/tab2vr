// What each button of the controllers does now, for the pictures of the controllers and the ring in VR (hand-cards.ts).
import type { AirKeys, Press } from './aloft';
import type { Channel } from './controls';
import type { Hand } from './input';
import { actOf, codesOf, padStrip, labelFrom, piecesOf, seen, type Act, type KeyWords } from './key-words';
import type { KeyMap, Control } from './keys';
import { RIGHT_TILT, type Said } from './page-source';

export type Part = 'stick' | 'trigger' | 'grip' | 'upper' | 'lower';
export interface Row { hand: Hand; part: Part; /** how: 'hold', '↑', … */ how: string; icon: string; text: string; /** it is only so for now: while he flies */ now?: boolean }
/** Something on the ring: a key, or a button of the page's gamepad. */
export interface Choice { icon: string; text: string; code?: string; button?: number; /** the page wants it held down */ held?: boolean }

const NAMES: Partial<Record<Act, [icon: string, text: string]>> = {
  fire: ['💥', 'Shoot'], aim: ['🎯', 'Aim'], jump: ['⤴️', 'Jump'], use: ['✋', 'Use'], reload: ['🔄', 'Reload'], sprint: ['🏃', 'Run'], crouch: ['⤵️', 'Crouch'], melee: ['👊', 'Strike'],
  throw: ['💣', 'Throw'], swap: ['🔁', 'Swap'], heal: ['➕', 'Heal'], light: ['🔦', 'Light'], map: ['🗺️', 'Map'], items: ['🎒', 'Items'], gas: ['⏩', 'Gas'], brake: ['🛑', 'Brake'], handbrake: ['🅿️', 'Handbrake'],
  boost: ['🚀', 'Boost'], respawn: ['↩️', 'Reset'], horn: ['📢', 'Horn'], car: ['🚗', 'Car'], again: ['🔁', 'Again'], camera: ['📷', 'View'], faster: ['⏫', 'Faster'], slower: ['⏬', 'Slower'], missile: ['🚀', 'Missile'],
  target: ['📍', 'Target'], shield: ['🛡️', 'Shield'], gear: ['⚙️', 'Gear'], up: ['⬆️', 'Up'], down: ['⬇️', 'Down'], pause: ['⏸️', 'Pause'], move: ['🕹️', 'Move'],
};
/** What pages call things that no act stands for. */
const MORE: Array<[RegExp, string]> = [[/\bfly|flight|jet|hover/i, '✈️'], [/dash|evade|dodge|roll/i, '💨'], [/suit|armou?r/i, '🧑‍🚀'], [/pulse|blast|wave/i, '🔆'], [/turn/i, '↪️'], [/skill|special|power|magic/i, '✨'], [/shoulder|lean/i, '↔️'], [/forge|craft|build/i, '🔨']];

function named(act: Act | undefined, label: string | undefined): [icon: string, text: string] {
  const usual = act && NAMES[act], icon = (!usual && label && MORE.find(([r]) => r.test(label))?.[1]) || usual?.[0] || '•';
  return [icon, label ?? usual?.[1] ?? ''];
}

const PLACES: Array<[RegExp, Hand | null, Part]> = [[/^a\b/, 'right', 'lower'], [/^b\b/, 'right', 'upper'], [/^x\b/, 'left', 'lower'], [/^y\b/, 'left', 'upper'], [/-trigger/, null, 'trigger'], [/-grip/, null, 'grip'], [/-stick/, null, 'stick']];
/** The triggers of a page that may be a walk as well as a drive: W and S are this in both. */
const AHEAD: [string, string] = ['⬆️', 'Forward'], BACK: [string, string] = ['⬇️', 'Back'];
const ARROW: Record<string, string> = { up: '↑', down: '↓', left: '←', right: '→' };

/** Keys that a page without words for them most likely takes so. One that lists its keys would have named these. */
const USUAL: Record<string, Act> = { Space: 'jump', ShiftLeft: 'sprint', KeyR: 'reload', KeyE: 'use', KeyC: 'crouch', Wheel: 'swap' };
/** … and in a car. */
const IN_CAR: Record<string, Act> = { KeyC: 'camera', KeyR: 'respawn' };
/** One word of a car is little to steer by, but enough not to promise "Crouch" and "Reload" at its wheel. */
const onWheels = (words: KeyWords): boolean => words.drives && words.words.some((w) => /^(?:handbrake|boost|gear)$/.test(w.act)) && !words.words.some((w) => /^(?:fire|aim|missile|reload|melee|use|crouch)$/.test(w.act));
function usualOf(words: KeyWords, code: string, flies: boolean): Act | undefined {
  if (words.walks) return undefined;
  if (words.car || onWheels(words)) return words.scripted.uses?.includes(code) ? IN_CAR[code] : undefined;
  if (flies && code !== 'Wheel') return undefined; // nobody runs or ducks in the air: no name is better than a wrong one
  const { reads, uses, arms } = words.scripted;
  if (reads && !(code === 'Wheel' ? uses : reads)?.includes(code)) return undefined; // the page has nothing on it
  if (arms === false && code === 'KeyR') return undefined; // and nothing to load
  return words.words.length < 4 || (code === 'Wheel' && words.scripted.uses?.includes(code)) ? USUAL[code] : undefined;
}

/** The name of a key, and whether that is only so for now. */
function nameOf(words: KeyWords, code: string, act: Act | undefined, label = words.labelOf(code)): { icon: string; text: string; now?: boolean } {
  const now = words.now.get(code) ?? words.offered.get(code), [icon, text] = now ? named(actIn(now), now) : named(act, label);
  return { icon, text, ...(now && { now: true }) };
}

export interface State {
  channel: Channel | null;
  keys: KeyMap;
  words: KeyWords;
  pad: PadNames;
  /** the hand aims, and the right stick turns the player */
  aims: boolean;
  /** the stick turns the page's camera */
  looks: boolean;
  /** he is in the air, and the right stick takes him up and down */
  aloft: boolean;
  drives: boolean;
  /** what flies all the time */
  flies: boolean;
  /** on foot, but he can take off: up on the right stick */
  leaves?: boolean;
  /** nothing in the page can walk: the sticks take the player himself about */
  strolls?: boolean;
  /** … and he has not tried these sticks yet */
  untried?: { left: boolean; right: boolean };
  /** what the page shows lies before him, and he goes round it */
  round?: boolean;
  /** the page takes its camera somewhere by itself */
  waits?: boolean;
  /** the button that was called "Fly" the last time he was in the air */
  fly?: Press | null;
}

export function rowsOf(s: State): Row[] {
  if (s.strolls) return [
    { hand: 'left', part: 'stick', how: '', icon: '🚶', text: 'Move', ...(s.untried?.left && { now: true }) }, { hand: 'left', part: 'stick', how: 'hold', icon: '↩️', text: 'Back to start' },
    { hand: 'right', part: 'stick', how: '←→', icon: '🔃', text: s.round ? 'Go round' : 'Turn', ...(s.untried?.right && { now: true }) }, { hand: 'right', part: 'stick', how: '↑↓', icon: '↕️', text: 'Up / down' },
    s.waits ? { hand: 'right', part: 'trigger', how: '', icon: '⏳', text: 'Wait a moment', now: true } : { hand: 'right', part: 'trigger', how: '', icon: '👆', text: 'Pick' }, ...(s.words.pauses ? [{ hand: 'left', part: 'upper', how: '', icon: '⏸️', text: 'Pause' } as const] : []), // a board stands still by itself: only where the page has a pause
  ];
  const { keys, words } = s, rows: Row[] = [], turns = { icon: '🔃', text: s.looks && !s.aims ? 'Look' : 'Turn' };
  const wheels = s.drives || (s.channel === 'gamepad' && drivesPad(s)), inAir = { icon: '✈️', text: 'Fly', now: true };
  const steers = s.flies || (s.channel === 'gamepad' && s.pad.flies) ? { icon: '✈️', text: 'Steer' } : wheels ? { icon: words.engine && s.channel !== 'gamepad' ? '🕹️' : '🚗', text: 'Steer' } : { icon: '🚶', text: 'Move' };
  const car = s.drives || !words.alsoOnFoot && words.words.some((w) => /^(?:gas|brake|handbrake|gear|horn)$/.test(w.act));
  const side = s.channel === 'gamepad' ? s.pad.sideways : null;
  if (side?.only) rows.push({ hand: 'left', part: 'stick', how: '←→', icon: '↔️', text: labelFrom(side.does) });
  else if (words.sides?.name === 'flipper' && !words.way) rows.push({ hand: 'left', part: 'stick', how: '↓', icon: '⤵️', text: 'Plunger' }); // no key of it is named; it is the arrow down on every such table
  else if (words.swings && s.channel === 'keys') rows.push({ hand: 'left', part: 'stick', how: '←→', icon: '🎯', text: 'Aim' });
  else if (s.channel) rows.push({ hand: 'left', part: 'stick', how: '', ...steers });
  // What the bird flaps its wings with is worth a word of its own.
  if (s.channel === 'keys' || s.channel === 'mouse') for (const [how, name] of [['↑', words.ahead.up], ['↓', (words.ahead.up || !/brake/i.test(words.ahead.down ?? '')) && words.ahead.down]] as const) if (name) { const [icon, text] = named(actIn(name), name); rows.push({ hand: 'left', part: 'stick', how, icon, text }); }
  if (s.channel === 'gamepad' || s.aims || s.looks) rows.push({ hand: 'right', part: 'stick', how: '←→', ...((s.channel === 'gamepad' && s.pad.of(RIGHT_TILT, false, words)) || turns) });
  if (s.leaves && !s.aloft) rows.push({ hand: 'right', part: 'stick', how: '↑', icon: '✈️', text: 'Take off', now: true });
  if (s.aloft) rows.push({ hand: 'right', part: 'stick', how: '↑', icon: '⬆️', text: 'Fly up', now: true }, { hand: 'right', part: 'stick', how: '↓', icon: '⬇️', text: 'Fly down', now: true });
  if (s.channel === 'gamepad') {
    const PAD: Record<number, [Hand, Part, string]> = { 0: ['right', 'lower', ''], 1: ['right', 'upper', ''], 2: ['left', 'lower', ''], 3: ['left', 'upper', '+ grip'], 4: ['left', 'grip', ''], 5: ['right', 'grip', ''], 6: ['left', 'trigger', ''], 7: ['right', 'trigger', ''], 10: ['left', 'stick', 'press'], 11: ['right', 'stick', 'press'] };
    const pedals = s.pad.pedals(words);
    for (const [place, [hand, part, how]] of Object.entries(PAD)) for (const held of [false, true]) {
      const button = pedals[Number(place)] ?? Number(place);
      const known = s.pad.of(button, held, words), usual = !held && !known && !(7 in pedals) && wheels && !s.flies ? { 6: NAMES.brake!, 7: NAMES.gas! }[button] : undefined;
      const said = !held && s.aloft && s.fly === button && !known?.now ? inAir : known ?? (usual && { icon: usual[0], text: usual[1] });
      if (said) rows.push({ hand, part, how: held ? 'hold' : how, ...said });
    }
    if (!words.noPause || words.held) rows.push({ hand: 'left', part: 'upper', how: '', icon: '⏸️', text: 'Pause' });
  } else for (const [control, codes] of Object.entries(keys) as Array<[Control, string]>) {
    const at = PLACES.find(([r]) => r.test(control))!, hand = at[1] ?? (control.startsWith('left') ? 'left' : 'right');
    const way = /-stick-(up|down|left|right)$/.exec(control)?.[1];
    if (way && hand === 'left') continue;
    if (control === 'y-tap' && words.noPause && !words.held) continue;
    const own = control === 'a' && words.asks ? { icon: words.skips ? '⏭️' : '▶️', text: words.skips ? 'Skip' : 'Start', now: true } : /^(?:left|right)-trigger$/.test(control) && words.sides?.left && words.sides.right && codes === words.sides[hand] ? { icon: '👆', text: `${hand === 'left' ? 'Left' : 'Right'} ${words.sides.name}` } : null;
    if (own) { rows.push({ hand, part: at[2], how: '', ...own }); continue; }
    const code = codes.split(/[ +]/)[0]!, act = words.actOf(code) ?? usualOf(words, code, s.flies), drives = code === 'Button0' && /Key|Arrow/.test(codes);
    const label = words.labelOf(code), shot = words.swings && code === 'Button0' && (!label || act === 'again') ? NAMES.fire! : drives || label || !armed(words) ? null : code === 'Button0' && (!act || control === 'left-trigger') ? (control === 'left-trigger' ? NAMES.aim! : NAMES.fire!) : code === 'Button2' && !act ? NAMES.aim! : null;
    if (s.aloft && s.fly === code && !words.now.has(code)) { rows.push({ hand, part: at[2], how: /press/.test(control) ? 'press' : control.endsWith('-hold') ? 'hold' : '', ...inAir }); continue; }
    const usual = shot ?? (drives ? (car ? NAMES.gas! : AHEAD) : code === 'Pause' || /^y/.test(control) ? NAMES.pause! : control === 'left-trigger' && code === 'KeyS' ? (car ? NAMES.brake! : BACK) : null), { icon, text, now } = usual ? { icon: usual[0], text: usual[1], now: undefined } : nameOf(words, code, act);
    if (!text && code === 'Button0' && words.walks) { rows.push({ hand, part: at[2], how: '', icon: '👆', text: 'Pick' }); continue; }
    if (text) rows.push({ hand, part: at[2], how: shot && words.swings && words.pulls ? 'hold + move' : way ? ARROW[way]! : /press/.test(control) ? 'press' : control.endsWith('-hold') ? 'hold' : '', icon, text, ...(now && { now }) });
  }
  return s.aims && !s.flies && !wheels && !words.swings ? pointed(rows) : rows;
}

/** Pages call it "Aim" to hold the weapon up. In the headset the right hand aims, all the time: who only reads "Aim" beside the left trigger looks for it there. */
function pointed(rows: Row[]): Row[] {
  const fires = rows.findIndex((r) => r.hand === 'right' && r.part === 'trigger' && r.icon === NAMES.fire![0]);
  if (fires < 0) return rows;
  const out = rows.map((r) => (r.hand === 'left' && /^aim$/i.test(r.text) ? { ...r, text: 'Steady aim' } : r));
  out.splice(fires, 0, { hand: 'right', part: 'trigger', how: 'point', icon: NAMES.aim![0], text: 'Aim' });
  return out;
}

/** A page that lists its keys, and none of them for a weapon, has nothing to shoot with: a walk, a dive. */
const armed = (words: KeyWords) => (words.words.length < 4 && !words.walks && words.scripted.arms !== false) || words.words.some((w) => /^(?:fire|aim|reload|melee|throw|swap|heal|missile|target|shield|items)$/.test(w.act) || /weapon|gun|ammo|grenade|bomb/i.test(words.labelOf(w.code) ?? ''));

/** Cars: the triggers are the gas and the brake in all of them, also where the page does not say so. */
export function drivesPad({ words, pad }: Pick<State, 'words' | 'pad'>): boolean {
  if (words.words.some((w) => w.act === 'fire')) return false;
  return words.drives || [...words.words.map((w) => w.act), ...Array.from({ length: 16 }, (_, b) => pad.actOf(b, words))].some((a) => a === 'gas' || a === 'handbrake');
}

const FLY = /^(?:fly|flight|take ?off|start flying)(?!\p{L})/iu, FALL = /^(?:drop|land|descend|fall)(?!\p{L})/iu;
/** Where the page has what a hero needs to take off. */
export function airKeys({ channel, words, pad }: Pick<State, 'channel' | 'words' | 'pad'>): AirKeys {
  if (channel === 'gamepad') {
    const all = Array.from({ length: 16 }, (_, b) => b), called = (b: number) => pad.of(b, false, words)?.text ?? '';
    const jump = all.find((b) => pad.actOf(b, words) === 'jump') ?? null;
    return { fly: all.find((b) => FLY.test(called(b))) ?? null, jump, hangs: jump !== null && FALL.test(pad.live.get(String(jump)) ?? words.now.get('Space') ?? '') };
  }
  const jump = words.codeOf('jump') ?? null, called = (code: string) => words.now.get(code) ?? words.labelOf(code) ?? '';
  return { fly: words.words.find((w) => FLY.test(called(w.code)))?.code ?? null, jump, hangs: !!jump && FALL.test(words.now.get(jump) ?? '') };
}

/** What the page names and no button does, and the buttons of a gamepad that the controllers of a headset lack. */
export function choicesOf(s: State): Choice[] {
  const { words, pad } = s, out: Choice[] = [], /** the page has said nothing about them */ maybe: Choice[] = [], there = new Set(Object.values(s.keys).flatMap((c) => c.split(/[ +]/)));
  if (s.channel === 'gamepad') {
    // First what the game asks for just now, also below.
    for (const [b, { what, held }] of pad.asked) out.push({ button: b, icon: named(actIn(what), what)[0], text: what, ...(held && { held }) });
    for (const b of [12, 15, 13, 14, 8]) {
      if (pad.asked.has(b) || ((b === 14 || b === 15) && pad.sideways)) continue; // on the left stick
      const said = pad.of(b, false, words);
      if (said || !pad.known || pad.stands(b)) (said && !/^(?:d-pad \w+|select)$/i.test(said.text) ? out : maybe).push({ button: b, icon: said?.icon ?? ({ 12: '⬆️', 13: '⬇️', 14: '⬅️', 15: '➡️', 8: '⏏️' } as Record<number, string>)[b]!, text: said?.text ?? ({ 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right', 8: 'Select' } as Record<number, string>)[b]! });
    }
    for (const c of pad.codes) there.add(c);
  }
  const drives = s.channel === 'gamepad' && (s.drives || drivesPad(s));
  const same = (text: string): string => text.toLowerCase(); // "JUMP" on a sign is the "Jump" that a button has already
  const names = new Set([...out.map((c) => c.text), ...rowsOf(s).map((r) => r.text)].map(same));
  for (const [code, label] of words.offered) {
    if (there.has(code) || names.has(same(label))) continue;
    names.add(same(label));
    there.add(code);
    out.push({ code, icon: named(actIn(label), label)[0], text: label });
  }
  for (const { code, act, held } of [...words.words].sort((a, b) => +(a.act === 'other') - +(b.act === 'other'))) {
    if (drives && (/^Arrow/.test(code) || act === 'gas' || act === 'brake')) continue; // on the stick and the triggers: they took the place of what is on no button
    if (there.has(code) || words.ofMenu(code) || /^(?:none|pause)$/.test(act) || /^(?:Button|Wheel)/.test(code)) continue;
    const { icon, text } = nameOf(words, code, act, words.labelOf(code) ?? (act === 'other' ? code.replace(/^Shift:Key/, '⇧').replace(/^Key|^Digit/, '') : undefined));
    if (names.has(same(text))) continue;
    names.add(same(text));
    out.push({ code, icon, text, ...(held && { held }) });
  }
  for (const { keys, does } of words.scripted.spare ?? []) {
    const [code] = codesOf(keys), act = actIn(does);
    if (!code || there.has(code) || out.some((c) => c.code === code) || names.has(does) || words.ofMenu(code) || /^(?:none|pause)$/.test(act ?? '') || !/^(?:Key[^WASD]|Digit)/.test(code)) continue;
    names.add(does);
    there.add(code);
    out.push({ code, icon: named(act, does)[0], text: does });
  }
  const beside = words.besidePause;
  if (beside && !there.has(beside.code)) out.splice(MOST - 1, 0, { code: beside.code, icon: beside.menu ? '☰' : '⏸️', text: beside.menu ? 'Menu' : 'Pause' });
  return [...out, ...maybe].slice(0, MOST);
}
const MOST = 8;
/** An element that is nothing but "D-pad ←": which button that is. */
function crossOf(el: Element): number | null {
  if (el.childElementCount || el.childNodes.length > 3) return null;
  const m = /^\s*d-?pad (?:(↑|up)|(↓|down)|(←|left)|(→|right))\s*$/i.exec(el.textContent ?? '');
  return m && 12 + m.slice(1).findIndex(Boolean);
}

const BUTTON: Record<string, number> = {
  a: 0, b: 1, x: 2, y: 3, lb: 4, l1: 4, rb: 5, r1: 5, lt: 6, l2: 6, rt: 7, r2: 7, view: 8, select: 8, back: 8, create: 8, share: 8, l3: 10, 'ls click': 10, r3: 11, 'rs click': 11,
  'd-pad up': 12, 'd-pad down': 13, 'd-pad left': 14, 'd-pad right': 15, '↑': 12, '↓': 13, '←': 14, '→': 15,
};
const ONE = /^(?:(tap|press|hold)\s+)?(d-?pad (?:up|down|left|right)|d-?pad [↑↓←→]|[lr]s click|[lr][bt123]|view|select|back|create|share|[abxy↑↓←→])$/i;
/** "Hold View / Create  Back to the road", "Press D-pad up to call the crew": a button that a headset lacks, and what for. An arrow alone is a key. */
const ASKS = /(?:^|\s)(press|hold|tap)\s+(?:the\s+)?(view|select|back|create|share|d-?pad (?:up|down|left|right))(?:\s*(?:\/|\bor\b)\s*(?:view|select|back|create|share))*(?:\s+button)?(?:\s+(?:to|for)\b|\s*[:—–-])?\s+(?=[\p{L}\d])(.+)$/iu;
const ASKS_ONLY = /^(?:press|hold|tap)\s+(?:the\s+)?(?:view|select|back|create|share|d-?pad (?:up|down|left|right))\b/i;
const ASKING = /^\s*(?:press|hold|tap)\b/i;
const NO_HINTS = /^(?:script|style|template|svg|canvas|textarea|select|iframe|tab2vr-panel)$/i;

/** `hopL`, `lane left`, `strafe left`. A bare "left" is only what the button is called, and a dodge is not a way to walk. */
const SIDEWAYS = /^(?:(hop|lane|step|side ?step|shuffle)|(move|walk|strafe|steer)) (l|left|r|right)$/;

/** The text of an element without the sign of the button, which stands by itself: the A of HANDBRAKE is no sign. */
export const besides = (n: Node, sign: string): string => n.nodeType === 3 ? ((n as Text).data.trim() === sign ? ' ' : (n as Text).data) : [...n.childNodes].map((c) => besides(c, sign)).join('');

/** What the page says the buttons of a gamepad do: on its help screen, or, before that has been seen, in its scripts. */
export class PadNames {
  private readonly shown = new Map<string, string>();
  private table: Said['pad'] = {};
  /** The row of hints that a name came from, and the names that their row, still on the page, leaves out now: he has left the car, and BRAKE with it. */
  private readonly rows = new Map<string, Element>();
  private readonly gone = new Set<string>();
  /** Buttons that a row of hints has named, and what a lone letter said of each before that: that is the key of the same letter, not news of the button. */
  private readonly told = new Set<string>();
  private readonly lone = new Map<string, string>();
  /** What a lone letter with no hints of a gamepad around it said before the page had any row of them: of the keyboard, too. */
  private readonly early = new Map<string, string>();
  private isKey(id: string, what: string): boolean { return this.told.has(id) && this.lone.get(id) === what || this.told.size > 0 && this.early.get(id) === what; }
  /** What the page has said of a button; what its hints said and say no more gives way to what its scripts have for the button. */
  private saidOf(id: string): string | undefined { return this.gone.has(id) && this.table[Number(id)] ? undefined : this.shown.get(id); }
  /** The button that stands for a key. */
  buttonOf(code: string): number | null { const b = Object.keys(this.table).find((k) => this.table[Number(k)]!.code === code); return b === undefined ? null : Number(b); }
  get known(): boolean { return this.shown.size > 0 || Object.keys(this.table).length > 0; }
  /** It stands for a key, and nobody has said what that does. */
  stands(button: number): boolean { return !!this.table[button]?.code; }
  /** Keys that some button of the gamepad stands for. */
  get codes(): string[] { return Object.values(this.table).flatMap((p) => p.code ?? []); }

  /** What only a plane has. */
  get flies(): boolean { return Object.values(this.table).some((p) => /\b(?:flaps|yaw|autopilot|rudder)\b/.test(p.name ?? '')); }

  take(pad: Said['pad']): void { this.table = pad; }

  /** The D-pad takes the hero to the side, and a headset has none: that is what its left stick is for. `only`: he goes in steps, from cover to
   * cover or lane to lane, and the page has the stick for something else. */
  get sideways(): { does: string; only: boolean } | null {
    const [left, right] = [14, 15].map((b) => SIDEWAYS.exec(this.table[b]?.name ?? ''));
    const does = left?.[1] ?? left?.[2], same = does && does === (right?.[1] ?? right?.[2]);
    return same && /^l/.test(left![3]!) && /^r/.test(right![3]!) ? { does, only: !!left![1] } : null;
  }

  /** The trigger → the button of the page that it presses, and that button's own place → what was on the trigger. Everyone looks for the gas of a car
   * on the right trigger, also where the page has it on A, as karts do. A page that knows what else to do with a trigger, a weapon above all, keeps it. */
  pedals(words: KeyWords): Record<number, number> {
    const at = (act: Act) => { const all = [0, 1, 2, 4, 5].filter((b) => this.actOf(b, words) === act); return all.length === 1 ? all[0]! : null; };
    const [left, right] = [this.actOf(6, words), this.actOf(7, words)], taken = (act: Act | undefined) => !!act && /^(?:gas|brake|faster|slower|fire|aim|missile)$/.test(act);
    const gas = at('gas'), brake = at('brake');
    if (gas === null || this.flies || taken(right) || taken(left) || at('fire') !== null || words.words.some((w) => w.act === 'fire')) return {};
    return { 7: gas, [gas]: 7, ...(brake !== null && { 6: brake, [brake]: 6 }) };
  }

  /** The button that does this, if it is one thing only; the triggers are the pedals of a car also where nobody says so. */
  doer(act: Act, words: KeyWords): number | undefined {
    const all = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11].filter((b) => this.actOf(b, words) === act), what = new Set(all.map((b) => this.of(b, false, words)?.text));
    if (all.length) return what.size === 1 ? all[0] : undefined;
    const usual = act === 'gas' ? 7 : act === 'brake' ? 6 : undefined;
    return usual !== undefined && !this.flies && !this.actOf(usual, words) && drivesPad({ words, pad: this }) ? usual : undefined;
  }

  /** What a button is for, whatever the page calls it at this moment. */
  actOf(button: number, words: KeyWords): Act | undefined {
    const { code, name } = this.table[button] ?? {}, shown = this.saidOf(String(button));
    return (code && words.actOf(code)) || (shown && actIn(shown)) || (name && actIn(name)) || (code === 'Space' ? 'jump' : undefined);
  }

  of(button: number, held: boolean, words: KeyWords): { icon: string; text: string; now?: boolean } | null {
    const shown = this.saidOf(button + (held ? 'h' : '')), { code, name } = (held ? undefined : this.table[button]) ?? {};
    const said = this.now.get(button + (held ? 'h' : ''));
    if (said) { const [icon, text] = named(actIn(said), said); return { icon, text, now: true }; }
    if (code && words.now.has(code)) return nameOf(words, code, undefined);
    const label = shown ?? ((code && words.labelOf(code)) || (name && labelFrom(name)));
    if (!label) return null;
    const act = (code && words.actOf(code)) || undefined, probe = shown || !code || !words.labelOf(code) ? actIn(label) : act;
    const [icon, text] = named(probe, label);
    return { icon, text };
  }

  /** The page has something else on Start: its pause can only be on the keyboard. */
  startIsOther(words: KeyWords): boolean {
    const { code, name } = this.table[9] ?? {};
    return name ? !/pause|menu|\bstart|option|setting|esc/i.test(name) : !!code && code !== 'Escape' && !/^(?:pause|again)$/.test(words.actOf(code) ?? 'pause');
  }

  /** What the page says beside a button at this moment, where that is not what the button is called. */
  readonly now = new Map<string, string>();
  /** All that the page says beside the buttons at this moment. */
  readonly live = new Map<string, string>();
  private readonly spots = new Map<Element, string>();
  /** Buttons that a headset lacks and the page asks for at this moment, with what they do. */
  readonly asked = new Map<number, { what: string; held: boolean }>();
  private readonly hints = new Set<Element>();
  /** Pictures of one way of the D-pad: "D-pad ←" with "Start" beside it. */
  private readonly crosses = new Set<Element>();

  /** Reads lists on the page: the name of a button in one element, what it does beside it. True: there is something new. */
  /** `air`: he flies, and what the page says of a button may be true only there. */
  read(root: Element, air = false): boolean {
    const all = this.find(root), before = [...this.shown, ...this.gone].join();
    this.findHints(root);
    // "A" and "Back" are also a key and a button of a menu: only in a list with others that nothing else is called.
    const lists = new Set(all.filter((f) => f.sure).flatMap((f) => around(f.own))), found = new Map<string, string>();
    const mine = all.filter((f) => f.sure || around(f.own).some((e) => lists.has(e)));
    const row = new Map<Element, Set<string>>();
    for (const { id, own } of mine) { const el = own.parentElement; if (el) row.set(el, (row.get(el) ?? new Set()).add(id)); }
    // A "B" that stands alone, "Feedback" beside it, is the key as often as the button: a row of hints that has a B knows better.
    const inRow = ({ own }: { own: Element }) => (row.get(own.parentElement!)?.size ?? 0) >= 3;
    for (const f of mine) if (!f.sure && !inRow(f) && !this.told.has(f.id)) this.lone.set(f.id, f.what);
    for (const f of mine) if (inRow(f)) this.told.add(f.id);
    if (!this.told.size) for (const f of all) if (!f.sure && !mine.includes(f)) this.early.set(f.id, f.what);
    // Also where the row names no B, at the wheel of a car: nothing is on the button, and the key is still not it.
    const key = (f: { id: string; what: string; sure: boolean; own: Element }) => !f.sure && !inRow(f) && this.isKey(f.id, f.what);
    const keys = new Set(mine.filter(key)), named = mine.filter((f) => !keys.has(f));
    for (const f of keys) row.get(f.own.parentElement!)?.delete(f.id);
    for (const f of [...named.filter(inRow), ...named]) if (!found.has(f.id)) found.set(f.id, f.what);
    // The gas and the brake on the triggers are enough: a page names the others only once it has been asked to.
    const pedals = /gas|faster/.test(actOf(found.get('7') ?? '')) && /brake/.test(actOf(found.get('6') ?? ''));
    // A row that has told the names before needs no more proof when it tells others: on foot it may have no more than RT and RB, beside A, B, X and Y.
    const known = new Set(this.rows.values()), again = mine.some((f) => inRow(f) && known.has(f.own.parentElement!));
    if (!pedals && (found.size < 5 || !again && mine.filter((f) => f.sure).length < 3)) return false;
    for (const { own } of mine) { const spot = own.parentElement; if (spot && spot !== root && this.spots.size < 12 && spot.childElementCount < 12 && seen(spot)) this.spots.set(spot, ''); }
    for (const [id, what] of found) if (!this.now.has(id) && !(air && (this.shown.has(id) || this.table[Number(id)]))) this.shown.set(id, what);
    // Also a row that has faded away has the words of this moment. One hint that comes and goes says nothing of the others: only a row of them does.
    for (const [id, el] of this.rows) { const now = row.get(el); if (now?.has(id) || !el.isConnected) this.gone.delete(id); else if (now && now.size >= 3 && !found.has(id)) this.gone.add(id); }
    for (const [el, ids] of row) for (const id of ids) if (!this.rows.has(id) || !this.rows.get(id)!.isConnected) this.rows.set(id, el);
    for (const id of found.keys()) this.gone.delete(id);
    return [...this.shown, ...this.gone].join() !== before;
  }

  /** Looks again only at the hints that the page shows during play, and only if they have changed: often. True: `now` is another. */
  readNow(): boolean { return [this.readHints(), this.readSpots()].some(Boolean); }

  /** Hints that ask for a button, also those that the page does not show yet. */
  private findHints(root: Element): void {
    for (const all of [this.hints, this.crosses]) for (const el of all) if (!el.isConnected) all.delete(el);
    // From the words up, not from the page down: the text of every part of a big page takes most of a frame to put together.
    const climb = (from: Element): void => {
      let hint: Element | null = null, text = '';
      for (let el: Element | null = from; el; el = el === root ? null : el.parentElement) {
        const all = piecesOf(el);
        if (ASKS_ONLY.test(all)) { hint = el; text = all; } else if (hint || !ASKING.test(all)) break;
      }
      if (hint) this.hints.add(ASKS.test(text) || !hint.parentElement || hint.parentElement === root ? hint : hint.parentElement);
    };
    const walk = (el: Element): void => {
      if (this.hints.size >= 24 || NO_HINTS.test(el.localName)) return;
      for (const n of el.childNodes) { if (n.nodeType === 1) walk(n as Element); else if (n.nodeType === 3) { if (crossOf(el) !== null && this.crosses.size < 24) this.crosses.add(el); if (ASKING.test((n as Text).data)) climb(el); } }
    };
    walk(root);
  }
  private readHints(): boolean {
    const before = JSON.stringify([...this.asked]);
    this.asked.clear();
    for (const el of this.hints) {
      if (!el.isConnected || !seen(el)) continue;
      const m = ASKS.exec(piecesOf(el, true)), what = m && labelFrom(m[3]!.replace(/\s+[+−–-]\s?\d.*$/, '')); // "+10 s" is its price
      if (!what) continue;
      const b = BUTTON[m[2]!.toLowerCase().replace('dpad', 'd-pad')]!;
      if (!this.asked.has(b)) this.asked.set(b, { what, held: /hold/i.test(m[1]!) });
    }
    const bare = new Map<number, string>();
    for (const el of this.crosses) {
      const b = el.isConnected && el.parentElement && seen(el) ? crossOf(el) : null;
      if (b === null || this.asked.has(b)) continue;
      const does = besides(el.parentElement!, el.textContent!.trim()).replace(/\s+/g, ' ').trim(), what = does.length > 1 && does.length <= 30 && !/d-?pad/i.test(does) ? labelFrom(does) : '';
      if (what) this.asked.set(b, { what, held: false }); else bare.set(b, `D-pad ${['up', 'down', 'left', 'right'][b - 12]}`);
    }
    for (const [b, what] of bare) if (!this.asked.has(b)) this.asked.set(b, { what, held: false });
    return JSON.stringify([...this.asked]) !== before;
  }

  private readSpots(): boolean {
    let moved = false;
    for (const [el, was] of this.spots) {
      if (!el.isConnected) { this.spots.delete(el); moved = true; continue; }
      const text = (el.textContent ?? '') + seen(el);
      if (text !== was) { this.spots.set(el, text); moved = true; }
    }
    if (!moved) return false;
    const before = [...this.now].join();
    this.now.clear();
    this.live.clear();
    for (const el of this.spots.keys()) if (seen(el)) for (const { id, what, own } of this.find(el)) if (seen(own) && !(this.isKey(id, what) && this.shown.get(id) !== what)) { this.live.set(id, what); if (this.shown.has(id) && this.shown.get(id) !== what) this.now.set(id, what); }
    return [...this.now].join() !== before;
  }

  private find(root: Element): Array<{ id: string; what: string; sure: boolean; own: Element }> {
    const found: Array<{ id: string; what: string; sure: boolean; own: Element }> = [];
    const walk = (el: Element): void => {
      if (/^(?:script|style|template|svg|canvas|textarea|select|iframe)$/i.test(el.localName) || el.localName === 'tab2vr-panel') return;
      const strip = padStrip(el);
      if (strip) { for (const { sign, what, own } of strip) { const b = BUTTON[sign.toLowerCase()]; if (b !== undefined) found.push({ id: String(b), what: labelFrom(what), own, sure: true }); } return; }
      for (const n of el.childNodes) {
        if (n.nodeType === 1) { walk(n as Element); continue; }
        if (n.nodeType !== 3) continue;
        const text = (n as Text).data.trim();
        if (!text || text.length > 40) continue;
        // "LS ↑ + LS CLICK": pushed anyway while he runs
        const keys = text.replace(/^[LR]S(?: [↑↓←→])? \+ /i, '').split(/\s+·\s+/)[0]!.split(/\s*\/\s*|\s+or\s+/).map((k) => ONE.exec(k.trim()));
        if (keys.some((k) => !k)) continue;
        const own = el.childNodes.length > 1 ? el : el.parentElement;
        const does = own ? besides(own, text).replace(/\s+/g, ' ').trim() : '';
        if (!own || does.length < 3 || does.length > 60) continue;
        // Several buttons in a row with one text: nobody knows which of them it is about.
        if ([...own.children].some((c) => c !== el && ONE.test((c.textContent ?? '').trim()))) continue;
        const parts = does.split(/\s+\/\s+/), each = parts.length === keys.length;
        keys.forEach((k, i) => {
          const name = k![2]!.toLowerCase().replace('dpad', 'd-pad').replace(/^d-pad (?=[↑↓←→])/, ''), b = BUTTON[name], what = labelFrom(each ? parts[i]! : does.replace(/^hold /i, ''));
          // "Jump: tap A" comes before "Hover: hold A".
          if (b !== undefined && what) found.push({ id: b + (/hold/i.test(k![1] ?? '') ? 'h' : ''), what, own, sure: !/^(?:.|view|select|back|create|share)$/.test(name) });
        });
      }
    };
    walk(root);
    return found;
  }
}
const around = (el: Element): Element[] => [el.parentElement, el.parentElement?.parentElement].filter((e): e is HTMLElement => !!e && e.localName !== 'body');

function actIn(label: string): Act | undefined { const a = actOf(label); return a === 'other' || a === 'none' || a === 'move' ? undefined : a; }
