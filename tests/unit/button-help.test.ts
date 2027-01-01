import { describe, expect, it } from 'vitest';
import { AloftWatch, Climb, TakeOff, type AirKeys } from '../../src/core/aloft';
import { airKeys, besides, choicesOf, PadNames, rowsOf, type State } from '../../src/core/button-labels';
import { layoutOf } from '../../src/core/controls';
import type { Vec } from '../../src/core/flat-screen';
import { CardWatch, Ring } from '../../src/core/hand-cards';
import { VirtualGamepad } from '../../src/core/input';
import { keysNamed, onlyThese } from '../../src/core/page-source';
import { KeyWords, padStrip } from '../../src/core/key-words';
import { listedIn, codedIn, dottedIn, flipsIn, flyKeyIn, hintedIn, OwnEnglish, hintsIn, linedIn, menuIn, movesIn, padIn, pairsIn, pauseKeyIn, readSources, readsIn, spelledIn, toldIn, unpackedIn, wheelIn, colonsIn, calledOutIn } from '../../src/core/page-source';

const LIST = "x=[['Move','W A S D'],['Sprint','SHIFT'],['Aim / discharge','RMB / LMB'],['Evade','SPACE'],['Recharge','R'],['Interact','E'],['Pulse','Q'],['Seal suit','H'],['Headlamp','F'],['Locate target','TAB'],['Free look','ALT'],['Hide HUD','V'],['Pause','ESC / P']]";
const PAD = 'a={gamepad:{Space:0,evade:1,reloadOrSwap:2,KeyV:3,KeyQ:4,KeyE:5,aim:6,fire:7,ShiftLeft:10,KeyC:11,KeyG:13}}';
const words = () => { const w = new KeyWords(); w.readList(pairsIn(LIST)); return w; };
const state = (s: Partial<State>): State => ({ channel: 'mouse', keys: {}, words: words(), pad: new PadNames(), aims: true, looks: false, aloft: false, drives: false, flies: false, ...s });

