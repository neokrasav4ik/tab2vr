// Pages without a profile: what plays them, from facts about their input and their camera. Nothing is pressed here to find out:
// all of it is learnt from what the player does.
import type { Control, KeyMap, Smooth } from './keys';
import { PRESS } from './keys';
import { KeyWords, type Act, type Word } from './key-words';
import type { MouseLook } from './mouse-look';
import { CursorStick } from './cursor-stick';
import { DragTurn } from './drag-turn';

export type Vec = readonly [number, number, number];
/** mouse: the page has caught the mouse, keys go with it; gamepad: it reads one; keys: neither. */
export type Channel = 'mouse' | 'gamepad' | 'keys';
/** What the page's camera does when it turns: it stays where it is, or goes around what it follows. */
export type Person = 'first' | 'third';

const WALK: KeyMap = { 'left-stick-up': 'KeyW', 'left-stick-down': 'KeyS', 'left-stick-left': 'KeyA', 'left-stick-right': 'KeyD' };
const ARROWS: Record<string, string> = { KeyW: 'ArrowUp', KeyS: 'ArrowDown', KeyA: 'ArrowLeft', KeyD: 'ArrowRight' };
/** A control, what it is for, and the key that most pages take for that. */
type Slot = [control: Control, acts: Act[], code?: string];
const TRIGGER: Control = 'right-trigger';
const ON_FOOT: Slot[] = [
  [TRIGGER, ['fire'], 'Button0'], ['left-trigger', ['aim'], 'Button2'], ['left-grip', ['sprint', 'boost'], 'ShiftLeft'], ['right-grip', ['reload'], 'KeyR'],
  ['a', ['use'], 'KeyE'], ['b', ['crouch'], 'KeyC'], ['x', ['jump'], 'Space'], ['right-stick-press-tap', ['swap'], 'Wheel'],
];
/** Good for walking and for driving, as long as nobody knows which of them it is. */
const ANY: Slot[] = [
  [TRIGGER, ['gas'], 'Button0+KeyW'], ['left-trigger', ['brake'], 'KeyS'], ['left-grip', ['boost', 'sprint'], 'ShiftLeft'], ['right-grip', ['handbrake', 'jump'], 'Space'],
  ['a', ['use', 'car'], 'KeyE'], ['b', ['camera', 'crouch'], 'KeyC'], ['x', ['horn', 'fire']],
  ['x-hold', ['respawn'], 'KeyR'], // R puts a car back on the road, or starts the race again: not by accident
];
const FLYING: Slot[] = [
  [TRIGGER, ['fire'], 'Button0'], ['left-trigger', ['boost', 'faster', 'gas'], 'ShiftLeft'], ['right-grip', ['missile', 'aim'], 'Button2'], ['left-grip', ['brake', 'slower']],
  ['a', ['target', 'use']], ['b', ['shield']], ['x', ['camera'], 'KeyC'],
];
/** What a page names besides goes here, one after another: first where nothing is, then to a longer press of a button that is only tapped. */
const SPARE: Control[] = ['a', 'b', 'x', 'right-grip', 'left-grip'];
const SECOND: Control[] = ['right-grip', 'left-stick-press', 'a', 'b', 'x'];
const TAPPED = /^(?:use|reload|camera|light|map|items|target|missile|swap|heal|horn|car|gear|throw|other)$/;
/** Usual, but not everywhere: they give way if a page that says a lot about its keys does not name them. */
const SOFT = /^(?:use|crouch|horn)$/;
const SAYS_A_LOT = 4;

export interface Style {
  /** the page shows a menu, and the trigger is a click there, also beside the buttons */
  menu?: boolean;
  /** the letters for moving are deaf */
  arrows?: boolean;
  /** the left stick turns wheels */
  wheel?: boolean;
  flies?: boolean;
  /** the page is played with a gamepad, and has not caught the mouse yet: a shot is a click on it as well */
  clicks?: boolean;
  /** the page goes where the cursor is: the buttons of the mouse are pressed there */
  cursor?: boolean;
  words?: KeyWords;
  /** all that the page has said by now, where the player already has his buttons from `words`: what is new goes where nothing is yet */
  late?: KeyWords;
  /** nothing in the page can walk: the sticks move the player himself, and the keys that others have mean nothing here */
  strolls?: boolean;
  /** the hand points at what is shot, and the page has the clicks */
  points?: boolean;
  /** it has been seen to step straight to the side, left and right: that is no car */
  sidles?: boolean;
}

/** A page that has caught the mouse shoots with it, unless it clearly names another key. */
function shotAtLeft(words: KeyWords): boolean {
  const shot = words.words.find((w) => w.act === 'fire');
  return !shot || words.actOf('Button0') === 'fire' || (!!shot.unsure && !words.actOf('Button0'));
}

/** The page says which key fires, and nothing of driving: the trigger is no gas there. */
function firesOnly(words: KeyWords): boolean {
  return words.marksFirst || (!words.way && words.words.some((w) => w.act === 'fire' && w.told && !w.code.startsWith('Button')) && !words.words.some((w) => /^(?:gas|brake|handbrake|gear|horn|car)$/.test(w.act)));
}

/** The page says how to drive and names no shot: caught by a click, the mouse only looks around there, and the gas stays on its trigger. */
function drivesOnly(words: KeyWords): boolean {
  return words.drives && words.car && !words.words.some((w) => w.act === 'fire' || w.act === 'aim');
}

