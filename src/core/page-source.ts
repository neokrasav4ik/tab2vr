// What a page's own scripts say about its controls, where no text on the page does yet: the list for its help screen, and which button of a
// gamepad does what. Only read, in small pieces between other work; nothing of it is run or kept.
import { actOf, onlyKeys } from './key-words';

export interface Said {
  /** keys as the page writes them → what they do */
  keys: Array<{ keys: string; does: string }>;
  /** button of a standard gamepad → the key that does the same, or what the page calls it */
  pad: Record<number, { code?: string; name?: string }>;
}

const PIECE = 1 << 18, OVERLAP = 2000; // letters
const LARGEST = 24e6, MOST = 24;
const CODE = /^(?:Key[A-Z]|Digit\d|Arrow(?:Up|Down|Left|Right)|Space|Tab|Enter|Escape|(?:Shift|Control)(?:Left|Right))$/;
/** ['Seal suit','H'] or ['[H]','Seal suit'] */
const PAIR = /\[\s*(["'`])([^"'`<>{}\\\n]{1,48})\1\s*,\s*(["'`])([^"'`<>{}\\\n]{1,48})\3\s*\]/g;
/** {Space:0,evade:1} or {0:'Space',1:'evade'} */
const TABLE = /\{[^{}()]{30,700}\}/g;

const spoken = (name: string) => name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();

export function pairsIn(text: string): Said['keys'] {
  const out: Array<{ keys: string; does: string; at: number }> = [];
  for (const m of text.matchAll(PAIR)) {
    const [a, b] = [m[2]!, m[4]!], last = onlyKeys(b);
    if (last !== onlyKeys(a) && (last ? a : b).length > 1) out.push(last ? { does: a, keys: b, at: m.index } : { does: b, keys: a, at: m.index });
  }
  // A list of controls has several of them close together, and some that anyone would know.
  const near = out.filter((p) => out.filter((q) => Math.abs(q.at - p.at) < 900).length >= 5);
  // Moves made of the same few keys over and over are no such list.
  if (new Set(near.map((p) => p.keys)).size < near.length * 0.8) return [];
  return near.filter((p) => !/^(?:other|none)$/.test(actOf(p.does))).length >= 3 ? near.map(({ keys, does }) => ({ keys, does })) : [];
}

/** 'E   Throw     ·     X   Uppercut': hints that a page writes on a canvas. */
const LINE = /(["'`])([^"'`\\\n<>{};=]{1,50} {2,}[^"'`\\\n<>{};=]{2,90})\1(?:\s*:\s*(["'`])([^"'`\\\n<>{};=]{3,140})\3)?/g;
/** `translated`: the page speaks the language that its own words are translated into. */
export function hintsIn(text: string, translated: boolean): Said['keys'] {
  const out = new Map<string, Map<string, { keys: string; does: string; sure: boolean; times: number }>>();
  for (const m of text.matchAll(LINE)) for (const part of (translated && m[4] ? m[4] : m[2]!).split(/\s+[·|/]\s+/)) {
    const [, keys, does] = /^\s*(.{1,16}?) {2,}(\p{L}.{1,40}?)\s*$/u.exec(part) ?? [];
    if (!keys || !does || / {2}/.test(does) || !onlyKeys(keys)) continue;
    const id = keys.toLowerCase(), all = out.get(id) ?? new Map(), it = all.get(does.toLowerCase()) ?? { keys, does, sure: !/^(?:other|none)$/.test(actOf(does)), times: 0 };
    it.times++;
    out.set(id, all.set(does.toLowerCase(), it));
  }
  // One key may do several things, each at its time: what it does the most.
  const best = [...out.values()].map((all) => [...all.values()].reduce((x, y) => (y.times > x.times || (y.times === x.times && y.sure && !x.sure) ? y : x)));
  return best.length >= 5 && best.filter((b) => b.sure).length >= 3 ? best.map(({ keys, does }) => ({ keys, does })) : [];
}

export function padIn(text: string): Said['pad'] {
  for (const [table] of text.matchAll(TABLE)) {
    const pad: Said['pad'] = {};
    let known = 0, all = 0, twice = false;
    for (const m of table.matchAll(/(?:^\{|,)\s*(?:(["']?)([A-Za-z_]\w{1,24})\1\s*:\s*(\d{1,2})|(\d{1,2})\s*:\s*(["'])([A-Za-z_]\w{1,24})\5)\s*(?=[,}])/g)) {
      const name = (m[2] ?? m[6])!, button = Number(m[3] ?? m[4]);
      all++;
      if (button > 17 || pad[button]) { twice = true; break; }
      const code = CODE.test(name);
      if (code || !/^(?:other|none|move)$/.test(actOf(spoken(name)))) known++;
      pad[button] = code ? { code: name } : { name: spoken(name) };
    }
    if (!twice && all >= 6 && known >= 4) return pad;
  }
  return {};
}

/** Calls `done` once, some time later. */
export function readSources(win: Window & typeof globalThis, done: (said: Said) => void): void {
  const { document: doc, location } = win, said: Said = { keys: [], pad: {} };
  const waits: Array<string | URL> = [];
  for (const s of [...doc.scripts].slice(0, MOST)) {
    if (/json|importmap|shader/i.test(s.type)) continue;
    if (!s.src) { waits.push(s.textContent ?? ''); continue; }
    const url = new URL(s.src, location.href);
    if (url.origin === location.origin) waits.push(url);
  }
  // What the scripts of the page have brought in themselves.
  const known = new Set(waits.map(String));
  for (const { name } of win.performance.getEntriesByType('resource')) {
    if (known.has(name) || !name.startsWith(location.origin + '/') || !/\.m?js(?:$|\?)/.test(name) || known.size > MOST) continue;
    known.add(name);
    waits.push(new URL(name));
  }
  const hints: Said['keys'] = [], translated = /^en/i.test(doc.documentElement.lang);
  const read = (text: string, at: number) => {
    if (at >= text.length || text.length > LARGEST) return void next();
    const piece = text.slice(at, at + PIECE + OVERLAP);
    if (!said.keys.length) said.keys = pairsIn(piece);
    if (!hints.length) hints.push(...hintsIn(piece, translated));
    if (!Object.keys(said.pad).length) said.pad = padIn(piece);
    win.setTimeout(() => read(text, at + PIECE), 15);
  };
  const next = async (): Promise<void> => {
    const from = waits.shift();
    if (from === undefined || (said.keys.length && Object.keys(said.pad).length)) { if (!said.keys.length) said.keys = hints; return done(said); }
    if (typeof from === 'string') return read(from, 0);
    let text = '';
    try { const r = await win.fetch(from, { cache: 'force-cache' }); if (r.ok) text = await r.text(); } catch { /* the page forbids it */ }
    read(text, 0);
  };
  void next();
}
