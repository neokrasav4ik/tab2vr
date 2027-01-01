// What a page's own scripts say about its controls, where no text on the page does yet: the list for its help screen, and which button of a
// gamepad does what. Only read, in small pieces between other work; nothing of it is run or kept.
import { actOf, codesOf, dragsIn, OF_PAD, onlyKeys } from './key-words';

export interface Said {
  /** keys as the page writes them → what they do */
  keys: Array<{ keys: string; does: string }>;
  /** The same from a list in another language: what no button does yet. The page's own texts say better what the buttons are for. */
  spare?: Array<{ keys: string; does: string }>;
  /** button of a standard gamepad → the key that does the same, or what the page calls it */
  pad: Record<number, { code?: string; name?: string }>;
  /** a hero on foot can take off */
  flies?: boolean;
  /** the key for that */
  flyKey?: string;
  /** the key for a pause */
  pause?: string;
  /** Escape opens a menu */
  menu?: boolean;
  /** which of the keys that mean the same in every car are used at all; the wheel, where it changes the weapon */
  uses?: string[];
  /** The scripts name keys that usually move something. False: all of them have been read, and none does. */
  moves?: boolean;
  /** Every key that the scripts name, where all of them have been read and they name their keys by code: another one does nothing here. */
  reads?: string[];
  /** with that: is there a word of a weapon anywhere in them */
  arms?: boolean;
  /** the view turns while the mouse drags the picture */
  drags?: boolean;
}

/** `code === "KeyR"`, `has('Space')`. */
const NAMED_KEY = /["'`](Key[A-Z]|Space|(?:Shift|Control|Alt)(?:Left|Right))["'`]/g;
/** Keys by their letter, or put together: what is read cannot be told from the codes. */
const BY_LETTER = /\.key(?:\.toLowerCase\(\))?\s*={2,3}\s*["'`][a-z]["'`]|["'`]Key["'`]\s*\+|`Key\$\{/;
/** Not "shoot" and "recoil": plants and springs have these too. */
const WEAPON = /\bammo(?![a-z])|[wW]eapon|[bB]ullet|[mM]uzzle|[gG]renade|[pP]rojectile/;
/** Takes in one more piece of a script. */
export function keysNamed(piece: string, all: { codes: Set<string>; letters: boolean; arms: boolean }): void {
  for (const [, code] of piece.matchAll(NAMED_KEY)) all.codes.add(code!);
  if (/\.shiftKey|["'`]Shift["'`]/.test(piece)) all.codes.add('ShiftLeft');
  all.letters ||= BY_LETTER.test(piece);
  all.arms ||= WEAPON.test(piece);
}
/** … and at the end, whether that is all that does anything. */
export function onlyThese({ codes, letters, arms }: { codes: Set<string>; letters: boolean; arms: boolean }): Pick<Said, 'reads' | 'arms'> {
  return !letters && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].every((c) => codes.has(c)) ? { reads: [...codes], arms } : {};
}

const PIECE = 1 << 18, OVERLAP = 2000; // letters
/** As much of the words of a page is looked through for the help of its gamepad. */
const WORDS = 200_000;
const LARGEST = 48e6, MOST = 600, AHEAD = 6, WRITTEN = 400; // files to fetch, where a game that is not packed has hundreds; scripts in the page itself, where games in one file have dozens
const CODE = /^(?:Key[A-Z]|Digit\d|Arrow(?:Up|Down|Left|Right)|Space|Tab|Enter|Escape|(?:Shift|Control)(?:Left|Right))$/;
/** ['Seal suit','H'] or ['[H]','Seal suit'] */
const PAIR = /\[\s*(["'`])([^"'`<>{}\\\n]{1,48})\1\s*,\s*(["'`])([^"'`<>{}\\\n]{1,48})\3\s*\]/g;
/** {Space:0,evade:1} or {0:'Space',1:'evade'} */
const TABLE = /\{[^{}()]{30,700}\}/g;