export function layoutOf(channel: Channel | null, { menu, arrows, wheel, flies, clicks: shoots, cursor, points, words, late, strolls, sidles }: Style = {}): KeyMap {
  if (channel === 'gamepad' && shoots) return { [TRIGGER]: 'Button0' };
  if (!channel || channel === 'gamepad') return {};
  const mouse = channel === 'mouse', map: KeyMap = { ...WALK }, taken = new Set<string>(), acts = new Map<Control, Act>();
  // Where the cursor leads, a click is only needed if no key does the same: buttons do not change places once that is found out.
  const clicks = (button: string) => mouse || !!points || (!!cursor && !words?.either[button]);
  const slots = flies ? FLYING : points || (mouse && !wheel && !(words && drivesOnly(words))) || (words && !wheel && firesOnly(words)) ? ON_FOOT : ANY;
  // Two or three words that nobody can place are no list of controls: they do not push out what is usual.
  const sure = !words || !!words.way || words.words.filter((w) => !/^(?:other|none|pause|again|map|items)$/.test(w.act)).length >= 3;
  const put = (control: Control, code: string, act: Act) => { map[control] = code; acts.set(control, act); taken.add(code); };
  const rolls = flies && words?.roll;
  if (rolls) { map['right-stick-left'] = rolls[0]; map['right-stick-right'] = rolls[1]; for (const r of rolls) taken.add(r); }
  // An arrow that is no way to move about stays an arrow: on the other stick, where that does nothing else.
  for (const { code, act } of words?.spareArrows ?? []) {
    const control = `right-stick-${code.slice(5).toLowerCase()}` as Control;
    if (act !== 'none' && act !== 'again' && !mouse && !map[control]) { map[control] = code; taken.add(code); }
  }
  // First what the page names, then what is usual, as far as the page has nothing else on that key.
  for (const [control, wanted] of slots) {
    const act = wanted.find((a, i) => { const code = words?.codeOf(a); return code && !taken.has(code) && !(code.startsWith('Button') && !clicks(code)) && (!i || sure || words!.told(code)); });
    if (act === 'fire' && clicks('Button0') && (points || shotAtLeft(words!))) put(control, 'Button0', act);
    else if (act) put(control, words!.codeOf(act)!, act);
    else if (control === TRIGGER && clicks('Button0') && slots !== ANY) put(control, 'Button0', 'fire'); // whatever else a click may do
  }
  for (const [control, wanted, code] of slots) {
    if (map[control] || !code || taken.has(code) || (code === 'Button2' && !clicks(code))) continue;
    if (code === 'KeyE' && slots === ANY && words?.car && !words.actOf(code)) continue; // nobody gets out here: it would do what no player expects
    const said = words?.actOf(code);
    if (!said && words?.marksFirst) continue; // it has named all its keys: these would do nothing
    if (!said || said === 'other' || wanted.includes(said)) put(control, code === 'Button0' && !clicks(code) ? words?.either[code] ?? 'Space' : code, wanted[0]!);
  }
  // In the air nothing fires there, and a click is only for the map or for nothing: the trigger speeds up, too, as everybody tries it first.
  const boost = map['left-trigger'] ?? '';
  if (slots === FLYING && words?.actOf(boost) && !words.codeOf('fire') && !boost.startsWith('Button')) {
    if (!map[TRIGGER]) map[TRIGGER] = boost;
    else if (map[TRIGGER] === 'Button0' && words.actOf('Button0') === 'map') map[TRIGGER] = `${boost}+Button0`;
  }
  // "LMB / J strike": where no click is sent, the key that does the same is what the trigger would have done.
  const twin = words?.either['Button0'];
  if (slots === FLYING && !map[TRIGGER] && twin && !taken.has(twin) && !words!.ofMenu(twin)) put(TRIGGER, twin, words!.actOf('Button0') ?? 'other');
  // The trigger fires with a key there, and the mouse may still be dragged to aim: with the other trigger held, the right hand drags.
  if (!mouse && slots === ON_FOOT && !map['left-trigger'] && !taken.has('Button0')) put('left-trigger', 'Button0', 'aim');
  // Up and down are where everyone looks for them. Who goes down with a key of its own goes up with the one for a jump.
  if (!rolls && !(flies && words?.way === 'fly' && !words.codeOf('up'))) {
    const down = words?.codeOf('down'), up = words?.codeOf('up') ?? (down && words?.codeOf('jump'));
    if (up && down && !map['right-stick-up'] && !map['right-stick-down']) { map['right-stick-up'] = up; map['right-stick-down'] = down; taken.add(up).add(down); }
  }
  // The gas stays on its trigger whatever the page says about other keys.
  if (slots === ANY && (words?.walks || words?.swings || (sidles && !wheel && !words?.car && words?.way !== 'drive'))) { map[TRIGGER] = 'Button0'; if (map['left-trigger'] === 'KeyS') delete map['left-trigger']; } // to click something is not to walk off
  else if (slots === ANY && words?.engine) { map[TRIGGER] = words.engine; if (map['left-trigger'] === 'KeyS') delete map['left-trigger']; } // ahead and back only lean it, and the stick does that
  else if (slots === ANY) { map[TRIGGER] = 'Button0+KeyW'; map['left-trigger'] = 'KeyS'; }
  const apart = !!words?.marksFirst; // a periscope and binoculars, a gun and torpedoes: such a page has a key for each of its places
  const extra = (w: Word, from: KeyWords) => !from.ofMenu(w.code) && !taken.has(w.code) && !/^(?:none|pause|again)$/.test(w.act) && !/^(?:Button|Wheel)/.test(w.code);
  const more = (words?.words ?? []).filter((w) => extra(w, words!) && (!w.code.startsWith('Arrow') || words!.spareArrows.includes(w)) && !(w.act !== 'other' && [...acts.values()].includes(w.act) && !(apart && w.code !== map[TRIGGER])));
  // What has to be held comes first: a button that is only tapped for the page would let it go at once.
  more.sort((a, b) => +!!b.held - +!!a.held || +(a.act === 'other') - +(b.act === 'other'));
  const lot = (words?.words.filter((w) => !/^(?:other|none)$/.test(w.act)).length ?? 0) >= SAYS_A_LOT;
  const timed = (c: Control, kind: 'tap' | 'hold') => `${c}-${kind}` as Control;
  const tapped = (c: Control) => TAPPED.test(acts.get(c)!) && !words?.words.some((w) => w.code === map[c] && w.held);
  // A key that is only usual, and that no script of the page reads, gives its button to one that the page names, once nothing else is free.
  const reads = (late ?? words)?.scripted?.reads;
  const idle = (c: Control) => !!reads && /^(?:Key[A-Z]|ShiftLeft)$/.test(map[c] ?? '') && !reads.includes(map[c]!) && !words!.actOf(map[c]!) && !late?.actOf(map[c]!);
  const instead = (): Control | undefined => (['left-grip', 'right-grip', timed('x', 'hold')] as const).find(idle);
  for (const { code, act, held } of more) {
    // What puts the player somewhere else is not on a single press.
    const free = act !== 'respawn' && SPARE.find((c) => (!map[c] && !map[timed(c, 'tap')]) || (lot && SOFT.test(acts.get(c) ?? '') && !words!.actOf(map[c]!)));
    if (free) { put(free, code, act); continue; }
    const open = (c: Control) => (c === 'left-stick-press' ? !map[timed(c, 'tap')] && act !== 'respawn' : !map[timed(c, 'hold')] && (!map[c] || tapped(c)));
    const second = SECOND.find((c) => open(c) && !(held && c === 'left-stick-press')) ?? SECOND.find(open);
    if (second === 'left-stick-press') put(timed(second, 'tap'), code, act); // held, it is ours
    else if (second) put(timed(second, 'hold'), code, act);
    else { const last = instead(); if (last) put(last, code, act); }
  }
  // Two uses of one button: the short one must not come with the long one.
  for (const c of SECOND) if (map[c] && map[timed(c, 'hold')]) { map[timed(c, 'tap')] = map[c]!; delete map[c]; }
  // In the order in which the page has named them, or the next menu would move these.
  for (const w of late?.words ?? []) {
    if (!extra(w, late!) || w.code.startsWith('Arrow') || words?.actOf(w.code)) continue;
    // The same is on a button already. With a key that is only a guess that button may do nothing, and now it is known how it does.
    const same = w.act === 'other' ? [] : [...acts].filter(([, act]) => act === w.act).map(([c]) => (map[c] ? c : timed(c, 'tap')));
    if (same.some((c) => late!.actOf(map[c] ?? ''))) continue;
    const guess = same.find((c) => map[c] && !/Button/.test(map[c]!));
    if (guess) { map[guess] = w.code; taken.add(w.code); continue; }
    const empty = w.act !== 'respawn' && SPARE.find((c) => !map[c] && !map[timed(c, 'tap')] && !map[timed(c, 'hold')]);
    const second = SECOND.find((c) => (c === 'left-stick-press' ? !map[c] && !map[timed(c, 'tap')] && !w.held && w.act !== 'respawn' : !map[c] && !map[timed(c, 'hold')]));
    if (empty) put(empty, w.code, w.act);
    else if (second) put(timed(second, second === 'left-stick-press' ? 'tap' : 'hold'), w.code, w.act);
    else { const last = instead(); if (last) put(last, w.code, w.act); }
  }
  // All that the page has is a jump: then everybody tries the button under the thumb, where only a guess is so far.
  const only = (late ?? words)?.words.filter((w) => !/^(?:none|pause|again)$/.test(w.act) && !(late ?? words)!.ofMenu(w.code) && !/^(?:Button|Wheel)/.test(w.code)) ?? [];
  if (slots === ANY && only.length === 1 && only[0]!.act === 'jump' && map.a !== only[0]!.code && !(late ?? words)!.actOf(map.a ?? '')) { map.a = only[0]!.code; acts.set('a', 'jump'); }
  if (strolls) {
    // Its scripts may still not have said all: the page hears of the sticks and buttons as any other does, and only the clicks stay free of keys.
    for (const [way, letter] of [['up', 'W'], ['down', 'S'], ['left', 'A'], ['right', 'D']] as const) map[`left-stick-${way}`] = `Key${letter}+${ARROWS[`Key${letter}`]}`;
    map[TRIGGER] = 'Button0';
    delete map['left-trigger'];
  }
  // One thing at each side is under the finger of that hand.
  const { sides } = words ?? {}, asks = (late ?? words)?.asks;
  if (!mouse && !strolls && sides?.left && sides.right) { map['left-trigger'] = sides.left; map[TRIGGER] = sides.right; }
  // Nothing begins without that key, and there is no keyboard in the headset.
  if (asks && !strolls) { for (const c of ['a-tap', 'a-hold'] as const) delete map[c]; map.a = asks; }
  map['y-tap'] = (!mouse && (late ?? words)?.pauseKey) || 'Pause';
  if (menu) map[TRIGGER] = 'Button0';
  // The left stick moves it, and that is the arrows: a letter that the page names is something else, and has its own button.
  return arrows ? Object.fromEntries(Object.entries(map).map(([c, codes]) => [c, codes.replace(/Key[WASD]/, (k) => (!c.startsWith('left-stick') && (words?.actOf(k) || (rolls && rolls.includes(k))) ? k : ARROWS[k]!))])) : map;
}