describe('flight and names of the buttons', () => {
  it('a hero who goes where he looks, up and down too, flies; on level ground he does not', () => {
    const go = (climbs: boolean) => { const w = new AloftWatch(); let p: Vec = [0, 0, 0]; for (let t = 0; t < 2000; t += 14) { p = [p[0], p[1] + (climbs ? 0.14 * Math.sin(0.4) : 0), p[2] - 0.14 * Math.cos(0.4)]; w.poll(true, p, 0.4, t, false, 0); } return w; };
    expect(go(false).aloft).toBe(false);
    const w = go(true);
    expect(w.aloft).toBe(true);
    for (let t = 2000; t < 4000; t += 14) w.poll(false, [0, 60, 0], 0, t, false, 0);
    expect(w.aloft).toBe(false);
  });
  it('the camera behind a hero swings as he is turned on the spot: that is no flight, but going on by itself where it looks is', () => {
    for (const pitch of [0, -0.1]) for (const speed of [1, 2.5]) for (const back of [3, 6]) {
      const w = new AloftWatch(); let flew = false;
      for (let t = 0; t < 6000; t += 14) { const yaw = (speed * t) / 1000; w.poll(false, [Math.sin(yaw) * back, 1.6, Math.cos(yaw) * back], pitch, t, false, yaw); flew ||= w.aloft; }
      expect(flew, `${pitch} ${speed} ${back}`).toBe(false);
    }
    const w = new AloftWatch();
    for (let t = 0; t < 2000; t += 14) w.poll(false, [Math.sin(-1) * -t * 0.01, 20, -Math.cos(-1) * t * 0.01], 0, t, false, 1);
    expect(w.aloft).toBe(false);
    for (let t = 2000; t < 4000; t += 14) w.poll(false, [-Math.sin(1) * t * 0.01, 20, -Math.cos(1) * t * 0.01], 0, t, false, 1);
    expect(w.aloft).toBe(true);
  });
  it('the stick takes the view up from wherever the hand points, and gives it back', () => {
    const c = new Climb(); let p = 0;
    for (let t = 0; t < 1000; t += 14) p = c.poll(1, -0.3, t);
    expect(p).toBeCloseTo(1.05, 1);
    for (let t = 1000; t < 2000; t += 14) p = c.poll(0, -0.3, t);
    expect(p).toBe(-0.3);
  });
  it('a page that one walks about in has no gas and no gun: the trigger picks', () => {
    const texts = (does: string) => { const w = new KeyWords(); (w as unknown as { add(p: object, list: boolean): void }).add({ keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'], does }, false); return rowsOf(state({ words: w, channel: 'keys', aims: false, looks: true, keys: layoutOf('keys', { words: w }) })).map((r) => r.text); };
    expect(texts('walk')).toEqual(expect.arrayContaining(['Move', 'Look', 'Pick', 'Pause']));
    expect(texts('walk').filter((t) => /Gas|Brake|Shoot|Reload|Crouch/.test(t))).toEqual([]);
    expect(texts('move')).toContain('Forward'); // no word of a car: forward, not gas
  });
  it('a board that knows no pause is not said to have one, until Y brings a menu', () => {
    const texts = (w: KeyWords) => rowsOf(state({ channel: 'keys', words: w, strolls: true, keys: {} })).map((r) => r.text);
    const w = new KeyWords();
    expect(texts(w)).toEqual(['Move', 'Back to start', 'Turn', 'Up / down', 'Pick']);
    w.pauseBy = 'escape';
    expect(texts(w)).toContain('Pause');
    w.noPause = true;
    expect(texts(w)).not.toContain('Pause');
    const b = new KeyWords(); b.menuButton = true; // the page shows a button for its menu
    expect(texts(b)).toContain('Pause');
    for (const said of [{ pause: 'KeyP' }, { menu: true }]) { const k = new KeyWords(); k.scripted = said; expect(texts(k)).toContain('Pause'); }
  });
  it('reads the list of keys and the buttons of a gamepad in the scripts', () => {
    expect(words().words.map((w) => w.code)).toEqual(['ShiftLeft', 'Button2', 'Space', 'KeyR', 'KeyE', 'KeyQ', 'KeyH', 'KeyF', 'Tab', 'KeyV', 'KeyP']);
    expect(padIn(PAD)).toMatchObject({ 0: { code: 'Space' }, 2: { name: 'reload or swap' }, 10: { code: 'ShiftLeft' }, 13: { code: 'KeyG' } });
    expect(padIn('{aaa:0,bbb:1,ccc:2,ddd:3,eee:4,fff:5,ggg:6}')).toEqual({});
    // keys and buttons of a gamepad in one list for each thing; what is for the menus is none of the game's
    const bound = 'Y={forward:[`KeyW`,`Axis1-`],jump:[`Space`,`Pad0`],dodge:[`ShiftLeft`,`Pad1`],light:[`Mouse0`,`Pad2`],heavy:[`Mouse2`,`Pad3`],skills:[`Pad5`],sight:[`KeyV`,`Pad12`],laptop:[`KeyX`,`Pad13`,`Pad10+Pad11`],phone:[`Tab`,`Pad8`],pause:[`Escape`,`Pad9`],menuUp:[`ArrowUp`,`Pad12`],menuLeft:[`ArrowLeft`,`Pad14`]}';
    expect(padIn(bound)).toEqual({
      0: { code: 'Space', name: 'jump' }, 1: { code: 'ShiftLeft', name: 'dodge' }, 2: { code: 'Button0', name: 'light attack' }, 3: { code: 'Button2', name: 'heavy attack' }, 5: { name: 'skills' },
      8: { code: 'Tab', name: 'phone' }, 9: { code: 'Escape', name: 'pause' }, 12: { code: 'KeyV', name: 'sight' }, 13: { code: 'KeyX', name: 'laptop' },
    });
    const ring = new PadNames(); ring.take(padIn(bound));
    expect(choicesOf({ channel: 'gamepad', keys: {}, words: new KeyWords(), pad: ring, aims: false, looks: true, aloft: false, drives: false, flies: false }).map((c) => [c.button, c.text])).toEqual([[12, 'Sight'], [13, 'Laptop'], [8, 'Phone']]);
  });
  it('the buttons of a gamepad in a list of all that the player can do', () => {
    const list = 'var P=Object.freeze({A:0,B:1,X:2,Y:3,LB:4,RB:5,LT:6,RT:7,BACK:8,START:9,L3:10,R3:11,UP:12,DOWN:13,LEFT:14,RIGHT:15}),L=[{id:`aim`,label:`Steer: it goes where you point`,kind:`axis`,pad:`LS`},' +
      '{id:`boost`,label:`BOOST (hold): a burst of speed`,keys:[`ShiftLeft`,`ShiftRight`],pad:P.L3},{id:`up`,label:`Accelerate (hold)`,keys:[`KeyW`],pad:`RT`,padLabel:`RT`},{id:`assist`,label:`Assist`,keys:[`F4`],pad:P.DOWN,hidden:!0},' +
      '{id:`gun`,label:`Fire guns`,mouse:0,pad:P.X},{id:`fire`,label:`Fire missile`,keys:[`Space`],pad:P.A},{id:`pause`,keys:[`KeyP`],pad:P.START},{id:`map`,label:`Map`,keys:[`KeyM`],pad:P.DOWN},{id:`roll`,label:`Roll`,keys:[`KeyA`]}]';
    expect(padIn(list)).toEqual({
      0: { code: 'Space', name: 'fire missile' }, 2: { code: 'Button0', name: 'fire guns' }, 7: { code: 'KeyW', name: 'accelerate' }, 9: { code: 'KeyP', name: 'pause' }, 10: { code: 'ShiftLeft', name: 'boost' }, 13: { code: 'KeyM', name: 'map' },
    });
  });
  it('the buttons of a gamepad in the sentences of a help', () => {
    const help = '<details><summary>Controller</summary><p>Lean the bike with the left stick and shift your weight with the right. Press A to pedal. Use LT for the front brake, RT for the rear or B for both. Hold X to bend your legs, then release to jump or pump. Press Start to pause.</p>';
    expect(toldIn(help)).toEqual({ 0: { name: 'pedal' }, 1: { name: 'brake' }, 2: { name: 'bend your legs' }, 6: { name: 'front brake' }, 7: { name: 'rear brake' } });
    const pad = new PadNames(); pad.take(toldIn(help));
    const rows = rowsOf(state({ channel: 'gamepad', words: new KeyWords(), pad })).map((r) => r.hand + ' ' + r.part + ' ' + r.text);
    expect(rows).toEqual(expect.arrayContaining(['right trigger Rear brake', 'left trigger Front brake', 'right lower Pedal']));
    expect(toldIn('He gave a hand to the man, or a coin for the poor, and used a rope to climb. A long story to tell, a sad one for all of them.')).toEqual({});
    expect(toldIn('Steer with the left stick. Use the triggers for throttle, bumpers for rudder, A to start, Y for camera, X for autopilot and B to recover.')).toEqual({ 0: { name: 'start' }, 1: { name: 'recover' }, 2: { name: 'autopilot' }, 3: { name: 'camera' }, 4: { name: 'rudder left' }, 5: { name: 'rudder right' }, 6: { name: 'throttle down' }, 7: { name: 'throttle up' } });
    expect(toldIn('Gamepad: left stick to steer, A or ✕ to jump/chute, LT/LB to close wingsuit, X/B for barrel rolls, Y to flip inverted.')).toEqual({ 0: { name: 'jump' }, 1: { name: 'barrel rolls' }, 2: { name: 'barrel rolls' }, 3: { name: 'flip inverted' }, 4: { name: 'close wingsuit' }, 6: { name: 'close wingsuit' } });
    expect(toldIn('Controller: triggers to accelerate and brake, A to jump, B for boost, and bumpers to look around at the city.')).toMatchObject({ 6: { name: 'brake' }, 7: { name: 'accelerate' } });
    expect(toldIn('Press a button on a gamepad to take control, with A at the bottom. Use the D-pad to move, A to select, B to go back and the right stick to scroll.')).toEqual({});
  });
  it('a game that is not packed: what the last of its three hundred scripts says is read too', async () => {
    const origin = 'https://game.test', entries = Array.from({ length: 300 }, (_, i) => ({ name: `${origin}/part${i}.js` }));
    const win = {
      document: { scripts: [], documentElement: { lang: 'en' } }, location: { origin, href: origin + '/' }, performance: { getEntriesByType: () => entries },
      setTimeout: (f: () => void) => setTimeout(f, 0), fetch: async (u: URL) => ({ ok: true, text: async () => (u.pathname === '/part299.js' ? PAD : 'let a=1;') }),
    } as unknown as Window & typeof globalThis;
    const said = await new Promise<{ pad: object }>((done) => readSources(win, done));
    expect(said.pad).toMatchObject({ 0: { code: 'Space' }, 5: { code: 'KeyE' } });
  });
  it('a page whose scripts cannot be read, with the help of its gamepad in words', () => {
    const help = 'Paused\nWASD or arrows to drive \u00b7 Hold S to reverse\nLeft stick to steer \u00b7 RT / LT to drive and brake \u00b7 A to drift \u00b7 B for nitro\nRB / LB to fire \u00b7 X for cameras \u00b7 Y to recover \u00b7 D-pad up to repair \u00b7 Press left stick to look back\nResume\nRestart';
    const pad = new PadNames(), said = spelledIn(help); pad.take(said);
    expect(said).toEqual({ 0: { name: 'drift' }, 1: { name: 'nitro' }, 2: { name: 'cameras' }, 3: { name: 'recover' }, 4: { name: 'fire' }, 5: { name: 'fire' }, 6: { name: 'brake' }, 7: { name: 'gas' }, 10: { name: 'look back' }, 12: { name: 'repair' } });
    const rows = rowsOf(state({ channel: 'gamepad', words: new KeyWords(), pad })).map((r) => r.hand + ' ' + r.part + ' ' + r.text);
    expect(rows).toEqual(expect.arrayContaining(['right trigger Gas', 'left trigger Brake', 'right lower Drift', 'right upper Nitro', 'right grip Fire']));
    expect(spelledIn('A to Z. B for effort, a for the poor, X to doubt. Nothing here to fire.')).toEqual({});
  });
  it('a help where the buttons do things themselves', () => {
    const said = spelledIn('Keyboard\nW A S D\nGamepad\nSticks steer and roll, triggers throttle, A boosts, B drifts, RB fires\nPlanets'), pad = new PadNames(); pad.take(said);
    expect(said).toEqual({ 0: { name: 'boost' }, 1: { name: 'drift' }, 5: { name: 'fire' }, 6: { name: 'throttle down' }, 7: { name: 'throttle up' }, 18: { name: 'roll' } });
    const rows = rowsOf(state({ channel: 'gamepad', words: new KeyWords(), pad, flies: true, looks: true })).map((r) => r.hand + ' ' + r.part + ' ' + r.text);
    expect(rows).toEqual(expect.arrayContaining(['right trigger Throttle up', 'left trigger Throttle down', 'right lower Boost', 'right upper Drift', 'right grip Fire', 'right stick Roll']));
    expect(rows).not.toContain('right stick Look');
    expect(spelledIn('A fires. B sides, a boosts, the triggers of war, and X marks the spot.')).toEqual({});
  });
  it('a page that nothing has paused: no button is called a pause', () => {
    for (const channel of ['gamepad', 'mouse', 'keys'] as const) {
      const w = words(), texts = () => rowsOf(state({ channel, words: w, keys: layoutOf(channel, { words: w }) })).filter((r) => r.hand === 'left' && r.part === 'upper').map((r) => r.text);
      expect(texts(), channel).toContain('Pause');
      w.noPause = true;
      expect(texts(), channel).not.toContain('Pause');
    }
  });
  it('a list with the keys first, for a bird', () => {
    const w = new KeyWords();
    w.readList(pairsIn('k=[[`Mouse`,`Look and steer`],[`[W]`,`Flap (hold)`],[`[S]`,`Brake`],[`[A] [D]`,`Bank hard`],[`[Shift] or right mouse`,`Focus`],[`[Space] or left click`,`Tap to dive. Hold, let go to strike`],[`[E]`,`Perch`],[`[Q]`,`Sense`],[`[F]`,`Call`],[`[K]`,`Skills`],[`[V]`,`Camera`],[`[R]`,`Replay`]]'));
    expect([w.way, w.roll]).toEqual(['fly', null]);
    const keys = layoutOf('keys', { flies: true, words: w }), s = state({ channel: 'keys', words: w, keys, flies: true });
    const there = [...Object.values(keys), ...choicesOf(s).map((c) => c.code)];
    for (const code of ['Space', 'KeyE', 'KeyQ', 'KeyF', 'KeyK', 'KeyV', 'ShiftLeft']) expect(there).toContain(code);
    expect(keys['right-trigger']).toBe('Space');
  });
  it('who flies all the time does not run, jump or duck, if the page says no such thing', () => {
    const texts = (flies: boolean) => rowsOf(state({ channel: 'keys', words: new KeyWords(), flies, aims: false, keys: { 'left-trigger': 'ShiftLeft', x: 'KeyC', 'right-trigger': 'Space' } })).map((r) => r.text);
    expect(texts(true)).toEqual(['Steer']);
    expect(texts(false)).toEqual(['Move', 'Run', 'Crouch', 'Jump']);
  });
  it('where the page lists its keys and none is for a weapon, the triggers are not called Shoot and Aim', () => {
    const texts = (list: string) => { const w = new KeyWords(); w.readList(pairsIn(list)); return rowsOf(state({ words: w, keys: layoutOf('mouse', { words: w }) })).map((r) => r.text); };
    const dive = "['Move','W A S D'],['Jump','SPACE'],['Sprint','SHIFT'],['Interact','E'],['Torch','T'],['Stats','H'],['Pause','P']";
    expect(texts(`k=[${dive}]`)).toEqual(expect.not.arrayContaining(['Shoot', 'Aim']));
    expect(texts(`k=[${dive}]`)).toContain('Torch');
    expect(texts(`k=[${dive},['Reload','R']]`)).toEqual(expect.arrayContaining(['Shoot', 'Aim']));
  });
  it('hints that a page writes on a canvas, in the language that the page speaks', () => {
    const text = `{"E   Lancer":"E   Throw","Clic gauche   Frapper     ·     Clic droit   Saisir":"Left click   Strike     ·     Right click   Grab","F   Sortir":"F   Draw staff     ·     R   Cyclone","x":"X   Uppercut     /     Shift   Dodge","a":"Space   Wall jump","b":"Scroll   Zoom"}`;
    const w = new KeyWords(); w.readList(hintsIn(text, true));
    expect(['KeyE', 'KeyF', 'Space', 'Button0'].map((c) => w.labelOf(c))).toEqual(['Throw', 'Draw staff', 'Wall jump', 'Strike']);
    const keys = layoutOf('mouse', { words: w }), s = state({ words: w, keys }), there = [...Object.values(keys), ...choicesOf(s).map((c) => c.code)];
    for (const code of ['KeyE', 'KeyF', 'KeyR', 'Space']) expect(there).toContain(code);
    expect(rowsOf(s).find((r) => r.part === 'trigger' && r.hand === 'right')?.text).toBe('Strike');
    expect(keys['left-trigger']).toBe('Button2');
    expect(rowsOf(s).find((r) => r.part === 'trigger' && r.hand === 'left')?.text).toBe('Grab');
  });
  it('hints in columns, with nothing but gaps between them', () => {
    const text = '{"T   CERCLE     B   MÊLÉE     V   GRAVITÉ":"T   RING     B   GROUP TACKLE     V   GRAVITY"};a("T   CERCLE     B   MÊLÉE     V   GRAVITÉ");b("E   THROW");c("Shift   Sprint");d("Space   Jump");e("SCORE   12     BEST   40")';
    expect(hintsIn(text, true).map((h) => h.keys + ' ' + h.does)).toEqual(['T RING', 'B GROUP TACKLE', 'V GRAVITY', 'E THROW', 'Shift Sprint', 'Space Jump']);
    expect(hintsIn(`x("${'Scroll   Zoom     ·     T   Training     ·     Esc   Menu'}");x("${'Click   Look     ·     T   Training     ·     Esc   Menu'}");` + text, true).find((h) => h.keys === 'T')?.does).toBe('RING');
  });
  it('of two names for one key the plainer one', () => {
    const text = ["Left click   Dragon kick", "Left click   Strike", "Right click   Grab", "E   Throw", "X   Uppercut", "Shift   Sprint"].join("     ·     ");
    expect(hintsIn(`x("${text.slice(0, 60)}")`, true)).toEqual([]);
    expect(hintsIn('a("Left click   Dragon kick     ·     Right click   Grab");b("Left click   Strike     ·     E   Throw");c("X   Uppercut     ·     Shift   Sprint")', true)[0]).toEqual({ keys: 'Left click', does: 'Strike' });
  });
  it('every key of the page is on a button or on the ring', () => {
    const w = words(), keys = layoutOf('mouse', { words: w }), s = state({ words: w, keys });
    const there = [...Object.values(keys), ...choicesOf(s).map((c) => c.code)];
    for (const code of ['ShiftLeft', 'Space', 'KeyR', 'KeyE', 'KeyQ', 'KeyH', 'KeyF', 'Tab']) expect(there).toContain(code);
    expect(rowsOf(s).map((r) => r.text)).toEqual(expect.arrayContaining(['Seal suit', 'Pulse', 'Headlamp', 'Turn']));
  });
  it('up and down are on the right stick, if the page has keys for them', () => {
    const w = new KeyWords(); w.readList([{ keys: 'SPACE', does: 'Ascend' }, { keys: 'C', does: 'Descend' }]);
    expect(layoutOf('mouse', { words: w })).toMatchObject({ 'right-stick-up': 'Space', 'right-stick-down': 'KeyC' });
  });
  it('the sign of a button goes from its text, the same letter in a word stays', () => {
    const t = (data: string) => ({ nodeType: 3, data, childNodes: [] }), el = (...childNodes: object[]) => ({ nodeType: 1, childNodes }), said = (...of: object[]) => besides(el(...of) as unknown as Node, 'A').replace(/\s+/g, ' ').trim();
    expect(said(el(t('A')), t('HANDBRAKE'))).toBe('HANDBRAKE');
    expect(said(t('PUT AWAY '), el(t(' A ')))).toBe('PUT AWAY');
    expect(said(el(t('A')), el(t('A')), el(t('Jump')))).toBe('Jump');
  });
  it('a gamepad: names from the scripts, its missing buttons on the ring', () => {
    const w = new KeyWords(), pad = new PadNames(); pad.take(padIn(PAD));
    w.readList([{ keys: 'SHIFT', does: 'Fly / hover in air' }, { keys: 'C', does: 'Hover' }, { keys: 'G', does: 'Lock foe' }]);
    const s = state({ channel: 'gamepad', words: w, pad, aloft: true });
    expect(rowsOf(s).find((r) => r.part === 'stick' && r.how === 'press' && r.hand === 'left')?.text).toBe('Fly');
    expect(rowsOf(s).filter((r) => r.now).map((r) => r.how)).toEqual(['↑', '↓']);
    expect(choicesOf(s).find((c) => c.button === 13)?.text).toBe('Lock foe');
  });
  it('a cue that is pulled back with the button held says so, one that shoots with a click does not', () => {
    const w = new KeyWords(), row = () => rowsOf(state({ channel: 'keys', words: w, keys: { 'right-trigger': 'Button0' } })).find((r) => r.part === 'trigger');
    w.readList([{ keys: 'A/D', does: 'Aim' }]);
    expect(row()).toMatchObject({ how: '', text: 'Shoot' });
    w.pulls = true;
    expect(row()).toMatchObject({ how: 'hold + move', text: 'Shoot' });
  });
  it('the right stick pressed and tilted chooses from the ring', () => {
    const pad = (on: boolean, x: number, y: number) => ({ buttons: [{}, {}, {}, { pressed: on }], axes: [0, 0, x, y] }) as unknown as Gamepad, r = new Ring();
    expect(r.poll(pad(true, 0, 0), 4, 0, false)).toEqual({ took: null });
    expect(r.open).toBe(false);
    r.poll(pad(true, 1, 0), 4, 100, false);
    expect([r.open, r.at]).toEqual([true, 1]);
    expect(r.poll(pad(false, 0, 0), 4, 200, true)).toEqual({ took: 1 });
  });
  it('the pictures come at the start, and when the player looks at a controller', () => {
    const w = new CardWatch(), head = { pos: [0, 1.6, 0] as Vec, dir: [0, 0, -1] as Vec }, low = { left: { origin: [-0.2, 1.1, -0.3] as Vec, dir: [0, 0, -1] as Vec } };
    expect(w.poll(true, head, low, 0)).toBe('front');
    expect(w.poll(true, head, low, 12000)).toBe(null);
    const down = { ...head, dir: [-0.33, -0.8, -0.5] as Vec };
    for (let t = 12000; t < 12600; t += 14) w.poll(true, down, low, t);
    expect(w.poll(true, down, low, 12600)).toBe('hands');
  });
  it('the pictures do not stay in front of him, however much there is to say, and not at all if he does not want them', () => {
    const run = (off: boolean) => { const w = new CardWatch(), head = { pos: [0, 1.6, 0] as Vec, dir: [0, 0, -1] as Vec }, low = {}; w.off = off; let ms = 0, row = 0, longest = 0; for (let t = 0; t < 120000; t += 14) { w.announce(t); const on = w.poll(true, head, low, t) === 'front'; row = on ? row + 14 : 0; longest = Math.max(longest, row); if (on) ms += 14; } return { ms, longest }; };
    expect(run(false).longest).toBeLessThan(12100);
    expect(run(false).ms, 'two minutes').toBeLessThan(40000);
    expect(run(true).ms).toBe(0);
  });
  it('a gamepad that the page has seen stays, with nothing pressed', () => {
    const native = [null], win = { navigator: { getGamepads: () => native }, performance: { now: () => 0 } } as unknown as Window;
    const g = new VirtualGamepad(win, () => ({ inputSources: [] }) as unknown as XRSession);
    g.silent = true;
    expect(win.navigator.getGamepads()[0]).toBe(null);
    g.silent = false; win.navigator.getGamepads(); g.silent = true;
    expect(win.navigator.getGamepads()[0]?.connected).toBe(true);
  });
  it('one push of the stick: a jump, and in the air the key that the page calls "Fly" then', () => {
    const t = new TakeOff(), ground: AirKeys = { fly: null, jump: 0, hangs: false }, air: AirKeys = { fly: 10, jump: 0, hangs: false };
    expect([t.poll(0.5, false, ground, 0), t.pressed.size]).toEqual([false, 0]);
    t.poll(1, false, ground, 100);
    expect([...t.pressed]).toEqual([0]);
    t.poll(1, false, ground, 480);
    t.poll(1, false, air, 600);
    expect([...t.pressed]).toEqual([0, 10]);
    expect(t.poll(1, false, air, 800)).toBe(true);
    expect(t.pressed.size).toBe(0);
    t.poll(1, true, { ...air, fly: null }, 900);
    expect(t.pressed.size, 'held on, it does not begin again').toBe(0);
    // He hangs in the air: no jump, that would let him fall.
    t.poll(0, true, air, 1000); t.poll(-1, true, { ...air, hangs: true }, 1100);
    expect([...t.pressed]).toEqual([10]);
  });
  it('a page where nobody flies: the stick only jumps, and lets go', () => {
    const t = new TakeOff(), keys: AirKeys = { fly: null, jump: 'Space', hangs: false };
    t.poll(1, false, keys, 0);
    expect(t.poll(1, false, keys, 1500)).toBe(false);
    expect(t.poll(1, false, keys, 1520)).toBe(false);
    expect(t.pressed.size).toBe(0);
    expect(flyKeyIn('x?[["SHIFT","Fly"],["SPACE","Hold"]]:[]')).toBe('ShiftLeft');
    expect(new TakeOff().poll(-1, false, keys, 0)).toBe(false);
  });
  it('who can take off sees where, and in the air what the button is for then', () => {
    const w = new KeyWords(), pad = new PadNames(); pad.take(padIn(PAD));
    w.readList([{ keys: 'SPACE', does: 'Jump' }, { keys: 'SHIFT', does: 'Sprint' }, { keys: 'R', does: 'Reload' }]);
    const s = state({ channel: 'gamepad', words: w, pad, leaves: true, fly: 10 }), left = (q: State) => rowsOf(q).find((r) => r.hand === 'left' && r.how === 'press')?.text;
    expect(rowsOf(s).find((r) => r.how === '↑')?.text).toBe('Take off');
    expect(left(s)).toBe('Sprint');
    expect(airKeys(s)).toEqual({ fly: null, jump: 0, hangs: false });
    expect(left({ ...s, aloft: true })).toBe('Fly');
    w.now.set('ShiftLeft', 'Fly'); w.now.set('Space', 'Drop');
    expect(airKeys(s)).toEqual({ fly: 10, jump: 0, hangs: true });
  });
  it('where the hand aims the picture says so beside the trigger that fires, and the other trigger only holds the weapon steady', () => {
    const pad = new PadNames(); pad.take(padIn(PAD));
    const said = (s: Partial<State>, hand: string) => rowsOf(state({ words: new KeyWords(), pad, channel: 'gamepad', ...s })).filter((r) => r.hand === hand && r.part === 'trigger').map((r) => `${r.how} ${r.text}`.trim());
    expect(said({}, 'right')).toEqual(['point Aim', 'Fire']);
    expect(said({}, 'left')).toEqual(['Steady aim']);
    expect(said({ aloft: true, leaves: true }, 'right')).toEqual(['point Aim', 'Fire']);
    // the stick turns the camera, or it is a plane: the hand aims at nothing there
    for (const s of [{ aims: false, looks: true }, { flies: true }]) { expect(said(s, 'right')).toEqual(['Fire']); expect(said(s, 'left')).toEqual(['Aim']); }
    // with keys and the mouse it is the same
    const keys = layoutOf('mouse'), texts = (aims: boolean) => rowsOf(state({ keys, aims, words: new KeyWords() })).filter((r) => r.part === 'trigger').map((r) => `${r.hand} ${r.how} ${r.text}`.replace(/ +/g, ' '));
    expect(texts(true).filter((t) => /^right point Aim$/.test(t))).toHaveLength(1);
    expect(texts(false).filter((t) => /point/.test(t))).toHaveLength(0);
  });
  it('a plane on a gamepad: a table that has a name and a number for each button', () => {
    const w = new KeyWords(), pad = new PadNames();
    pad.take(padIn('a={flight:{name:"LS",x:0,y:1},autopilot:{name:`A`,button:0},flaps:{name:`B`,button:1},views:{name:`Y`,button:3},yawLeft:{name:`LB`,button:4},yawRight:{name:`RB`,button:5},decrease:{name:`LT`,button:6},increase:{name:`RT`,button:7},dpadLeft:{name:`←`,button:14}},b={x:{button:9}}'));
    const rows = rowsOf(state({ channel: 'gamepad', words: w, pad })), text = (hand: string, part: string) => rows.find((r) => r.hand === hand && r.part === part)?.text;
    expect(['trigger', 'grip', 'lower', 'upper'].map((p) => text('right', p))).toEqual(['Throttle up', 'Yaw right', 'Autopilot', 'Flaps']);
    expect(['stick', 'trigger', 'grip'].map((p) => text('left', p))).toEqual(['Steer', 'Throttle down', 'Yaw left']);
    expect(pad.of(14, false, w)).toBeNull();
  });
  it('a car on a gamepad: gas, brake and what the settings say; the other keys are on the ring', () => {
    const w = new KeyWords(), pad = new PadNames();
    pad.take(padIn('d={mode:"auto",device:"",sensitivity:100,stick:9,trigger:5,hand:5,wipe:1,pause:9,restart:3};'));
    w.readList([{ keys: 'SPACE', does: 'Handbrake' }, { keys: 'E', does: 'Wipers' }, { keys: 'V', does: 'Record run' }]);
    const s = state({ channel: 'gamepad', words: w, pad }), rows = rowsOf(s).map((r) => `${r.hand} ${r.part} ${r.text}`);
    expect(rows).toEqual(expect.arrayContaining(['left stick Steer', 'left trigger Brake', 'right trigger Gas', 'right grip Handbrake', 'right upper Wipers']));
    expect(choicesOf(s).map((c) => c.text)).toEqual(['Record run']);
    expect(choicesOf({ ...s, pad: new PadNames() }).map((c) => c.text)).toEqual(expect.arrayContaining(['Wipers', 'Record run', 'D-pad up']));
  });
  it('the keys of all buttons in one list, by their places, and the pedals read right where the keys are: the triggers are the gas and the brake', () => {
    const list = '["Space","KeyX","KeyZ","KeyV","KeyJ","KeyL","","","KeyC","Escape","KeyB","KeyN","","","KeyQ","KeyE"]';
    const sled = `i=navigator.getGamepads()?.[0];const r=${list};i.buttons.forEach((a,c)=>{a.pressed&&go(r[c])});n.gas=t("KeyW")?1:((n=i==null?void 0:i.buttons[7])==null?void 0:n.value)||0,n.brake=t("KeyS")?1:((s=i==null?void 0:i.buttons[6])==null?void 0:s.value)||0`;
    const w = new KeyWords(), pad = new PadNames();
    pad.take(readsIn(sled));
    w.readList([{ keys: 'SPACE', does: 'Pop off the snow' }, { keys: 'X', does: 'Front flip' }, { keys: 'C', does: 'First person' }, { keys: 'R', does: 'Restart' }]);
    const s = state({ channel: 'gamepad', words: w, pad }), rows = rowsOf(s).map((r) => `${r.hand} ${r.part} ${r.text}`);
    expect(rows).toEqual(expect.arrayContaining(['left stick Steer', 'left trigger Brake', 'right trigger Gas', 'right lower Pop off the snow', 'right upper Front flip']));
    expect(readsIn(`navigator.getGamepads();keys=${list.replace('Escape', 'KeyK')}`)).toEqual({}); // some other list
  });
  it('a race without a pause that begins anew with Start: several buttons for one thing, and Y does not press Start', () => {
    const w = new KeyWords(), pad = new PadNames();
    pad.take(padIn('P={handbrake:[0,5],restart:[3,9],brake:6,throttle:7},F=1'));
    expect(pad.startIsOther(w)).toBe(true);
    expect([0, 5, 3, 9].map((b) => pad.of(b, false, w)?.text)).toEqual(['Handbrake', 'Handbrake', 'Restart', 'Restart']);
    expect(padIn('P={handbrake:[0,5],restart:[3,9],width:6,height:7}')).toEqual({});
    // One button for two things, where every action has its list; where not, those are no buttons.
    const brush = padIn('ul={jump:[`Space`],attack:[`Mouse0`]},dl={jump:[0],sprint:[1],attack:[2],drop:[2],interact:[3],ride:[10],aim:[4],colorNext:[5],lockOn:[6],paint:[7],pause:[9],color1:[12]}');
    expect([brush[2], brush[7], brush[9]]).toEqual([{ name: 'attack' }, { name: 'paint' }, { name: 'pause' }]);
    expect(padIn('P={attack:2,drop:2,aim:4,jump:0,sprint:1,pause:9}')).toEqual({});
  });
  it('a kart has its gas on A and drifts with the triggers: the gas and the brake come to the triggers, and what was there goes to A and B', () => {
    const kart = 'pads = navigator.getGamepads(); this.pad = { steer, throttle: b(0) ? 1 : 0, brake: b(1) ? 1 : 0, drift: b(5) || b(7), item: b(4) || b(6) || b(3), back: b(2), pause: b(9), confirm: b(0) };';
    const w = new KeyWords(), pad = new PadNames();
    pad.take(readsIn(kart));
    expect(pad.pedals(w)).toEqual({ 7: 0, 0: 7, 6: 1, 1: 6 });
    const rows = rowsOf(state({ channel: 'gamepad', words: w, pad })).map((r) => `${r.hand} ${r.part} ${r.text}`);
    expect(rows).toEqual(expect.arrayContaining(['right trigger Throttle', 'left trigger Brake', 'right lower Drift', 'right grip Drift']));
    const hand = (pressed: number) => ({ axes: [0, 0, 0, 0], buttons: Array.from({ length: 6 }, (_, i) => ({ pressed: i === pressed, touched: false, value: +(i === pressed) })) });
    const win = { performance: { now: () => 0 }, navigator: {} } as unknown as Window, pressed = (h: number) => {
      const g = new VirtualGamepad(win, () => ({ inputSources: [{ handedness: 'right', gamepad: hand(h) }] }) as unknown as XRSession);
      g.careful = true;
      g.pedals = pad.pedals(w);
      return g.read().buttons.flatMap((b, i) => (b.pressed ? i : []));
    };
    expect([pressed(0), pressed(4), pressed(1)], 'trigger, A, grip').toEqual([[0], [7], [5]]);
  });
  it('the button that does what a sign says of a key: the pedals are the triggers, two buttons for different things are neither', () => {
    const w = new KeyWords(), pad = new PadNames();
    pad.take({ 0: { name: 'handbrake' }, 5: { name: 'handbrake' }, 2: { name: 'open' }, 3: { name: 'take' } });
    expect((['gas', 'brake', 'handbrake', 'use', 'horn'] as const).map((act) => pad.doer(act, w))).toEqual([7, 6, 0, undefined, undefined]);
    const walk = new PadNames();
    walk.take({ 0: { name: 'jump' }, 7: { name: 'fire' } });
    expect([walk.doer('gas', w), walk.doer('jump', w)]).toEqual([undefined, 0]);
  });
  it('the triggers stay as they are where the page has something for them that must be there, or a weapon', () => {
    const of = (names: Record<number, string>) => { const pad = new PadNames(); pad.take(Object.fromEntries(Object.entries(names).map(([b, name]) => [b, { name }]))); return pad.pedals(new KeyWords()); };
    expect(of({ 0: 'gas', 2: 'fire', 3: 'boost', 7: 'brake' })).toEqual({});
    expect(of({ 0: 'gas', 1: 'brake', 7: 'fire' })).toEqual({});
    expect(of({ 0: 'handbrake', 6: 'brake', 7: 'gas' })).toEqual({});
    expect(of({ 0: 'jump', 1: 'reload' })).toEqual({});
    expect(of({ 0: 'throttle', 4: 'yaw left', 5: 'yaw right' })).toEqual({});
  });
  it('a car on the keys: a key that the page is silent about is left alone, and the usual ones are named only if its scripts use them', () => {
    const w = new KeyWords();
    w.readList([{ keys: 'WASD', does: 'Drive' }, { keys: 'SPACE', does: 'Drift' }, { keys: 'SHIFT', does: 'Boost' }, { keys: 'ENTER', does: 'Select' }]);
    expect(w.car).toBe(true);
    w.scripted = { uses: ['KeyC'] };
    expect(choicesOf(state({ channel: 'keys', words: w })).map((c) => c.text)).not.toContain('Select');
    const keys = layoutOf('keys', { words: w }), rows = rowsOf(state({ channel: 'keys', aims: false, drives: true, words: w, keys })).map((r) => `${r.hand} ${r.part} ${r.text}`);
    expect(Object.values(keys)).not.toContain('KeyE');
    expect(Object.values(keys), 'a word about its menu').not.toContain('Enter');
    expect(rows).toEqual(expect.arrayContaining(['right trigger Gas', 'left trigger Brake', 'left grip Boost', 'right grip Drift', 'right upper View']));
    expect(rows.filter((r) => /Reset|Crouch|Use/.test(r))).toEqual([]);
  });
  it('one word of a car is enough not to promise what people do on foot, unless the page names a weapon too', () => {
    const rows = (...list: [string, string][]): string[] => {
      const w = new KeyWords(); w.readList(list.map(([keys, does]) => ({ keys, does })));
      return rowsOf(state({ channel: 'keys', aims: false, drives: true, words: w, keys: layoutOf('keys', { words: w }) })).map((r) => r.text);
    };
    expect(rows(['Arrows', 'Steer'], ['Space', 'Boost']).filter((t) => /Crouch|Reload|Use/.test(t))).toEqual([]);
    expect(rows(['Arrows', 'Steer'], ['Space', 'Boost'])).toContain('Boost');
    expect(rows(['WASD', 'Drive'], ['Shift', 'Boost'], ['F', 'Fire'])).toContain('Reload');
  });
  it('the names of all keys that React brings along are no way to walk; a table of the page with its letters is', () => {
    const names = '{Esc:`Escape`,Spacebar:` `,Left:`ArrowLeft`,Up:`ArrowUp`,Right:`ArrowRight`,Down:`ArrowDown`,Del:`Delete`,Scroll:`ScrollLock`,MozPrintableKey:`Unidentified`}';
    const codes = '{8:"Backspace",19:"Pause",20:"CapsLock",27:"Escape",33:"PageUp",37:"ArrowLeft",38:"ArrowUp",39:"ArrowRight",40:"ArrowDown",145:"ScrollLock"}';
    expect(movesIn(`var a=${names},b=${codes};`)).toBe(false);
    expect(movesIn(`var a=${names};addEventListener("keydown",e=>{e.key==="ArrowUp"&&go()})`)).toBe(true);
    expect(movesIn('var k={forward:"KeyW",back:"KeyS",lock:"CapsLock",left:"KeyA",right:"KeyD",up:"ArrowUp"};')).toBe(true);
  });
  it('a page that tells of a car and of who gets out of it: on foot the stick is not called a wheel, nor the triggers pedals', () => {
    const drive = { keys: 'WASD', does: 'Drive' }, read = (...more: Array<[string, string]>) => { const w = new KeyWords(); w.readList([drive, ...more.map(([keys, does]) => ({ keys, does }))]); return w; };
    const city = read(['SPACE', 'Jump'], ['R', 'Reload'], ['F', 'Get in the car']);
    expect(city.way).toBe('drive');
    expect(city.drives).toBe(false);
    expect(read(['X', 'Punch'], ['H', 'Horn']).drives).toBe(false);
    expect(read(['SPACE', 'Handbrake'], ['R', 'Reset'], ['C', 'Camera']).drives).toBe(true);
    expect(read(['SPACE', 'Jump'], ['SHIFT', 'Boost']).drives, 'a kart jumps too').toBe(true);
    const rows = rowsOf(state({ channel: 'gamepad', words: city, drives: city.drives })).map((r) => r.text);
    expect(rows).toContain('Move');
    expect(rows.filter((r) => /Steer|Gas|Brake/.test(r))).toEqual([]);
  });
  it('walking with the keys: the triggers are called Forward and Back, and gas and brake only where the page tells of a car and of nobody on foot', () => {
    const pedals = (...lines: Array<[string, string]>) => { const w = new KeyWords(); w.readList(lines.map(([keys, does]) => ({ keys, does }))); return rowsOf(state({ channel: 'keys', aims: false, words: w, drives: w.drives, keys: { 'right-trigger': 'Button0+KeyW', 'left-trigger': 'KeyS' } })).filter((r) => r.part === 'trigger').map((r) => `${r.hand} ${r.text}`); };
    const calls = pedals(['WASD', 'Walk'], ['E', 'Read']);
    expect(calls).toEqual(expect.arrayContaining(['right Forward', 'left Back']));
    expect(pedals(['WASD', 'Drive'], ['H', 'Horn'])).toEqual(expect.arrayContaining(['right Gas', 'left Brake']));
    expect(pedals(['WASD', 'Drive'], ['H', 'Horn'], ['X', 'Punch'])).toEqual(expect.arrayContaining(['right Forward', 'left Back']));
  });
  it('the wheel that goes through the weapons has its name on the card, and a long name ends with a whole word', () => {
    expect(wheelIn('document.addEventListener("wheel",e=>{if(J!=="playing")return;e.preventDefault();let r=n.indexOf(_.curWeapon)},{passive:!1})')).toBe(true);
    expect(wheelIn('this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1});d.addEventListener("keydown",()=>nextWeapon())')).toBe(false);
    const w = new KeyWords();
    w.readList([{ keys: 'WASD', does: 'move' }, { keys: 'SHIFT', does: 'run' }, { keys: 'R', does: 'reload' }, { keys: 'E', does: 'buy/interact/revive' }, { keys: 'F', does: 'knife' }]);
    const names = () => rowsOf(state({ channel: 'mouse', words: w, keys: layoutOf('mouse', { words: w }) })).map((r) => r.text);
    expect(names()).toContain('Buy/interact');
    expect(names()).not.toContain('Swap');
    w.scripted = { uses: ['Wheel'] };
    expect(names()).toContain('Swap');
  });
  it('what a page does with the buttons where it reads them, if it names nothing', () => {
    const samir = "for (const p of navigator.getGamepads?.() || []) if (p?.connected) { k.up = Math.max(k.up, p.buttons[7]?.value || 0); k.down = Math.max(k.down, p.buttons[6]?.value || 0); if (p.buttons[0]?.pressed) k.hand = 1; if (G.mode !== 'menu') { if (press(p, 3)) recover(); if (press(p, 2)) cycleCam(); if (press(p, 1)) shut(); G.padBack = !!p.buttons[11]?.pressed; if (press(p, 5) && !c.auto) c.shift(1); if (press(p, 4) && !c.auto) c.shift(-1); }";
    expect(readsIn(samir)).toEqual({ 0: { name: 'handbrake' }, 2: { name: 'cycle camera' }, 3: { name: 'recover' }, 4: { name: 'gear down' }, 5: { name: 'gear up' }, 6: { name: 'brake' }, 7: { name: 'gas' }, 11: { name: 'look back' } });
    const shuto = "const pad=navigator.getGamepads?.()[0];const b=i=>pad?.buttons[i]?.value||0;if(pad){for(const [i,name] of [[0,'hand'],[1,'reset'],[2,'cam'],[3,'race'],[9,'pause'],[12,'up'],[13,'down']]){const hit=b(i)>.5;if(hit)action(name)}}controls.gas=Math.max(+held('KeyW','ArrowUp'),b(7));controls.brake=Math.max(+held('KeyS','ArrowDown'),b(6));controls.handbrake=Math.max(+keys.has('Space'),b(0));";
    expect(readsIn(shuto)).toEqual({ 0: { name: 'handbrake' }, 1: { name: 'reset' }, 2: { name: 'camera' }, 3: { name: 'race' }, 6: { name: 'brake' }, 7: { name: 'gas' }, 9: { name: 'pause' } });
    expect(readsIn('navigator.getGamepads();a=b(1);c=d(2);if(e(3))f();g=h(4)')).toEqual({});
  });
  it('one lever on both triggers: a plane goes faster and slower, a car has its gas and its brake', () => {
    const page = (rest: string) => `if(!navigator.getGamepads)return;let e=Array.from(navigator.getGamepads()).find(e=>!!e&&e.connected);if(!e)return;let t=e.buttons[7]?.value??0,r=e.buttons[6]?.value??0;(0,q.setAxes)({${rest}});let n=e.buttons[13]?.pressed??!1`;
    const plane = readsIn(page('roll:P(e.axes[0]??0),pitch:P(e.axes[1]??0),throttle:t-r'));
    expect(plane).toEqual({ 6: { name: 'throttle down' }, 7: { name: 'throttle up' } });
    const pad = new PadNames(); pad.take(plane);
    expect(rowsOf(state({ channel: 'gamepad', flies: true, pad })).map((r) => `${r.hand} ${r.part} ${r.text}`)).toEqual(expect.arrayContaining(['right trigger Throttle up', 'left trigger Throttle down', 'left stick Steer']));
    expect(readsIn(page('steer:e.axes[0],throttle:t-r'))).toEqual({ 6: { name: 'brake' }, 7: { name: 'gas' } });
    expect(readsIn('p=navigator.getGamepads()[0];this.thrust = clamp(p.buttons[7].value - p.buttons[6].value);s.pitch=p.axes[1];')).toEqual(plane);
    expect(readsIn(page('zoom:t-r')), 'not a lever').toEqual({});
    expect(readsIn(page('pitch:1,throttle:r-t')), 'the other way round: unknown').toEqual({});
  });
  it('buttons that a page calls by their letters', () => {
    const page = `i.drift=a.has('Space')||this.touchDrift||!!n?.a,i.boost=a.has('ShiftLeft')||!!n?.x,i.fire=this.fire||a.has('KeyJ')||!!n?.rt,i.special=a.has('KeyF')||!!n?.lb,this.lookBack=a.has('KeyC')||!!n?.b,
      (this.missileEdge||n?.rb&&!this.padPrev[5])&&(i.missile=!0),(this.switchEdge||n?.y&&!this.padPrev[3])&&(i.switchTarget=!0),n?.start&&!this.padPrev[9]&&(this.pausePressed=!0)}
      readPad(){let e=navigator.getGamepads();return{lx:n,ly:r,buttons:o,any:o.some(Boolean),a:o[0],b:o[1],x:o[2],y:o[3],lb:o[4],rb:o[5],lt:o[6],rt:o[7],start:o[9],up:o[12],down:o[13]}}`;
    expect(readsIn(page)).toEqual({ 0: { name: 'drift' }, 1: { name: 'look back' }, 2: { name: 'boost' }, 3: { name: 'switch target' }, 4: { name: 'special' }, 5: { name: 'missile' }, 7: { name: 'fire' }, 9: { name: 'pause' } });
    expect(readsIn("navigator.getGamepads();v={a:o[0],b:o[1],c:o[2],d:o[3],e:o[4],f:o[5]};p.left=v.a;p.top=v.b")).toEqual({});
  });
  it('a table where every action may have several buttons', () => {
    const riff = 'navigator.getGamepads();S4={back:[13,17],left:[14,18],right:[15,19]},A4={gas:[0],fire:[2],mine:[1],boost:[3],brake:[7],cam:[6],pause:[9],...S4}';
    expect(padIn(riff)).toEqual({ 0: { name: 'gas' }, 1: { name: 'mine' }, 2: { name: 'fire' }, 3: { name: 'boost' }, 6: { name: 'camera' }, 7: { name: 'brake' }, 9: { name: 'pause' } });
  });
  it('Start is for something else, and the pause is on the keyboard: it is not pressed for a pause', () => {
    const pad = (start: string) => `pi={A:0,B:1,X:2,Y:3,LB:4,RB:5,LT:6,RT:7,BACK:8,START:9,L3:10,R3:11};function f(){const w=navigator.getGamepads()[0];E(pi.RB,"shiftUp"),E(pi.LB,"shiftDown"),E(pi.Y,"camera"),E(pi.BACK,"reset"),E(pi.START,"${start}"),E(pi.B,"exitVehicle");return{steer:C,throttle:Math.max(M,S(pi.L3)?1:0),brake:R,handbrake:S(pi.A)?1:0,nitro:S(pi.L3)?1:0,lookBack:S(pi.X),horn:S(pi.R3),lookX:Math.abs(B)>.15?B:0}}`;
    const names = (start: string) => { const n = new PadNames(); n.take(readsIn(pad(start))); return n; }, w = new KeyWords();
    expect(readsIn(pad('toggleAssists'))).toMatchObject({ 0: { name: 'handbrake' }, 2: { name: 'look back' }, 10: { name: 'nitro' }, 11: { name: 'horn' }, 3: { name: 'camera' }, 4: { name: 'gear down' }, 5: { name: 'gear up' }, 8: { name: 'reset' }, 9: { name: 'toggle assists' } });
    expect(names('toggleAssists').startIsOther(w)).toBe(true);
    w.readList([{ keys: 'Tab / Esc', does: 'City map · pause' }, { keys: 'M', does: 'Radio · pause' }]);
    expect([w.escapes, w.actOf('KeyM'), w.actOf('Tab')]).toEqual([true, 'other', 'map']);
    expect(names('toggleAssists').startIsOther(w)).toBe(true);
    expect(names('togglePause').startIsOther(w)).toBe(false);
    expect(new PadNames().startIsOther(w)).toBe(false);
  });
  it('a pause that only the scripts name, and the menu beside it', () => {
    const w = new KeyWords(), keys = "{KeyT: () => toStart(true), Escape: openMenu, KeyP: () => { G.pause = !G.pause; }, KeyH: () => hide()}";
    expect([pauseKeyIn(keys), menuIn(keys), pauseKeyIn('{KeyR:reset,KeyM:()=>{mute()},KeyC:nextCamera}')]).toEqual(['KeyP', true, undefined]);
    expect(pauseKeyIn('{KeyP:()=>{music.pause()}}'), 'the music').toBeUndefined();
    expect(pauseKeyIn('e.code===`KeyV`&&(s.voice=!s.voice,b.msg(s.voice?`on`:`off`)),e.code===`KeyP`&&C===`race`&&(oe=!oe,b.msg(oe?`Paused. Press P to carry on`:`Go`,oe?1e7:700))'), 'it says so').toBe('KeyP');
    expect(pauseKeyIn('e.code===`KeyM`&&(m=!m,b.msg(m?`Music paused`:`Music on`))'), 'the music says so').toBeUndefined();
    expect(w.pauseKey).toBeNull();
    w.scripted = { pause: 'KeyP', menu: true };
    expect(w.pauseKey).toBe('KeyP');
    expect(choicesOf(state({ words: w })).map((c) => [c.text, c.code])).toContainEqual(['Menu', 'Escape']);
    const t = new KeyWords();
    t.readList([{ keys: 'Space', does: 'Pause' }, { keys: 'Esc / C', does: 'Flight menu' }]);
    expect([t.pauseKey, t.besidePause]).toEqual([null, { code: 'Space', menu: false }]);
    const both = new KeyWords();
    both.readList([{ keys: 'Esc / P', does: 'Pause' }]);
    expect([both.pauseKey, both.besidePause]).toEqual([null, null]);
  });
});

describe('a hero who only goes to the side', () => {
  const HOPS = 'z={fire:[7,0,5],hide:[6,1,4],pause:[9],hopL:[14],hopR:[15],shove:[2],deadzone:.18,ads:[6],armsHide:[1,4],swapNext:[3],grenade:[5]}';
  const names = (source: string) => { const pad = new PadNames(); pad.take(padIn(source)); return pad; };
  it('is found by what the page calls its D-pad', () => {
    expect(names(HOPS).sideways).toEqual({ does: 'hop', only: true });
    expect(names(HOPS.replace('hopL', 'moveLeft').replace('hopR', 'moveRight')).sideways).toEqual({ does: 'move', only: false });
    for (const [l, r] of [['left', 'right'], ['dodgeLeft', 'dodgeRight'], ['hopR', 'hopL'], ['hopL', 'swapPrev'], ['hopL', 'laneRight']]) expect(names(HOPS.replace('hopL:[14],hopR:[15]', `${l}:[14],${r}:[15]`)).sideways).toBeNull();
  });
  it('has the left stick for it, on the cards as well', () => {
    const s = state({ channel: 'gamepad', pad: names(HOPS) });
    expect(rowsOf(s).filter((r) => r.hand === 'left' && r.part === 'stick' && !r.how.includes('press'))).toEqual([{ hand: 'left', part: 'stick', how: '←→', icon: '↔️', text: 'Hop' }]);
    expect(choicesOf(s).some((c) => c.button === 14 || c.button === 15)).toBe(false);
  });
  it('gets it from the virtual gamepad', () => {
    const axes = [0, 0, 0, 0], left = { axes, buttons: Array.from({ length: 6 }, () => ({ pressed: false, touched: false, value: 0 })) };
    const win = { navigator: {}, performance: { now: () => 0 } } as unknown as Window;
    const g = new VirtualGamepad(win, () => ({ inputSources: [{ handedness: 'left', gamepad: left }] }) as unknown as XRSession);
    g.careful = true;
    const push = (x: number, y: number) => { axes[2] = x; axes[3] = y; const p = g.read(); return [p.buttons[14]!.pressed, p.buttons[15]!.pressed, p.axes[0], p.axes[1]]; };
    expect(push(-1, 0)).toEqual([false, false, -1, 0]);
    g.sideways = 'only';
    expect(push(-1, 0)).toEqual([true, false, 0, 0]);
    expect(push(0.9, 0.1)).toEqual([false, true, 0, 0.1]);
    expect(push(0.6, -0.8)).toEqual([false, false, 0, -0.8]);
    g.sideways = 'too';
    expect(push(1, 0)).toEqual([false, true, 1, 0]);
  });
});

describe('buttons that the game shows for a moment', () => {
  it('stand first among the choices of the right stick, without those that a button does already', () => {
    const w = Object.assign(new KeyWords(), { offered: new Map([['Digit1', 'Pockets'], ['KeyE', 'Take'], ['KeyQ', 'Put back']]) });
    const s = state({ channel: 'mouse', words: w, keys: layoutOf('mouse', { words: w }) });
    expect(choicesOf(s).slice(0, 2).map((c) => [c.code, c.text])).toEqual([['Digit1', 'Pockets'], ['KeyQ', 'Put back']]);
  });
});

it('keys that the scripts of a page name in a table of their own, or in a line that is hidden at once', () => {
  const codes = '_a={Space:`hop`,KeyB:`bell`,KeyV:`view`,KeyR:`recover`,KeyE:`use`,KeyW:`go`,ShiftLeft:`sprint`};';
  expect(codedIn(codes)).toEqual([{ keys: 'Space', does: 'hop' }, { keys: 'B', does: 'bell' }, { keys: 'V', does: 'view' }, { keys: 'R', does: 'recover' }, { keys: 'E', does: 'use' }, { keys: 'Shift', does: 'sprint' }]);
  expect(codedIn('{KeyW:"thr",KeyE:"trick2",KeyV:"toggleCam",Space:"jump",ShiftLeft:"boost",KeyS:"brake",KeyQ:"use"}').map((p) => p.does)).toEqual(['trick 2', 'camera', 'jump', 'boost', 'brake', 'use']);
  expect(codedIn('{KeyA:"A",KeyB:"B",Space:"Space",ShiftLeft:"Shift",KeyC:"KeyC",KeyD:"right"}')).toEqual([]);
  const line = 't.innerHTML="<b>MERIDIAN</b><p>Click to ride  /  A D carve  \\xB7  W S speed  \\xB7  Space jump  \\xB7  Q spin  \\xB7  E flip  \\xB7  R restart</p>"';
  expect(dottedIn(line).map((p) => p.keys + ': ' + p.does)).toEqual(['A D: carve', 'W S: speed', 'Space: jump', 'Q: spin', 'E: flip', 'R: restart']);
  expect(dottedIn('"A jump · B dodge · X attack · Y use the item"')).toEqual([]); // a gamepad
  expect(flipsIn('if(d==="KeyP"){CA=!CA;return}')).toBe(true);
  expect(flipsIn('if(d==="KeyP"){showPerf=!showPerf}')).toBe(false);
  expect(flipsIn('if(d==="KeyP"){a=!b}')).toBe(false);
});

it('a page that unpacks its own script says in its import map where it is', () => {
  expect(unpackedIn('{"imports":{"https://a.b/app.js":"blob:https://a.b/1-2","three":"https://cdn.c/three.js"}}')).toEqual(['blob:https://a.b/1-2']);
  expect(unpackedIn('{"imports":{')).toEqual([]);
  expect(unpackedIn('{}')).toEqual([]);
});

it('a page that gives the list of buttons a name of its own, and says in quotes what each one starts', () => {
  const sled = `p = navigator.getGamepads?.().find(q => q && q.connected);
  if (p) { const b = p.buttons.map(q => q.value), ax = Math.abs(p.axes[0]) > .12 ? p.axes[0] : 0; i.steer += ax; i.thr = Math.max(i.thr, b[7] || 0); i.brk = Math.max(i.brk, b[6] || 0);
  i.jump ||= b[0] > .5; i.boost ||= b[5] > .5; i.back ||= b[11] > .5; const hit = n => b[n] > .5 && !(was[n] > .5);
  if (hit(12)) want = 'grab'; if (hit(2)) want = 'spin'; if (hit(3)) want = 'flip'; if (hit(1)) want = 'roll'; if (hit(9)) act(mode === 'pause' ? 'resume' : 'pause'); if (hit(8)) act('restart'); was = b; }`;
  expect(readsIn(sled)).toEqual({ 0: { name: 'jump' }, 1: { name: 'roll' }, 2: { name: 'spin' }, 3: { name: 'flip' }, 5: { name: 'boost' }, 6: { name: 'brake' }, 7: { name: 'gas' }, 8: { name: 'restart' }, 11: { name: 'look back' }, 12: { name: 'grab' } });
});

it('a gamepad in a script made small: only the names that are given back are whole', () => {
  const car = 'let E=[],S={9:"pause",2:"assist"},I=.5;function T(){let N=[...navigator.getGamepads?.()??[]].find(j=>j&&j.connected);let U=j=>N.buttons[j]?N.buttons[j].value:0;let Y=j=>Math.max(0,j-.04),$=Y(U(7)),G=Y(U(6)),O=U(0)>.5;return{steer:q,throttle:$,brake:G,handbrake:O}}';
  expect(readsIn(car)).toEqual({ 0: { name: 'handbrake' }, 2: { name: 'assist' }, 6: { name: 'brake' }, 7: { name: 'throttle' }, 9: { name: 'pause' } });
});

it('a table with the hints for a gamepad', () => {
  const hints = "[['Move', 'Left stick'], ['Rise / sink', 'A', 'B'], ['Run / fly fast', 'Click left stick'], ['Dash', 'X'], ['Tech beam', 'LT'], ['Tear the sky', 'D-pad up'], ['Pause', 'Menu']]";
  expect(hintedIn(`const L = ${hints};`)).toEqual({ 0: { name: 'rise' }, 1: { name: 'sink' }, 2: { name: 'dash' }, 6: { name: 'tech beam' }, 10: { name: 'run / fly fast' }, 12: { name: 'tear the sky' } });
  expect(hintedIn('[["A","Jump"],["B","Roll"],["X","Reload"],["RT","Fire"],["LT","Aim"]]')).toMatchObject({ 0: { name: 'jump' }, 7: { name: 'fire' } });
  expect(hintedIn('[["a","b"],["c","d"],["e","f"],["g","h"],["i","j"]]')).toEqual({});
});

it('a table for a gamepad that puts the button first, several of them to a line', () => {
  const own = '[["RT LT","gas, brake"],["Left stick","steer"],["A or RB","handbrake"],["Right stick","camera"],["Y","swap car"],["X","paint"],["LB","time of day"],["View","reset"],["Menu","pause"]]';
  expect(hintedIn(`x=${own}`)).toEqual({ 0: { name: 'handbrake' }, 2: { name: 'paint' }, 3: { name: 'swap car' }, 4: { name: 'time of day' }, 5: { name: 'handbrake' }, 6: { name: 'brake' }, 7: { name: 'gas' }, 8: { name: 'reset' }, 9: { name: 'pause' } });
  const keys = '[["W A S D","drive"],["Space","handbrake"],["Q E","turn camera"],["V","swap car"],["C","paint"],["T","time of day"],["M","music"],["R","reset"],["Esc","pause"]]';
  expect(hintedIn(keys)).toEqual({});
  expect(hintedIn(`[${keys},${own}]`), 'the keys beside it are not in the way').toMatchObject({ 7: { name: 'gas' } });
  expect(hintedIn('[["A","vitamin"],["B","vitamin"],["C","vitamin"],["D","vitamin"],["E","vitamin"],["K","vitamin"]]'), 'letters that are no buttons').toEqual({});
});

it('a table whose keys are written in brackets does not break off the reading', () => {
  expect(hintedIn('[["Mouse","Look and steer"],["[W]","Flap (hold)"],["[S]","Brake"],["[A] [D]","Bank hard"],["[Space]","Dive"],["[E]","Call"]]')).toEqual({});
  expect(hintedIn('[["[W]","A","Flap"],["Jump","A"],["Roll","B"],["Reload","X"],["Fire","RT"],["Aim","LT"]]')).toMatchObject({ 1: { name: 'roll' }, 6: { name: 'aim' }, 7: { name: 'fire' } });
});

it('a table with the key, the button of a gamepad and the name in another language in each row', () => {
  const rows = String.raw`[["move","W A S D","Left stick","\u79FB\u52D5"],["look","Mouse (click or drag) / \u2190 \u2192","Right stick","\u30AB"],["run","Shift","RT","\u8D70\u308B"],["walk","Z (hold)","LT","\u6B69\u304F"],["hop","Space","A","\u30B8"],["bark","F","X","\u5420"],["scent","Q (hold)","Y (hold)","\u306B"],["pulse","E","RB","\u30D1"],["pause","Esc / P","Start","\u4E00"]]`;
  expect(hintedIn(`var m8=${rows},`)).toEqual({ 0: { name: 'hop' }, 2: { name: 'bark' }, 3: { name: 'scent' }, 5: { name: 'pulse' }, 6: { name: 'walk' }, 7: { name: 'run' } });
  expect(hintedIn('[["one","F","G","x"],["two","H","J","y"],["three","K","L","z"],["four","M","N","q"],["five","O","P","w"]]')).toEqual({});
});

describe('help with colons, shown only before the game', () => {
  const help = "show('<b>THE GAME</b><br>Fly out: destroy the drones.<br><br>W / S: loop &nbsp; A / D: turn &nbsp; Q / E: roll<br>Shift: boost &nbsp; C: brake for tight turns<br>Space / click: fire &nbsp; P: pause')";
  it('is read from the script', () => {
    expect(colonsIn(help).map((k) => `${k.keys}=${k.does}`)).toEqual(['W / S=loop', 'A / D=turn', 'Q / E=roll', 'Shift=boost', 'C=brake for tight turns', 'Space / click=fire', 'P=pause']);
  });
  it('who has two keys only to roll flies: the trigger fires, the other one boosts', () => {
    const w = new KeyWords(); w.readList(colonsIn(help));
    expect(w.way).toBe('fly');
    expect(layoutOf('keys', { words: w, flies: true })).toMatchObject({ 'right-trigger': 'Space', 'left-trigger': 'ShiftLeft', 'left-grip': 'KeyC', 'right-stick-left': 'KeyQ', 'right-stick-right': 'KeyE' });
    const walker = new KeyWords(); walker.readList([{ keys: 'A / D', does: 'turn' }, { keys: 'Q / E', does: 'roll' }, { keys: 'Space', does: 'jump' }]);
    expect(walker.way).not.toBe('fly');
  });
  it('is no style and no sentence', () => {
    expect(colonsIn('"color: red;  left: 0;  top: none;  right: auto;  position: fixed;  content: block"')).toEqual([]);
    expect(colonsIn('"Time: late  Place: here  Mood: good  Score: high  Wind: low  Sea: calm"')).toEqual([]);
  });
  it('a letter that turns "paused" over is the key for a pause', () => {
    expect(pauseKeyIn("if (k === 'p') { paused = !paused; show(''); }")).toBe('KeyP');
    expect(pauseKeyIn("if (k === 'p') { audioPaused = !audioPaused; }")).toBeUndefined();
    expect(pauseKeyIn("if (k === 'p') { paused = !stopped; }")).toBeUndefined();
  });
});

describe('a line of signs for a gamepad, each with its text after it', () => {
  type N = { nodeType: number; localName: string; data?: string; childNodes: N[]; parentElement?: N; children: N[]; childElementCount: number; textContent: string };
  const el = (localName: string, ...inside: Array<N | string>): N => {
    const childNodes = inside.map((i): N => (typeof i === 'string' ? { nodeType: 3, localName: '', data: i, childNodes: [], children: [], childElementCount: 0, textContent: i } : i)), children = childNodes.filter((n) => n.nodeType === 1);
    const me: N = { nodeType: 1, localName, childNodes, children, childElementCount: children.length, textContent: childNodes.map((n) => n.textContent).join('') };
    for (const c of children) c.parentElement = me;
    return me;
  };
  const line = (...pairs: Array<[string, string]>) => el('body', el('div', ...pairs.flatMap(([k, does]) => [el('kbd', k), el('em', does)]), el('span', el('kbd', el('svg')), el('kbd', el('svg'))), el('em', 'Steer'))) as unknown as Element;
  const surf = line(['RT', 'Paddle'], ['LT', 'Turn around'], ['A', 'Duck dive'], ['\u2193', 'Next wave'], ['X', 'Same wave'], ['B', 'Behind']);
  it('names the buttons', () => {
    const pad = new PadNames();
    expect(pad.read(surf)).toBe(true);
    expect([0, 1, 2, 6, 7, 13].map((b) => pad.of(b, false, new KeyWords())?.text)).toEqual(['Duck dive', 'Behind', 'Same wave', 'Turn around', 'Paddle', 'Next wave']);
  });
  it('its letters are no keys', () => {
    const w = new KeyWords(); w.read(surf);
    expect(w.words).toEqual([]);
    const keys = new KeyWords(); keys.read(line(['Space', 'Jump'], ['R', 'Reload'], ['F', 'Use'], ['C', 'Crouch']));
    expect(keys.words.map((x) => x.code)).toEqual(['Space', 'KeyR', 'KeyF', 'KeyC']);
  });
  it('a text with no sign before it is not read: it may be the whole page, and the game stood still for it', () => {
    let asked = 0;
    const part = () => Object.defineProperty(el('div', 'Many words'), 'textContent', { get() { asked++; return 'Many words'; } });
    const body = { localName: 'body', childElementCount: 7, children: Array.from({ length: 7 }, part) };
    expect(padStrip(body as unknown as Element)).toBeNull();
    expect(asked).toBe(0);
  });
});

describe('a page that names no keys, and whose scripts have all been read', () => {
  const keys = { a: 'KeyE', x: 'Space', b: 'KeyC', 'right-grip': 'KeyR', 'left-grip': 'ShiftLeft', 'right-trigger': 'Button0', 'left-trigger': 'Button2', 'right-stick-press': 'Wheel' };
  const names = (scripted: KeyWords['scripted']) => { const w = new KeyWords(); w.scripted = scripted; return rowsOf(state({ words: w, keys })).map((r) => r.text); };
  it('has no names for what does nothing there', () => {
    expect(names({}), 'as before').toEqual(expect.arrayContaining(['Shoot', 'Aim', 'Reload', 'Run', 'Swap', 'Use', 'Jump']));
    const walk = names({ reads: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyR', 'KeyC', 'Space'], arms: false });
    expect(walk).toEqual(expect.arrayContaining(['Use', 'Jump', 'Crouch']));
    for (const no of ['Shoot', 'Aim', 'Reload', 'Run', 'Swap']) expect(walk).not.toContain(no);
    expect(names({ reads: ['KeyW', 'KeyR', 'ShiftLeft'], arms: true })).toEqual(expect.arrayContaining(['Shoot', 'Aim', 'Reload', 'Run']));
  });
  it('is only believed where the keys have their codes', () => {
    const read = (text: string) => { const all = { codes: new Set<string>(), letters: false, arms: false }; keysNamed(text, all); return onlyThese(all); };
    const walks = `has("KeyW")-has("KeyS"),has("KeyD")-has("KeyA"),has("Space")`;
    expect(read(walks)).toEqual({ reads: ['KeyW', 'KeyS', 'KeyD', 'KeyA', 'Space'], arms: false });
    expect(read(walks + ';if(e.key==="r")go()')).toEqual({});
    expect(read(walks + ';"Key"+letter')).toEqual({});
    expect(read('has("KeyW")')).toEqual({});
    expect(read(walks + ';e.key==="Shift"&&run()').reads).toContain('ShiftLeft');
    expect(read(walks + ';this.weapon.ammo--').arms).toBe(true);
    expect(read(walks + ';"Paper Mammoth";handle("shoot")').arms).toBe(false);
  });
});

describe('a hint for a button that a headset lacks', () => {
  type N = { nodeType: number; localName: string; data?: string; off?: boolean; isConnected: boolean; childNodes: N[]; parentElement?: N; children: N[]; childElementCount: number; textContent: string; checkVisibility(): boolean };
  const el = (localName: string, ...inside: Array<N | string>): N => {
    const childNodes = inside.map((i): N => (typeof i === 'string' ? { nodeType: 3, localName: '', data: i, textContent: i, childNodes: [], children: [], childElementCount: 0, isConnected: true, checkVisibility: () => true } : i)), children = childNodes.filter((n) => n.nodeType === 1);
    const me: N = { nodeType: 1, localName, childNodes, children, childElementCount: children.length, isConnected: true, textContent: childNodes.map((n) => n.textContent).join(''), checkVisibility(): boolean { return !me.off && (me.parentElement?.checkVisibility() ?? true); } };
    for (const c of children) c.parentElement = me;
    return me;
  };
  const rally = () => {
    const key = el('span', el('kbd', 'R')), ban = el('div', key, el('span', 'Hold ', el('kbd', el('svg')), ' View / Create'), 'Back to the road ', el('b', '+10 s'));
    return { key, ban, body: el('body', el('div', ban, el('div', 'Front left wheel gone'))) as unknown as Element };
  };
  const pad = () => { const p = new PadNames(); p.take({ 3: { name: 'camera' }, 12: { name: 'lights' }, 13: { name: 'hide' }, 14: { name: 'photo' } }); return p; };
  it('is first on the ring, held down, and only while the page shows it', () => {
    const { ban, key, body } = rally(), p = pad(), ring = () => choicesOf(state({ channel: 'gamepad', words: new KeyWords(), pad: p }));
    ban.off = key.off = true;
    p.read(body); p.readNow();
    expect(ring().map((c) => c.button)).toEqual([12, 13, 14]);
    ban.off = false;
    expect(p.readNow()).toBe(true);
    expect(p.readNow()).toBe(false);
    expect(ring()[0]).toEqual({ button: 8, icon: '↩️', text: 'Back to the road', held: true });
    ban.off = true;
    p.readNow();
    expect(ring().map((c) => c.button)).toEqual([12, 13, 14]);
  });
  it('is no name for the key beside it', () => {
    const w = new KeyWords(); w.read(rally().body);
    expect(w.labelOf('KeyR')).toBe('Back to the road');
    expect(w.actOf('KeyR')).toBe('respawn');
  });
  it('a lone "B Feedback" is the key, also once the row that has a B has faded away; a hint that comes later is of the button', () => {
    const hint = (k: string, does: string) => el('span', el('b', k), does), foot = [['RT', 'PUNCH'], ['LT', 'AIM'], ['RB', 'FIRE'], ['A', 'JUMP'], ['B', 'PUT AWAY']];
    const row = el('div', ...foot.map(([k, does]) => hint(k!, does!))), key = el('div', hint('B', 'Feedback')), moment = el('div', hint('A', 'PICK UP'));
    const p = new PadNames(), b = (button: number) => p.of(button, false, new KeyWords())?.text;
    p.read(el('body', el('div', key, row)) as unknown as Element); p.readNow();
    expect(b(1)).toBe('PUT AWAY');
    row.off = true;
    p.readNow();
    expect(b(1)).toBe('PUT AWAY');
    p.read(el('body', el('div', key, row, moment)) as unknown as Element); p.readNow();
    expect([b(0), b(1)]).toEqual(['PICK UP', 'PUT AWAY']);
    moment.off = true;
    p.readNow();
    expect(b(0)).toBe('JUMP');
  });
  it('a lone "B Feedback" is not the button at the wheel either, where the row names no B, also when he is in the car from the start', () => {
    for (const first of ['foot', 'car']) {
    const hint = (k: string, does: string) => el('span', el('b', k), does), row = el('div'), key = el('div', hint('B', 'Feedback')), body = el('body', el('div', key, row)) as unknown as Element, p = new PadNames();
    const said = (off: boolean, of: string[][]) => {
      const { childNodes, children, childElementCount, textContent } = el('div', ...of.map(([k, does]) => hint(k!, does!)));
      for (const c of children) c.parentElement = row;
      Object.assign(row, { childNodes, children, childElementCount, textContent, off });
      p.read(body); p.readNow();
      return [1, 6].map((b) => p.of(b, false, new KeyWords())?.text);
    };
    const foot = [['RT', 'PUNCH'], ['LT', 'AIM'], ['RB', 'FIRE'], ['A', 'JUMP'], ['B', 'PUT AWAY']], car = [['RT', 'GAS'], ['LT', 'BRAKE'], ['RB', 'FIRE'], ['A', 'HANDBRAKE'], ['Y', 'GET OUT']];
    p.take({ 1: { name: 'swap' } });
    const none = p.of(1, false, new KeyWords())?.text;
    expect(said(false, [])[0]).toBe(none);
    if (first === 'car') { expect(said(false, car)).toEqual([none, 'BRAKE']); expect([...p.live.keys()]).not.toContain('1'); }
    expect(said(false, foot)).toEqual(['PUT AWAY', 'AIM']);
    expect(said(false, car)).toEqual([none, 'BRAKE']);
    expect(said(true, car)).toEqual([none, 'BRAKE']);
    expect(said(false, foot)).toEqual(['PUT AWAY', 'AIM']);
    }
  });
  it('one sentence is enough; a key, an arrow and a menu are none', () => {
    const asked = (text: string) => { const p = pad(); p.read(el('body', el('div', el('p', text))) as unknown as Element); p.readNow(); return [...p.asked]; };
    expect(asked('Press D-pad up to call the crew')).toEqual([[12, { what: 'Call the crew', held: false }]]);
    expect(asked('Hold SELECT: recenter')).toEqual([[8, { what: 'Recenter', held: true }]]);
    for (const text of ['Hold R to reset', 'Press ↑ to jump', 'Hold View', 'View replay', 'Hold X to eject', 'Press on, view the map']) expect(asked(text), text).toEqual([]);
  });
  it('a picture of the D-pad asks for it, with the words beside it', () => {
    const p = pad(), sign = (way: string, ...more: Parameters<typeof el>[1][]) => el('div', el('kbd', `D-pad ${way}`), ...more);
    p.read(el('body', sign('←', 'Start'), sign('↓', el('span', 'Controls')), el('div', 'Violet rings are the starts of races and tours. Go there and press ', el('kbd', 'D-pad ←'), '.'), el('div', el('kbd', 'D-pad ↑'), ' / ', el('kbd', 'D-pad →'))) as unknown as Element);
    p.readNow();
    expect([...p.asked].map(([b, { what }]) => [b, what])).toEqual([[14, 'Start'], [13, 'Controls'], [12, 'D-pad up'], [15, 'D-pad right']]);
    const w = new KeyWords(); w.readList([{ keys: 'T', does: 'Taxi' }, { keys: 'F', does: 'Fly' }, { keys: 'H', does: 'Help' }, { keys: 'Q', does: 'Location' }, { keys: 'L', does: 'Lights' }, { keys: 'U', does: 'Customise' }, { keys: 'O', does: 'Shop' }]);
    expect(choicesOf(state({ channel: 'gamepad', words: w, pad: p })).slice(0, 4).map((c) => c.button)).toEqual([14, 13, 12, 15]);
  });
  it('a car on a gamepad steers with the stick: the arrows leave the ring to what is on no button', () => {
    const w = new KeyWords(); w.readList([['U', 'Customise car'], ['ArrowRight', 'Steer right'], ['ArrowLeft', 'Steer left'], ['Space', 'Drift'], ['ArrowDown', 'Brake'], ['ArrowUp', 'Gas'], ['Shift', 'Nitro'], ['C', 'Camera'], ['V', 'Chase'], ['R', 'Recover'], ['F', 'Photo']].map(([keys, does]) => ({ keys: keys!, does: does! })));
    const codes = choicesOf(state({ channel: 'gamepad', words: w, drives: true })).map((c) => c.code).filter(Boolean);
    expect(codes).toContain('KeyR');
    expect(codes.join()).not.toMatch(/Arrow/);
  });
  it('a key that the page wants held down is held from the ring, too', () => {
    const w = new KeyWords(); w.readList([{ keys: 'G', does: 'Grenade' }]);
    (w as unknown as { add(p: object, list: boolean): void }).add({ keys: ['KeyT'], does: 'reset the car', held: true }, false);
    const ring = choicesOf(state({ channel: 'keys', words: w }));
    expect(ring.map((c) => [c.code, !!c.held])).toEqual(expect.arrayContaining([['KeyT', true], ['KeyG', false]]));
  });
});

it('OwnEnglish: a list in another language, with the page\'s own English in another piece of its scripts', () => {
  const list = 'l([["Se déplacer",a],["Viser","Souris"],["Sauter / rebondir","Espace"],["Prise / lancer","E|puis E"],["Prise par le pied","G"],["Uppercut","X"],["Frapper","Clic gauche"]])';
  const words = '{"Se déplacer":"Move",Viser:"Aim",Souris:"Mouse","Sauter / rebondir":"Jump / wall jump",Espace:"Space","Prise / lancer":"Grab / throw","Prise par le pied":"Grab an ankle",Frapper:"Strike","Clic gauche":"Left click"}';
  const said = (...pieces: string[]) => { const e = new OwnEnglish(); for (const p of pieces) e.hear(p); return e.list(); };
  expect(said(`t=${words};`, list)).toEqual([
    { keys: 'Mouse', does: 'Aim' }, { keys: 'Space', does: 'Jump / wall jump' }, { keys: 'E', does: 'Grab / throw' }, { keys: 'G', does: 'Grab an ankle' }, { keys: 'X', does: 'Uppercut' }, { keys: 'Left click', does: 'Strike' }]);
  expect(said(list)).toEqual([]); // nothing says what it means
});

it('choicesOf: what a list in another language names and no button does comes last, and no button changes for it', () => {
  const plain = words(), more = words(), at = (w: KeyWords) => state({ words: w, keys: layoutOf('mouse', { words: w }) });
  more.scripted.spare = [{ keys: 'Mouse', does: 'Aim' }, { keys: 'W', does: 'Go' }, ...choicesOf(at(plain)).filter((c) => c.code?.startsWith('Key')).map((c) => ({ keys: c.code!.slice(3), does: 'Said otherwise' })), { keys: 'J', does: 'Grab an ankle' }];
  expect(rowsOf(at(more))).toEqual(rowsOf(at(plain)));
  expect(choicesOf(at(more)).slice(0, -1)).toEqual(choicesOf(at(plain)));
  expect(choicesOf(at(more)).at(-1)).toMatchObject({ code: 'KeyJ', text: 'Grab an ankle' });
});

describe('the buttons of a gamepad, where a script reads them itself', () => {
  const sled = `const p={on:true,prev:[]};function poll(){const g=navigator.getGamepads()[0];
    const b=i=>!!g.buttons[i]&&g.buttons[i].pressed,hit=i=>b(i)&&!p.prev[i];
    const on=run.mode==='running';p.jump=on&&b(0);p.tuck=on&&(b(7)||b(5));p.brake=on&&(b(6)||b(1));
    if(hit(9))run.mode==='ready'?begin():pause();
    if(hit(2)&&run.mode==='finished')leave(false);if(hit(8)&&ready&&run.mode!=='ready')restartRun();
    p.prev=g.buttons.map((_,i)=>b(i));}`;
  it('behind a condition, two for one thing, and not what only the end of the game has there', () => {
    expect(readsIn(sled)).toEqual({ 0: { name: 'jump' }, 1: { name: 'brake' }, 5: { name: 'tuck' }, 6: { name: 'brake' }, 7: { name: 'tuck' }, 8: { name: 'restart run' } });
  });
  it('but numbers that go to anything else are no buttons', () => {
    expect(readsIn(sled.replace('b=i=>!!g.buttons[i]&&g.buttons[i].pressed', 'b=i=>table(i)'))).toEqual({});
  });
  it('a table of keys in backticks, as the newest tools write them', () => {
    expect(padIn('for(let[e,t]of Object.entries({0:`Space`,1:`KeyC`,2:`KeyE`,3:`KeyJ`,9:`Escape`,4:`KeyZ`,12:`F1`}))')).toEqual({ 0: { code: 'Space' }, 1: { code: 'KeyC' }, 2: { code: 'KeyE' }, 3: { code: 'KeyJ' }, 4: { code: 'KeyZ' }, 9: { code: 'Escape' } });
  });
  it('what a button does already is not on the ring again, however the sign on the page is written', () => {
    const w = Object.assign(new KeyWords(), { offered: new Map([['Space', 'JUMP'], ['KeyR', 'RESTART']]) }), pad = new PadNames();
    pad.take(readsIn(sled));
    const s = state({ channel: 'gamepad', words: w, pad });
    expect(rowsOf(s).map((r) => r.text)).toContain('Jump');
    expect(choicesOf(s).map((c) => c.text)).toEqual(['Restart run', 'RESTART']);
  });
});

describe('a page that has one line for the gamepad', () => {
  const line = 'Gamepad: A jump (twice: flip · thrice: pirouette, then hold A to fly) · B roll · X interact · Y sword · LB/RB camera · ↑ controls · ↓ hint · → map · Start pause';
  it('names its buttons, not the keys of the same letters', () => {
    expect(linedIn(`help:\`${line}\``)).toEqual({ 0: { name: 'jump' }, 1: { name: 'roll' }, 2: { name: 'interact' }, 3: { name: 'sword' }, 4: { name: 'camera' }, 5: { name: 'camera' }, 9: { name: 'pause' }, 12: { name: 'controls' }, 13: { name: 'hint' }, 15: { name: 'map' } });
    expect(linedIn('a="Gamepad: connected · press any button to begin the game"')).toEqual({});
    expect(dottedIn(`help:\`${line}\``)).toEqual([]);
    expect(dottedIn('help:`Controller: A jump · B roll · Y sword. Keyboard: WASD move · Space jump · F interact · Shift sprint · C crouch`').map((p) => p.keys)).toEqual(['WASD', 'Space', 'F', 'Shift', 'C']);
  });
  it('a button that stands for a key without a word has the word of the line', () => {
    const pad = new PadNames(), w = new KeyWords();
    pad.take({ 1: { code: 'KeyC', name: 'roll' }, 5: { code: 'KeyX', name: 'camera' } });
    expect([pad.of(1, false, w)?.text, pad.of(5, false, w)?.text]).toEqual(['Roll', 'Camera']);
  });
});

it('names that are only numbered through are no buttons', () => {
  expect(padIn('X=D(`ZANIM`,{IDLE:0,WALK:1,RUN:2,ATTACK:3,SPECIAL:4,AIRBORNE:5,STAGGER:6,DEAD:7,EAT:8,FROZEN:9,STUMBLE:10,RISE:11,FEED:12,SCRAMBLE:13,CLIMB:14,THROW:15,SIT:16,FLOORED:17})')).toEqual({});
  expect(padIn('Gl={1:`GrabMethod`,2:`GrabJudo`,3:`GrabMute`,4:`GrabStalefish`,5:`GrabIndy`,6:`GrabCrossbone`,7:`GrabNose`,8:`GrabTail`,9:`GrabTuckKnee`,10:`GrabMelon`}')).toEqual({});
  expect(Object.keys(padIn('b={brake:0,boost:1,drift:2,recover:3,item:4,lookBack:5,reverse:6,accelerate:7,camera:8}')).length).toBe(9);
});

it('a list of buttons that stands apart from where the page reads the gamepad', () => {
  const far = 'function o(e){return e*2}'.repeat(40);
  const race = 'r={1:"reset",3:"camera",9:"pause",5:"shiftUp",4:"shiftDown"};' + far + 'let e=[...navigator.getGamepads?.()??[]].find(e=>e);e.buttons.forEach((e,t)=>{let a=r[t];e.pressed&&a&&this.emit(a)});let i=e.buttons[7]?.value??0,o=e.buttons[6]?.value??0,n=e.buttons[0]?.pressed||e.buttons[2]?.pressed?1:0;return{throttle:i,brake:o,handbrake:n}';
  expect(listedIn(race)).toEqual({ 0: { name: 'handbrake' }, 1: { name: 'reset' }, 3: { name: 'camera' }, 4: { name: 'shift down' }, 5: { name: 'shift up' }, 6: { name: 'brake' }, 7: { name: 'throttle' }, 9: { name: 'pause' } });
  expect(listedIn('ly=[[2,`KeyE`],[1,`KeyF`],[0,`KeyR`],[9,`Pause`]];' + far + 'for(let[e,t]of ly){let r=!!n.buttons[e]?.pressed}')).toEqual({ 0: { code: 'KeyR' }, 1: { code: 'KeyF' }, 2: { code: 'KeyE' }, 9: { name: 'pause' } });
  // the first list is for a menu
  expect(listedIn('i=n.buttons.map((l,d)=>s(d));const u={0:"Enter",1:"Escape",2:"x",3:"c"};for(const[p,m]of Object.entries(u))r(+p)&&k(m);const d={0:"e",2:"h",12:"i"};for(const[h,u]of Object.entries(d))r(+h)&&k(u)')).toEqual({ 0: { code: 'KeyE' }, 2: { code: 'KeyH' }, 12: { code: 'KeyI' } });
  // nobody asks a gamepad with it
  expect(listedIn('r={1:"reset",3:"camera",9:"pause"};' + far + 'levels.forEach((e,t)=>go(r[t]))')).toEqual({});
});

it('a button that calls out the name of what it does', () => {
  const pad = readsIn("const gp=navigator.getGamepads()[0];const b=i=>gp.buttons[i]?.value||0;if(b(7)>.04){th=Math.max(th,b(7))}if(b(6)>.04){br=Math.max(br,b(6))}edge(14,()=>{this.tap=-1});edge(3,()=>this.acts.push('mode'));edge(11,()=>this.acts.push('view'));edge(9,()=>this.acts.push('pause'));edge(8,()=>this.acts.push('restart'));edge(2,()=>this.acts.push('flash'))");
  expect(pad).toMatchObject({ 6: { name: 'brake' }, 7: { name: 'gas' }, 8: { name: 'restart' }, 9: { name: 'pause' }, 11: { name: 'view' }, 14: { name: 'd-pad left' } });
  expect(pad[12]).toBeUndefined();
});

it('keys that a page only calls out over its game', () => {
  expect(calledOutIn('t?`SWIPE UP: BOOST`:`SPACE TO BOOST`,u?`DRAG TO STEER`:`ARROWS TO STEER`')).toEqual([{ keys: 'Space', does: 'boost' }, { keys: 'Arrows', does: 'steer' }]);
  expect(calledOutIn('"PRESS A TO JUMP","WELCOME TO SPACE","SPACE TO THINK"')).toEqual([]);
});

it('buttons under short names, with a list of what each is for', () => {
  const read = "navigator.getGamepads();const dz=v=>v,b=i=>!!(p.buttons[i]&&p.buttons[i].pressed),n={x:dz(p.axes[0])+(b(15)?1:0)-(b(14)?1:0),a:b(0)||b(2),d:b(1)||b(5),t:b(3),q:b(4)};";
  const pad = readsIn(read + "for (const [k, act] of [['a', 'atk'], ['d', 'dodge'], ['t', 'torch'], ['q', 'drink']]) if (n[k]) input[act] = 1;");
  expect(pad).toMatchObject({ 0: { name: 'attack' }, 1: { name: 'dodge' }, 2: { name: 'attack' }, 3: { name: 'torch' }, 4: { name: 'drink' }, 5: { name: 'dodge' } });
  expect(readsIn(read + "for (const [k, act] of [['a', 'atk'], ['d', 'dodge'], ['z', 'torch'], ['q', 'drink']]) if (n[k]) input[act] = 1;")).toEqual({}); // z is none of them
});