/** What the page writes beside a key, and not in a story. */
const TAKES_OFF = /(["'`])(?:Fly|Take ?off|Start flying)(?: in (?:the )?air| \/ [a-z ]{2,16})?\1/;
const FLY_KEY = /\[\s*(["'`])([^"'`]{1,16})\1\s*,\s*(["'`])(?:Fly|Take ?off|Start flying)(?: in (?:the )?air)?\3\s*\]/;
export const flyKeyIn = (text: string): string | undefined => { const k = FLY_KEY.exec(text)?.[2]; return k && onlyKeys(k) ? codesOf(k)[0] : undefined; };
/** `KeyP: () => { G.pause = !G.pause; }` or `case "KeyP": togglePause()` */
const PAUSES = /\b(KeyP)["'`]?\s*:\s*(?:(?:\(\w*\)|\w+)\s*=>\s*|function\s*\(\w*\)\s*)?\{?\s*(?!\w*(?:music|audio|sound|video|track|radio|song))(?:[\w$]+\.)*(?:toggle_?)?pause(?:d|Game)?(?:\(|\s*=|\s*[,;}])/i;
/** `if (k === 'p') { paused = !paused; …`: the name says what it is, whatever Escape does. */
const PAUSED = /["'`](?:KeyP|p)["'`]\s*\)\s*\{?\s*((?:[\w$]+\.)*(?:is_?|game_?)?paused?)\s*=\s*!\s*([\w$.]+)/gi;
/** `e.code === "KeyP" && racing && (stops = !stops, say(stops ? "Paused. Press P to carry on" : "Go"))`: whatever the game calls it, it says what it did. */
const SAYS_PAUSED = /["'`](Key[A-Z])["'`][^;{}]{0,60}?\b([\w$.]{1,30})\s*=\s*!\s*\2(?![\w$.])[^;{}]{0,60}?["'`](?:game )?paused?\b/i;
export const pauseKeyIn = (text: string): string | undefined => PAUSES.exec(text)?.[1] ?? ([...text.matchAll(PAUSED)].some(([, a, b]) => a === b) ? 'KeyP' : SAYS_PAUSED.exec(text)?.[1]);
const MENU = /\bEscape["'`]?\s*:\s*(?:\(\w*\)\s*=>\s*)?\{?\s*(?:[\w$]+\.)*(?:open|show|toggle)_?Menu\b/i;
const IN_CARS = /["'`](Key[CR])["'`]/g;
/** The wheel goes through the weapons, and is not only there to zoom. */
const WHEEL = /["'`]wheel["'`]\s*,(?:(?!addEventListener)[^]){0,400}?weapon/i;
/** Letters and arrows for moving about, however they are written; not the ones that three.js's own camera controls keep in a table and mostly never listen to. */
const OWN_TABLE = /\{\s*LEFT\s*:\s*["'`]ArrowLeft["'`][^{}]{0,120}\}/g;
const MOVES = /["'`](?:Key[WASD]|Arrow(?:Up|Down|Left|Right))["'`]|\b(?:Key[WASD]|Arrow(?:Up|Down|Left|Right))\s*:|\bkey(?:\.toLowerCase\(\))?\s*===?\s*["'`](?:[wW]|Up)["'`]|["'`][wW]["'`]\s*===?\s*[\w$.]+\.key\b|(?:keyCode|which)\s*===?\s*(?:87|38|37)\b|\bcase\s*(?:87|38)\s*:|[\w$\])]\??\.(?:Key[WASD]|Arrow(?:Up|Down|Left|Right))\b/;
/** A single letter may be anything: the fourth number of a vector, the white side. All four beside each other are for walking. */
const FOUR = [/["'`]a["'`]/i, /["'`]s["'`]/i, /["'`]d["'`]/i], NEAR = 160; // letters
/** React and others keep a table of every key's name, for old browsers, in each page made with them. It has the arrows and no letters, beside keys that nobody plays with. */
const BLOCK = /\{[^{}]{60,1500}\}/g, ALL_KEYS = /["'`](?:CapsLock|ScrollLock)["'`]/, LETTER = /\bKey[WASD]\b/;
/** A piece of a script may begin or end inside such a table: the piece before or after has all of it. */
const endsOff = (piece: string, begins: boolean, ends: boolean): string => { const p = begins ? piece : piece.replace(/^[^{}]{0,1500}\}/, ''); return ends ? p : p.replace(/\{[^{}]{0,1500}$/, ''); };
export function movesIn(text: string): boolean {
  const own = text.replace(OWN_TABLE, '').replace(BLOCK, (b) => (ALL_KEYS.test(b) && !LETTER.test(b) ? '{}' : b));
  if (MOVES.test(own)) return true;
  for (const { index } of own.matchAll(/["'`][wW]["'`]/g)) { const near = own.slice(Math.max(0, index - NEAR), index + NEAR); if (FOUR.every((r) => r.test(near))) return true; }
  return false;
}
/** Scripts from elsewhere that are no game: those of a library, or that count visitors. */
const NO_GAME = /(?:^|\.)(?:googletagmanager\.com|google-analytics\.com|cloudflareinsights\.com|plausible\.io|unpkg\.com|jsdelivr\.net|cdnjs\.cloudflare\.com|esm\.sh|gstatic\.com)$/;
export const wheelIn = (text: string): boolean => WHEEL.test(text);
export const menuIn = (text: string): boolean => MENU.test(text);
/** What the numbers in a table of settings are about, where they are no buttons. */
const NO_BUTTON = /^(?:mode|device|index|id|stick|triggers?|dead ?zone|sensitivity|volume|version)$/;
/** Short names that only make sense among the buttons of a gamepad. */
const SHORT: Record<string, string> = { hand: 'handbrake', ebrake: 'handbrake', wipe: 'wipers', cam: 'camera', atk: 'attack' };

const spoken = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();

/** `title: "Left flipper", copy: "A · ← · left Shift"`: one thing at each side, and the first key of each. */
const TITLED = /(["'`])(left|right) ([\p{L} ]{3,16})\1\s*,\s*\w{1,16}\s*:\s*(["'`])([^"'`<>{}\\\n]{1,40})\4/giu;
export function sidesIn(text: string): Said['keys'] {
  const out = [...text.matchAll(TITLED)].flatMap((m) => { const keys = m[5]!.split(/\s*(?:[·•|/,]|\bor\b)\s*/)[0]!.trim(); return onlyKeys(keys) ? [{ keys, does: `${m[2]!} ${m[3]!}` }] : []; });
  return out.filter((p, i) => out.findIndex((q) => q.does.toLowerCase() === p.does.toLowerCase()) === i);
}

/** `{ keys: ["Space"], text: "Shake the table" }`: a list for the page's own help. It says itself that these are keys. */
const KEY_LIST = /\bkeys?["']?\s*:\s*\[([^\[\]{}]{2,60})\]\s*,\s*\w{1,16}\s*:\s*(["'`])([^"'`<>{}\\\n]{2,48})\2/g;
export function keyedIn(text: string): Said['keys'] {
  const out = [...text.matchAll(KEY_LIST)].map((m) => ({ keys: [...m[1]!.matchAll(/(["'`])(.+?)\1/g)].map((k) => k[2]!).join(' / '), does: m[3]!.replace(/\s*\(.*$/, ''), at: m.index })).filter((p) => onlyKeys(p.keys));
  const near = out.filter((p) => out.filter((q) => Math.abs(q.at - p.at) < 900).length >= 4);
  return near.map(({ keys, does }) => ({ keys, does }));
}

/** "LS", "RT / LT", "LS press": only a gamepad has those. */
const ON_PAD = /^(?:[LR](?:[SBT]|[123])(?: ?(?:press|click|[↑↓←→]))?(?: ?[/+] ?|$))+$/i;
/** A gamepad and a keyboard have these both. */
const ON_BOTH = /^(?:[ABXY↑↓←→](?: ?[/+] ?|$))+$/;
interface PairAt { a: string; b: string; at: number }
const allPairs = (text: string): PairAt[] => [...text.matchAll(PAIR)].map((m) => ({ a: m[2]!, b: m[4]!, at: m.index }));
export function pairsIn(text: string): Said['keys'] { return listIn(allPairs(text)); }
/** {"Se déplacer":"Move",Viser:"Aim"} */
const ENTRY = /[{,]\s*(?:(["'])([^"'`<>{}\\\n]{2,48})\1|([\p{L}_$][\p{L}\p{N}_$]{1,47}))\s*:\s*(["'])([^"'`<>{}\\\n]{1,48})\4/gu;
/**
 * A list in the language that the page was written in, and somewhere else in its scripts what each word of it is in English. The two may be
 * far from each other: `hear` takes the scripts piece by piece.
 */
export class OwnEnglish {
  private readonly pairs: PairAt[] = [];
  private readonly words = new Map<string, string>();
  private before = 0;
  /** `length`: how much of the piece comes before the next one, which begins with the rest of this. */
  hear(piece: string, length = piece.length): void {
    for (const p of allPairs(piece)) if (p.at < length) this.pairs.push({ ...p, at: this.before + p.at });
    for (const m of piece.matchAll(ENTRY)) if (m.index < length && !/[^\0-\x7f]/.test(m[5]!.replace(/[°’…–—]/g, ''))) this.words.set(m[2] ?? m[3]!, m[5]!);
    this.before += length;
  }
  list(): Said['keys'] {
    const { words } = this;
    let known = 0;
    const all = this.pairs.map(({ a, b, at }) => { const k = b.split('|')[0]!; if (words.has(a)) known++; return { a: words.get(a) ?? a, b: words.get(k) ?? k, at }; });
    return known < 5 ? [] : listIn(all);
  }
}
function listIn(pairs: PairAt[]): Said['keys'] {
  let out: Array<{ keys: string; does: string; at: number }> = [];
  const pads: number[] = [];
  for (const m of pairs) {
    const { a, b } = m, last = onlyKeys(b);
    if (ON_PAD.test(a) || ON_PAD.test(b)) pads.push(m.at);
    if (last !== onlyKeys(a) && (last ? a : b).length > 1) out.push(last ? { does: a, keys: b, at: m.at } : { does: b, keys: a, at: m.at });
  }
  // "A: jump" in a list with "LS: move" is the gamepad's A, not the key: what stands closest and has only one meaning tells.
  if (pads.length) {
    const keys = out.filter((p) => !ON_BOTH.test(p.keys)).map((p) => p.at), far = (all: number[], at: number) => Math.min(900, ...all.map((x) => Math.abs(x - at)));
    out = out.filter((p) => !ON_BOTH.test(p.keys) || far(pads, p.at) >= far(keys, p.at));
  }
  // A list of controls has several of them close together, and some that anyone would know.
  const near = out.filter((p) => out.filter((q) => Math.abs(q.at - p.at) < 900).length >= 5);
  // Moves made of the same few keys over and over are no such list.
  if (new Set(near.map((p) => p.keys)).size < near.length * 0.8) return [];
  return near.filter((p) => !/^(?:other|none)$/.test(actOf(p.does))).length >= 3 ? near.map(({ keys, does }) => ({ keys, does })) : [];
}

/** {KeyB:"bell",KeyR:"recover"}: what the game itself calls its keys. */
const CODED = /["'`]?\b(Key[A-Z]|Space|ShiftLeft|ControlLeft|Tab)["'`]?\s*:\s*(["'`])([A-Za-z][\w ]{2,23})\2/g;
const SPELLED: Record<string, string> = { ShiftLeft: 'Shift', ControlLeft: 'Ctrl' };
const GOES = /^(?:go|up|down|left|right|forwards?|back(?:wards?)?|(?:move|strafe|turn|walk|steer)\b.*)$/;
export function codedIn(text: string): Said['keys'] {
  const out = new Map<string, string>();
  for (const [table] of text.matchAll(/\{[^{}]{30,1500}\}/g)) {
    const found = [...table.matchAll(CODED)].filter(([, , , name]) => !onlyKeys(name!) && !/^(?:Key|Digit|Arrow)/.test(name!));
    if (found.length >= 3) for (const [, code, , name] of found) { const does = spoken(name!).replace(/^toggle /, '').replace(/(\D)(\d)$/, '$1 $2').split(' ').map((w) => SHORT[w] ?? w).join(' '); if (!GOES.test(does) && /[aeiouy]/.test(does)) out.set(code!, out.get(code!) ?? does); }
  }
  const all = [...out].map(([code, does]) => ({ keys: SPELLED[code] ?? code.replace('Key', ''), does }));
  return all.length >= 5 && all.filter((p) => !/^(?:other|none)$/.test(actOf(p.does))).length >= 3 ? all : [];
}

/** "A D carve · W S speed · Space jump · R restart": the line of a page that hides it before anybody reads it. */
export function dottedIn(text: string): Said['keys'] {
  for (const [raw] of text.matchAll(/[^"'`\n;{}]{20,500}/g)) {
    if (!/\s(?:\\xb7|\\u00b7|[·•|])\s/i.test(raw)) continue;
    const out: Said['keys'] = [];
    for (const part of raw.replace(/\\xb7|\\u00b7/gi, '·').replace(/<[^>]*>/g, ' ').replace(OF_PAD, '').split(/\s+[·•|/]\s+/)) {
      const words = part.trim().split(/\s+/);
      let n = Math.min(4, words.length - 1);
      while (n > 0 && !onlyKeys(words.slice(0, n).join(' '))) n--;
      const does = words.slice(n).join(' ');
      if (n > 0 && words.length - n <= 3 && /^\p{L}[\p{L} -]{2,30}$/u.test(does)) out.push({ keys: words.slice(0, n).join(' '), does });
    }
    // A, B, X and Y alone are the buttons of a gamepad.
    const sure = out.filter((p) => !/^(?:other|none)$/.test(actOf(p.does))).length;
    if (out.some((p) => !/^[ABXY]$/.test(p.keys)) && (sure >= 3 ? out.length >= 4 : sure === 2 && out.length >= 6)) return out;
  }
  return [];
}

const CALLED = /(["'`])(SPACE|SHIFT|ENTER|ARROWS|ARROW KEYS|WASD|[A-Z]) TO ([A-Z][A-Z ]{2,20})\1/g;
/** "ARROWS TO STEER", "SPACE TO BOOST": what a page calls out over the game, often on a canvas, where nobody can read it. */
export function calledOutIn(text: string): Said['keys'] {
  const out = new Map<string, string>();
  for (const [, , keys, does] of text.matchAll(CALLED)) if (!out.has(keys!)) out.set(keys!, does!.toLowerCase());
  const all = [...out].map(([keys, does]) => ({ keys: keys.length > 1 ? keys[0] + keys.slice(1).toLowerCase() : keys, does }));
  return all.length > 1 && all.some((p) => !/^(?:other|none)$/.test(actOf(p.does))) ? all : [];
}

/** A key with a colon; without several of them the slow search for the whole text is not worth it. */
const KEYED = /(?:\b[A-Z]|\b(?:SHIFT|Shift|SPACE|Space|Esc|ESC|Tab|TAB|Ctrl|CTRL|click|arrows|Arrows)): [A-Za-z]/g;
/** "W / S: loop &nbsp; Q / E: roll<br>Shift: boost &nbsp; Space / click: fire": the help that a page shows only before the game. */
export function colonsIn(text: string): Said['keys'] {
  const at = [...text.matchAll(KEYED)].map((m) => m.index);
  let near = '';
  for (let i = 0, end = 0; i + 3 < at.length; i++) if (at[i]! >= end && at[i + 3]! - at[i]! < 1200) near += text.slice(Math.max(end, at[i]! - 700), end = at[i]! + 1500) + '\n';
  for (const [, , raw] of near.matchAll(/(["'`])((?:(?!\1)[^\\\n]|\\.){40,1500})\1/g)) {
    if (raw!.split(':').length < 5) continue;
    const out = new Map<string, string>();
    for (const part of raw!.replace(/&nbsp;|\\n|\\xa0|\\u00a0|<[^>]*>/gi, '  ').replace(/\\xb7|\\u00b7/gi, '·').split(/ {2,}|\s+[·•|]\s+/)) {
      const [, keys, does] = /^\s*([^:]{1,20}?)\s*:\s*(\p{L}[\p{L} -]{2,30}?)\s*$/u.exec(part) ?? [];
      if (keys && does && onlyKeys(keys) && !out.has(keys)) out.set(keys, does);
    }
    const all = [...out].map(([keys, does]) => ({ keys, does }));
    if (all.length >= 4 && all.filter((p) => !/^(?:other|none)$/.test(actOf(p.does))).length >= 3) return all;
  }
  return [];
}

/** An import map: what of it the page has made itself. */
export function unpackedIn(map: string): string[] {
  try { return Object.values((JSON.parse(map) as { imports?: Record<string, unknown> }).imports ?? {}).filter((u): u is string => typeof u === 'string' && u.startsWith('blob:')); } catch { return []; }
}

/** `if (code === "KeyP") { a = !a; return }`, on a page that asks for no Escape: what else would it be? */
const FLIPS = /["'`]KeyP["'`]\s*\)\s*\{?\s*([\w$.]{1,30})\s*=\s*!\s*([\w$.]{1,30})/;
const NO_PAUSE = /perf|photo|post|panel|debug|path|map|music|audio|sound|show|stat/i;
export function flipsIn(text: string): boolean { const [, a, b] = FLIPS.exec(text) ?? []; return !!a && a === b && !NO_PAUSE.test(a); }

/** 'E   Throw     ·     X   Uppercut': hints that a page writes on a canvas. */
const LINE = /(["'`])([^"'`\\\n<>{};=]{1,50} {2,}[^"'`\\\n<>{};=]{2,90})\1(?:\s*:\s*(["'`])([^"'`\\\n<>{};=]{3,140})\3)?/g;
/** 'T   RING     B   GROUP TACKLE': several with nothing but gaps between. */
const inPairs = (text: string): string[] => {
  const parts = text.trim().split(/\s{3,}/);
  return parts.length > 3 && parts.length % 2 === 0 ? parts.flatMap((p, i) => (i % 2 ? [] : [p + '  ' + parts[i + 1]!])) : [text];
};
/** `translated`: the page speaks the language that its own words are translated into. */
export function hintsIn(text: string, translated: boolean): Said['keys'] {
  const out = new Map<string, Map<string, { keys: string; does: string; sure: boolean; times: number }>>();
  const found = [...text.matchAll(LINE)], other = new Map(translated ? found.flatMap((m) => (m[4] ? [[m[2]!, m[4]] as const] : [])) : []);
  for (const [, , line] of found) for (const [part, whole] of (other.get(line!) ?? line!).split(/\s+[·|/]\s+/).flatMap(inPairs).map((p, _, all) => [p, all.join('·')] as const)) {
    const [, keys, does] = /^\s*(.{1,16}?) {2,}(\p{L}.{1,40}?)\s*$/u.exec(part) ?? [];
    if (!keys || !does || / {2}/.test(does) || !onlyKeys(keys)) continue;
    const id = keys.toLowerCase(), all = out.get(id) ?? new Map(), it = all.get(does.toLowerCase()) ?? { keys, does, sure: !/^(?:other|none)$/.test(actOf(does)), times: 0 };
    if (!/(?:^|·)\s*Esc(?:ape)? {2,}Menu\b/i.test(whole)) it.times++; // a look around before the game: there a key may do something else
    out.set(id, all.set(does.toLowerCase(), it));
  }
  // One key may do several things, each at its time: what it does the most, and of two the plainer one: "Strike", not "Dragon kick".
  const plain = (b: { does: string }) => b.does.split(' ').length;
  const best = [...out.values()].map((all) => [...all.values()].reduce((x, y) => (y.times > x.times || (y.times === x.times && (y.sure !== x.sure ? y.sure : plain(y) < plain(x))) ? y : x)));
  return best.length >= 5 && best.filter((b) => b.sure).length >= 3 ? best.map(({ keys, does }) => ({ keys, does })) : [];
}

/** `{IDLE:0,WALK:1,RUN:2,ATTACK:3,…}`: names that are only numbered through, the moves of an enemy or tricks. The buttons of a gamepad may be, too, but then
 * a pedal, the aim or a shot is on a trigger, or the pause on Start, or some of them stand for keys. */
function isCounted(pad: Said['pad']): boolean {
  const all = Object.keys(pad).map(Number), first = Math.min(...all);
  if (Math.max(...all) - first >= all.length || Object.values(pad).some((p) => p.code)) return false;
  const act = (b: number) => (pad[b]?.name ? actOf(pad[b]!.name!) : 'other');
  return ![6, 7].some((b) => /^(?:gas|brake|faster|slower|fire|aim|missile)$/.test(act(b))) && !/pause|menu|\bstart|option/i.test(pad[9]?.name ?? '');
}

/**
 * `{id:"flares",label:"Flares and chaff",keys:["KeyF"],pad:P.B}`: everything the player can do, each with its key and its button. The button is a
 * number, a name, or a member of a table of names; a trigger or a stick click is called the same everywhere.
 */
const ACTION = /\{[^{}]{20,400}\}/g, ON_BUTTON = /[{,]\s*["']?(?:game)?pad(?:Button)?["']?\s*:\s*(?:(\d{1,2})|(["'`])([\w -]{1,12})\2|[\w$]+\.(\w{1,12}))\s*(?=[,}])/i;
const ACTION_NAME = /[{,]\s*["']?(?:label|title|name|text)["']?\s*:\s*(["'`])((?:(?!\1)[^\\\n]){2,120})\1/, ACTION_KEY = /[{,]\s*["']?(?:keys?|codes?)["']?\s*:\s*\[?\s*(["'`])(\w{3,12})\1/;
const ACTION_ID = /[{,]\s*["']?(?:id|action)["']?\s*:\s*(["'`])(\w{2,24})\1/;
const MEMBERS: Record<string, number> = { BACK: 8, SELECT: 8, VIEW: 8, START: 9, MENU: 9, L3: 10, LS: 10, R3: 11, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
function actionsIn(text: string): Said['pad'] {
  const pad: Said['pad'] = {};
  for (const [action] of text.matchAll(ACTION)) {
    const [, number, , word, member] = ON_BUTTON.exec(action) ?? [], said = (word ?? member)?.toUpperCase().replace(/^D-?_?PAD[_ -]?/, '');
    // `pad:"LS"` in a list of names is the stick itself, not a press of it.
    const button = number !== undefined ? Number(number) : said === undefined || (word && /^[LR]S$/.test(said)) ? undefined : PAD_BUTTONS[said] ?? MEMBERS[said];
    if (button === undefined || button > 17 || pad[button] || /[{,]\s*["']?hidden["']?\s*:\s*(?:!0|true)/.test(action)) continue;
    const code = ACTION_KEY.exec(action)?.[2], name = ACTION_NAME.exec(action)?.[2]!.split(/\s*[:(,]|\s+-\s/)[0]!.trim().toLowerCase() || spoken(ACTION_ID.exec(action)?.[2] ?? '');
    const click = /[{,]\s*["']?mouse["']?\s*:\s*([02])\b/.exec(action)?.[1], same = code && CODE.test(code) ? code : !code && click && `Button${click}`;
    if (name) pad[button] = { ...(same && { code: same }), name };
  }
  const all = Object.values(pad);
  return all.length >= 5 && all.filter((p) => !/^(?:other|none|move)$/.test(actOf(p.name!))).length >= 3 ? pad : {};
}

export function padIn(text: string): Said['pad'] {
  for (const [table] of text.matchAll(TABLE)) {
    const pad: Said['pad'] = {};
    let known = 0, all = 0, twice = false;
    for (const m of table.matchAll(/(?:^\{|,)\s*(?:(["']?)([A-Za-z_]\w{1,24})\1\s*:\s*(\d{1,2})|(\d{1,2})\s*:\s*(["'`])([A-Za-z_]\w{1,24})\5)\s*(?=[,}])/g)) {
      const name = (m[2] ?? m[6])!, button = Number(m[3] ?? m[4]);
      all++;
      if (button > 17 || pad[button]) { twice = true; break; }
      if (/^F\d{1,2}$/.test(name)) continue; // the page knows what it does, nobody else
      const code = CODE.test(name);
      if (code || !/^(?:other|none|move)$/.test(actOf(spoken(name)))) known++;
      pad[button] = code ? { code: name } : { name: spoken(name) };
    }
    if (!twice && all >= 6 && known >= 4 && !isCounted(pad)) return pad;
  }
  for (const found of [eachIn, actionsIn, boundIn]) { const pad = found(text); if (Object.keys(pad).length) return pad; }
  return settingsIn(text);
}

/** `{flaps:{name:"B",button:1},gear:{name:"X",button:2}}`: each with what the page calls the button. */
const EACH = /[{,]\s*["']?([A-Za-z_]\w{2,24})["']?\s*:\s*\{[^{}]{0,60}?\bbutton["']?\s*:\s*(\d{1,2})\b[^{}]{0,60}\}(?=\s*[,}])/g;
function eachIn(text: string): Said['pad'] {
  let pad: Said['pad'] = {}, end = 0;
  const enough = () => Object.keys(pad).length >= 5;
  for (const m of text.matchAll(EACH)) {
    if (m.index - end > 60) { if (enough()) break; pad = {}; } // another table
    end = m.index + m[0].length;
    const button = Number(m[2]), name = spoken(m[1]!);
    if (button > 17 || pad[button] || /^d ?-?pad\b/.test(name)) continue;
    pad[button] = { name: button === 6 || button === 7 ? ({ increase: 'throttle up', decrease: 'throttle down' }[name] ?? name) : name };
  }
  return enough() ? pad : {};
}

/**
 * `{dodge:["ShiftLeft","Pad1"],sight:["KeyV","Pad12"],phone:["Tab","Pad8"],menuUp:["ArrowUp","Pad12"]}`: all that does a thing, the keys and the buttons of a
 * gamepad alike, in one list. What is for the menus comes on buttons that do something else in the game, or nothing.
 */
const BOUND = /[{,]\s*["']?([A-Za-z_]\w{1,24})["']?\s*:\s*\[((?:\s*(["'`])[\w+-]{1,24}\3\s*,?){1,6})\s*\](?=\s*[,}])/g, BOUND_BUTTON = /^(?:game)?pad[_-]?(?:button)?[_-]?(\d{1,2})$/i;
const OF_MENU = /^(?:menu|tab|ui|nav|page|list|confirm|cancel|accept|select|navigate|browse|scroll)(?: |$)/;
function boundIn(text: string): Said['pad'] {
  let pad: Said['pad'] = {}, end = 0;
  const enough = () => { const all = Object.values(pad); return all.length >= 5 && all.filter((p) => p.code || !/^(?:other|none|move)$/.test(actOf(p.name!))).length >= 4; };
  for (const m of text.matchAll(BOUND)) {
    if (m.index - end > 60) { if (enough()) break; pad = {}; } // another table
    end = m.index + m[0].length;
    const on = [...m[2]!.matchAll(/[\w+-]+/g)].map(([w]) => w), name = spoken(m[1]!), key = on.find((w) => CODE.test(w)), click = /^Mouse([02])$/.exec(on.find((w) => /^Mouse[02]$/.test(w)) ?? '')?.[1];
    if (OF_MENU.test(name)) continue;
    for (const w of on) {
      const b = BOUND_BUTTON.exec(w)?.[1], code = click ? `Button${click}` : key;
      if (b !== undefined && Number(b) <= 17 && !pad[Number(b)]) pad[Number(b)] = { ...(code && { code }), name };
    }
  }
  if (!enough()) return {};
  const all = Object.values(pad), blow = (name: string) => all.find((p) => p.name === name), [light, heavy] = [blow('light'), blow('heavy')];
  if (light && heavy) { light.name = 'light attack'; heavy.name = 'heavy attack'; } // no lamp
  return pad;
}

/** {mode:'auto',stick:9,hand:5,wipe:1,pause:9,restart:3}: the buttons that a player may choose, among other settings. The pause is where every gamepad has it. */
function settingsIn(text: string): Said['pad'] {
  for (const [found] of text.matchAll(/\{[^{}()]{30,400}\}/g)) {
    let table = found.replace(/:\s*\[\s*(\d{1,2})\s*\]/g, ':$1'); // {gas:[0],pause:[9]}: there may be several for each
    if (!/[{,]\s*(?:pause|menu|start)\s*:\s*9\s*[,}]/.test(table)) {
      // {handbrake:[0,5],restart:[3,9],brake:6,throttle:7}: known by the pedals. A race that has no pause may begin anew with Start.
      if (!/[{,]\s*(?:gas|throttle|accelerate|accel)\s*:\s*7\s*[,}]/i.test(table) || !/[{,]\s*brakes?\s*:\s*6\s*[,}]/i.test(table)) continue;
      table = table.replace(/([A-Za-z_]\w{1,24})(["']?\s*:\s*)\[\s*(\d{1,2}(?:\s*,\s*\d{1,2}){1,3})\s*\]/g, (_, name: string, _is: string, all: string) => all.split(',').map((n) => `${name}:${n.trim()}`).join(','));
    }
    // {attack:[2],drop:[2],aim:[4]}: a list for every action. One button may do several things there, each at its time, the main one first.
    const lists = !/:\s*(?!\[)[^\s,}]/.test(found);
    const pad: Said['pad'] = {};
    let twice = false;
    for (const [, name, n] of table.matchAll(/[{,]\s*["']?([A-Za-z_]\w{1,24})["']?\s*:\s*(\d+)\s*(?=[,}])/g)) {
      const said = spoken(name!), button = Number(n);
      if (NO_BUTTON.test(said) || (lists && pad[button])) continue;
      if (button > 17 || pad[button]) { twice = true; break; }
      pad[button] = { name: SHORT[said] ?? said };
    }
    const all = Object.values(pad);
    if (!twice && all.length >= 3 && all.filter((p) => !/^(?:other|none|move)$/.test(actOf(p.name!))).length >= 3) return pad;
  }
  return {};
}

const PAD_BUTTONS: Record<string, number> = { A: 0, B: 1, X: 2, Y: 3, LB: 4, L1: 4, RB: 5, R1: 5, LT: 6, L2: 6, RT: 7, R2: 7 };
/** "Press A to pedal. Use LT for the front brake, RT for the rear or B for both.", "Gamepad: triggers for throttle, bumpers for rudder, A or ✕ to jump" */
const TOLD = /(?:\b(?:press|hold|use|tap|pull|squeeze)\s+(?:the\s+)?|[,;:]\s+(?:the\s+)?|\b(?:or|and)\s+)(A|B|X|Y|LB|RB|LT|RT|L1|R1|L2|R2|triggers|bumpers)(?:\s*(?:\/|\bor\b)\s*(A|B|X|Y|[LR][BT12]|[✕×○◯□△]))?\s+(?:to|for)\s+(?:the\s+|your\s+)?([a-z][a-z' ]{1,40}?)(?=[.,;!</]|\s+(?:or|and)\s+(?:A|B|X|Y|[LR][BT12]|the\s+(?:triggers|bumpers)|triggers|bumpers)\s|\s*$)/g;
const SIDE = /^(?:front|rear|left|right)$/, ASKS = /\b(?:[Pp]ress|[Hh]old|[Uu]se|[Tt]ap|[Pp]ull) (?:the )?(?:A|B|X|Y|[LR][BT12]) (?:to|for)\b/, FOR_PADS = /\b(?:gamepad|controller|triggers|bumpers)\b/i;
/** What the left and the right one of a pair do, where the page has one word for both. */
function eachSide(does: string): [string, string] {
  if (/^(?:throttle|speed)$/.test(does)) return ['throttle down', 'throttle up'];
  if (/^(?:rudder|yaw|roll|turn|steer|lean)$/.test(does)) return [does + ' left', does + ' right'];
  const two = does.split(/\s+and\s+/), brake = two.findIndex((w) => actOf(w) === 'brake');
  return two.length === 2 && brake >= 0 ? [two[brake]!, two[1 - brake]!] : [does, does];
}
/** What the page says of the buttons in the sentences of its help: the surest of all, if it speaks of several. */
export function toldIn(source: string): Said['pad'] {
  for (const [text] of source.matchAll(/[^<>`{}\\\n]{60,900}/g)) {
    if (!ASKS.test(text) && !FOR_PADS.test(text)) continue;
    const pad: Said['pad'] = {}, put = (b: number | undefined, name: string) => { if (b !== undefined && !pad[b]) pad[b] = { name }; };
    let what = '';
    for (const [, button, other, does] of text.matchAll(new RegExp(TOLD, 'gi'))) {
      const pair = /^triggers$/i.test(button!) ? 6 : /^bumpers$/i.test(button!) ? 4 : null;
      if (pair !== null) { const [left, right] = eachSide(does!.toLowerCase()); put(pair, left); put(pair + 1, right); what = does!; continue; }
      const b = PAD_BUTTONS[button!];
      if (b === undefined || pad[b]) continue; // "a" is a word
      // "LT for the front brake, RT for the rear or B for both"
      const noun = what.split(' ').at(-1)!;
      what = SIDE.test(does!) && noun ? `${does} ${noun}` : does === 'both' && noun ? noun : does!;
      put(b, what);
      if (other) put(PAD_BUTTONS[other], what);
    }
    const all = Object.values(pad), known = all.filter((p) => !/^(?:other|none)$/.test(actOf(p.name!))).length;
    // Where the text itself says that it is about a gamepad, five of its buttons are enough, whatever a game calls what they do.
    if (all.length >= 4 && (known >= 3 || (known > 0 && all.length >= 5 && FOR_PADS.test(text)))) return pad;
  }
  return {};
}

/** "Gamepad: A jump (twice: flip) · B roll · LB/RB camera · ↑ controls": a line of its help, with a dot between any two. */
const PAD_LINE = /\b(?:gamepad|controller)[^:"'`\n]{0,20}:\s([^"'`\n<>{}]{30,500})/gi;
const OF_LINE = /^(A|B|X|Y|[LR][BT12]|Start|[↑↓←→])(?:\s*\/\s*(A|B|X|Y|[LR][BT12]))?\s+(?:(?:to|for)\s+)?(\p{Ll}[\p{L}' -]{1,40})$/u, ON_LINE: Record<string, number> = { Start: 9, '↑': 12, '↓': 13, '←': 14, '→': 15 };
export function linedIn(source: string): Said['pad'] {
  for (const [, line] of source.matchAll(PAD_LINE)) {
    const pad: Said['pad'] = {};
    for (const part of line!.replace(/\\xb7|\\u00b7/gi, '·').replace(/\s*\([^)]*\)/g, '').split(/\s*[·•|;]\s*/)) {
      const [, one, two, name] = OF_LINE.exec(part.trim()) ?? [];
      for (const sign of [one, two]) { const b = sign && (PAD_BUTTONS[sign] ?? ON_LINE[sign]); if (typeof b === 'number') pad[b] ??= { name: name! }; }
    }
    const all = Object.values(pad);
    if (all.length >= 4 && all.filter((p) => !/^(?:other|none)$/.test(actOf(p.name!))).length >= 3) return pad;
  }
  return {};
}

/** `[["Rise / sink","A","B"],["Tech beam","LT"],["Tear the sky","D-pad up"]]`: the hints of a page for a gamepad, before it shows them. */
const HINTS = /\[\s*(?:\[\s*(?:(["'`])[^"'`\n]{1,40}\1\s*,?\s*){2,4}\]\s*,?\s*){5,24}\]/g, HINT = /^(?:(?:press|click)(?: the)? )?(?:(A|B|X|Y|[LR][BT12])|d-?pad (up|down|left|right)|(left|right) stick( press)?)$/i;
function placeOf(name: string): number | null {
  const [whole, button, cross, stick, press] = HINT.exec(name.trim()) ?? [];
  if (!whole) return null;
  return button ? PAD_BUTTONS[button.toUpperCase()]! : cross ? CROSS[cross.toLowerCase()]! : press || /^(?:press|click)/i.test(whole) ? (/^l/i.test(stick!) ? 10 : 11) : -1; // -1: it is tilted
}
/** "A or RB", "RT LT", "LB": all of it are buttons. In a table for a gamepad, "View" and "Menu" are two more. */
const NAMES: Record<string, number> = { VIEW: 8, BACK: 8, MENU: 9, START: 9 };
function severalOf(name: string): Array<number> | null {
  const all = name.trim().split(/\s+or\s+|\s*[/+,]\s*|\s+/).map((n) => (/^(?:[ABXY]|[LR][BT12])$/.test(n) ? PAD_BUTTONS[n] : /^(?:View|Back|Menu|Start)$/.test(n) ? NAMES[n.toUpperCase()] : undefined));
  return all.every((b) => b !== undefined) ? all as number[] : null;
}
/** `[["RT LT","gas, brake"],["Left stick","steer"],["A or RB","handbrake"],["View","reset"]]`: the button first in every line. */
function pairedIn(table: string): Said['pad'] {
  const rows = [...table.slice(1).matchAll(/\[\s*(["'`])([^"'`\n]+)\1\s*,\s*(["'`])([^"'`\n]+)\3\s*,?\s*\]/g)].map((m) => [m[2]!, m[4]!] as const), pad: Said['pad'] = {};
  for (const [sign, does] of rows) {
    const on = severalOf(sign), what = does.trim().toLowerCase(), each = what.split(/\s*[,/]\s*|\s+and\s+/);
    if (!on) { if (placeOf(sign) === null) return {}; continue; }
    if (/^\p{L}/u.test(what)) on.forEach((b, i) => { pad[b] ??= { name: !/\bor\b/i.test(sign) && on.length > 1 && each.length === on.length ? each[i]! : what }; });
  }
  return pad;
}
export function hintedIn(source: string): Said['pad'] {
  for (const [table] of source.matchAll(HINTS)) {
    const pad: Said['pad'] = {};
    for (const [row] of table.slice(1).matchAll(/\[\s*(?:(["'`])[^"'`\n]+\1\s*,?\s*)+\]/g)) { // by its strings: a key may be written "[W]"
      const said = [...row.matchAll(/(["'`])([^"'`\n]+)\1/g)].map((m) => m[2]!);
      if (placeOf(said[0]!) !== null) said.reverse(); // the button comes first
      const [does, ...others] = said, plain = others.map((o) => o.replace(/\s*\((?:hold|tap|press)\)$/i, '')), pads = plain.filter((o) => placeOf(o) !== null);
      // ["bark","F","X","吠える"]: the key, the button, and the name in another language. The button is what is no key, and stands after it.
      const on = pads.length === 1 && plain.length > 1 && plain.indexOf(pads[0]!) > 0 && onlyKeys(plain[0]!) ? pads : others;
      const at = on.map(placeOf), each = does!.split(/\s*\/\s*/);
      if (!at.length || at.includes(null)) continue;
      at.forEach((b, i) => { const what = (each.length === at.length ? each[i]! : does!).toLowerCase(); if (b! >= 0 && !pad[b!] && /^\p{L}/u.test(what)) pad[b!] = { name: what }; });
    }
    if (Object.keys(pad).length >= 5) return pad;
    const paired = pairedIn(table);
    if (Object.keys(paired).length >= 5) return paired;
  }
  return {};
}

/** One clause of a help that names no "press": "A to drift", "RT / LT to drive and brake", "D-pad up to repair", "Press left stick to look back". */
const CLAUSE = /^(?:(?:press|click|hold|tap)\s+(?:the\s+)?)?(A|B|X|Y|[LR][BT]|[LR][12]|D-?pad (?:up|down|left|right)|(?:left|right) stick)(?:\s*\/\s*(A|B|X|Y|[LR][BT]|[LR][12]))?\s+(?:to|for)\s+(?:the\s+|your\s+)?([a-z][a-z' ]{1,40})$/i;
/** The same with the button as the one who does it: "A boosts", "triggers throttle", "Sticks steer and roll". */
const DOES = /^(?:(A|B|X|Y|[LR][BT]|[LR][12])\s+([a-z]{2,20}s)((?:\s+[a-z']+){0,4})|(triggers|bumpers|sticks)\s+([a-z][a-z' ]{1,40}))$/i;
/** "fires" → "fire", "pushes" → "push", "carries" → "carry" */
const plainly = (verb: string): string => verb.replace(/ies$/, 'y').replace(/(sh|ch|ss|x|zz)es$/, '$1').replace(/([^s])s$/, '$1');
/** The place of the right stick, tilted to a side, among the buttons: no gamepad has so many. */
export const RIGHT_TILT = 18;
const CROSS: Record<string, number> = { up: 12, down: 13, left: 14, right: 15 };
/** The help of a page for a gamepad, written as a text and split by dots: read only when its scripts say nothing. */
export function spelledIn(text: string): Said['pad'] {
  let pad: Said['pad'] = {}, gap = 0, tilt = '';
  const enough = () => { const all = Object.values(pad); return all.length >= 4 && all.filter((p) => !/^(?:other|none)$/.test(actOf(p.name!))).length >= 3; };
  for (const part of text.split(/[·•|;,.\n]+/)) {
    const clause = part.trim();
    if (!clause) continue;
    const [, sign, verb, rest, pair, both] = DOES.exec(clause) ?? [];
    if (pair && /^sticks$/i.test(pair)) { tilt = /^\S+ and (\S+)$/.exec(both!)?.[1] ?? ''; continue; }
    if (pair || (sign && sign === sign.toUpperCase())) {
      const at = pair ? (/^t/i.test(pair) ? 6 : 4) : PAD_BUTTONS[sign!]!, does = pair ? eachSide(both!.toLowerCase()) : [plainly(verb!) + rest];
      does.forEach((name, i) => { pad[at + i] ??= { name }; });
      gap = 0;
      continue;
    }
    const m = CLAUSE.exec(clause);
    if (!m || (m[1]!.length < 3 && m[1] !== m[1]!.toUpperCase())) { if (++gap > 1) { if (enough()) break; pad = {}; } continue; }
    gap = 0;
    const [, one, two, does] = m, stick = /^(left|right) stick/i.exec(one!), cross = /^d-?pad (\w+)/i.exec(one!);
    if (stick && !/^(?:press|click)/i.test(clause)) continue; // it is tilted
    const first = stick ? (/^l/i.test(one!) ? 10 : 11) : cross ? CROSS[cross[1]!.toLowerCase()]! : PAD_BUTTONS[one!];
    const each = two ? does!.split(/\s+and\s+/) : [], own = each.length === 2;
    const put = (b: number | undefined, what: string) => { if (b !== undefined && !pad[b]) pad[b] = { name: b === 7 && /^(?:drive|go|move)$/.test(what) ? 'gas' : what }; };
    put(first, own ? each[0]! : does!);
    if (two) put(PAD_BUTTONS[two], own ? each[1]! : does!);
  }
  if (!enough()) return {};
  if (tilt) pad[RIGHT_TILT] = { name: tilt };
  return pad;
}
/** The words of the page with a new line between any two pieces, also the ones that are hidden now. */
function wordsOf(body: Element | null): string {
  const all: string[] = [];
  let size = 0;
  const walk = (el: Element): void => {
    if (/^(?:script|style|template|svg|canvas|textarea|select|iframe|tab2vr-panel)$/i.test(el.localName)) return;
    for (const n of el.childNodes) { if (size > WORDS) return; if (n.nodeType === 1) walk(n as Element); else if (n.nodeType === 3) { all.push((n as Text).data); size += (n as Text).data.length; } }
  };
  if (body) walk(body);
  return all.join('\n');
}

const CALLS = /(?:\b\w{1,12}\(\s*(?:\w+\s*,\s*)?|buttons\[)(\d{1,2})[)\]](?:\??\.(?:pressed|value))?[^;{}\d]{0,24}?\)\s*(?:\w+\.)*([A-Za-z]\w{2,24})\s*(?:\(\s*(-?1)?\s*\)|=(?!=))/g;
const GIVES = /(?:^|[;,{(\s.])([A-Za-z]\w{1,24})\s*(?:\|\||\?\?)?=\s*(?:[\w.]+\()?[^;{}=]{0,32}?(?:\b\w{1,8}\(|buttons\[)(\d{1,2})[)\]]/g;
/** `if (hit(2)) want = "spin"; if (hit(8)) act("restart")` */
const WORDED = /\b\w{1,12}\((\d{1,2})\)\s*\)\s*\{?\s*[\w$.]{1,24}\s*(?:=|\()\s*(["'`])([a-z]\w{2,24})\2\s*[;)}]/g;
/** `const b = pad.buttons.map((q) => q.value)`: from here on b[7] is a button. */
const RENAMED = /(?<![\w$.])([\w$]{1,12})\s*=\s*[\w$.?!]*\.buttons(?:\.map\((?:[^()]|\([^()]*\))*\))?\s*(?=[,;])/;
/** `{ handbrake: b(0) ? 1 : 0, horn: b(11) }` */
const HOLDS = /[{,]\s*([A-Za-z]\w{2,24})\s*:\s*!{0,2}(?:\w{1,12}\(|(?:\w+\.)?buttons\[)(\d{1,2})[)\]](?:\??\.(?:pressed|value))?(?:\s*\?[^,{}:]{1,8}:[^,{}]{1,8})?\s*(?=[,}])/g;
/** `{ drift: b(5) || b(7) }`: either of them */
const EITHER = /[{,]\s*([A-Za-z]\w{2,24})\s*:\s*((?:\w{1,12}\(\d{1,2}\)\s*\|\|\s*){1,3}\w{1,12}\(\d{1,2}\))(?:\s*\?[^,{}:]{1,8}:[^,{}]{1,8})?\s*(?=[,}])/g;
/** `n = { a: b(0) || b(2), d: b(1) || b(5), t: b(3) }; for (const [k, act] of [['a', 'atk'], ['d', 'dodge'], ['t', 'torch']]) …`: short names, and beside them what each is for. */
const SHORT_ONE = /[{,]\s*([A-Za-z]\w?)\s*:\s*((?:!{0,2}\w{1,12}\(\d{1,2}\)\s*\|\|\s*){0,3}!{0,2}\w{1,12}\(\d{1,2}\))\s*(?=[,}])/g;
const SHORT_FOR = /\[\s*(?:\[\s*["'`][A-Za-z]\w?["'`]\s*,\s*["'`][A-Za-z]\w{2,24}["'`]\s*\]\s*,?\s*){3,}\]/g;
function shortIn(near: string): Array<[button: number, name: string]> {
  const of = new Map([...near.matchAll(SHORT_ONE)].map(([, short, all]) => [short!, [...all!.matchAll(/\((\d+)\)/g)].map((m) => Number(m[1]))]));
  for (const [list] of near.matchAll(SHORT_FOR)) {
    const pairs = [...list.matchAll(/["'`](\w+)["'`]\s*,\s*["'`](\w+)["'`]/g)];
    if (pairs.every(([, short]) => of.has(short!))) return pairs.flatMap(([, short, name]) => of.get(short!)!.map((b): [number, string] => [b, name!]));
  }
  return [];
}
/** `on(9, "toggleAssists")` */
const NAMED = /\(\s*(\d{1,2})\s*,\s*(["'`])([A-Za-z]\w{2,24})\2\s*\)/g;
/** `[[0,'hand'],[1,'reset'],[2,'cam'],[9,'pause']]` */
const ROW = /\[\s*(?:\[\s*\d{1,2}\s*,\s*["'`]\w{2,24}["'`]\s*\]\s*,?\s*){4,}\]/;
const NUMBERS = /\b([\w$]{1,24})\s*=\s*(?:Object\.freeze\(\s*)?\{([^{}()]{30,700})\}/g;
/** `B={A:0,…,START:9}; on(B.START, …)`: the same with the numbers in their places. */
function numbered(text: string): string {
  for (const [, table, all] of text.matchAll(NUMBERS)) {
    const of = new Map([...all!.matchAll(/(?:^|,)\s*["']?(\w{1,24})["']?\s*:\s*(\d{1,2})\s*(?=,|$)/g)].map((m) => [m[1]!, m[2]!]));
    if (of.size < 8 || ![...of].some(([name, n]) => n === '9' && /^(?:start|menu|options|plus)$/i.test(name))) continue;
    return text.replace(new RegExp(`(?<![\\w$.])${table!.replace(/\$/g, '\\$')}\\.(\\w+)`, 'g'), (was, name: string) => of.get(name) ?? was);
  }
  return text;
}

/** `{a: o[0], b: o[1], rt: o[7]}`, and elsewhere `fire = keys.has('KeyJ') || !!pad?.rt`: the page calls the buttons by their letters. */
function lettersIn(text: string): Said['pad'] {
  const pad: Said['pad'] = {};
  const list = /[{,]\s*["']?a["']?\s*:\s*([\w$.]+)\[0\](?:\.pressed)?\s*,\s*["']?b["']?\s*:\s*\1\[1\][^{}]{0,400}/.exec(text)?.[0];
  if (!list) return pad;
  const of = new Map([...list.matchAll(/["']?(\w{1,12})["']?\s*:\s*[\w$.]+\[(\d{1,2})\]/g)].map((m) => [m[1]!, Number(m[2])]));
  if (of.size < 6) return pad;
  const letters = [...of.keys()].join('|'), found: Array<[string, string, string, number]> = []; // the pad, its letter, what it does, where
  for (const { 1: name, 2: from, 3: letter, index } of text.matchAll(new RegExp(`\\.(\\w{2,24})\\s*=(?![=>])[^,;={}]{0,200}?(?<![\\w$.])([\\w$]+)\\??\\.(${letters})\\s*(?=[,;}\\n])`, 'g'))) found.push([from!, letter!, name!, index]);
  for (const { 1: from, 2: letter, 3: name, index } of text.matchAll(new RegExp(`(?<![\\w$.])([\\w$]+)\\??\\.(${letters})(?:\\s*&&\\s*![\\w$.?]+(?:\\[\\d+\\])?)?\\)*\\s*&&\\s*\\(?[\\w$.]+\\.(\\w{2,24})\\s*=(?!=)`, 'g'))) found.push([from!, letter!, name!, index]);
  // x and a may be a corner or a colour elsewhere: rt, lb and start are not.
  const near = (from: string, at: number) => found.some((f) => f[0] === from && f[1].length > 1 && Math.abs(f[3] - at) < 1500);
  const times = new Map<string, Set<string>>();
  for (const [from, letter, , at] of found) if (near(from, at)) times.set(from, (times.get(from) ?? new Set()).add(letter));
  const [best, seen] = [...times].sort((a, b) => b[1].size - a[1].size)[0] ?? [];
  if (!seen || seen.size < 4) return pad;
  for (const [from, letter, name, at] of found) {
    const button = of.get(letter)!;
    if (from === best && button < 16 && near(from, at)) pad[button] ??= { name: spoken(name).replace(/ (?:pressed|down|edge|held)$/, '') };
  }
  const sure = Object.values(pad).filter((p) => !/^(?:other|none|move)$/.test(actOf(p.name!)));
  return sure.length >= 3 ? pad : {};
}

/** `["Space","KeyX",…,"KeyC","Escape",…]`: for each button in turn the key that does the same. Start is the pause, as everywhere. */
const IN_TURN = /\[\s*(?:(?:"\w{0,16}"|'\w{0,16}'|`\w{0,16}`|null)\s*,\s*){9,16}(?:"\w{0,16}"|'\w{0,16}'|`\w{0,16}`|null)\s*,?\s*\]/g;
/** `s.gas = held("KeyW") ? 1 : pad?.buttons[7]?.value`: the pedals, also where the keys come first */
const PEDAL = /\b(gas|throttle|accel|accelerate|brake)\s*=(?!=)[^;]{0,160}?\bbuttons\[([67])\]/g;
function inTurn(near: string): Said['pad'] {
  for (const [list] of near.matchAll(IN_TURN)) {
    const pad: Said['pad'] = {};
    [...list.matchAll(/["'`](\w*)["'`]|null/g)].forEach(([, code], button) => { if (code && CODE.test(code) && button < 16) pad[button] = { code }; });
    if (!/^(?:Escape|Enter|KeyP)$/.test(pad[9]?.code ?? '') || Object.keys(pad).length < 6) continue;
    for (const [, name, button] of near.matchAll(PEDAL)) pad[Number(button)] ??= { name: SHORT[name!] ?? name! };
    return pad;
  }
  return {};
}

/** `t = pad.buttons[7].value, r = pad.buttons[6].value; … throttle: t - r`: one lever for both triggers, pulled up by the right one and down by the left one. */
const LEVER = /\b(?:throttle|thrust|accel(?:erate|eration)?|power|gas)\s*[:=](?!=)\s*(?:[\w$.]+\()?([\w$.?]+(?:\[7\][\w$.?]*)?)\s*-\s*([\w$.?]+(?:\[6\][\w$.?]*)?)\s*[,;)}\n]/gi;
function leverIn(near: string): Said['pad'] {
  const from = new Map([...near.matchAll(/(?<![\w$.])([\w$]+)\s*=\s*[\w$.?]*\bbuttons(?:\?\.)?\[([67])\]/g)].map((m) => [m[1]!, m[2]!]));
  const of = (term: string) => /\bbuttons(?:\?\.)?\[([67])\]/.exec(term)?.[1] ?? from.get(term);
  for (const [, up, down] of near.matchAll(LEVER)) {
    if (of(up!) !== '7' || of(down!) !== '6') continue;
    const air = /\b(?:pitch|roll|yaw)\b/i.test(near); // a car has a gas and a brake there
    return { 6: { name: air ? 'throttle down' : 'brake' }, 7: { name: air ? 'throttle up' : 'gas' } };
  }
  return {};
}

/** `s = U(7), h = U(0) > .5; return { throttle: s, handbrake: h }`: a tool that makes a script small leaves only the last names whole. */
const SMALL = /(?<![\w$.])([\w$]{1,3})\s*=\s*(?:[\w$]{1,3}\()?[\w$]{1,12}\((\d{1,2})\)\)?(?:\s*>=?\s*[\d.]+)?\s*(?=[,;}])/g, WHOLE = /[{,]\s*([A-Za-z]\w{2,24})\s*:\s*([\w$]{1,3})\s*(?=[,}])/g;
/** `{9:"pause",2:"assist"}`: the few that need no more than a press. */
const FEW = /\{(\s*\d{1,2}\s*:\s*["'`][A-Za-z]\w{2,24}["'`]\s*,?\s*){2,}\}/;
/** `b = (i) => !!g.buttons[i] && …, hit = (i) => b(i) && !was[i]`: what the page asks with, by its names. */
const ASKER = /(?<![\w$.])([\w$]{1,12})\s*=\s*(?:\(\s*(\w{1,8})\s*\)|(\w{1,8}))\s*=>\s*(?=([^;{}]{0,60}))/g;
function askersIn(near: string): string[] {
  const names: string[] = [], word = (n: string) => n.replace(/\$/g, '\\$');
  for (const [, name, a, b, body] of near.matchAll(ASKER)) {
    const by = a ?? b!;
    if (new RegExp(`\\bbuttons(?:\\?\\.)?\\[${by}\\]${names.length ? `|(?<![\\w$.])(?:${names.map(word).join('|')})\\(${by}\\)` : ''}`).test(body!)) names.push(name!);
  }
  return names.map(word);
}
/** With these it is certain what is a button, and there may be more around it: `pad.tuck = riding && (b(7) || b(5)); if (hit(8) && ready) restartRun()`.
 * What happens only in one state of the game (`===`) is not what the button is for. */
function askedIn(near: string): Array<[button: number, name: string]> {
  const by = askersIn(near).join('|'), out: Array<[number, string]> = [];
  if (!by) return out;
  const one = `(?<![\\w$.])(?:${by})\\(\\d{1,2}\\)`, numbers = (all: string) => [...all.matchAll(/\((\d{1,2})\)/g)].map((m) => Number(m[1]));
  for (const [, name, all] of near.matchAll(new RegExp(`\\.([A-Za-z]\\w{2,24})\\s*=(?![=>])\\s*(?:[\\w$.]+\\s*&&\\s*)?\\(?((?:${one}\\s*\\|\\|\\s*){0,3}${one})\\)?\\s*(?=[,;}\\n])`, 'g'))) for (const n of numbers(all!)) out.push([n, name!]);
  for (const [, all, more, name] of near.matchAll(new RegExp(`\\bif\\s*\\(\\s*(${one})((?:\\s*&&[^;{}()&|]{1,40}){0,3})\\)\\s*(?:[\\w$]+\\.)*([A-Za-z]\\w{2,24})\\(`, 'g'))) if (!/[^!]==/.test(more!)) out.push([numbers(all!)[0]!, name!]);
  return out;
}
/** `edge(9, () => this.acts.push("pause"))` and `i === 9 ? this.raise("pause") : …`: what the page calls the thing, said out loud. */
const SENDS = /(?:\b\w{1,12}\(\s*(\d{1,2})\s*,\s*(?:\(\w{0,8}\)|\w{1,8})\s*=>\s*|(?<![\w$.])\w{1,3}\s*===?\s*(\d{1,2})\s*(?:\?|&&)\s*)\(?(?:[\w$]+\.)*[\w$]+\(\s*(["'`])([A-Za-z]\w{2,24})\3\s*\)/g;
/** `t = Math.max(t, pad.buttons[7]?.value ?? 0); … { throttle: t }` */
const MOST_OF = /(?<![\w$.])([\w$]{1,3})\s*=\s*Math\.max\(\s*\1\s*,\s*[\w$.]*\bbuttons(?:\?\.)?\[(\d{1,2})\]/g;
const PEDALS: Record<string, string> = { th: 'gas', br: 'brake', up: 'gas', thr: 'gas', down: 'brake', brk: 'brake' };
/** The buttons that a headset has not got, where the page asks for one of them without a word for what it does: they stay within reach under their own names. */
const LACKED: Record<number, string> = { 8: 'select', 12: 'd-pad up', 13: 'd-pad down', 14: 'd-pad left', 15: 'd-pad right' };
function lacksIn(near: string, pad: Said['pad']): Said['pad'] {
  for (const [b, name] of Object.entries(LACKED)) if (!pad[Number(b)] && new RegExp(`(?:\\b\\w{1,12}\\(\\s*|\\bbuttons(?:\\?\\.)?\\[)${b}\\s*[,)\\]]|\\b\\w{1,3}\\s*===?\\s*${b}\\b`).test(near)) pad[Number(b)] = { name };
  return pad;
}
/** `if (press(3)) recover(); gas = b(7)`: what a page that names nothing does with the buttons, right where it reads them. */
export function readsIn(source: string): Said['pad'] {
  if (!source.includes('getGamepads')) return {};
  const text = numbered(source);
  for (let at = text.indexOf('getGamepads'); at >= 0; at = text.indexOf('getGamepads', at + 1500)) {
    let near = text.slice(at, at + 1500);
    const called = RENAMED.exec(near)?.[1];
    if (called) near = near.replace(new RegExp(`(?<![\\w$.])${called.replace(/\$/g, '\\$')}\\[(\\d{1,2})\\]`, 'g'), 'buttons[$1]');
    const lever = leverIn(near), pad: Said['pad'] = { ...lever };
    const put = (button: number, name: string, way?: string) => {
      const step = /^(?:shift|gear)_?(up|down)$/i.exec(name)?.[1];
      const said = step ? 'gear ' + step.toLowerCase() : /shift|gear/i.test(name) && way ? (way === '1' ? 'gear up' : 'gear down') : spoken(name).split(' ').map((w) => SHORT[w] ?? w).join(' ').replace(/^(?:pad|btn|button) (?=\w)/, '').replace(/^back$/, 'look back');
      if (button < 16 && !pad[button]) pad[button] = { name: button > 5 && button < 8 ? PEDALS[said] ?? said : said };
    };
    const turn = inTurn(near);
    if (Object.keys(turn).length) return { ...lever, ...turn };
    const listed = new Set<string>(); // on purpose, and not only what is called there
    for (const [, button, name] of (ROW.exec(near)?.[0] ?? '').matchAll(/(\d{1,2})\s*,\s*["'`](\w+)/g)) if (!/^(?:up|down|left|right)$/i.test(name!)) { listed.add(button!); put(Number(button), name!); }
    for (const [, button, , name] of near.matchAll(WORDED)) { listed.add(button!); put(Number(button), name!); }
    for (const [button, name] of shortIn(near)) { listed.add(String(button)); put(button, name); }
    for (const [, button, , name] of near.matchAll(NAMED)) put(Number(button), name!);
    for (const [, button, name, way] of near.matchAll(CALLS)) put(Number(button), name!, way);
    for (const give of [GIVES, HOLDS]) for (const [, name, button] of near.matchAll(give)) put(Number(button), name!);
    for (const [, name, all] of near.matchAll(EITHER)) for (const [, button] of all!.matchAll(/\((\d+)\)/g)) put(Number(button), name!);
    for (const [button, name] of askedIn(near)) { put(button, name); if (name.length > 3 && pad[button]?.name === spoken(name)) listed.add(String(button)); }
    const held = new Map([...near.matchAll(SMALL)].map(([, short, button]) => [short!, Number(button)]));
    for (const [, short, button] of near.matchAll(MOST_OF)) held.set(short!, Number(button));
    for (const [, name, short] of near.matchAll(WHOLE)) if (held.has(short!)) put(held.get(short!)!, name!);
    if (near.includes('buttons')) for (const [, a, b, , name] of text.slice(at, at + 3000).matchAll(SENDS)) { listed.add((a ?? b)!); put(Number(a ?? b), name!); }
    const few = FEW.exec(text.slice(Math.max(0, at - 300), at))?.[0] ?? '';
    if (/\b9\s*:\s*["'`]pause/.test(few)) for (const [, button, name] of few.matchAll(/(\d{1,2})\s*:\s*["'`](\w+)/g)) { listed.add(button!); put(Number(button), name!); }
    const all = Object.entries(pad), sure = all.filter(([, p]) => !/^(?:other|none|move)$/.test(actOf(p.name!)));
    // Names that nobody can read are left out: of short ones there are too many.
    if (sure.length >= 4) return lacksIn(text.slice(at, at + 3000), Object.fromEntries(sure.concat(all.filter((p) => !sure.includes(p) && (listed.has(p[0]) || p[1].name!.includes(' '))))));
    if (listed.size >= 4 && sure.length >= 2) return lacksIn(text.slice(at, at + 3000), Object.fromEntries(sure.concat(all.filter((p) => !sure.includes(p) && listed.has(p[0])))));
    if (7 in lever) return lever; // enough to go by, also alone
    if (/^(?:gas|throttle)$/.test(pad[7]?.name ?? '') && pad[6]?.name === 'brake') return lacksIn(near, { 6: pad[6], 7: pad[7]! }); // so are the two pedals
  }
  return lettersIn(text);
}

/** `k={1:"reset",3:"camera",9:"pause"}; … pad.buttons.forEach((b, i) => { const does = k[i]; … })`, or `k=[[2,"KeyE"],[9,"Pause"]]; for (const [b, key] of k) … pad.buttons[b]`:
 * the list stands somewhere above, and where the page reads the gamepad it is only looked into. */
const LIST = /(?<![\w$.])([\w$]{1,24})\s*=\s*(\{(?:\s*\d{1,2}\s*:\s*(["'`])[A-Za-z]\w{0,24}\3\s*,?){3,17}\s*\}|\[(?:\s*\[\s*\d{1,2}\s*,\s*(["'`])[A-Za-z]\w{0,24}\4\s*\]\s*,?){3,17}\s*\])/g;
const LOOKS = /\.buttons(?:\?\.)?(?:\[|\.(?:forEach|map|flatMap|some|entries|length)\b)/g, FAR = 4000, CLOSE = 900; // letters
const ON_PEDAL = /(?<![\w$])([A-Za-z]\w{2,24})\s*[:=](?!=)\s*[^,;{}]{0,40}?\bbuttons(?:\?\.)?\[(\d{1,2})\]/g;
/** `i = pad.buttons[7]?.value ?? 0, n = pad.buttons[0]?.pressed || pad.buttons[2]?.pressed ? 1 : 0; return { throttle: i, handbrake: n }` */
const SHORTLY = /(?<![\w$.])([\w$]{1,3})\s*=\s*[\w$.]*\bbuttons(?:\?\.)?\[(\d{1,2})\][^,;{}]{0,60}(?=[,;}])/g;
export function listedIn(text: string): Said['pad'] {
  for (const { 1: name, 2: list, index } of text.matchAll(LIST)) {
    const word = name!.replace(/\$/g, '\\$'), from = index + name!.length + list!.length, after = text.slice(from, from + FAR);
    const use = new RegExp(`(?<![\\w$.])${word}\\[(?!["'\`\\d])|\\bof ${word}(?![\\w$])|\\bentries\\(${word}\\)`).exec(after)?.index;
    if (use === undefined) continue;
    const start = Math.max(0, from + use - 2 * CLOSE), near = text.slice(start, from + use + CLOSE);
    if (![...near.matchAll(LOOKS)].length) continue;
    const pad: Said['pad'] = {};
    let twice = false;
    for (const m of list!.matchAll(/(\d{1,2})\s*[:,]\s*(["'`])(\w+)\2/g)) {
      const b = Number(m[1]), says = m[3]!;
      if (b > 17 || pad[b]) { twice = true; break; }
      pad[b] = CODE.test(says) ? { code: says } : says.length === 1 ? { code: 'Key' + says.toUpperCase() } : { name: SHORT[spoken(says)] ?? spoken(says) };
    }
    // Enter on A and Escape on B is how one goes about a menu, not the game.
    if (twice || (pad[0]?.code === 'Enter' && pad[1]?.code === 'Escape')) continue;
    const known = Object.values(pad).filter((p) => p.code || !/^(?:other|none|move)$/.test(actOf(p.name!)));
    if (known.length < 3) continue;
    const held = new Map([...near.matchAll(SHORTLY)].map(([, short, b]) => [short!, b!])), told = [...near.matchAll(WHOLE)].flatMap(([, does, short]) => (held.has(short!) ? [['', does!, held.get(short!)!]] : []));
    for (const [, does, b] of [...near.matchAll(ON_PEDAL), ...told]) if (Number(b) < 16 && !/^(?:other|none|move)$/.test(actOf(spoken(does!)))) pad[Number(b)] ??= { name: SHORT[spoken(does!)] ?? spoken(does!) };
    return lacksIn(near, pad);
  }
  return {};
}

/** Calls `done` once, some time later. */
export function readSources(win: Window & typeof globalThis, done: (said: Said) => void, failed: (e: unknown) => void = () => {}): void {
  const { document: doc, location } = win, said: Said = { keys: [], pad: {} };
  const waits: Array<string | URL> = [];
  let files = 0, whole = true; // whole: nothing of the page's own has been left out
  for (const s of [...doc.scripts].slice(0, WRITTEN)) {
    // A page that unpacks its own script imports it from memory, and only its import map says where it is.
    if (/importmap/i.test(s.type)) for (const url of unpackedIn(s.textContent ?? '')) { if (files++ < MOST) waits.push(new URL(url)); else whole = false; }
    if (/json|importmap|shader/i.test(s.type)) continue;
    if (!s.src) { waits.push(s.textContent ?? ''); continue; }
    const url = new URL(s.src, location.href);
    if (url.origin === location.origin && files++ < MOST) waits.push(url);
    else if (url.origin === location.origin || !NO_GAME.test(url.hostname)) whole = false;
  }
  // What the scripts of the page have brought in themselves.
  const known = new Set(waits.map(String));
  for (const { name } of win.performance.getEntriesByType('resource')) {
    if (known.has(name) || !name.startsWith(location.origin + '/') || !/\.m?js(?:$|\?)/.test(name)) continue;
    if (files++ >= MOST) { whole = false; continue; }
    known.add(name);
    waits.push(new URL(name));
  }
  let reads: Said['pad'] = {}, lined: Said['pad'] = {}, listed: Said['pad'] = {}, told: Said['pad'] | null = null;
  const found = (p: Said['pad']) => (Object.keys(p).length ? p : null);
  let sides: Said['keys'] = [], keyed: Said['keys'] = [];
  let coded: Said['keys'] = [], called: Said['keys'] = [], dotted: Said['keys'] = [], colons: Said['keys'] = [], flips = false, escapes = false;
  const named = { codes: new Set<string>(), letters: false, arms: false };
  const lines: string[] = [], translated = /^en/i.test(doc.documentElement.lang);
  const english = new OwnEnglish();
  const hear = (piece: string, first: boolean, last: boolean) => {
    keysNamed(piece, named); // first: what breaks off further down must not make a key look unread
    if (!said.keys.length) said.keys = pairsIn(piece);
    if (!said.keys.length) english.hear(piece, last ? piece.length : PIECE);
    if (!keyed.length) keyed = keyedIn(piece);
    if (!sides.length) sides = sidesIn(piece);
    said.flyKey ??= flyKeyIn(piece);
    said.pause ??= pauseKeyIn(piece);
    flips ||= flipsIn(piece);
    escapes ||= /["'`]Escape["'`]/.test(piece);
    if (!coded.length) coded = codedIn(piece);
    if (!dotted.length) dotted = dottedIn(piece);
    if (!colons.length) colons = colonsIn(piece);
    if (!called.length) called = calledOutIn(piece);
    said.menu ||= menuIn(piece);
    said.drags ||= dragsIn(piece);
    said.moves ||= movesIn(endsOff(piece, first, last));
    for (const [, code] of piece.matchAll(IN_CARS)) if (!said.uses?.includes(code!)) (said.uses ??= []).push(code!);
    if (!said.uses?.includes('Wheel') && wheelIn(piece)) (said.uses ??= []).push('Wheel');
    said.flies ||= !!said.flyKey || TAKES_OFF.test(piece);
    if (lines.length < 400) for (const m of piece.matchAll(LINE)) lines.push(m[0]);
    if (!Object.keys(said.pad).length) said.pad = padIn(piece);
    if (!Object.keys(lined).length) lined = linedIn(piece);
    if (!Object.keys(listed).length) listed = listedIn(piece);
    if (!told && (told = found(toldIn(piece)) ?? found(hintedIn(piece)))) reads = told;
    if (!told && !Object.keys(reads).length) reads = readsIn(piece);
  };
  // Hundreds of small files, one for each turn of a page that is busy loading, would take minutes: as much as one piece at a time, and the next ones are on their way.
  let heard = 0;
  const ahead: Array<Promise<string>> = [];
  const load = async (from: string | URL): Promise<string> => {
    if (typeof from === 'string') return from;
    try { const r = await win.fetch(from, { cache: 'force-cache' }); if (r.ok) return await r.text(); } catch { /* the page forbids it */ }
    whole = false;
    return '';
  };
  const read = (text: string, at: number) => {
    if (text.length > LARGEST) whole = false;
    if (at >= text.length || text.length > LARGEST) return void next();
    if (heard > PIECE) { heard = 0; return void win.setTimeout(() => read(text, at), 15); }
    const piece = text.slice(at, at + PIECE + OVERLAP);
    try { hear(piece, at === 0, at + piece.length >= text.length); } catch (e) { failed(e); } // the others still tell theirs
    heard += piece.length;
    read(text, at + PIECE);
  };
  const next = async (): Promise<void> => {
    while (ahead.length < AHEAD && waits.length) ahead.push(load(waits.shift()!));
    const from = ahead.shift();
    if (from === undefined || (said.keys.length && Object.keys(said.pad).length)) { if (from || !whole) said.moves ||= undefined; else { said.moves ??= false; Object.assign(said, onlyThese(named)); } if (!said.keys.length) said.spare = english.list(); if (!said.keys.length) said.keys = hintsIn(lines.join('\n'), translated); if (!said.keys.length) said.keys = keyed.length ? keyed : dotted.length ? dotted : colons.length ? colons : coded.length ? coded : called; said.keys = [...said.keys, ...sides]; if (flips && !escapes) said.pause ??= 'KeyP'; if (!Object.keys(said.pad).length) said.pad = found(reads) ?? found(listed) ?? found(lined) ?? spelledIn(wordsOf(doc.body)); for (const b in said.pad) if (!said.pad[b]!.name && lined[b]) said.pad[b]!.name = lined[b]!.name; return done(said); }
    read(await from, 0);
  };
  void next();
}