const TURN = 0.0022; // radians for a pixel of the mouse: what most pages take
const LOOK = 1.8, GLIDE = 2.6; // radians a second

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
export const distance = (a: Vec, b: Vec): number => Math.hypot(...sub(a, b));

/** How the camera has moved while the view has turned, a step at a time. */
interface Step { turned: Vec; moved: Vec; ms: number }
const STEPS = 12;
/** How much the steps have to differ, or what drags the camera along can't be told from its own way round. */
const DIFFERENT = 0.02;
const AGAINST = 8, AGAINST_MS = 6000;

/**
 * How far ahead of the camera is what it goes round, meters. A player may be dragged or pushed all the while: that moves the camera with time,
 * whichever way the view turns, and is taken out. Null: that can't be told yet. NaN: it moves for another reason.
 */
export function radiusOf(steps: readonly Step[]): number | null {
  const time = steps.reduce((sum, s) => sum + s.ms * s.ms, 0) || 1;
  const drift = (of: (s: Step) => Vec): Vec => steps.reduce<Vec>((v, s) => { const x = of(s), k = s.ms / time; return [v[0] + x[0] * k, v[1] + x[1] * k, v[2] + x[2] * k]; }, [0, 0, 0]);
  const rest = (v: Vec, by: Vec, ms: number): Vec => [v[0] - by[0] * ms, v[1] - by[1] * ms, v[2] - by[2] * ms];
  const turns = drift((s) => s.turned), goes = drift((s) => s.moved);
  let tt = 0, tm = 0, mm = 0;
  for (const s of steps) {
    const t = rest(s.turned, turns, s.ms), m = rest(s.moved, goes, s.ms);
    tt += dot(t, t); tm += dot(t, m); mm += dot(m, m);
  }
  if (tt < DIFFERENT) return null;
  const radius = -tm / tt;
  return Math.abs(radius) > 0.4 && mm - radius * radius * tt > mm * 0.36 ? NaN : radius;
}

/**
 * Tells the first person from the third while the player looks around without walking. Games also fly their camera round the player by
 * themselves, for a scene or a blow: only what the mouse has turned counts for the third person. Once it is known, a scene in the middle
 * of a fight must not change it: only turns that the mouse has asked for count then, many of them, and for long.
 */
export class PersonWatch {
  private from: { pos: Vec; dir: Vec; at: number } | null = null;
  private steps: Step[] = [];
  private votes = 0;
  /** steps that look like the third person, but could be anything yet */
  private maybe = 0;
  /** votes for the other person since it is known, and since when */
  private against = 0;
  private since = 0;
  /** what the mouse has asked for since `from`, radians */
  private asked = 0;
  get sure(): boolean { return Math.abs(this.votes) >= 3; }

  /** The mouse was moved to turn the view by so many radians to the left. */
  ask(yaw: number): void { this.asked += yaw; }

  /** `still`: the player has not asked to move for a while. `byMouse`: the view is turned with the mouse, so it is known what was asked for. Returns an answer once there is one. */
  poll(pos: Vec, dir: Vec, still: boolean, now = 0, byMouse = true): Person | null {
    if (!still) { this.from = null; return null; }
    if (!this.from) { this.start(pos, dir, now); return null; }
    const { from, asked } = this, turned = sub(dir, from.dir), moved = sub(pos, from.pos), ms = now - from.at;
    const long = Math.hypot(...turned);
    if (long < 0.12) {
      if (ms > 1000) this.start(pos, dir, now); // nobody looks around: where it has gone meanwhile says nothing
      return null;
    }
    this.start(pos, dir, now);
    if (long > 0.8) { this.forget(); return null; } // the page has put its camera somewhere else
    const yaw = wrap(Math.atan2(-dir[0], -dir[2]) - Math.atan2(-from.dir[0], -from.dir[2]));
    const answers = Math.abs(yaw) >= 0.08 && yaw / asked > 0.4 && yaw / asked < 2.5;
    // A camera that looks at something `radius` ahead goes the other way as it turns.
    const way = Math.hypot(...moved), near = -dot(moved, turned) / (long * long), round = near > 0.7 && near * long > way * 0.8;
    if (!byMouse || this.sure) return round || way <= long * 0.5 ? this.vote(round ? 1 : -1, answers, now) : null;
    this.steps = [...this.steps.slice(1 - STEPS), { turned, moved, ms }];
    const against = Math.abs(yaw) >= 0.08 && Math.abs(asked) >= 0.08 && yaw * asked < 0; // whoever has turned it so, it was not the hand
    if (way <= long * 0.5 && !against) return this.vote(-1, answers, now);
    if (!(yaw / asked > 0.2 && yaw / asked < 5)) { this.forget(); return null; } // the page turns it
    const radius = radiusOf(this.steps);
    if (radius === null) { this.maybe = near > 0.7 ? this.maybe + 1 : 0; return null; }
    const { maybe } = this;
    this.maybe = 0;
    if (radius > 0.7) return this.vote(1 + maybe, answers, now);
    return Math.abs(radius) < 0.4 ? this.vote(-1, answers, now) : null;
  }

  private start(pos: Vec, dir: Vec, at: number): void { this.from = { pos, dir, at }; this.asked = 0; }
  private forget(): void { this.steps = []; this.maybe = 0; }

  private vote(by: number, answers: boolean, now: number): Person | null {
    if (this.sure && Math.sign(by) !== Math.sign(this.votes)) {
      if (!answers) return null;
      if (!this.against++) this.since = now;
      if (this.against < AGAINST || now - this.since < AGAINST_MS) return null;
      this.votes = 2 * Math.sign(by);
    }
    this.against = 0;
    this.votes = Math.max(-4, Math.min(4, this.votes + by));
    return this.votes >= 3 ? 'third' : this.votes <= -3 ? 'first' : null;
  }
}

/** How far the page turns for one pixel of the mouse. */
export class TurnWatch {
  private px = 0;
  private yaw = 0;
  private frames = 0;
  private hits = 0;
  constructor(public turn = TURN) {}
  /** The view has followed the mouse, several times in a row. */
  get heard(): boolean { return this.hits >= 3; }
  sent(x: number): void { this.px += x; }
  /** `yaw`: how much the page's view has turned since the last frame. */
  poll(yaw: number): void {
    this.yaw += yaw;
    if (++this.frames < 20) return;
    const found = -this.yaw / this.px;
    const fits = found > 0.0002 && found < 0.03;
    if (Math.abs(this.px) > 40 && !this.heard) this.hits = fits ? this.hits + 1 : 0;
    if (Math.abs(this.px) > 40 && fits) this.turn += (found - this.turn) * 0.4;
    this.px = this.yaw = this.frames = 0;
  }
}

const NUDGE_PX = 12, NUDGE_MS = 100, NUDGE_FRAMES = 5;
/**
 * Does the page listen to the mouse? It is moved a little to one side, twice back and once there again: a view that turns evenly by itself
 * comes to nothing in that, and one that is at its end on one side still turns to the other. Who seems to follow is asked a second time, unless it has followed the hand before.
 */
export class MouseQuestion {
  private step = -1;
  private rounds = 2;
  private at = 0;
  private frames = 0;
  private yaw = 0;
  private sum = 0;
  get goes(): boolean { return this.step >= 0; }
  /** `rounds`: so many times it has to follow. */
  begin(rounds = 2): void { this.rounds = rounds; this.step = 0; this.frames = this.sum = 0; }
  drop(): void { this.step = -1; }
  /** Once per frame while it goes. `yaw`: the page's view; `turn`: what it turns for a pixel. `x`: the mouse is to be moved so far now; `answer`: it is over. */
  poll(yaw: number, turn: number, now: number): { x?: number; answer?: boolean } {
    const { step } = this;
    if (step === 0 && !this.frames) return this.send(yaw, now);
    this.frames++;
    if (now - this.at < NUDGE_MS || this.frames <= NUDGE_FRAMES) return {};
    this.sum -= side(step) * wrap(yaw - this.yaw);
    this.step++;
    if (this.step % 4 === 0) {
      const share = this.sum / (4 * NUDGE_PX * turn), follows = share > 0.2 && share < 4;
      if (!follows || this.step === 4 * this.rounds) { this.step = -1; return { answer: follows }; }
      this.sum = 0;
    }
    return this.send(yaw, now);
  }
  private send(yaw: number, now: number): { x: number } {
    this.yaw = yaw; this.at = now; this.frames = 1;
    return { x: side(this.step) * NUDGE_PX };
  }
}
const side = (step: number): number => (step % 4 === 0 || step % 4 === 3 ? 1 : -1);

/** The player asks for something, and nothing moves. Once something has, the page listens: later it is only a wall. */
export class DeafWatch {
  private from: Vec | null = null;
  private ms = 0;
  private heard = false;
  private last: Vec | null = null;
  /** all of the camera's way, there and back */
  private way = 0;
  private uses = 0;
  constructor(private readonly patience: number) {}
  /** Something has moved as the player asked. */
  get works(): boolean { return this.heard; }
  /** True once, when that has gone on for too long. `used`: the page has taken in what the player asks for. */
  poll(asks: boolean, pos: Vec, dt: number, used = false): boolean {
    if (!asks || this.heard) { this.from = this.last = null; return false; } // the time of several tries adds up
    this.from ??= pos;
    if (distance(pos, this.from) > 0.3) this.heard = true;
    this.way += distance(pos, this.last ?? pos);
    this.last = pos;
    if (used) this.uses++;
    this.ms += dt;
    if (this.heard || this.ms < this.patience) return false;
    // Some pages move the world round a camera that stays: it only shakes in its cockpit.
    if (this.uses >= 12 && this.way > 0.05) { this.heard = true; return false; }
    this.ms = this.way = this.uses = 0;
    this.from = this.last = null;
    return true;
  }
}

const PROOF = 600; // ms
/** Does the page's camera go when the left stick is pushed? It may be on a way of its own just then, which says nothing. */
export class OwnWay {
  /** It has answered: the page can walk after all. */
  walks = false;
  /** This push has been looked at for long enough, or an earlier one has shown that there is no answer. */
  free = false;
  private sure = false;
  /** pushes that the camera went along with: once may be chance */
  private answers = 0;
  private answered = false;
  private readonly past: Array<{ pos: Vec; at: number }> = [];
  private push: { pos: Vec; at: number; before: number } | null = null;
  poll(asks: boolean, pos: Vec, now: number): void {
    const { past } = this;
    past.push({ pos, at: now });
    while (past.length > 2 && now - past[1]!.at >= PROOF) past.shift();
    if (!asks) { this.push = null; this.answered = false; this.free = this.sure; return; }
    if (this.sure || this.walks) return;
    this.push ??= { pos, at: now, before: distance(pos, past[0]!.pos) };
    const { push } = this, way = distance(pos, push.pos);
    // One that was on its way already has not answered, however fast it goes now.
    if (this.answered || (push.before < 0.02 && way > push.before * 3 + 0.05)) { if (!this.answered) { this.answered = true; this.walks = ++this.answers > 1; } }
    else if (now - push.at >= PROOF) { this.free = true; this.sure = push.before < 0.02 && way < 0.02; }
  }
}

/** How much of a way goes to the right of the view: 1 is all of it. */
const aside = (yaw: number, way: Vec): number => (Math.cos(yaw) * way[0] - Math.sin(yaw) * way[2]) / (Math.hypot(way[0], way[2]) || 1);

const STEP = 400; // ms
const REST = 150; // ms
const TURNS = 4; // steps, to both sides
const ROUND = 1.75; // rad, to one side

/** Sideways: a car turns, and only while it rolls; who walks steps aside. One that goes ahead without turning is still no walker:
 *  the camera behind a car follows late, and may look along the road all the time. But a view that does not turn by a hair on a way
 *  aside is no car's. There the page may still turn it after him now and then, in a gate, along a wall: that is no wheel yet. Whoever has been
 *  seen on foot is in a car only when the view goes with the stick to both sides, and that for a while. */
export class WheelWatch {
  wheel = false;
  private votes = 0;
  private from: { pos: Vec; yaw: number; at: number; side: number } | null = null;
  /** he has stepped aside under a view that stood still */
  private feet = false;
  /** since then: how long the view has gone with the stick without a break, to the left and to the right */
  private readonly turns: [number, number] = [0, 0];
  /** and how far it has come round by that */
  private readonly arcs: [number, number] = [0, 0];

  /** `rolls`: something else says so, too, like a page that names its pedals. Then the first turn is enough. */
  poll(side: number, pos: Vec, yaw: number, now: number, rolls = false): void {
    const way = Math.abs(side) > PRESS ? Math.sign(side) : 0, { from } = this;
    if (!way || !from || from.side !== way) { this.from = way ? { pos, yaw, at: now, side: way } : null; return; }
    if (now - from.at < STEP) return;
    this.from = { pos, yaw, at: now, side: way };
    const turned = -wrap(yaw - from.yaw) * way, moved = distance(pos, from.pos), beside = aside(from.yaw, sub(pos, from.pos)) * way;
    const goes = turned > 0.03 && turned < 1.5, stays = moved > 0.2 && Math.abs(turned) < 0.0005 && beside > 0.1;
    if (goes) this.votes++;
    else if (stays || (moved > 0.2 && Math.abs(turned) < 0.01 && beside > 0.5)) this.votes--;
    this.votes = Math.max(-3, Math.min(3, this.votes));
    if (stays && !this.feet) { this.feet = true; this.wheel = false; }
    const { turns, arcs } = this, to = way > 0 ? 1 : 0;
    // A car turns all the time that the stick is aside, and goes where it looks. One step without that, and it begins anew: a gate turns the view, too.
    // Its tail may slide outwards, but it never goes far to the side that it turns to. To one side only a wide turn counts: a gate or a bend in the path
    // may take two seconds, too, but it does not lead back.
    const ahead = -wrap(Math.atan2(from.pos[0] - pos[0], from.pos[2] - pos[2]) - from.yaw) * way < 1;
    if (goes && ahead) { turns[to]++; arcs[to] += turned; }
    else if (moved > 0.2 || turned < -0.03) turns[to] = arcs[to] = 0;
    if (this.votes >= 2 && (Math.min(...turns) >= TURNS || (!this.feet && (rolls || (turns[to] >= TURNS && arcs[to] > ROUND))))) this.wheel = true;
    if (this.votes <= -2) this.wheel = false;
  }
}

const PACE = [500, 1500, 2500]; // ms after the start: how fast it is there, over half a second each
const COASTS = 1200; // ms after the last push

/** What rolls, slides or floats gets faster for seconds, and goes on when nobody asks it to any more. Who walks is at his pace after a few steps and
 *  stands when the stick is let go. It has to have stood before: what is carried along all the time says nothing by going on. */
export class RollWatch {
  rolls = false;
  private votes = 0;
  private last: { pos: Vec; at: number } | null = null;
  private still = 0;
  private stood = false;
  private start: { at: number; last: { pos: Vec; at: number }; marks: { pos: Vec; at: number }[] } | null = null;
  private push: { pos: Vec; at: number }[] = [];
  private coast: { at: number; speed: number; from: { pos: Vec; at: number } | null } | null = null;

  /** `ahead`: the stick is forward or the gas is pressed. `asks`: anything at all asks it to move. */
  poll(ahead: boolean, asks: boolean, pos: Vec, now: number): void {
    const { last } = this, here = { pos, at: now };
    this.last = here;
    if (!last) return;
    const speed = (a: { pos: Vec; at: number }, b: { pos: Vec; at: number }): number => distance(a.pos, b.pos) / Math.max(1, b.at - a.at);
    const rested = this.still > REST;
    this.still = !asks && speed(last, here) <= 0.0005 ? this.still + now - last.at : 0;
    this.stood ||= rested;
    if (ahead) {
      if (!this.push.length && rested) this.start = { at: now, last: here, marks: [] };
      this.push = [...this.push.filter((p) => now - p.at <= 300), here];
      this.coast = null;
      this.starts(here, speed);
      return;
    }
    if (this.push.length > 1 && !asks && this.stood) this.coast = { at: now, speed: speed(this.push[0]!, this.push.at(-1)!), from: null };
    this.push = [];
    this.start = null;
    if (asks) { this.coast = null; return; }
    const { coast } = this;
    if (!coast || now - coast.at < COASTS) return;
    if (!coast.from) { coast.from = here; return; }
    if (now - coast.from.at < 300) return;
    const left = speed(coast.from, here) / coast.speed;
    if (coast.speed > 0.002 && ((left > 0.4 && left < 3) || left < 0.05)) this.vote(left < 0.05 ? -1 : left > 0.6 && left < 1.3 ? 2 : 1); // hardly slower after all that time: no feet do that; much faster is a jump to another place
    this.coast = null;
  }

  private starts(here: { pos: Vec; at: number }, speed: (a: { pos: Vec; at: number }, b: { pos: Vec; at: number }) => number): void {
    const { start } = this;
    if (!start) return;
    // An engine takes a moment, and so does a page that stops to load: it counts from the first move, and only while the frames come.
    if (here.at - start.last.at > 300) { this.start = null; return; }
    const slow = !start.marks.length && speed(start.last, here) <= 0.0005;
    start.last = here;
    if (slow) { start.at = here.at; return; }
    const { marks } = start, next = PACE[marks.length >> 1]! + (marks.length % 2 ? 500 : 0);
    if (here.at - start.at < next) return;
    marks.push(here);
    if (marks.length < PACE.length * 2) return;
    const [a, b, c] = [0, 2, 4].map((i) => speed(marks[i]!, marks[i + 1]!)) as [number, number, number];
    this.start = null;
    if (a > 0.0005 && b > a * 1.4 && c > b * 1.15) this.vote(c > a * 2.4 ? 2 : 1); // a camera that follows late gets faster, too, but not for that long
  }

  /** Who has got out of the car stands at once when the stick is let go: twice, and it is feet again. */
  private vote(way: number): void {
    this.votes = Math.max(0, Math.min(2, this.votes + way));
    if (this.votes !== 1) this.rolls = this.votes > 1;
  }
}

const CARRIED = 1500; // ms with nobody asking for anything
const BEND = 300; // ms: over which it is measured where it goes

/** What goes on and on by itself, a skier, a raft, has never stood, and its view may turn long after it: there the way itself tells. It bends
 *  for as long as the stick is to the side, and more than the slope or the road has bent it before. Who runs in lanes is beside his old way after a
 *  moment and goes as straight as before: his keys are no wheel, and one press more is one lane more. */
export class CarriedWatch {
  turns = false;
  private carried = 0;
  private still = 0;
  private bends = 0;
  private side = 0;
  /** what it bends without the stick, in the time of one measure */
  private drift = 0;
  private from: { pos: Vec; at: number } | null = null;
  private last: { pos: Vec; at: number } | null = null;
  private course: number | null = null;
  private readonly past: number[] = [];

  poll(side: number, asks: boolean, pos: Vec, yaw: number, now: number): void {
    const { last } = this, way = Math.abs(side) >= PRESS ? Math.sign(side) : 0;
    this.last = { pos, at: now };
    const gone = last ? Math.hypot(pos[0] - last.pos[0], pos[2] - last.pos[2]) : 0, ms = last ? now - last.at : 0;
    if (!last || ms > 500) return this.lose();
    this.still = gone <= 0.0005 * ms ? this.still + ms : 0;
    if (this.still > REST) this.lose();
    if (this.still > 1000) this.turns = false; // it may be somebody on foot by now
    if (this.turns) return;
    if (way !== this.side) { this.side = way; this.bends = 0; this.from = null; this.drift = this.past.length > 1 ? wrap(this.past.at(-1)! - this.past[0]!) / (this.past.length - 1) : 0; }
    if (!this.from) { this.from = { pos, at: now }; return; }
    const long = now - this.from.at;
    if (long < BEND) return;
    const dx = pos[0] - this.from.pos[0], dz = pos[2] - this.from.pos[2], before = this.course;
    this.from = { pos, at: now };
    if (Math.hypot(dx, dz) < 0.0005 * long) return;
    const course = this.course = Math.atan2(-dx, -dz);
    if (!asks) this.carried = Math.abs(wrap(course - yaw)) < 0.5 ? this.carried + long : 0; // a camera that circles around the first picture goes to its side
    if (!way) { this.past.push(course); if (this.past.length > 3) this.past.shift(); return; }
    this.past.length = 0;
    if (before === null || this.carried < CARRIED) return;
    const bent = (-wrap(course - before) - Math.max(0, -this.drift * way) * way) * way;
    this.bends = bent > 0.03 && bent < 1 ? this.bends + 1 : 0;
    this.turns = this.bends > 1;
  }

  private lose(): void { this.carried = this.bends = this.drift = 0; this.from = null; this.course = null; this.past.length = 0; }
}

/** From a stand and with the stick only to the side it goes straight to that side, and the view does not turn; then the same the other way.
 *  A car needs gas for that, and even then it goes ahead: whoever does this is on foot, also where the page's texts never say so. */
export class SidleWatch {
  sidles = false;
  private last: { pos: Vec; at: number } | null = null;
  private still = 0;
  /** when it last stood: the stick takes a moment on its way to the side */
  private stood = -Infinity;
  private from: { pos: Vec; dir: Vec; at: number; side: number } | null = null;
  private readonly seen = new Set<number>();
  /** `alone`: nothing else asks it to move. */
  poll(side: number, alone: boolean, pos: Vec, dir: Vec, now: number): void {
    if (this.sidles) return;
    const { last, from } = this, way = Math.abs(side) > 0.5 && alone ? Math.sign(side) : 0;
    this.last = { pos, at: now };
    if (!last) return;
    if (!way) {
      this.from = null;
      this.still = alone && distance(pos, last.pos) <= 0.0005 * (now - last.at) ? this.still + now - last.at : 0;
      if (this.still > REST) this.stood = now;
      return;
    }
    if (!from) { if (now - this.stood < REST) this.from = { pos, dir, at: now, side: way }; this.stood = -Infinity; this.still = 0; return; }
    if (from.side !== way) { this.from = null; return; }
    if (now - from.at < STEP) return;
    const flat = Math.hypot(dir[0], dir[2]), moved = sub(pos, from.pos), long = Math.hypot(...moved);
    this.from = null;
    if (flat < 0.05 || long < 0.2 || distance(dir, from.dir) > 0.01) return;
    if (((-dir[2] * moved[0] + dir[0] * moved[2]) / flat / long) * way > 0.97) this.seen.add(way);
    else this.seen.clear();
    this.sidles = this.seen.size === 2;
  }
}

const FLOWN = 0.93; // cosine: it goes where the camera looks
/** Nobody asks it to move, and it goes on, and always to where the page's camera looks, also up and down: that flies. Who is only carried along looks elsewhere. */
export class FlightWatch {
  private from: { pos: Vec; dir: Vec; at: number } | null = null;
  private seen: Vec[] = [];
  poll(asks: boolean, pos: Vec, dir: Vec, now: number): boolean {
    const { from } = this;
    if (asks || !from) { this.from = asks ? null : { pos, dir, at: now }; return false; }
    const ms = now - from.at;
    if (ms < STEP) return false;
    this.from = { pos, dir, at: now };
    const way = sub(pos, from.pos), long = Math.hypot(...way), turned = distance(dir, from.dir);
    if (long < ms * 0.002 || turned > 0.6) { this.seen = []; return false; } // it stands, or the page shows something else
    if (dot(way, dir) / long < FLOWN && dot(way, from.dir) / long < FLOWN) { this.seen = []; return false; }
    if (this.seen.every((d) => distance(d, dir) > 0.12)) this.seen.push(dir);
    const up = this.seen.map((d) => d[1]);
    return this.seen.length >= 4 && Math.max(...up) - Math.min(...up) > 0.15;
  }
}

/** What flies hangs in the air as soon as nobody asks it to move: a camera that is free to go anywhere, and no plane. */
export class HangWatch {
  hangs = false;
  private from: { pos: Vec; at: number } | null = null;
  poll(asks: boolean, pos: Vec, now: number): void {
    const { from } = this;
    if (asks || !from) { this.from = asks ? null : { pos, at: now }; return; }
    const ms = now - from.at;
    if (ms < STEP) return;
    this.hangs = distance(pos, from.pos) < ms * 0.0003;
    this.from = { pos, at: now };
  }
}

const TIPPED = 0.25; // radians in one press of the stick: hills seldom tip a car that much, and not when it is told to
/** The stick forward and back tips the nose, one way and the other: a flight on keys. */
export class NoseWatch {
  private from: { pitch: number; pos: Vec; way: number } | null = null;
  private last = { pitch: 0, pos: [0, 0, 0] as Vec };
  /** which way it went for "forward", press by press */
  private votes: Array<{ way: number; tip: number }> = [];
  /** `ahead`: the stick, -1..1. */
  poll(ahead: number, pos: Vec, dir: Vec): boolean {
    const way = Math.abs(ahead) > 0.6 ? Math.sign(ahead) : 0, { from, last } = this;
    if (from && from.way !== way && distance(last.pos, from.pos) > 1) {
      const tipped = last.pitch - from.pitch;
      if (Math.abs(tipped) > TIPPED) this.votes = [...this.votes, { way: from.way, tip: Math.sign(tipped) * from.way }].slice(-4);
      else this.votes = [];
    }
    this.last = { pitch: Math.asin(Math.max(-1, Math.min(1, dir[1]))), pos };
    if (from?.way !== way) this.from = way ? { ...this.last, way } : null;
    const { votes } = this;
    return votes.length === 4 && votes.every((v) => v.tip === votes[0]!.tip) && votes.filter((v) => v.way > 0).length === 2;
  }
}

export interface InputFacts {
  /** ms */
  now: number;
  /** the page has the mouse now */
  locked: boolean;
  /** it hands on the mouse in a way of its own: that it has it says little */
  ownLock?: boolean;
  /** it would catch the mouse at a click */
  cares: boolean;
  /** it has asked for the mouse at some time: a click on it will catch it again */
  wanted: boolean;
  /** how often the page has read the gamepad since the last time */
  padReads: number;
  /** The world is seen at a slant without perspective, as in games about building: whoever plays those points at a place. */
  slants?: boolean;
  /** it has looked at the sticks as well */
  padSticks: boolean;
  menu: boolean;
  /** the page's own camera */
  pos: Vec;
  dir: Vec;
  yaw: number;
  /** the left stick, the triggers */
  walks: boolean;
  forward: boolean;
  /** the left stick to the side, -1..1 */
  side: number;
  drives: boolean;
  /** the right trigger */
  fires: boolean;
  /** the left stick forward, -1..1 */
  ahead: number;
  /** how far the page's camera leans to a side, radians */
  roll: number;
  /** The computer has a touch screen: the page may have taken it for a phone. */
  touch?: boolean;
  /** The page has the mouse without having asked for it. */
  lent?: boolean;
  /** It has let go of the mouse because the player used something, a car for instance. */
  used?: boolean;
}

const TRIES = 4, DEAF_PX = 150;
// ms: of a page that hangs, shows a scene or throws the player about for a moment nothing is told, least of all when it has followed the hand before
const DEAF_MS = 1000, SCENE_MS = 3000, HITCH = 50; // a longer frame counts for no more
const ASK_SOON = 1000, ASK_OFTEN = 3000, ASK_LATER = 2000, ASK_SELDOM = 20000;
const ANSWER = 300; // ms for the page to ask for the mouse after a click
const UNREAD = 1000; // ms with the stick pushed
const LISTEN = 1000; // ms: before that nobody can say whether the page reads the gamepad
const FREE = 1000; // ms without the mouse and without a menu: the page is not about to take it again
const SEATED = 250; // ms: the same, when the player got into a car
const PLAYED = 3000; // ms with the mouse caught, the left stick or a trigger: nobody has only looked at the first picture by then
const STILL = 600; // ms without walking: the page's camera has caught up

export class ControlChoice {
  channel: Channel | null = null;
  person: Person = 'first';
  arrows = false;
  /** It is a plane or a ship: nothing of it follows the hand. */
  flies = false;
  /** Its keys turn it, not only the mouse. */
  private keysFly = false;
  /** It rolls over as well: the player has to go along, or up and down mean nothing. */
  rolls = false;
  private leansFor = 0;
  readonly words = new KeyWords();
  /** What the page had said when the player learnt his buttons, without what it told in a menu later on. */
  private settled: KeyWords | null = null;
  private get known(): KeyWords { return this.settled ?? this.words; }
  /** how long somebody has played, ms */
  private played = 0;
  /** Pages that play with the keys may look at the cursor as well. */
  readonly cursor = new CursorStick();
  why = '';
  private menu = false;
  private readonly persons = new PersonWatch();
  private readonly gain: TurnWatch;
  private readonly wheels = new WheelWatch();
  private readonly side = new SidleWatch();
  private readonly roll = new RollWatch();
  private readonly carry = new CarriedWatch();
  private readonly flight = new FlightWatch();
  private readonly nose = new NoseWatch();
  private readonly noWalk = new DeafWatch(1500);
  private readonly noPad = new DeafWatch(6000);
  /** what the gamepad moves: the gas of a plane or a car */
  private readonly gas = new RollWatch();
  private padDeaf = false;
  /** The page reads a gamepad, and shoots where the mouse is as well: the hand points better than a stick. */
  private aimed = false;
  private slants = false;
  /** It was tried, and nobody looked at the cursor. */
  private inVain = false;
  /** It was played with a gamepad before it caught the mouse. */
  private hadPad = false;
  private freeFor = 0;
  /** how long the player has pushed the stick without the page looking at the gamepad */
  private unread = 0;
  private began: number | null = null;
  private last = 0;
  private walkedAt = -Infinity;
  private lookedAt = -Infinity;
  private yaw: number | null = null;
  private reads = 0;
  private listened = 0;
  private readsPad = false;
  private hadLock = false;
  /** Enough frames were seen to say so. */
  private counted = false;

  constructor(saved: { person?: unknown; turn?: unknown } = {}) {
    if (saved.person === 'third') this.person = 'third';
    this.gain = new TurnWatch(typeof saved.turn === 'number' && saved.turn > 0.0002 && saved.turn < 0.03 ? saved.turn : undefined);
  }

  /** A session begins, or goes on with another picture of the page. */
  begin(): void { this.began = this.yaw = null; this.reads = this.listened = this.unread = 0; this.counted = false; this.walkedAt = -Infinity; }

  get turn(): number { return this.gain.turn; }
  /** The player has not walked for a while: only the hand moves the page's camera. */
  get stands(): boolean { return this.last - this.walkedAt > STILL; }
  /** The page is made to look around (see `Probe`), and its camera is still on its way: only where it comes to rest says who is seen. */
  swings = false;
  /** It has been seen how the page's camera turns. */
  get knowsPerson(): boolean { return this.persons.sure; }
  sent(x: number): void { this.gain.sent(x); this.persons.ask(-x * this.turn); this.lookedAt = this.last; if (!this.question.goes) this.pushed += Math.abs(x); }
  /** The page has the mouse, also beside a gamepad. */
  private locked = false;
  /** It has caught the mouse and takes no notice of it while there is a gamepad. That may be over at any time: it is asked again. */
  private deafMouse = false;
  private pushed = 0;
  private went = 0;
  private pushedFor = 0;
  private readonly question = new MouseQuestion();
  private askAt = 0;
  private askWait = 0;
  /** So far the mouse is to be moved now, only to see whether the page takes notice. */
  nudge = 0;
  /** … and the hand has to leave it alone meanwhile. */
  get asks(): boolean { return this.question.goes; }
  /** clicks that might have caught the mouse, but have not */
  private tries = 0;
  private pulls = false;
  private clickedAt: number | null = null;
  /** The page has been clicked and does not ask for the mouse, because of the touch screen: it should get it unasked. */
  lends = false;
  /** It has had the mouse and took no notice of it. */
  get deaf(): boolean { return this.deafMouse; }
  private cares = false;
  get mouse(): MouseLook | undefined {
    // A ship that followed the hand would fly out of the player's sight: the sticks of the gamepad steer it, as the page has them.
    if (this.channel === 'gamepad' && this.locked && !this.deafMouse && !this.flies) return { turn: this.turn, glide: GLIDE };
    if (this.channel !== 'mouse') return undefined;
    // With the mouse it is the stick that turns it, unless that has to roll it.
    if (this.flies) return this.known.roll && this.keysFly ? undefined : { turn: this.turn, look: LOOK, flies: true };
    if (this.person === 'first') return { turn: this.turn };
    const sight = this.keys['left-trigger'] ?? 'Button2';
    // The camera behind a car goes where the car goes.
    return this.wheel ? { turn: this.turn, look: LOOK, aims: true, sight } : { turn: this.turn, glide: GLIDE, sight };
  }
  /** The page is played with keys: it may look at the cursor as well. */
  get hasCursor(): boolean { return this.channel === 'keys' && !this.menu; }
  /** … or turn its view while the mouse drags the picture. */
  readonly drag = new DragTurn();
  private readonly hang = new HangWatch();
  /** In the air a drag may be the gun or the rudder. Where the page flies like a camera that hangs still, or shows itself that a drag looks around, and rolls nowhere, it turns the view as on the ground. */
  get mayDrag(): boolean { return !this.flies || (!this.rolls && (this.words.shows('drag') || ((this.drag.works || this.hang.hangs) && !this.words.shows('strike')))); }
  /** How fast the right stick turns the view evenly, radians a second. */
  readonly glide = GLIDE;
  /** The page has no way to move about, and tab2vr gives it one. */
  canStroll = false;
  private readonly own = new OwnWay();
  /** The page does not answer to the left stick: the player may go. */
  get goes(): boolean { return this.strolls && this.own.free; }
  /** The cursor is where the right hand points. */
  get points(): boolean { return this.channel === 'keys' && (this.slants || this.draws || ((this.aimed || this.cued) && !this.flies && !this.cursor.steers)); }
  /** The blows are drawn with the mouse: the hand draws them on the picture while the trigger is held. */
  get draws(): boolean { return !this.inVain && this.words.draws && !this.flies; }
  /** A cue: the page turns it to where the cursor is, and the shot is a drag from there. */
  private get cued(): boolean { return !this.inVain && this.words.swings && this.words.pulls; }
  get strolls(): boolean { return !this.points && this.canStroll && !this.own.walks && this.channel === 'keys' && !this.flies && !this.cursor.steers && this.words.still; }
  /** Nobody walks there: the page has no way to move about, or it has one thing for each hand, as a pinball table does. */
  get table(): boolean { return this.strolls || (this.channel === 'keys' && !this.flies && !this.words.way && !!this.words.sides?.left && !!this.words.sides.right); }
  /** The right stick has something else to do: then it does not move the cursor. */
  stickTaken = false;
  /** So it has to the left and right: then it does not turn the view either. */
  turnTaken = false;
  /** The page says so, and nobody gets out of the car: seen on the way it depends on the road and on how lazily the camera follows. */
  private get toldWheel(): boolean { const { known } = this; return known.drives && known.car && !known.words.some((w) => w.act === 'car') && !this.side.sidles; }
  /** The left stick turns wheels. */
  get wheel(): boolean { return !this.flies && (this.wheels.wheel || this.toldWheel) && (this.channel === 'keys' || (this.channel === 'mouse' && this.person === 'third')); }
  /** Which ways of the left stick may be pressed for a part of the time: half of its way is half of a turn. */
  get smooth(): Smooth { return this.flies && this.keysFly ? 'both' : this.wheel || ((this.roll.rolls || this.carry.turns || this.known.pedals) && this.channel === 'keys' && !this.side.sidles) ? 'sides' : 'none'; }
  get keys(): KeyMap { return layoutOf(this.channel, { menu: this.menu, arrows: this.arrows, wheel: this.wheel, flies: this.flies, clicks: this.cares && !this.menu && !this.locked && !this.deafMouse && this.tries < TRIES, cursor: this.channel === 'keys' && this.cursor.steers, points: this.points && !this.cued, words: this.known, ...(this.settled && { late: this.words }), strolls: this.strolls, sidles: this.side.sidles }); }

  /** Does this key use what stands before the player, a door or a car? */
  uses(code: string): boolean { const act = this.words.actOf(code); return act && act !== 'other' ? act === 'use' || act === 'car' : code === 'KeyE'; }

  /**
   * The page is read. What it tells in a menu in the middle of a game moves no button that has something to do by its words:
   * the player would press the old one. Before the game, and on the picture of the game itself, all of it counts.
   */
  hear(menu: boolean, read: () => boolean): boolean {
    const before = this.words.copy(), rests = menu || this.menu || (this.channel === 'mouse' && !this.locked);
    if (!read()) return false;
    if (rests && (this.settled || (this.played > PLAYED && (before.way || before.words.length >= 3)))) this.words.nameAs(this.settled ??= before);
    else this.settled?.follow(before, this.words);
    this.learn();
    return true;
  }

  /** The page's words have changed. */
  learn(): void {
    const { way, arrows } = this.known;
    if (way) this.arrows = arrows;
    if (way === 'fly') this.keysFly = true;
    this.news = true;
  }
  private news = false;
  /** What the stick does has been found out. */
  tell(): void { this.news = true; }

  /** Not where the hand already points at what is shot: with the mouse caught there is no cursor, and the page would never get another shot. */
  private watchTouch(f: InputFacts): void {
    const may = !!f.touch && !this.points && f.cares && !f.wanted && !f.locked && !f.menu && (this.channel === 'keys' || this.channel === 'mouse') && !this.deafMouse;
    if (!may) this.clickedAt = null;
    else if (f.fires && !this.pulls) this.clickedAt ??= f.now;
    this.lends = this.clickedAt !== null && f.now - this.clickedAt > ANSWER;
  }

  private watchFlight(f: InputFacts, dt: number): void {
    const before = this.flies;
    if (this.known.way === 'fly') this.flies = true;
    // On foot the hand turns the view all the time: then nobody knows what the keys do to it.
    const plays = !f.menu && this.channel !== null, asks = f.walks || f.drives;
    const goes = (this.channel === 'mouse' && f.locked) || (this.channel === 'keys' && this.cursor.steers);
    if (plays && goes && this.known.way !== 'walk' && !this.flies && this.flight.poll(asks, f.pos, f.dir, f.now)) this.flies = true;
    if (plays && this.channel === 'keys' && !this.flies && this.known.way !== 'walk' && this.known.way !== 'drive' && this.nose.poll(f.ahead, f.pos, f.dir)) this.flies = this.keysFly = true;
    const far = Math.abs(f.roll) > 0.7 || Math.abs(f.dir[1]) > 0.94;
    this.leansFor = this.flies && plays && far ? this.leansFor + dt : 0;
    if (this.flies && this.channel !== 'gamepad' && (this.known.roll || this.leansFor > 500)) this.rolls = true;
    if (this.flies && !before) this.why += '; it flies';
  }

  /** Much has been sent, and the view has hardly turned: the page may take no notice of the mouse, or has only done so for a while. */
  private watchMouse(f: InputFacts, dt: number): void {
    const { question } = this;
    if ((this.channel !== 'gamepad' && !f.lent) || f.menu) return question.drop();
    if (question.goes) {
      const { x, answer } = question.poll(f.yaw, this.turn, f.now);
      if (x) { this.nudge = x; this.gain.sent(x); }
      if (answer === undefined) return;
      const { heard } = this.gain;
      // Who had it only lent does not get it again: that takes more than one scene in which it did not listen.
      this.deafMouse = !answer && !(f.lent && heard);
      this.askWait = Math.min(heard ? ASK_OFTEN : ASK_SELDOM, this.askWait ? this.askWait * (heard ? 1.5 : 2) : heard ? ASK_SOON : ASK_LATER);
      this.askAt = f.now + this.askWait;
      this.pushed = this.went = this.pushedFor = 0;
      return;
    }
    if (this.deafMouse) { if (f.now >= this.askAt) question.begin(); return; }
    if (this.pushed) this.pushedFor += Math.min(HITCH, dt);
    if (this.pushed <= DEAF_PX) return;
    const follows = this.went >= this.pushed * 0.0001;
    if (!follows && (this.pushedFor < (this.gain.heard ? SCENE_MS : DEAF_MS) || f.now < this.askAt)) return;
    if (follows) this.askWait = 0; else question.begin(this.gain.heard ? 1 : 2); // the hand has to wait meanwhile
    this.pushed = this.went = this.pushedFor = 0;
  }

  /** Once per headset frame. True: the controls are others now. */
  poll(f: InputFacts): boolean {
    // It may do so for every player. When it reads the gamepad as well, it is played with that, and the mouse stays out of it.
    if (f.ownLock && f.locked && (this.channel === 'gamepad' || (this.channel === null && (!this.counted || this.readsPad)))) f = { ...f, locked: false };
    const dt = Math.min(100, f.now - this.last);
    this.last = f.now;
    this.began ??= f.now;
    const state = () => [this.channel, this.person, this.arrows, this.menu, this.wheel, this.flies, this.rolls, this.keysFly, this.locked, this.cares, this.deafMouse, this.tries < TRIES, this.cursor.steers, this.points, this.strolls, this.side.sidles, this.smooth].join(), before = state(), news = this.news;
    this.news = false;
    this.menu = f.menu;
    this.slants = this.cursor.places = !!f.slants;
    this.locked = f.locked;
    this.cares = f.cares;
    if (f.fires && !this.pulls && this.channel === 'gamepad' && !f.menu && !f.locked) this.tries++;
    if (!f.menu && (f.locked || f.walks || f.drives || f.fires)) this.played += dt;
    this.watchTouch(f);
    if (this.strolls) this.own.poll(f.walks && !f.menu, f.pos, f.now);
    this.pulls = f.fires;
    if (f.walks) this.walkedAt = f.now;
    if (this.channel !== 'gamepad' || !f.menu) this.countReads(f.padReads); // many pages do not read it while they are paused: the buttons must not change their places for that
    this.chooseChannel(f, dt);
    this.watchFlight(f, dt);
    if (!this.drag.holds) this.hang.poll(f.menu || f.walks || f.drives || f.fires, f.pos, f.now); // a drag may carry the camera round something
    this.nudge = 0;
    if (f.locked) {
      if (this.yaw !== null) {
        this.gain.poll(wrap(f.yaw - this.yaw));
        if (!this.question.goes) this.went += Math.abs(wrap(f.yaw - this.yaw));
      }
      this.yaw = f.yaw;
      this.watchMouse(f, dt);
      if (!this.flies && !this.swings) this.person = this.persons.poll(f.pos, f.dir, f.now - this.walkedAt > STILL, f.now, this.channel === 'mouse') ?? this.person;
    } else { this.yaw = null; this.question.drop(); }
    // The mouse turns the view too: then nobody knows what else has.
    const drives = this.channel === 'keys' || (f.locked && this.person === 'third' && f.now - this.lookedAt > STILL);
    if (this.channel !== 'gamepad' && !f.menu && !this.flies && !this.points) this.wheels.poll(drives ? f.side : 0, f.pos, f.yaw, f.now, this.roll.rolls || this.carry.turns || this.known.pedals);
    if (this.channel === 'keys' && !f.menu && !this.flies && !this.points) this.side.poll(f.side, !f.fires && !f.drives && Math.abs(f.ahead) < 0.3, f.pos, f.dir, f.now);
    if (this.channel === 'keys' && !f.menu && !this.flies && !this.points) this.roll.poll(f.ahead > 0.6 || f.drives, f.walks || f.drives || f.fires, f.pos, f.now);
    if (this.channel === 'keys' && !f.menu && !this.flies && !this.points) this.carry.poll(f.side, f.walks || f.drives || f.fires, f.pos, f.yaw, f.now);
    if (this.channel === 'gamepad' && !f.menu) this.gas.poll(f.ahead > 0.6 || f.drives, f.walks || f.drives || f.fires, f.pos, f.now);
    const plays = !f.menu && (this.channel === 'keys' || (this.channel === 'mouse' && f.locked));
    if (this.noWalk.poll(plays && !this.flies && f.forward, f.pos, dt)) this.arrows = !this.arrows;
    const changed = news || before !== state();
    if (changed) {
      this.stickTaken = this.strolls || Object.keys(this.keys).some((c) => /^right-stick-(?:up|down|left|right)$/.test(c));
      this.turnTaken = this.strolls || !!(this.keys['right-stick-left'] || this.keys['right-stick-right']);
    }
    return changed;
  }

  /** A board, a car: by its own words it is steered, and nobody shoots. The mouse only looks around there. */
  private get rides(): boolean { return this.known.way === 'drive' && !this.known.words.some((w) => /^(?:fire|aim|missile|reload|melee)$/.test(w.act)); }

  /**
   * The gamepad has moved the player, and nobody is to aim: the page names keys, but no weapon, or what moves is a plane or a car, which gets faster under
   * the gas and goes on without it. Our click has only caught its mouse. To give it the keys now would take the throttle and the stick from who flies.
   */
  private get keepsPad(): boolean {
    const { words } = this.known;
    return this.gas.rolls || (this.noPad.works && words.length >= 3 && !words.some((w) => /^(?:fire|aim|missile|reload|melee)$/.test(w.act)));
  }

  /**
   * It names a button of the mouse for a weapon and no way to walk, drive or fly, and it does not catch the mouse: it shoots where the cursor is.
   * Whether a page that knows how to catch it does so is only known after a few pulls of the trigger.
   */
  private aims(f: InputFacts): boolean {
    const { way, words } = this.known;
    return this.person === 'first' && !this.flies && !this.hadLock && !f.locked && !f.wanted && (!f.cares || this.tries >= TRIES) && !way
      && words.some((w) => /^Button/.test(w.code) && /^(?:fire|aim|missile)$/.test(w.act)) && !words.some((w) => w.act !== 'none' && /^(?:Key[WASD]|Arrow.*)$/.test(w.code));
  }

  /** Some pages ask once, or only on some screen: that is not being played with one. */
  private countReads(reads: number): void {
    if (reads) this.reads++;
    if (++this.listened < 30) return;
    this.counted = true;
    this.readsPad = this.reads >= 12; // of 30: the page may draw more seldom than the headset
    this.reads = this.listened = 0;
  }

  private chooseChannel(f: InputFacts, dt: number): void {
    const set = (channel: Channel, why: string) => { if (this.channel !== channel) { this.hadPad ||= channel === 'gamepad'; this.channel = channel; this.why = why; } };
    if (this.channel === 'gamepad' && this.noPad.poll(!f.menu && (f.walks || f.drives), f.pos, dt, f.padSticks)) {
      this.padDeaf = true;
      return set(f.locked ? 'mouse' : 'keys', 'the page reads a gamepad, but nothing moves');
    }
    // Some pages know the gamepad only at the wheel: out of the car it is the keys that walk. When the page reads the gamepad again, it gets it back.
    if (f.padReads) this.unread = 0;
    else if (this.channel === 'gamepad' && !f.menu && f.walks) this.unread += dt;
    if (this.unread > UNREAD) {
      this.unread = 0; this.readsPad = false;
      return set(f.locked ? 'mouse' : 'keys', 'the page has stopped reading the gamepad');
    }
    const pad = this.readsPad && !this.padDeaf;
    this.hadLock ||= f.locked;
    if (this.points && !this.slants && this.cursor.unheard) { this.aimed = false; this.inVain = true; }
    if (pad && this.counted && !this.inVain && (this.channel === 'gamepad' || this.aimed) && this.aims(f)) { this.aimed = true; return set('keys', 'the page reads a gamepad, and shoots where the cursor is'); }
    // In the first person the hand has to aim, also on pages that could be played with a gamepad. From behind a hero a gamepad is better.
    if (pad && (this.person === 'third' || this.flies) && (f.locked || this.channel === 'mouse')) return set('gamepad', 'the page reads a gamepad and shows its hero');
    if (pad && this.rides && (f.locked || this.channel === 'mouse')) return set('gamepad', 'the page reads a gamepad, and there is nothing to aim at');
    if (pad && f.locked && (this.hadPad || this.channel === 'gamepad') && this.keepsPad) return set('gamepad', 'the page reads a gamepad that moves the player, and there is nothing to aim at');
    if (f.locked && (this.channel !== 'gamepad' || (this.person === 'first' && !this.flies))) return set('mouse', 'the page has caught the mouse');
    // Out of the car it had the mouse, at the wheel it has let go of it.
    this.freeFor = this.channel === 'mouse' && !f.locked && !f.menu ? this.freeFor + dt : 0;
    if (this.hadPad && pad && this.freeFor > (f.used ? SEATED : FREE)) return set('gamepad', 'the page has let go of the mouse and reads a gamepad');
    if (this.channel === 'mouse' && f.touch && this.deafMouse && !f.wanted) return set('keys', 'the page takes no notice of the mouse');
    if (this.channel === 'mouse' || !this.counted || f.now - this.began! < LISTEN) return;
    if (f.wanted && !this.readsPad) return set('mouse', 'the page plays with the mouse');
    if (pad) set('gamepad', 'the page reads a gamepad');
    else if (this.channel === null) set('keys', 'the page reads no gamepad and has not caught the mouse');
  }
}
